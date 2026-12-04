const express = require("express");
const { auth } = require("../middleware/auth");
const { orderSchema } = require("../utils/validation");
const prisma = require("../utils/prisma");
const { normalizePhoneNumber } = require("../utils/phone");

const router = express.Router();
const getAuthUserId = (user) => user?._id || user?.id || user?.userId || null;
const isAdminUser = (user) =>
  Boolean(
    user &&
      String(user.role || "").toUpperCase() === "ADMIN" &&
      String(user.email || "").toLowerCase() === "admin@mobilecare.com",
  );

const parseJsonValue = (value) => {
  if (!value) return null;
  if (typeof value === "object") return value;
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
};

const resolveVariantPricing = (product, item) => {
  const variants = parseJsonValue(product.storageVariants);
  if (!Array.isArray(variants) || variants.length === 0) {
    const storage = String(item?.storage || "").trim();
    const color = String(item?.color || "").trim();
    if (
      (storage && storage !== String(product.storageOption || "").trim()) ||
      (color &&
        color.toLowerCase() !==
          String(product.colorName || "").trim().toLowerCase())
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

  const storageId = String(item?.storageVariantId || "").trim();
  const storageName = String(item?.storage || "").trim().toLowerCase();

  const storage = variants.find(
    (variant, index) => {
      const id = String(variant?.id || `storage-${index}`);
      const name = String(variant?.storage || variant?.storageOption || "")
        .trim()
        .toLowerCase();
      return storageId ? id === storageId : name === storageName;
    },
  );
  if (!storage) return { error: "The selected storage option is unavailable" };
  const storageVariantId = String(
    storage.id || `storage-${variants.indexOf(storage)}`,
  );

  const colors = Array.isArray(storage.colorVariants)
    ? storage.colorVariants
    : Array.isArray(storage.colors)
      ? storage.colors
      : [];
  const colorName = String(item?.color || "").trim().toLowerCase();
  const colorId = String(item?.colorVariantId || "").trim();
  const requestedVariantId = String(item?.variantId || "").trim();
  const colorIndex = colors.findIndex((entry, index) => {
    const entryId = String(entry?.id || `color-${index}`);
    const variantId =
      entry?.variantId || `${storageVariantId}::${entryId}`;
    if (colorId) return entryId === colorId;
    if (requestedVariantId && requestedVariantId !== product.id) {
      return String(variantId) === requestedVariantId;
    }
    return String(entry?.name || "").trim().toLowerCase() === colorName;
  });
  const color = colorIndex >= 0 ? colors[colorIndex] : null;
  if (!color) {
    return {
      error: "The selected color is unavailable for this storage option",
    };
  }

  const variantId =
    color.variantId || `${storageVariantId}::${String(color.id || `color-${colorIndex}`)}`;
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
    price: Number.isFinite(price) && price > 0 ? price : product.price,
    stock,
    variantId,
    storageVariantId,
    colorVariantId: String(color.id || `color-${colorIndex}`),
    storage: String(storage.storage || storage.storageOption || ""),
    color: String(color.name || ""),
    image: color.images?.[0] || color.image || product.images?.[0] || null,
    storageVariants: variants,
  };
};

// Create order (authenticated users only)
router.post("/", auth, async (req, res) => {
  try {
    const { error, value } = orderSchema.validate(req.body);
    if (error) {
      return res.status(400).json({ error: error.details[0].message });
    }

    const {
      items,
      addressText: rawAddressText,
      latitude: rawLatitude,
      longitude: rawLongitude,
      setAsDefaultAddress,
    } = value;

    const normalizedUserPhone = normalizePhoneNumber(req?.user?.phone);
    const userId = getAuthUserId(req.user);
    if (!userId) {
      return res.status(401).json({ error: "Unauthorized" });
    }
    if (!normalizedUserPhone) {
      return res.status(422).json({ error: "Phone number is required" });
    }

    const normalizeAddressText = (text) => String(text || "").trim();

    let resolvedAddressText = null;
    let latitude = typeof rawLatitude === "number" ? rawLatitude : null;
    let longitude = typeof rawLongitude === "number" ? rawLongitude : null;

    const typedAddress = normalizeAddressText(rawAddressText);
    // Only use typedAddress if it has at least 3 characters
    if (typedAddress && typedAddress.length >= 3) {
      resolvedAddressText = typedAddress;

      if (setAsDefaultAddress) {
        await prisma.user.update({
          where: { id: userId },
          data: {
            addressLine1: typedAddress,
            isDefaultAddress: true,
          },
        });
      }
    } else {
      const user = await prisma.user.findUnique({
        where: { id: userId },
        select: {
          addressLine1: true,
          addressLine2: true,
          landmark: true,
          city: true,
          state: true,
          pincode: true,
        },
      });

      const storedAddress = user
        ? [
            user.addressLine1,
            user.addressLine2,
            user.landmark,
            user.city,
            user.state,
            user.pincode,
          ]
            .map((v) => String(v || "").trim())
            .filter(Boolean)
            .join(", ")
        : "";

      resolvedAddressText = storedAddress || null;
    }

    if (!resolvedAddressText) {
      return res.status(400).json({
        error:
          "Delivery address is required. Please add an address in your profile.",
      });
    }

    let total = 0;
    const requestedVariantMeta = [];
    const createdOrder = await prisma.$transaction(async (tx) => {
      const orderItems = [];
      const lockedProducts = new Map();

      for (const item of items) {
        const productId = String(item.productId);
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
        }
        if (!product) {
          throw Object.assign(new Error(`Product ${productId} not found`), {
            status: 404,
          });
        }

        const variant = resolveVariantPricing(product, item);
        if (variant.error) {
          throw Object.assign(new Error(variant.error), { status: 400 });
        }
        if (!Number.isFinite(variant.stock) || variant.stock < item.quantity) {
          throw Object.assign(
            new Error(`Insufficient stock for ${product.name}`),
            { status: 400 },
          );
        }

        const unitPrice = variant.price;
        total += unitPrice * item.quantity;
        orderItems.push({
          productId,
          quantity: item.quantity,
          price: unitPrice,
          variantId: variant.variantId,
          storageVariantId: variant.storageVariantId,
          colorVariantId: variant.colorVariantId,
          storage: variant.storage,
          color: variant.color,
          variantImage: variant.image,
        });
        requestedVariantMeta.push({
          productId,
          name: product.name,
          quantity: item.quantity,
          color: variant.color || "",
          storage: variant.storage || "",
          storageVariantId: variant.storageVariantId,
          colorVariantId: variant.colorVariantId,
          variantId: variant.variantId,
          price: unitPrice,
          originalPrice: item.originalPrice || product.price,
          offerId: item.offerId || null,
          offerTitle: item.offerTitle || "",
          offerPrice: item.offerPrice || unitPrice,
          offerText: item.offerText || "",
        });

        if (variant.storageVariants) {
          const storageVariants = variant.storageVariants.map((storage, index) => {
            if (
              String(storage.id || `storage-${index}`) !==
              variant.storageVariantId
            ) return storage;
            const colors = Array.isArray(storage.colorVariants)
              ? storage.colorVariants
              : Array.isArray(storage.colors)
                ? storage.colors
                : [];
            return {
              ...storage,
              inStock: colors.some((color, colorIndex) =>
                String(color.id || `color-${colorIndex}`) === variant.colorVariantId
                  ? variant.stock - item.quantity > 0
                  : Number(color.stock ?? storage.stock ?? 0) > 0,
              ),
              colorVariants: colors.map((color, colorIndex) =>
                String(color.id || `color-${colorIndex}`) === variant.colorVariantId
                  ? {
                      ...color,
                      stock: variant.stock - item.quantity,
                      inStock: variant.stock - item.quantity > 0,
                    }
                  : color,
              ),
            };
          });
          product = {
            ...product,
            storageVariants,
            stock: storageVariants.reduce(
              (sum, storage) =>
                sum +
                (Array.isArray(storage.colorVariants)
                  ? storage.colorVariants
                  : Array.isArray(storage.colors)
                    ? storage.colors
                    : []
                ).reduce(
                  (storageSum, color) =>
                    storageSum +
                    Math.max(0, Number(color.stock ?? storage.stock ?? 0) || 0),
                  0,
                ),
              0,
            ),
          };
        } else {
          product = { ...product, stock: Number(product.stock) - item.quantity };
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
          status: "CONFIRMED",
          addressText: resolvedAddressText,
          latitude,
          longitude,
          items: { create: orderItems },
        },
      });
    });

    // Create admin notification for new order (cart order)
    let notificationCreated = false;
    try {
      const metaByVariantId = new Map(
        requestedVariantMeta.map((item) => [String(item.variantId), item]),
      );
      const detailedItems = items.map((item) => {
        const meta =
          metaByVariantId.get(String(item.variantId || item.productId)) || {};
        const unitPrice = Number(meta.price || item.price || 0);
        const lineTotal = Number(unitPrice) * Number(item.quantity || 0);
        return {
          name: String(meta.name || item.name || item.productId || "Product"),
          productId: String(item.productId),
          quantity: item.quantity,
          color: meta.color || "",
          storage: meta.storage || "",
          storageVariantId: meta.storageVariantId || item.storageVariantId || "",
          colorVariantId: meta.colorVariantId || item.colorVariantId || "",
          variantId: meta.variantId || String(item.productId),
          price: Number(unitPrice),
          originalPrice: Number(meta.originalPrice || unitPrice),
          offerId: meta.offerId || null,
          offerTitle: meta.offerTitle || "",
          offerPrice: Number(meta.offerPrice || unitPrice),
          offerText: meta.offerText || "",
          lineTotal: Number(lineTotal),
        };
      });
      const orderItemsText = detailedItems
        .map((item) => {
          const offerPart = item.offerTitle
            ? ` | Offer: ${item.offerTitle}${item.offerText ? ` | Note: ${item.offerText}` : ""}`
            : "";
          return `${item.name} [${item.color || "Default"}, ${item.storage || "Standard"}] x${item.quantity} (INR ${Number(item.price).toFixed(2)} = INR ${Number(item.lineTotal).toFixed(2)})${offerPart}`;
        })
        .join(", ");

      // use notification service to ensure unified schema
      const { createNotification } = require("../utils/notificationService");
      await createNotification({
        // payload includes legacy fields for compatibility
        kind: "order",
        name: req.user.fullName || "Customer",
        mobileNumber: normalizedUserPhone,
        message: `New Order #${createdOrder.id} | Customer: ${req.user.fullName || "Customer"} | Phone: ${req.user.phone || ""} | Email: ${req.user.email || ""} | Items: ${orderItemsText} | Total: INR ${Number(total).toFixed(2)} | Address: ${resolvedAddressText}`,
        // unified properties
        type: "CART_ORDER",
        title: "New Cart Order",
        data: {
          orderId: createdOrder.id,
          mobileNumber: normalizedUserPhone,
            items: detailedItems.map((item) => ({
            productId: item.productId,
            name: item.name,
            quantity: item.quantity,
            color: item.color,
            storage: item.storage,
            storageVariantId: item.storageVariantId,
            colorVariantId: item.colorVariantId,
            variantId: item.variantId,
            price: item.price,
            originalPrice: item.originalPrice,
            offerId: item.offerId,
            offerTitle: item.offerTitle,
            offerPrice: item.offerPrice,
            offerText: item.offerText,
            lineTotal: item.lineTotal,
          })),
          total,
          address: resolvedAddressText,
        },
      });
      notificationCreated = true;
    } catch (notifError) {
      // fallback logic remains similar but also mark type
      try {
        const { createNotification } = require("../utils/notificationService");
        await createNotification({
          kind: "order",
          name: req.user.fullName || "Customer",
          mobileNumber: normalizedUserPhone,
          message: `New Order #${createdOrder.id} placed. Total INR ${Number(total).toFixed(2)}.`,
          type: "CART_ORDER",
          title: "New Cart Order",
          data: { orderId: createdOrder.id, total },
        });
        notificationCreated = true;
      } catch (fallbackError) {
        try {
          await prisma.$executeRawUnsafe(
            `INSERT INTO "notifications" ("message") VALUES ($1)`,
            `New Order #${createdOrder.id} placed. Total INR ${Number(total).toFixed(2)}.`,
          );
          notificationCreated = true;
        } catch (lastFallbackError) {
          console.error("Failed to create order notification:", notifError);
          console.error("Fallback order notification failed:", fallbackError);
          console.error(
            "Raw order notification fallback failed:",
            lastFallbackError,
          );
        }
      }
    }

    res.status(201).json({
      message: "Order created successfully",
      order: createdOrder,
      notificationCreated,
    });
  } catch (error) {
    console.error("Create order error:", error);
    if (error.status) {
      return res.status(error.status).json({ error: error.message });
    }
    res.status(500).json({ error: "Internal server error" });
  }
});

