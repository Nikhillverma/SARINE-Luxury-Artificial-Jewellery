/**
 * ProductCard component for SARINE.
 * Luxury art-directed jewellery card following zero-pill discipline,
 * edge-to-edge square product imagery, quick add, interactive wishlist toggle,
 * and elegant typography.
 */

import React from 'react';
import { Link } from 'react-router-dom';
import { Product, isInStock, JEWELLERY_TYPE_LABELS, getDiscountPercent } from '../types/product';
import { formatInr } from '../utils/currency';
import { useWishlist } from '../context/WishlistContext';
import { Gem, Heart, Star, Plus, Check } from 'lucide-react';
import { hostingerStorefrontService } from '../services/hostinger/hostingerStorefrontService';
import { useCart } from '../context/CartContext';
import { getProductDetailHref } from '../utils/productLinks';

interface ProductCardProps {
  product: Product;
  homepageWishlist?: boolean;
}

export const ProductCard: React.FC<ProductCardProps> = ({ product, homepageWishlist = false }) => {
  const hasVariants = Boolean(product.variants?.length);
  const availableVariants = (product.variants || []).filter(variant => variant.status === 'active' && variant.stock > 0);
  const inStock = hasVariants ? availableVariants.length > 0 : isInStock(product);
  const canQuickAdd = product.status === 'active' && (hasVariants ? availableVariants.length > 0 : product.stock > 0);
  const { isInWishlist, toggleWishlist } = useWishlist();
  const { storewideDiscountPercent, addItem } = useCart();
  const [variantPickerOpen, setVariantPickerOpen] = React.useState(false);
  const [quickAddSuccess, setQuickAddSuccess] = React.useState(false);
  const [quickAddPopped, setQuickAddPopped] = React.useState(false);
  const quickAddSuccessTimer = React.useRef<number | null>(null);
  const quickAddInFlightRef = React.useRef(false);
  const quickAddPopTimer = React.useRef<number | null>(null);

  React.useEffect(() => () => {
    if (quickAddSuccessTimer.current) window.clearTimeout(quickAddSuccessTimer.current);
    if (quickAddPopTimer.current) window.clearTimeout(quickAddPopTimer.current);
  }, []);

  const showQuickAddSuccess = () => {
    if (quickAddSuccessTimer.current) window.clearTimeout(quickAddSuccessTimer.current);
    if (quickAddPopTimer.current) window.clearTimeout(quickAddPopTimer.current);
    setQuickAddSuccess(true);
    setQuickAddPopped(true);
    quickAddPopTimer.current = window.setTimeout(() => setQuickAddPopped(false), 160);
    quickAddSuccessTimer.current = window.setTimeout(() => {
      setQuickAddSuccess(false);
      quickAddInFlightRef.current = false;
      quickAddSuccessTimer.current = null;
    }, 750);
  };
  const variantPickerId = React.useId();
  const wishlisted = isInWishlist(product.id);
  const discountPercent = getDiscountPercent(product);
  const campaignDiscount = Math.max(0, Math.min(75, storewideDiscountPercent));
  const campaignPrice = Math.max(0, product.price - Math.floor(product.price * campaignDiscount / 100));

  const usableImages = (product.images || []).filter((image): image is string =>
    typeof image === 'string' && image.trim().length > 0 && !/(product-image-unavailable|placeholder|no[-_]?image)/i.test(image)
  );
  const primaryImage = usableImages[0] || '';
  const secondaryImage = usableImages[1];
  const [primaryImageFailed, setPrimaryImageFailed] = React.useState(false);

  const [reviewSummary, setReviewSummary] = React.useState<{ count: number; average: number } | null>(null);

  React.useEffect(() => {
    let isCurrent = true;
    setReviewSummary(null);
    hostingerStorefrontService.getPublicProductReviewSummary(product.id)
      .then(summary => { if (isCurrent) setReviewSummary(summary); })
      .catch(() => { if (isCurrent) setReviewSummary(null); });
    return () => { isCurrent = false; };
  }, [product.id]);


  const handleWishlistClick = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    toggleWishlist(product);
  };

  const handleQuickAddClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (!canQuickAdd || quickAddInFlightRef.current) return;

    if (availableVariants.length > 1) {
      setVariantPickerOpen(open => !open);
      return;
    }

    quickAddInFlightRef.current = true;
    addItem(product, 1, availableVariants[0], false);
    showQuickAddSuccess();
  };

  const handleVariantSelect = (variant: NonNullable<Product['variants']>[number]) => {
    if (quickAddInFlightRef.current) return;
    quickAddInFlightRef.current = true;
    addItem(product, 1, variant, false);
    setVariantPickerOpen(false);
    showQuickAddSuccess();
  };

  return (
    <article className="sarine-product-card group flex flex-col w-full bg-[var(--white)] p-0 border border-[var(--border)] rounded-md overflow-hidden transition-all duration-300 hover:border-[var(--border)] hover:shadow-xs relative" style={{ "--tw-shadow-color": "var(--border)" } as React.CSSProperties}>
      {/* Edge-to-edge square product image */}
      <div className="relative @container block w-full overflow-hidden bg-[var(--white)] aspect-square border-0 rounded-none transition-colors">
        <Link to={getProductDetailHref(product.slug, product.productCollection)} className="block w-full h-full">
          {primaryImage && !primaryImageFailed ? (
            <img
              src={primaryImage}
              onError={() => setPrimaryImageFailed(true)}
              alt={product.name}
              loading="lazy"
              decoding="async"
              fetchPriority="low"
              referrerPolicy="no-referrer"
              className={`absolute inset-0 h-full w-full object-cover object-center transition-all duration-500 ease-out ${
                secondaryImage ? 'group-hover:opacity-0' : 'group-hover:scale-105'
              }`}
            />
          ) : (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-gradient-to-br from-[#F7F0FA] via-white to-[#EEE5F2] !text-[color:var(--plum)]" role="img" aria-label={`Image unavailable for ${product.name}`}>
              <Gem size={30} strokeWidth={1.25} aria-hidden="true" />
              <span className="px-3 text-center text-[10px] uppercase tracking-[0.18em]">SARINE</span>
            </div>
          )}

          {/* Secondary editorial image reveal on hover if available */}
          {secondaryImage && !primaryImageFailed && (
            <img
              src={secondaryImage}
              onError={(event) => { event.currentTarget.style.display = "none"; }}
              alt={`${product.name} detail`}
              loading="lazy"
              decoding="async"
              fetchPriority="low"
              referrerPolicy="no-referrer"
              className="absolute inset-0 h-full w-full object-cover object-center opacity-0 group-hover:opacity-100 group-hover:scale-105 transition-all duration-500 ease-out"
            />
          )}
        </Link>

        {reviewSummary && reviewSummary.count > 0 && (
          <div
            className="absolute bottom-2 right-2 z-20 inline-flex items-center gap-1 bg-transparent p-0 text-[11px] font-sans font-medium leading-none"
            role="img"
            aria-label={`Rated ${reviewSummary.average.toFixed(1)} out of 5 from ${reviewSummary.count} ratings`}
          >
            <Star size={11} fill="currentColor" strokeWidth={1.5} className="text-[#D4A017] [filter:drop-shadow(0_1px_2px_rgba(255,255,255,0.9))]" aria-hidden="true" />
            <span className="text-black [text-shadow:0_1px_3px_rgba(255,255,255,0.9)]">{reviewSummary.average.toFixed(1)} ({reviewSummary.count})</span>
          </div>
        )}

        {/* Wishlist Heart Button (Top Right) */}
        <button
          onClick={handleWishlistClick}
          aria-label={wishlisted ? `Remove ${product.name} from wishlist` : `Add ${product.name} to wishlist`}
          className={homepageWishlist
            ? "absolute top-0 right-0 z-20 inline-flex h-11 w-11 items-start justify-end border-0 bg-transparent p-2.5 !text-[color:var(--plum)] transition-colors cursor-pointer touch-manipulation"
            : "absolute top-1.5 right-1.5 z-20 inline-flex min-h-11 min-w-11 items-center justify-center !text-[color:var(--plum)] transition-all cursor-pointer touch-manipulation"}
        >
          {!homepageWishlist && <span aria-hidden="true" className="absolute left-1/2 top-1/2 h-8 w-8 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[var(--white)] border border-[var(--border)] shadow-2xs backdrop-blur-xs" />}
          <Heart
            size={16}
            style={{ width: "clamp(12px, 7cqw, 18px)", height: "clamp(12px, 7cqw, 18px)" }}
            className={`relative z-10 transition-colors ${
              wishlisted ? 'fill-[var(--rose)] !text-[color:var(--rose)]' : '!text-[color:var(--plum)]'
            }`}
          />
        </button>

        {/* Understated Status Tag */}
        {!inStock && (
          <div className="absolute top-2.5 left-2.5 z-10">
            <span className="text-[10px] uppercase tracking-[0.2em] px-2 py-0.5 bg-[var(--white)] !text-[color:var(--body)] border border-[var(--border)] font-sans font-medium rounded-xs">
              Awaiting Atelier
            </span>
          </div>
        )}

        {(campaignDiscount > 0 || discountPercent) && inStock && (
          <div className="absolute top-2.5 left-2.5 z-10 flex flex-col items-start gap-1">
            {campaignDiscount > 0 && <span className="text-[10px] uppercase tracking-wider px-2 py-0.5 bg-[var(--sale-badge-background)] !text-[color:var(--sale-badge-text)] font-sans font-semibold rounded-xs">{campaignDiscount}% SALE OFF</span>}
            {discountPercent && <span className="text-[10px] uppercase tracking-wider px-2 py-0.5 bg-[var(--sale-badge-background)] !text-[color:var(--sale-badge-text)] font-sans font-medium rounded-xs">{discountPercent}% OFF</span>}
          </div>
        )}

        {/* Quick View / Detail Link Indicator */}
        <Link
          to={getProductDetailHref(product.slug, product.productCollection)}
          className="absolute inset-x-0 bottom-0 p-3 opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex justify-center"
        >
          <span className="text-[10px] uppercase tracking-[0.2em] !text-white bg-[var(--plum)] group-hover:bg-[var(--gold)] border border-[var(--border)] shadow-xs px-3 py-1 font-sans font-medium rounded-xs">
            View Piece
          </span>
        </Link>
      </div>

      {/* Editorial Content */}
      <div className="relative flex flex-col flex-grow px-2.5 pt-2.5 pb-2.5">
        <div className="flex min-w-0 flex-col">
        {/* Category / Type Label */}
        <div className="flex min-w-0 items-center justify-between gap-1.5 mb-1">
          <span className="sarine-product-card__type min-w-0 truncate text-[10px] uppercase tracking-[0.13em] !text-[color:var(--gold-text)] font-sans font-medium">
            {JEWELLERY_TYPE_LABELS[product.jewelleryType] || product.jewelleryType}
          </span>
          {product.collectionSlugs.length > 0 && (
            <span className="max-w-[48%] truncate text-[9px] tracking-wider bg-[var(--pill)] !text-[color:var(--plum)] px-1.5 py-1 rounded-xs font-sans">
              {product.collectionSlugs[0]}
            </span>
          )}
        </div>

        {/* Product Title */}
        <h3 className="sarine-product-card__title min-h-[2.5em] font-serif text-[13px] sm:text-base !text-[color:var(--heading)] font-normal leading-snug line-clamp-2 group-hover:!text-[color:var(--plum)] transition-colors">
          <Link to={getProductDetailHref(product.slug, product.productCollection)}>
            {product.name}
          </Link>
        </h3>

        {/* Price Row */}
        <div className="sarine-product-card__price mt-1.5 flex items-center justify-between gap-2">
          <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5">
          {campaignDiscount > 0 ? (
            <>
              <span className="!text-[color:var(--plum)] font-semibold text-sm font-sans tracking-tight">{formatInr(campaignPrice)}</span>
              <span className="!text-[color:var(--muted)] line-through text-xs font-sans">{formatInr(product.price)}</span>
            </>
          ) : (
            <>
              <span className="!text-[color:var(--plum)] font-medium text-sm font-sans tracking-tight">{formatInr(product.price)}</span>
              {product.compareAtPrice && <span className="!text-[color:var(--muted)] line-through text-xs font-sans">{formatInr(product.compareAtPrice)}</span>}
            </>
          )}
          </div>
          <div className="relative flex shrink-0 items-center justify-center">
            {variantPickerOpen && availableVariants.length > 1 && (
              <div id={variantPickerId}
                className="absolute bottom-9 right-0 z-30 w-36 max-w-[calc(100vw-2rem)] overflow-hidden rounded-sm border border-[var(--border)] bg-[var(--white)] shadow-xl">
                <p className="border-b border-[var(--border)] px-3 py-2 text-[10px] font-semibold uppercase tracking-[0.12em] !text-[color:var(--body)]">
                  Choose option
                </p>
                <div className="max-h-36 overflow-y-auto p-1">
                  {availableVariants.map(variant => (
                    <button
                      key={variant.id}
                      type="button"
                      onClick={(event) => {
                        event.preventDefault();
                        event.stopPropagation();
                        handleVariantSelect(variant);
                      }}
                      className="block w-full rounded-xs px-2.5 py-2 text-left text-[11px] !text-[color:var(--heading)] transition-colors hover:bg-[var(--tint)] touch-manipulation"
                    >
                      {variant.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <button
              type="button"
              onClick={handleQuickAddClick}
              disabled={!canQuickAdd}
              aria-label={availableVariants.length > 1 ? `Choose an option for ${product.name}` : `Add ${product.name} to bag`}
              aria-expanded={availableVariants.length > 1 ? variantPickerOpen : undefined}
              aria-controls={availableVariants.length > 1 ? variantPickerId : undefined}
              className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border shadow-sm transition-all duration-200 hover:shadow-md active:scale-95 disabled:cursor-not-allowed disabled:opacity-45 touch-manipulation ${
                quickAddSuccess
                  ? 'border-emerald-500 bg-emerald-50 !text-[color:#15803D]'
                  : 'border-[var(--border)] bg-[var(--white)] !text-[color:var(--plum)] hover:border-[var(--gold)]'
              } ${quickAddPopped ? 'scale-110' : 'scale-100'}`}
            >
              {quickAddSuccess
                ? <Check size={14} strokeWidth={2.4} aria-hidden="true" />
                : <Plus size={14} strokeWidth={2} aria-hidden="true" />}
            </button>
          </div>
        </div>

        </div>


      </div>
    </article>
  );
};
