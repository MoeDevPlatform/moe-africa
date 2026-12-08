import { createContext, useContext, useState, useEffect, useCallback, ReactNode } from "react";
import { cartService } from "@/lib/apiServices";
import { useAuth } from "@/contexts/AuthContext";
import { toast as sonnerToast } from "sonner";
import { trackBehaviour } from "@/lib/trackBehaviour";
import type { ProductSizingSelection, ProductSizingSnapshot } from "@/lib/productSizing";
import { isDemoSession } from "@/lib/moeApi";

export interface CartItem {
  id: string;
  productId: number;
  productName: string;
  providerId: number;
  providerName: string;
  basePrice: number;
  finalPrice: number;
  category: "tailoring" | "shoemaking" | "canvas";
  selectedSize?: string;
  selectedBodyType?: string;
  selectedSizing?: ProductSizingSelection | ProductSizingSnapshot;
  selectedVariants: Record<string, string>;
  measurements: Record<string, string>;
  notes: string;
  quantity: number;
  rushOrder?: boolean;
  /** Issue #7 — primary product image stashed at add-time so cart can render it. */
  imageUrl?: string;
  /** Dynamic schema-driven customisation payload keyed by field.key. */
  customisation?: Record<string, string | string[]>;
  /** Inline PDP variation selection (alias of selectedVariants / customisation). */
  selectedVariations?: Record<string, string>;
}

interface CartContextType {
  items: CartItem[];
  addItem: (item: CartItem) => void;
  updateItem: (id: string, item: CartItem) => void;
  removeItem: (id: string) => void;
  clearCart: () => void;
  getItemCount: () => number;
  getTotalPrice: () => number;
  isSyncing: boolean;
}

const CartContext = createContext<CartContextType | undefined>(undefined);

/**
 * Per-user cart storage (no shared/guest key).
 *
 * The previous shared "cart" key leaked items between accounts on the same
 * browser. Guests now have no persisted cart; authenticated users get a
 * key scoped to their userId.
 */
const userCartKey = (userId: number | string) => `${isDemoSession() ? "demo_" : ""}moe_cart_user_${userId}`;
const LEGACY_CART_KEY = "cart";

function readLocalKey(key: string): CartItem[] {
  try {
    const saved = localStorage.getItem(key);
    return saved ? JSON.parse(saved) : [];
  } catch {
    return [];
  }
}

function writeLocalKey(key: string, items: CartItem[]) {
  localStorage.setItem(key, JSON.stringify(items));
}

export const CartProvider = ({ children }: { children: ReactNode }) => {
  const { user, isAuthenticated } = useAuth();
  const [items, setItems] = useState<CartItem[]>([]);
  const [isSyncing, setIsSyncing] = useState(false);

  // Always wipe the legacy shared key — it leaked carts across accounts.
  useEffect(() => {
    localStorage.removeItem(LEGACY_CART_KEY);
  }, []);

  // Persist to the per-user key only when authenticated.
  useEffect(() => {
    if (!isAuthenticated || !user?.id) return;
    writeLocalKey(userCartKey(user.id), items);
  }, [items, isAuthenticated, user?.id]);

  // Load (or clear) on identity flip. Guests => empty in-memory, no persistence.
  useEffect(() => {
    if (!isAuthenticated || !user?.id) {
      setItems([]);
      localStorage.removeItem(LEGACY_CART_KEY);
      return;
    }
    // Seed from per-user local first for instant paint.
    setItems(readLocalKey(userCartKey(user.id)));
    setIsSyncing(true);
    cartService
      .list()
      .then((res) => {
        if (res.data && res.data.length > 0) {
          const mapped: CartItem[] = res.data.map((i) => ({
            id: i.id,
            productId: i.productId,
            productName: i.productName,
            providerId: i.providerId,
            providerName: i.providerName,
            basePrice: i.basePrice,
            finalPrice: i.finalPrice,
            category: i.category as CartItem["category"],
            selectedSize: i.selectedSize,
            selectedBodyType: i.selectedBodyType,
            selectedSizing: i.selectedSizing,
            selectedVariants: i.selectedVariants || {},
            measurements: i.measurements || {},
            notes: i.notes || "",
            quantity: i.quantity,
            rushOrder: i.rushOrder === true,
            imageUrl: i.imageUrl,
          }));
          setItems(mapped);
        }
      })
      .catch(() => {/* keep local */})
      .finally(() => setIsSyncing(false));
  }, [isAuthenticated, user?.id]);

  const syncAdd = useCallback((item: CartItem) => {
    if (!isAuthenticated) return;
    cartService.add(item).catch(() => {});
  }, [isAuthenticated]);

  const syncRemove = useCallback((id: string) => {
    if (!isAuthenticated) return;
    cartService.remove(id).catch(() => {});
  }, [isAuthenticated]);

  const syncUpdate = useCallback((id: string, item: CartItem) => {
    if (!isAuthenticated) return;
    cartService.update(id, item).catch(() => {});
  }, [isAuthenticated]);

  const addItem = useCallback((item: CartItem) => {
    const normalized: CartItem = {
      ...item,
      selectedVariants: item.selectedVariations || item.selectedVariants || {},
      selectedVariations: item.selectedVariations || item.selectedVariants || {},
    };
    // Decide from the current snapshot before scheduling the state update.
    // Reading an `added` flag assigned inside the functional updater is racy
    // in React and can skip persistence to the authenticated cart API.
    if (items.some((i) => i.productId === normalized.productId)) {
      sonnerToast.info("This item is already in your cart");
      return;
    }
    setItems((prev) => [...prev, normalized]);
    try {
      if (!localStorage.getItem("moe_cart_started")) {
        localStorage.setItem("moe_cart_started", String(Date.now()));
      }
    } catch {
      /* ignore */
    }
    syncAdd(normalized);
    trackBehaviour("add_to_cart", {
      entityType: "product",
      entityId: normalized.productId,
    });
  }, [items, syncAdd]);

  const updateItem = useCallback((id: string, updatedItem: CartItem) => {
    setItems((prev) => prev.map((item) => (item.id === id ? updatedItem : item)));
    syncUpdate(id, updatedItem);
  }, [syncUpdate]);

  const removeItem = useCallback((id: string) => {
    setItems((prev) => prev.filter((item) => item.id !== id));
    syncRemove(id);
  }, [syncRemove]);

  const clearCart = useCallback(() => {
    setItems([]);
    try {
      localStorage.removeItem("moe_cart_started");
    } catch {
      /* ignore */
    }
    if (isAuthenticated) cartService.clear().catch(() => {});
  }, [isAuthenticated]);

  const getItemCount = useCallback(() => {
    return items.reduce((total, item) => total + item.quantity, 0);
  }, [items]);

  const getTotalPrice = useCallback(() => {
    return items.reduce((total, item) => total + item.finalPrice * item.quantity, 0);
  }, [items]);

  return (
    <CartContext.Provider
      value={{ items, addItem, updateItem, removeItem, clearCart, getItemCount, getTotalPrice, isSyncing }}
    >
      {children}
    </CartContext.Provider>
  );
};

export const useCart = () => {
  const context = useContext(CartContext);
  if (!context) {
    throw new Error("useCart must be used within CartProvider");
  }
  return context;
};