const orderItemSelect = {
  id: true,
  quantity: true,
  price: true,
  variantId: true,
  storageVariantId: true,
  colorVariantId: true,
  storage: true,
  color: true,
  variantImage: true,
  product: {
    select: {
      id: true,
      name: true,
      images: true,
      storageOption: true,
      colorName: true,
      category: true,
      brand: true,
      description: true,
      storageVariants: true,
    },
  },
};

const getUserOrderList = async (req, res) => {
  try {
    const userId = getAuthUserId(req.user);
    if (!userId) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    console.log("Fetching orders for user:", { userId, user: req.user });

    const orders = await prisma.order.findMany({
      where: { userId },
      select: {
        id: true,
        status: true,
        createdAt: true,
        updatedAt: true,
        total: true,
        addressText: true,
        items: {
          select: orderItemSelect,
        },
        user: {
          select: { id: true, fullName: true, email: true, phone: true },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    if (!orders.length) {
      return res.json([]);
    }

    res.json(orders);
  } catch (error) {
    console.error("Get orders error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to fetch user orders",
      error: process.env.NODE_ENV === "development" ? error.message : undefined,
    });
  }
};

const getAllOrders = async (req, res) => {
  try {
    const { page = 1, limit = 50, status } = req.query;
    const pageNum = Math.max(parseInt(page, 10) || 1, 1);
    const limitNum = Math.max(parseInt(limit, 10) || 50, 1);
    const where = {};
    if (status) where.status = status;

    const [orders, total] = await Promise.all([
      prisma.order.findMany({
        where,
        skip: (pageNum - 1) * limitNum,
        take: limitNum,
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          status: true,
          createdAt: true,
          updatedAt: true,
          total: true,
          addressText: true,
          user: {
            select: { id: true, fullName: true, email: true, phone: true },
          },
          items: {
            select: orderItemSelect,
          },
        },
      }),
      prisma.order.count({ where }),
    ]);

    res.json({
      orders,
      pagination: {
        page: pageNum,
        limit: limitNum,
        total,
        pages: Math.max(Math.ceil(total / limitNum), 1),
      },
    });
  } catch (error) {
    console.error("Get all orders error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

const updateOrderStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;
    const allowed = ["PENDING", "CONFIRMED", "PROCESSING", "COMPLETED", "CANCELLED"];

    if (!allowed.includes(status)) {
      return res.status(400).json({ error: "Invalid status" });
    }

    const order = await prisma.order.update({
      where: { id },
      data: { status },
      include: {
        user: { select: { id: true, fullName: true, email: true, phone: true } },
        items: { include: { product: true } },
      },
    });

    res.json({ message: "Order status updated successfully", order });
  } catch (error) {
    console.error("Update order status error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

// Get user orders
router.get("/my-orders", auth, getUserOrderList);

// Get user orders (alias)
router.get("/my", auth, getUserOrderList);

// Admin order management
router.get("/admin", auth, async (req, res, next) => {
  if (!isAdminUser(req.user)) {
    return res.status(403).json({ error: "Access denied. Admin privileges required." });
  }
  return getAllOrders(req, res, next);
});

router.patch("/admin/:id/status", auth, async (req, res, next) => {
  if (!isAdminUser(req.user)) {
    return res.status(403).json({ error: "Access denied. Admin privileges required." });
  }
  return updateOrderStatus(req, res, next);
});

// Get single order
router.get("/:id", auth, async (req, res) => {
  try {
    const order = await prisma.order.findFirst({
      where: {
        id: req.params.id,
        userId: getAuthUserId(req.user),
      },
      include: {
        items: {
          include: {
            product: true,
          },
        },
      },
    });

    if (!order) {
      return res.status(404).json({ error: "Order not found" });
    }

    res.json(order);
  } catch (error) {
    console.error("Get order error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
});

module.exports = router;
