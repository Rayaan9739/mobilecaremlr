const prisma = require("../utils/prisma");

const getAuthUserId = (user) => user?._id || user?.id || user?.userId || null;

const parseJsonValue = (value) => {
  if (!value) return null;
  if (typeof value === "object") return value;
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
};

const getPairVariantId = (storageId, colorId) =>
  `${storageId}::${colorId}`;

const resolveVariant = (product, item) => {
  const storages = parseJsonValue(product.storageVariants);
  if (!Array.isArray(storages) || storages.length === 0) {
    const storage = String(item?.storage || "").trim();
    const color = String(item?.color || "").trim();
    if (
      (storage && storage !== String(product.storageOption || "").trim()) ||
      (color && color.toLowerCase() !== String(product.colorName || "").trim().toLowerCase())
    ) {
      return { error: "The selected product variant is unavailable" };
    }
    return {
      variantId: item?.variantId || product.id,
      storageVariantId: item?.storageVariantId || null,
      colorVariantId: item?.colorVariantId || null,
      storage: storage || product.storageOption || null,
      color: color || product.colorName || null,
      image: product.images?.[0] || null,
      price: Number(product.price),
      stock: Number(product.stock),
      storageVariants: null,
    };
  }

  const storageSelection = String(item?.storageVariantId || "").trim();
  const storageName = String(item?.storage || "").trim().toLowerCase();
  const storage = storages.find((entry) => {
    const id = String(entry?.id || "");
    const name = String(entry?.storage || entry?.storageOption || "").trim().toLowerCase();
    return storageSelection ? id === storageSelection : name === storageName;
  });
  if (!storage) return { error: "The selected storage option is unavailable" };

  const colors = Array.isArray(storage.colorVariants)
    ? storage.colorVariants
    : Array.isArray(storage.colors)
      ? storage.colors
      : [];
  const colorSelection = String(item?.colorVariantId || "").trim();
  const requestedVariantId = String(item?.variantId || "").trim();
  const colorName = String(item?.color || "").trim().toLowerCase();
  const color = colors.find((entry) => {
    const colorId = String(entry?.id || "");
    const variantId =
      entry?.variantId || getPairVariantId(storage.id, entry?.id);
    if (colorSelection) return colorId === colorSelection;
    if (requestedVariantId && requestedVariantId !== product.id) {
      return String(variantId) === requestedVariantId;
    }
    return String(entry?.name || "").trim().toLowerCase() === colorName;
  });
  if (!color) {
    return { error: "The selected color is unavailable for this storage option" };
  }

  const variantId =
    color.variantId || getPairVariantId(storage.id, color.id);
  if (
    requestedVariantId &&
    requestedVariantId !== product.id &&
    requestedVariantId !== variantId
  ) {
    return { error: "The selected product variant is unavailable" };
  }

  const price = Number(
    storage.sellingPrice ??
      storage.price ??
      color.price ??
      color.sellingPrice ??
      product.price,
  );
  const colorStock =
    color.stock !== undefined && color.stock !== null
      ? Number(color.stock)
      : null;
  const storageStock =
    storage.stock !== undefined && storage.stock !== null
      ? Number(storage.stock)
      : null;
  const stock =
    storage.inStock === false || color.inStock === false
      ? 0
      : Number.isFinite(colorStock)
        ? colorStock
        : Number.isFinite(storageStock)
          ? storageStock
          : Number(product.stock);

  return {
    variantId,
    storageVariantId: String(storage.id),
    colorVariantId: String(color.id),
    storage: String(storage.storage || storage.storageOption || ""),
    color: String(color.name || ""),
    image: color.images?.[0] || color.image || product.images?.[0] || null,
    price: Number.isFinite(price) && price > 0 ? price : Number(product.price),
    stock,
    storageVariants: storages,
    storage,
    color,
  };
};

