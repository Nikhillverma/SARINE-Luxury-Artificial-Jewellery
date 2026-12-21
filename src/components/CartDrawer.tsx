/**
 * CartDrawer component for SARINE.
 * Luxury slide-in drawer displaying bag lines, free-shipping progress tracker,
 * coupon codes, Move to Wishlist action, subtotal in INR, and seamless checkout progression.
 */

import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useCart } from '../context/CartContext';
import { useWishlist } from '../context/WishlistContext';
import { formatInr } from '../utils/currency';
import { getProductDetailHref } from '../utils/productLinks';
import { calculateShippingFee } from '../config/store';
import { useCheckoutConfig } from '../hooks/useCheckoutConfig';
import { validateStorefrontCoupon } from '../services/hostinger/hostingerMarketingService';
import { X, ShoppingBag, Trash2, ArrowRight, AlertCircle, Heart, Tag, Check, Sparkles } from 'lucide-react';

const FREE_GIFT_BOX_THRESHOLD = 1500;

export const CartDrawer: React.FC = () => {
  const navigate = useNavigate();
  const {
    items,
    itemCount,
    subtotal,
    storewideDiscountPercent,
    storewideCampaign,
    promotionDiscount,
    isDrawerOpen,
    closeDrawer,
    updateQuantity,
    removeItem,
    availabilityNotice,
    dismissNotice
  } = useCart();

  const { toggleWishlist } = useWishlist();
  const { config: checkoutConfig } = useCheckoutConfig();

  // Coupon state: use the same MariaDB-backed validation as the full Bag page.
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<{ code: string; discount: number; subtotal: number } | null>(() => {
    try {
      const saved = localStorage.getItem('sarine_applied_coupon');
      const parsed = saved ? JSON.parse(saved) : null;
      return parsed && typeof parsed.code === 'string' && Number.isFinite(Number(parsed.subtotal))
        ? { code: parsed.code, discount: Number(parsed.discount) || 0, subtotal: Number(parsed.subtotal) }
        : null;
    } catch {
      return null;
    }
  });
  const [couponError, setCouponError] = useState<string | null>(null);
  const [isApplyingCoupon, setIsApplyingCoupon] = useState(false);
  const couponRequestInFlightRef = React.useRef(false);
  const activeCoupon = !storewideDiscountPercent && appliedCoupon && appliedCoupon.subtotal === subtotal ? appliedCoupon : null;

  useEffect(() => {
    if (storewideDiscountPercent > 0) {
      setAppliedCoupon(null);
      localStorage.removeItem('sarine_applied_coupon');
      setCouponError(null);
    }
  }, [storewideDiscountPercent]);

  const handleApplyCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    if (couponRequestInFlightRef.current) return;
    setCouponError(null);
    if (storewideDiscountPercent > 0) { setCouponError('A storewide sale is already applied automatically. Coupon codes cannot be combined with this offer.'); return; }
    const code = couponInput.trim().toUpperCase();
    if (!code) {
      setCouponError('Enter a coupon code.');
      return;
    }
    // Replace any previous coupon rather than silently retaining its discount
    // when the shopper enters a different or invalid code.
    setAppliedCoupon(null);
    localStorage.removeItem('sarine_applied_coupon');
    couponRequestInFlightRef.current = true;
    setIsApplyingCoupon(true);
    try {
      const result = await validateStorefrontCoupon(code, subtotal);
      const couponObj = { code: result.code, discount: result.discountAmount, subtotal };
      setAppliedCoupon(couponObj);
      localStorage.setItem('sarine_applied_coupon', JSON.stringify(couponObj));
      setCouponInput('');
    } catch (err) {
      setCouponError(err instanceof Error ? err.message : 'This coupon could not be applied.');
    } finally {
      couponRequestInFlightRef.current = false;
      setIsApplyingCoupon(false);
    }
  };

  const handleRemoveCoupon = () => {
    setAppliedCoupon(null);
    localStorage.removeItem('sarine_applied_coupon');
  };

  // Close drawer on Escape key press
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isDrawerOpen) {
        closeDrawer();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isDrawerOpen, closeDrawer]);

  // Lock background scroll when drawer is open
  useEffect(() => {
    if (isDrawerOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [isDrawerOpen]);

  if (!isDrawerOpen) return null;

  const handleSaveToWishlist = (item: any) => {
    toggleWishlist(item.product);
    removeItem(item.productId, item.variantId);
  };

  const currentDiscount = promotionDiscount + (activeCoupon ? activeCoupon.discount : 0);
  const shippingFee = calculateShippingFee(subtotal, checkoutConfig);
  const finalTotal = Math.max(0, subtotal - currentDiscount) + shippingFee;

  // Free gift box progress
  const progressPercent = Math.min(100, Math.round((subtotal / FREE_GIFT_BOX_THRESHOLD) * 100));
  const amountToGift = Math.max(0, FREE_GIFT_BOX_THRESHOLD - subtotal);

  return (
    <div className="fixed inset-0 z-50 flex justify-end font-sans">
      {/* Dimmed backdrop */}
      <div
        onClick={closeDrawer}
        className="fixed inset-0 bg-[var(--heading)] backdrop-blur-xs transition-opacity duration-300"
        aria-hidden="true"
      />

      {/* Slide-over panel */}
      <aside
        className="relative w-full max-w-md bg-white text-[var(--heading)] h-full shadow-2xl flex flex-col z-10 border-l border-[var(--border)] animate-in slide-in-from-right duration-300"
        role="dialog"
        aria-label="Shopping Bag"
      >
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-[var(--border)] flex items-center justify-between bg-white">
          <div className="flex items-baseline gap-2">
            <h2 className="font-serif text-xl sm:text-2xl font-normal tracking-tight text-[var(--heading)]">
              Shopping Bag
            </h2>
            <span className="text-[11px] uppercase tracking-widest text-[var(--body)]">
              ({itemCount} {itemCount === 1 ? 'piece' : 'pieces'})
            </span>
          </div>
          <button
            onClick={closeDrawer}
            className="p-1.5 text-[var(--body)] hover:text-[var(--plum)] transition-colors cursor-pointer"
            aria-label="Close Shopping Bag"
          >
            <X size={20} strokeWidth={1.5} />
          </button>
        </div>

        {/* Free Gift Packaging Progress Bar */}
        {items.length > 0 && (
          <div className="bg-[var(--tint)] border-b border-[var(--border)] px-4 py-2.5">
            <div className="flex items-center justify-between text-[11px] mb-1.5 font-sans">
              <span className="text-[var(--plum)] font-medium flex items-center gap-1">
                <Sparkles size={12} className="text-[#FFFFFF]" />
                {amountToGift > 0 ? (
                  <span>Add {formatInr(amountToGift)} for Complimentary Luxury Velvet Box</span>
                ) : (
                  <span>Unlocked! You unlocked Complimentary Luxury Velvet Box</span>
                )}
              </span>
              <span className="text-[var(--body)]">{progressPercent}%</span>
            </div>
            <div className="w-full bg-[var(--border)] h-1.5 rounded-full overflow-hidden">
              <div
                className="bg-[var(--plum)] h-full transition-all duration-500 ease-out"
                style={{ width: `${progressPercent}%` }}
              ></div>
            </div>
          </div>
        )}

        {/* Availability Notification Banner */}
        {availabilityNotice && (
          <div className="bg-[var(--tint)] border-b border-[var(--border)] p-3 text-xs text-[var(--body)] flex items-start justify-between gap-2">
            <div className="flex items-start gap-2">
              <AlertCircle size={15} className="text-[var(--plum)] shrink-0 mt-0.5" />
              <span>{availabilityNotice}</span>
            </div>
            <button
              type="button"
              aria-label="Dismiss availability notice"
              onClick={dismissNotice}
              className="text-[var(--body)] hover:text-[var(--heading)] text-xs font-medium cursor-pointer"
            >
              ✕
            </button>
          </div>
        )}

        {/* Bag Items List or Empty State */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 divide-y divide-[var(--border)]">
          {items.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center p-6">
              <ShoppingBag size={40} strokeWidth={1.2} className="text-[var(--gold)] mb-3" />
              <h3 className="font-serif text-xl text-[var(--heading)] font-normal">Your bag is empty</h3>
              <p className="text-xs text-[var(--body)] mt-2 max-w-xs leading-relaxed">
                Explore our curated handcrafted collections to discover chokers, jhumkas, rings, and bangles.
              </p>
              <button
                onClick={() => {
                  closeDrawer();
                  navigate('/shop');
                }}
                className="mt-6 px-7 py-3 bg-[var(--plum)] text-white text-xs uppercase tracking-[0.2em] font-medium hover:bg-[var(--gold)] rounded-xs transition-colors shadow-xs cursor-pointer"
              >
                Explore Pieces
              </button>
            </div>
          ) : (
            items.map((item) => {
              const maxStock = item.variant?.stock ?? item.product.stock;
              const isAtMax = item.quantity >= maxStock;

              return (
                <div key={`${item.productId}-${item.variantId || 'default'}`} className="py-4 first:pt-0 last:pb-0 flex gap-4">
                  {/* Image */}
                  <Link
                    to={getProductDetailHref(item.product.slug, item.product.productCollection, true)}
                    onClick={closeDrawer}
                    className="w-20 h-24 bg-[var(--tint)] border border-[var(--border)] shrink-0 overflow-hidden rounded-xs"
                  >
                    <img
                      src={item.product.images[0]}
                      alt={item.product.name}
                      className="w-full h-full object-cover object-center"
                    />
                  </Link>

                  {/* Details */}
                  <div className="flex-1 flex flex-col justify-between">
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <Link
                          to={getProductDetailHref(item.product.slug, item.product.productCollection, true)}
                          onClick={closeDrawer}
                          className="font-serif text-base text-[var(--heading)] hover:text-[var(--plum)] font-normal line-clamp-1 transition-colors"
                        >
                          {item.product.name}
                        </Link>
                        <button
                          onClick={() => removeItem(item.productId, item.variantId)}
                          className="text-[var(--body)] hover:text-[#DC2626] transition-colors p-1 cursor-pointer"
                          title="Remove item"
                          aria-label={`Remove ${item.product.name}`}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>

                      <p className="text-xs text-[var(--body)] mt-0.5">
                        {storewideDiscountPercent > 0 ? <><span className="text-[#A43E55] font-semibold">{formatInr(item.discountedUnitPrice)}</span><span className="ml-1 text-[var(--body)] line-through">{formatInr(item.unitPrice)}</span></> : formatInr(item.unitPrice)} each
                      </p>
                      {item.variant && <p className="text-[11px] text-[var(--plum)] mt-1">{item.variant.label} · SKU: {item.variant.sku}</p>}
                    </div>

                    {/* Actions Row: Quantity Stepper & Save to Wishlist */}
                    <div className="flex items-end justify-between mt-3">
                      <div className="flex items-center gap-3">
                        <div className="flex items-center border border-[var(--border)] bg-white rounded-xs">
                          <button
                            onClick={() => updateQuantity(item.productId, item.quantity - 1, item.variantId)}
                            disabled={item.quantity <= 1}
                            className="w-7 h-7 flex items-center justify-center text-xs text-[var(--heading)] hover:bg-[var(--tint)] disabled:opacity-30 transition-colors cursor-pointer"
                            aria-label={`Decrease quantity of ${item.product.name}`}
                          >
                            -
                          </button>
                          <span className="w-8 text-center text-xs font-medium text-[var(--heading)]">
                            {item.quantity}
                          </span>
                          <button
                            onClick={() => updateQuantity(item.productId, item.quantity + 1, item.variantId)}
                            disabled={isAtMax}
                            className="w-7 h-7 flex items-center justify-center text-xs text-[var(--heading)] hover:bg-[var(--tint)] disabled:opacity-30 transition-colors cursor-pointer"
                            aria-label={`Increase quantity of ${item.product.name}`}
                          >
                            +
                          </button>
                        </div>

                        {/* Save for later / Move to Wishlist */}
                        <button
                          onClick={() => handleSaveToWishlist(item)}
                          className="text-[11px] text-[var(--body)] hover:text-[var(--plum)] inline-flex items-center gap-1 cursor-pointer"
                          title="Save to Wishlist"
                        >
                          <Heart size={12} />
                          <span>Save</span>
                        </button>
                      </div>

                      <div className="text-right">
                        <span className="text-sm font-medium text-[var(--heading)]">
                          {formatInr(storewideDiscountPercent > 0 ? item.discountedLineTotal : item.lineTotal)}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer Summary */}
        {items.length > 0 && (
          <div className="p-4 sm:p-5 border-t border-[var(--border)] bg-[var(--tint)] space-y-3">
            {/* Coupon Code Section */}
            <div>
              {activeCoupon && (
                <div className="flex items-center justify-between bg-white px-3 py-2 border border-[var(--gold)] rounded-xs text-xs mb-2">
                  <span className="text-emerald-700 font-medium flex items-center gap-1.5">
                    <Tag size={13} />
                    <span>Coupon {activeCoupon.code} applied (-{formatInr(activeCoupon.discount)})</span>
                  </span>
                  <button
                    type="button"
                    onClick={handleRemoveCoupon}
                    className="text-[var(--body)] hover:text-[#DC2626] text-xs font-semibold cursor-pointer"
                  >
                    Remove
                  </button>
                </div>
              )}
              <form onSubmit={handleApplyCoupon} className="flex gap-2">
                <input
                  type="text"
                  value={couponInput}
                  onChange={(e) => setCouponInput(e.target.value)}
                  placeholder={storewideDiscountPercent > 0 ? "Coupon unavailable during storewide sale" : activeCoupon ? "Enter a different coupon code" : "Enter coupon code"}
                  aria-label="Coupon code"
                  disabled={storewideDiscountPercent > 0}
                  className="flex-1 min-w-0 px-3 py-1.5 bg-white border border-[var(--border)] rounded-xs text-xs uppercase focus:outline-none focus:border-[var(--plum)]"
                />
                <button
                  type="submit"
                  disabled={isApplyingCoupon || storewideDiscountPercent > 0}
                  className="px-3 py-1.5 bg-white border border-[var(--plum)] text-[var(--plum)] hover:bg-[var(--plum)] hover:text-white text-xs font-medium rounded-xs transition-colors cursor-pointer disabled:opacity-60"
                >
                  {isApplyingCoupon ? "Checking..." : activeCoupon ? "Replace" : "Apply"}
                </button>
              </form>
              {couponError && <p className="text-[11px] text-[#DC2626] mt-1">{couponError}</p>}
            </div>

            {/* Calculations Breakdown */}
            <div className="space-y-1.5 pt-1 text-xs text-[var(--body)]">
              <div className="flex items-baseline justify-between">
                <span>Subtotal</span>
                <span className="font-medium text-[var(--heading)]">{formatInr(subtotal)}</span>
              </div>
              {promotionDiscount > 0 && (
                <div className="flex items-baseline justify-between text-emerald-700">
                  <span>{storewideCampaign?.offerLabel || (storewideDiscountPercent + "% Storewide Sale")}</span>
                  <span>-{formatInr(promotionDiscount)}</span>
                </div>
              )}
              {activeCoupon && (
                <div className="flex items-baseline justify-between text-emerald-700">
                  <span>Coupon Discount</span>
                  <span>-{formatInr(activeCoupon.discount)}</span>
                </div>
              )}
              <div className="flex items-baseline justify-between">
                <span>Pan-India Delivery</span>
                <span className={shippingFee === 0 ? 'text-emerald-700 font-medium' : 'text-[var(--heading)] font-medium'}>{shippingFee === 0 ? 'Complimentary' : formatInr(shippingFee)}</span>
              </div>
              <div className="flex items-baseline justify-between pt-2 border-t border-[var(--border)] text-sm font-medium text-[var(--heading)]">
                <span>Total Payable</span>
                <span className="text-base font-serif">{formatInr(finalTotal)}</span>
              </div>
            </div>

            <div className="pt-2 flex flex-col gap-2">
              <button
                onClick={() => {
                  closeDrawer();
                  navigate('/checkout');
                }}
                className="w-full py-3 bg-[var(--plum)] text-white text-xs uppercase tracking-[0.2em] font-medium hover:bg-[var(--gold)] transition-colors flex items-center justify-center gap-2 rounded-xs shadow-xs cursor-pointer"
              >
                <span>Proceed to Checkout</span>
                <ArrowRight size={13} />
              </button>

              <button
                onClick={() => {
                  closeDrawer();
                  navigate('/bag');
                }}
                className="w-full py-1 text-center text-xs uppercase tracking-[0.18em] text-[var(--body)] hover:text-[var(--plum)] transition-colors underline underline-offset-4 cursor-pointer"
              >
                View Full Bag & Gifting
              </button>
            </div>
          </div>
        )}
      </aside>
    </div>
  );
};
