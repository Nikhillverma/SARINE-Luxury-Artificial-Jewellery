import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Home, Grid2X2, ShoppingBag, Heart, UserRound } from 'lucide-react';
import { useCart } from '../context/CartContext';
import { useWishlist } from '../context/WishlistContext';

const itemBase = 'sarine-mobile-bottom-nav__item';

export const MobileBottomNav: React.FC = () => {
  const location = useLocation();
  const { itemCount } = useCart();
  const { openWishlist, isWishlistOpen } = useWishlist();
  const path = location.pathname;

  const homeActive = path === '/';
  const shopActive = path === '/shop' || path === '/men' || path.startsWith('/men/category/') || path.startsWith('/product/');
  const cartActive = ['/bag', '/cart', '/checkout'].includes(path) || path.startsWith('/order/');
  const accountActive = path === '/account' || path === '/track-order';

  return (
    <nav className="sarine-mobile-bottom-nav" aria-label="Mobile primary navigation">
      <Link to="/" className={`${itemBase}${homeActive ? ' is-active' : ''}`} aria-current={homeActive ? 'page' : undefined}>
        <Home aria-hidden="true" />
        <span>Home</span>
      </Link>
      <Link to="/shop" className={`${itemBase}${shopActive ? ' is-active' : ''}`} aria-current={shopActive ? 'page' : undefined}>
        <Grid2X2 aria-hidden="true" />
        <span>Shop</span>
      </Link>
      <Link to="/bag" className={`${itemBase}${cartActive ? ' is-active' : ''}`} aria-current={cartActive ? 'page' : undefined} aria-label={`Cart, ${itemCount} items`}>
        <span className="sarine-mobile-bottom-nav__icon-wrap">
          <ShoppingBag aria-hidden="true" />
          {itemCount > 0 && <span className="sarine-mobile-bottom-nav__badge">{itemCount > 99 ? '99+' : itemCount}</span>}
        </span>
        <span>Cart</span>
      </Link>
      <button type="button" className={`${itemBase}${isWishlistOpen ? ' is-active' : ''}`} onClick={openWishlist} aria-label="Open wishlist" aria-pressed={isWishlistOpen}>
        <Heart aria-hidden="true" />
        <span>Wishlist</span>
      </button>
      <Link to="/account" className={`${itemBase}${accountActive ? ' is-active' : ''}`} aria-current={accountActive ? 'page' : undefined}>
        <UserRound aria-hidden="true" />
        <span>Account</span>
      </Link>
    </nav>
  );
};
