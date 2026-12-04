import {
  createContext,
  useContext,
  useState,
  useEffect,
  ReactNode,
} from "react";

interface CartProduct {
  id: string | number;
  cartItemId?: string;
  productId?: string | number;
  name: string;
  price: number;
  image?: string;
  images?: string[];
  brand?: string;
  category?: string;
  offerId?: string | number;
  offerTitle?: string;
  offerPrice?: number;
  offerText?: string;
  originalPrice?: number;
  variantId?: string;
  parentProductId?: string;
  selectedStorageVariantId?: string;
  selectedColorVariantId?: string;
  selectedColor?: string;
  selectedStorage?: string;
}

interface CartItem {
  product: CartProduct;
  quantity: number;
}

interface CartContextType {
  cart: CartItem[];
  addToCart: (product: CartProduct, quantity?: number) => void;
  removeFromCart: (productId: string | number) => void;
  updateQuantity: (productId: string | number, quantity: number) => void;
  clearCart: () => void;
  getCartTotal: () => number;
  getCartCount: () => number;
  totalItems: number;
}

const CartContext = createContext<CartContextType | undefined>(undefined);

const buildCartItemId = (product: CartProduct) => {
  if (product.variantId) {
    return `${String(product.productId || product.parentProductId || product.id)}::${product.variantId}`;
  }
  const productId = String(product.id);
  const storage = String(product.selectedStorage || "").trim().toLowerCase();
  const color = String(product.selectedColor || "").trim().toLowerCase();
  return storage || color
    ? `${productId}::${storage}::${color}`
    : productId;
};

export function CartProvider({ children }: { children: ReactNode }) {
  const [cart, setCart] = useState<CartItem[]>([]);

  // Load cart from localStorage on mount
  useEffect(() => {
    const savedCart = localStorage.getItem("cart");
    if (savedCart) {
      try {
        const savedItems = JSON.parse(savedCart) as CartItem[];
        setCart(
          savedItems.map((item) => ({
            ...item,
            product: {
              ...item.product,
              cartItemId:
                item.product.cartItemId || buildCartItemId(item.product),
            },
          })),
        );
      } catch (e) {
        console.error("Failed to parse cart from localStorage");
      }
    }
  }, []);

  // Save cart to localStorage whenever it changes
  useEffect(() => {
    localStorage.setItem("cart", JSON.stringify(cart));
  }, [cart]);

  const addToCart = (product: CartProduct, quantity = 1) => {
    const cartProduct = {
      ...product,
      cartItemId: product.cartItemId || buildCartItemId(product),
    };
    const cartItemId = cartProduct.cartItemId;
    setCart((prevCart) => {
      const existingItem = prevCart.find(
        (item) =>
          (item.product.cartItemId || buildCartItemId(item.product)) ===
          cartItemId,
      );
      if (existingItem) {
        return prevCart.map((item) =>
          (item.product.cartItemId || buildCartItemId(item.product)) ===
          cartItemId
            ? { ...item, quantity: item.quantity + quantity }
            : item
        );
      }
      return [...prevCart, { product: cartProduct, quantity }];
    });
  };

  const removeFromCart = (productId: string | number) => {
    setCart((prevCart) =>
      prevCart.filter(
        (item) =>
          (item.product.cartItemId || buildCartItemId(item.product)) !==
          String(productId),
      )
    );
  };

  const updateQuantity = (productId: string | number, quantity: number) => {
    if (quantity <= 0) {
      removeFromCart(productId);
      return;
    }
    setCart((prevCart) =>
      prevCart.map((item) =>
        (item.product.cartItemId || buildCartItemId(item.product)) ===
        String(productId)
          ? { ...item, quantity }
          : item
      )
    );
  };

  const clearCart = () => {
    setCart([]);
  };

  const getCartTotal = () => {
    return cart.reduce(
      (total, item) => total + item.product.price * item.quantity,
      0
    );
  };

  const getCartCount = () => {
    return cart.reduce((count, item) => count + item.quantity, 0);
  };

  // Computed value that updates reactively with cart changes
  const totalItems = cart.reduce((count, item) => count + item.quantity, 0);

  return (
    <CartContext.Provider
      value={{
        cart,
        addToCart,
        removeFromCart,
        updateQuantity,
        clearCart,
        getCartTotal,
        getCartCount,
        totalItems,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const context = useContext(CartContext);
  if (context === undefined) {
    throw new Error("useCart must be used within a CartProvider");
  }
  return context;
}
