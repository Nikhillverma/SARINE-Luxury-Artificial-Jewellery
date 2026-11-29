/**
 * SARINE wishlist state.
 * Guest lists stay local; signed-in lists are merged into and read from MariaDB.
 */

import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useMemo,
  ReactNode
} from "react";
import { Product } from "../types/product";
import { productService } from "../services";
import { customerAccountService } from "../services/customerAccountService";

const STORAGE_KEY = "sarine_wishlist_v1";
const GUEST_STORAGE_KEY = "sarine_guest_wishlist_v1";

interface WishlistContextValue {
  wishlistIds: string[];
  wishlistProducts: Product[];
  count: number;
  loading: boolean;
  isWishlistOpen: boolean;
  isInWishlist: (productId: string) => boolean;
  toggleWishlist: (product: Product) => void;
  removeFromWishlist: (productId: string) => void;
  openWishlist: () => void;
  closeWishlist: () => void;
  clearWishlist: () => void;
  syncWithAccount: () => Promise<void>;
  disconnectAccount: () => void;
}

const WishlistContext = createContext<WishlistContextValue | undefined>(undefined);

function readStoredIds(key = STORAGE_KEY): string[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed)
      ? [...new Set(parsed.filter((id): id is string => typeof id === "string" && id.trim() !== ""))]
      : [];
  } catch (error) {
    console.warn("[WishlistContext] Failed to load wishlist:", error);
    return [];
  }
}

function saveStoredIds(ids: string[], key = STORAGE_KEY): void {
  try {
    localStorage.setItem(key, JSON.stringify(ids));
  } catch (error) {
    console.warn("[WishlistContext] Failed to save wishlist:", error);
  }
}

export const WishlistProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [wishlistIds, setWishlistIds] = useState<string[]>(readStoredIds);
  const [wishlistProducts, setWishlistProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [isWishlistOpen, setIsWishlistOpen] = useState<boolean>(false);
  const [accountActive, setAccountActive] = useState<boolean>(false);

  useEffect(() => {
    let isCancelled = false;
    async function fetchProducts() {
      if (wishlistIds.length === 0) {
        setWishlistProducts([]);
        setLoading(false);
        return;
      }
      setLoading(true);
      try {
        const products = await productService.getProductsByIds(wishlistIds, { includeAll: true });
        if (!isCancelled) setWishlistProducts(products.filter(product => product.status === "active"));
      } catch (error) {
        console.error("[WishlistContext] Error fetching wishlist products:", error);
      } finally {
        if (!isCancelled) setLoading(false);
      }
    }
    fetchProducts();
    return () => { isCancelled = true; };
  }, [wishlistIds]);

  const syncWithAccount = useCallback(async () => {
    const guestIds = readStoredIds();
    saveStoredIds(guestIds, GUEST_STORAGE_KEY);
    const serverIds = await customerAccountService.syncWishlist(guestIds);
    setAccountActive(true);
    setWishlistIds(serverIds);
    saveStoredIds(serverIds);
  }, []);

  const disconnectAccount = useCallback(() => {
    setAccountActive(false);
    const guestIds = readStoredIds(GUEST_STORAGE_KEY);
    setWishlistIds(guestIds);
    saveStoredIds(guestIds);
    try { localStorage.removeItem(GUEST_STORAGE_KEY); } catch { /* storage may be unavailable */ }
  }, []);

  const isInWishlist = useCallback(
    (productId: string) => wishlistIds.includes(productId),
    [wishlistIds]
  );

  const toggleWishlist = useCallback((product: Product) => {
    setWishlistIds(previous => {
      const wasSaved = previous.includes(product.id);
      const next = wasSaved
        ? previous.filter(id => id !== product.id)
        : [product.id, ...previous];
      saveStoredIds(next);
      if (accountActive) {
        const request = wasSaved
          ? customerAccountService.removeWishlistItem(product.id)
          : customerAccountService.addWishlistItem(product.id);
        request.catch(error => console.error("[WishlistContext] Account wishlist update failed:", error));
      }
      return next;
    });
  }, [accountActive]);

  const removeFromWishlist = useCallback((productId: string) => {
    setWishlistIds(previous => {
      const next = previous.filter(id => id !== productId);
      saveStoredIds(next);
      if (accountActive) {
        customerAccountService.removeWishlistItem(productId)
          .catch(error => console.error("[WishlistContext] Account wishlist removal failed:", error));
      }
      return next;
    });
  }, [accountActive]);

  const clearWishlist = useCallback(() => {
    const existingIds = wishlistIds;
    setWishlistIds([]);
    saveStoredIds([]);
    setWishlistProducts([]);
    if (accountActive) {
      Promise.all(existingIds.map(id => customerAccountService.removeWishlistItem(id)))
        .catch(error => console.error("[WishlistContext] Account wishlist clear failed:", error));
    }
  }, [accountActive, wishlistIds]);

  const openWishlist = useCallback(() => setIsWishlistOpen(true), []);
  const closeWishlist = useCallback(() => setIsWishlistOpen(false), []);

  const value = useMemo<WishlistContextValue>(() => ({
    wishlistIds,
    wishlistProducts,
    count: wishlistIds.length,
    loading,
    isWishlistOpen,
    isInWishlist,
    toggleWishlist,
    removeFromWishlist,
    openWishlist,
    closeWishlist,
    clearWishlist,
    syncWithAccount,
    disconnectAccount
  }), [
    wishlistIds, wishlistProducts, loading, isWishlistOpen, isInWishlist,
    toggleWishlist, removeFromWishlist, openWishlist, closeWishlist,
    clearWishlist, syncWithAccount, disconnectAccount
  ]);

  return <WishlistContext.Provider value={value}>{children}</WishlistContext.Provider>;
};

export function useWishlist(): WishlistContextValue {
  const context = useContext(WishlistContext);
  if (!context) throw new Error("useWishlist must be used within a WishlistProvider");
  return context;
}
