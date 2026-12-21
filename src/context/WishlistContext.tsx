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
  useRef,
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
  // Keep the latest intent synchronously so same-tick clicks cannot read stale React state.
  const wishlistIdsRef = useRef<string[]>(wishlistIds);
  const accountWriteQueueRef = useRef<Promise<void>>(Promise.resolve());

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
    wishlistIdsRef.current = serverIds;
    setWishlistIds(serverIds);
  }, []);

  const disconnectAccount = useCallback(() => {
    setAccountActive(false);
    const guestIds = readStoredIds(GUEST_STORAGE_KEY);
    wishlistIdsRef.current = guestIds;
    setWishlistIds(guestIds);
    saveStoredIds(guestIds);
    try { localStorage.removeItem(GUEST_STORAGE_KEY); } catch { /* storage may be unavailable */ }
  }, []);

  const isInWishlist = useCallback(
    (productId: string) => wishlistIds.includes(productId),
    [wishlistIds]
  );

  const toggleWishlist = useCallback((product: Product) => {
    const current = wishlistIdsRef.current;
    const wasSaved = current.includes(product.id);
    const next = wasSaved
      ? current.filter(id => id !== product.id)
      : [product.id, ...current];
    wishlistIdsRef.current = next;
    setWishlistIds(next);
    if (!accountActive) saveStoredIds(next);
    if (accountActive) {
      // Preserve click order so a rapid add/remove pair cannot finish out of order on the API.
      const write = () => wasSaved
        ? customerAccountService.removeWishlistItem(product.id)
        : customerAccountService.addWishlistItem(product.id);
      accountWriteQueueRef.current = accountWriteQueueRef.current
        .then(write, write)
        .then(() => undefined)
        .catch(error => console.error("[WishlistContext] Account wishlist update failed:", error));
    }
  }, [accountActive]);

  const removeFromWishlist = useCallback((productId: string) => {
    const next = wishlistIdsRef.current.filter(id => id !== productId);
    wishlistIdsRef.current = next;
    setWishlistIds(next);
    if (!accountActive) saveStoredIds(next);
    if (accountActive) {
      const write = () => customerAccountService.removeWishlistItem(productId);
      accountWriteQueueRef.current = accountWriteQueueRef.current
        .then(write, write)
        .then(() => undefined)
        .catch(error => console.error("[WishlistContext] Account wishlist removal failed:", error));
    }
  }, [accountActive]);

  const clearWishlist = useCallback(() => {
    const existingIds = wishlistIdsRef.current;
    wishlistIdsRef.current = [];
    setWishlistIds([]);
    if (!accountActive) saveStoredIds([]);
    setWishlistProducts([]);
    if (accountActive && existingIds.length) {
      // Serialize removals rather than flooding the API with one request per saved item.
      const write = async () => {
        for (const id of existingIds) await customerAccountService.removeWishlistItem(id);
      };
      accountWriteQueueRef.current = accountWriteQueueRef.current
        .then(write, write)
        .then(() => undefined)
        .catch(error => console.error("[WishlistContext] Account wishlist clear failed:", error));
    }
  }, [accountActive]);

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