const placeOrder = async (req, res) => {
  try {
    const userId = getAuthUserId(req.user);
    if (!userId) return res.status(401).json({ error: "Unauthorized" });

    const items = Array.isArray(req.body?.items) ? req.body.items : [];
    if (items.length === 0) {
      return res.status(400).json({ error: "Order must contain at least one item" });
    }

    const order = await prisma.$transaction(async (tx) => {
      let total = 0;
      const orderItems = [];
      const lockedProducts = new Map();

      for (const item of items) {
        const productId = String(item?.productId || "").trim();
        const quantity = Number(item?.quantity);
        if (!productId || !Number.isInteger(quantity) || quantity <= 0) {
          throw Object.assign(new Error("Each order item needs a product and a positive quantity"), {
            status: 400,
          });
        }

        let product = lockedProducts.get(productId);
        if (!product) {
          const locked = await tx.$queryRaw`
            SELECT id FROM products WHERE id = ${productId} FOR UPDATE
          `;
          if (!locked.length) {
            throw Object.assign(new Error(`Product ${productId} not found`), {
              status: 404,
            });
          }
          product = await tx.product.findUnique({ where: { id: productId } });
          lockedProducts.set(productId, product);
        }
        if (!product) {
          throw Object.assign(new Error(`Product ${productId} not found`), {
            status: 404,
          });
        }

        const selection = resolveVariant(product, item);
        if (selection.error) {
          throw Object.assign(new Error(selection.error), { status: 400 });
        }
        if (!Number.isFinite(selection.stock) || selection.stock < quantity) {
          throw Object.assign(
            new Error(`Insufficient stock for ${product.name}`),
            { status: 400 },
          );
        }

        const unitPrice = selection.price;
        total += unitPrice * quantity;
        orderItems.push({
          productId,
          quantity,
          price: unitPrice,
          variantId: selection.variantId,
          storageVariantId: selection.storageVariantId,
          colorVariantId: selection.colorVariantId,
          storage: selection.storage,
          color: selection.color,
          variantImage: selection.image,
        });

        if (selection.storageVariants) {
          const updatedStorages = selection.storageVariants.map((storage) => {
            if (String(storage.id) !== selection.storageVariantId) return storage;
            const entries = Array.isArray(storage.colorVariants)
              ? storage.colorVariants
              : Array.isArray(storage.colors)
                ? storage.colors
                : [];
            return {
              ...storage,
              inStock:
                entries.some((entry) =>
                  String(entry.id) === selection.colorVariantId
                    ? selection.stock - quantity > 0
                    : Number(entry.stock ?? storage.stock ?? 0) > 0,
                ),
              colorVariants: entries.map((entry) =>
                String(entry.id) === selection.colorVariantId
                  ? {
                      ...entry,
                      stock: selection.stock - quantity,
                      inStock: selection.stock - quantity > 0,
                    }
                  : entry,
              ),
            };
          });
          product = {
            ...product,
            storageVariants: updatedStorages,
            stock: updatedStorages.reduce(
              (sum, storage) =>
                sum +
                (Array.isArray(storage.colorVariants)
                  ? storage.colorVariants
                  : Array.isArray(storage.colors)
                    ? storage.colors
                    : []
                ).reduce(
                  (storageSum, color) =>
                    storageSum + Math.max(0, Number(color.stock ?? storage.stock ?? 0) || 0),
                  0,
                ),
              0,
            ),
          };
        } else {
          product = { ...product, stock: Number(product.stock) - quantity };
        }
        lockedProducts.set(productId, product);
      }

      for (const product of lockedProducts.values()) {
        await tx.product.update({
          where: { id: product.id },
          data: {
            stock: product.stock,
            ...(Array.isArray(product.storageVariants)
              ? { storageVariants: product.storageVariants }
              : {}),
          },
        });
      }

      return tx.order.create({
        data: {
          userId,
          total,
          addressText: req.body?.addressText || null,
          items: { create: orderItems },
        },
        include: {
          items: { include: { product: true } },
        },
      });
    });

    res.status(201).json(order);
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({ error: error.message });
    }
    console.error("Place order error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

const getUserOrders = async (req, res) => {
  try {
    const userId = getAuthUserId(req.user);
    if (!userId) return res.status(401).json({ error: "Unauthorized" });

    const orders = await prisma.order.findMany({
      where: { userId },
      include: { items: { include: { product: true } } },
      orderBy: { createdAt: "desc" },
    });
    res.json(orders);
  } catch (error) {
    console.error("Get user orders error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

const getAllOrders = async (req, res) => {
  try {
    const orders = await prisma.order.findMany({
      include: {
        user: { select: { id: true, fullName: true, email: true } },
        items: { include: { product: true } },
      },
      orderBy: { createdAt: "desc" },
    });
    res.json(orders);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Internal server error" });
  }
};

const updateOrderStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;
    const order = await prisma.order.update({ where: { id }, data: { status } });
    res.json(order);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Internal server error" });
  }
};

module.exports = { placeOrder, getUserOrders, getAllOrders, updateOrderStatus };
