import React, { useEffect, useState, useRef, useCallback } from 'react';
import {
  ShoppingCart, Heart, Search, Mic, MicOff, X, Plus, Minus, Star,
  ChevronRight, Shield, Package, Truck, Zap, Bot, GitCompare,
  ArrowUpDown, Filter, RefreshCw, AlertTriangle, CheckCircle,
  ChevronLeft, Send, Trash2, SlidersHorizontal, ExternalLink,
} from 'lucide-react';
import { useShoppingStore, toINR, simulatePlatformPrices, calcTrustScore } from '../store/useShoppingStore.js';
import toast from 'react-hot-toast';

// ── Formatting helpers ─────────────────────────────────────────────────────────
const fmt = (n) => '₹' + (n || 0).toLocaleString('en-IN');

// ── Platform deep-link / search URLs ──────────────────────────────────────────
// Opens the platform's search page for the product (web URLs — apps intercept on mobile)
function getPlatformUrl(platformName, productTitle) {
  const q = encodeURIComponent(productTitle);
  const urls = {
    'Amazon':           `https://www.amazon.in/s?k=${q}`,
    'Flipkart':         `https://www.flipkart.com/search?q=${q}`,
    'Zepto':            `https://www.zeptonow.com/search?query=${q}`,
    'Blinkit':          `https://blinkit.com/s/?q=${q}`,
    'BigBasket':        `https://www.bigbasket.com/ps/?q=${q}&nc=as`,
    'Swiggy Instamart': `https://www.swiggy.com/instamart/search?query=${q}`,
  };
  return urls[platformName] || `https://www.google.com/search?q=${q}+buy+online`;
}

// Rank delivery speed (lower = faster) — used for "Fastest Delivery" recommendation
function deliveryRank(delivery = '') {
  if (delivery.includes('min')) {
    const mins = parseInt(delivery) || 15;
    return mins;                         // e.g. "10 min" → 10
  }
  if (delivery === 'Scheduled') return 3000;  // ~2 days in minutes equivalent
  const days = parseFloat(delivery) || 3;     // "2-5 days" → 2
  return days * 24 * 60;
}

// ── TrustBadge ─────────────────────────────────────────────────────────────────
function TrustBadge({ score, size = 'sm' }) {
  const color = score >= 80 ? '#10B981' : score >= 65 ? '#F59E0B' : '#EF4444';
  const label = score >= 80 ? 'Trusted' : score >= 65 ? 'Verified' : 'Check';
  const pad   = size === 'sm' ? 'px-1.5 py-0.5 text-xs' : 'px-2 py-1 text-sm';
  return (
    <span className={`inline-flex items-center gap-1 rounded-full font-medium ${pad}`}
      style={{ backgroundColor: color + '20', color }}>
      <Shield size={size === 'sm' ? 9 : 11} />
      {score}% {label}
    </span>
  );
}

// ── PlatformPriceRow ───────────────────────────────────────────────────────────
// productTitle is passed so we can build the redirect search URL
function PlatformPriceRow({ p, cheapest, fastest, productTitle }) {
  const url = getPlatformUrl(p.name, productTitle || '');

  return (
    <div
      className={`flex items-center gap-2 py-2 px-3 rounded-lg text-sm transition-colors ${
        cheapest
          ? 'bg-green-500/10 border border-green-500/30 hover:bg-green-500/15'
          : 'bg-gray-800/50 hover:bg-gray-800'
      } ${p.inStock ? 'cursor-pointer' : 'opacity-60'}`}
      onClick={() => p.inStock && window.open(url, '_blank', 'noopener,noreferrer')}
    >
      {/* Platform name + badges */}
      <div className="flex items-center gap-1.5 flex-1 min-w-0">
        <span className="text-base leading-none shrink-0">{p.emoji}</span>
        <div className="min-w-0">
          <div className="flex items-center gap-1 flex-wrap">
            <span className={`font-medium truncate ${cheapest ? 'text-green-400' : 'text-gray-200'}`}>
              {p.name}
            </span>
            {cheapest && (
              <span className="text-[10px] bg-green-500 text-white px-1.5 py-0.5 rounded-full shrink-0">
                💰 Cheapest
              </span>
            )}
            {fastest && !cheapest && (
              <span className="text-[10px] bg-purple-500 text-white px-1.5 py-0.5 rounded-full shrink-0">
                ⚡ Fastest
              </span>
            )}
          </div>
          <div className="text-[11px] text-gray-500 mt-0.5">
            {p.inStock
              ? <>
                  {p.freeDelivery ? '🚚 Free delivery' : `+ ${fmt(p.deliveryFee)}`}
                  {' · '}{p.delivery}
                </>
              : <span className="text-red-400">Out of stock on this platform</span>
            }
          </div>
        </div>
      </div>

      {/* Price + Shop Now */}
      <div className="flex items-center gap-2 shrink-0">
        {p.inStock ? (
          <>
            <div className="text-right">
              <div className={`font-bold text-sm ${cheapest ? 'text-green-400' : 'text-white'}`}>
                ~{fmt(p.price)}
              </div>
              <div className="text-[9px] text-gray-600 leading-none">est. price</div>
            </div>
            <div
              className={`flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1.5 rounded-lg transition-colors ${
                cheapest
                  ? 'bg-green-500 hover:bg-green-400 text-white'
                  : 'bg-gray-700 hover:bg-gray-600 text-gray-200'
              }`}
              onClick={e => { e.stopPropagation(); window.open(url, '_blank', 'noopener,noreferrer'); }}
            >
              Shop
              <ExternalLink size={9} />
            </div>
          </>
        ) : (
          <span className="text-xs text-gray-600 italic">Unavailable</span>
        )}
      </div>
    </div>
  );
}

// ── ProductCard ────────────────────────────────────────────────────────────────
function ProductCard({ product }) {
  const { addToCart, toggleWishlist, isWishlisted, selectProduct, addToComparison, comparison } = useShoppingStore();
  const inrPrice    = toINR(product.price);
  const platforms   = simulatePlatformPrices(inrPrice, product.title);
  const cheapest    = platforms[0];
  const trust       = calcTrustScore(product.reviews || []);
  const discount    = Math.round(product.discountPercentage);
  const isQuick     = ['groceries', 'beauty', 'fragrances', 'skin-care'].includes(product.category);
  const inCompare   = comparison.some(c => c.id === product.id);
  const wishlisted  = isWishlisted(product.id);

  const handleCart = (e) => {
    e.stopPropagation();
    addToCart(product);
    toast.success(`${product.title.slice(0, 25)}... added to cart!`, { duration: 2000 });
  };
  const handleWish = (e) => {
    e.stopPropagation();
    toggleWishlist(product);
  };
  const handleCompare = (e) => {
    e.stopPropagation();
    if (inCompare) return;
    if (comparison.length >= 4) { toast.error('Max 4 products to compare'); return; }
    addToComparison(product);
    toast.success('Added to comparison');
  };

  return (
    <div
      onClick={() => selectProduct(product)}
      className="group relative bg-gray-900 border border-gray-800 rounded-2xl overflow-hidden cursor-pointer hover:border-orange-500/40 hover:-translate-y-0.5 transition-all duration-200"
      style={{ boxShadow: undefined }}
    >
      {/* Discount badge */}
      {discount > 0 && (
        <div className="absolute top-2 left-2 z-10 bg-orange-500 text-white text-xs font-bold px-2 py-0.5 rounded-full">
          {discount}% OFF
        </div>
      )}

      {/* Quick delivery badge */}
      {isQuick && (
        <div className="absolute top-2 right-10 z-10 bg-purple-500/90 text-white text-xs font-medium px-2 py-0.5 rounded-full flex items-center gap-1">
          <Zap size={9} />10 min
        </div>
      )}

      {/* Wishlist button */}
      <button
        onClick={handleWish}
        className="absolute top-2 right-2 z-10 w-7 h-7 rounded-full bg-gray-800/80 flex items-center justify-center hover:scale-110 transition-transform"
      >
        <Heart size={13} fill={wishlisted ? '#ef4444' : 'none'} className={wishlisted ? 'text-red-400' : 'text-gray-400'} />
      </button>

      {/* Product image */}
      <div className="h-44 bg-gray-800 overflow-hidden">
        <img
          src={product.thumbnail}
          alt={product.title}
          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
          onError={e => { e.target.style.display = 'none'; }}
        />
      </div>

      <div className="p-3 space-y-2">
        {/* Brand + category */}
        <div className="flex items-center gap-1 text-xs text-gray-500">
          <span>{product.brand}</span>
          <span>·</span>
          <span className="capitalize">{product.category}</span>
        </div>

        {/* Title */}
        <h3 className="text-sm text-white font-medium line-clamp-2 leading-snug">{product.title}</h3>

        {/* Price row */}
        <div className="flex items-baseline gap-2">
          <span className="text-lg font-bold text-white">{fmt(inrPrice)}</span>
          {discount > 0 && (
            <span className="text-xs text-gray-500 line-through">{fmt(Math.round(inrPrice / (1 - discount / 100)))}</span>
          )}
        </div>

        {/* Cheapest platform — click to go directly */}
        <a
          href={getPlatformUrl(cheapest.name, product.title)}
          target="_blank"
          rel="noopener noreferrer"
          onClick={e => e.stopPropagation()}
          className="flex items-center gap-1 text-xs text-green-400 hover:text-green-300 hover:underline transition-colors group/link"
          title="Estimated price — click to see real price on platform"
        >
          <CheckCircle size={10} />
          ~Est. cheapest: {cheapest.emoji} {cheapest.name} — ~{fmt(cheapest.price)}
          <ExternalLink size={8} className="opacity-0 group-hover/link:opacity-100 transition-opacity" />
        </a>

        {/* Trust + rating */}
        <div className="flex items-center justify-between">
          <TrustBadge score={trust.score} />
          <span className="text-xs text-yellow-400 flex items-center gap-1">
            <Star size={10} fill="currentColor" />{product.rating?.toFixed(1)}
          </span>
        </div>

        {/* Stock warning — honest, only shown when low */}
        {product.stock > 0 && product.stock < 10 && (
          <div className="flex items-center gap-1 text-xs text-amber-400">
            <AlertTriangle size={10} />Only {product.stock} left in stock
          </div>
        )}
        {product.stock === 0 && (
          <div className="text-xs text-red-400 font-medium">Currently out of stock</div>
        )}

        {/* Action buttons */}
        <div className="flex gap-2 pt-1">
          <button
            onClick={handleCart}
            disabled={product.stock === 0}
            className="flex-1 flex items-center justify-center gap-1 py-2 rounded-xl bg-orange-500 hover:bg-orange-400 disabled:bg-gray-700 disabled:text-gray-500 text-white text-xs font-semibold transition-colors"
          >
            <ShoppingCart size={12} />Add to Cart
          </button>
          <button
            onClick={handleCompare}
            title="Add to comparison"
            className={`w-9 flex items-center justify-center rounded-xl border transition-colors text-xs ${inCompare ? 'border-blue-500 bg-blue-500/20 text-blue-400' : 'border-gray-700 hover:border-gray-500 text-gray-400 hover:text-white'}`}
          >
            <GitCompare size={13} />
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Panel wrapper ──────────────────────────────────────────────────────────────
function SlidePanel({ title, icon, onClose, children, width = 'w-[440px]' }) {
  return (
    <div className="fixed inset-0 z-50 flex">
      <div className="flex-1 bg-black/40 backdrop-blur-sm" onClick={onClose} />
      <div className={`${width} max-w-full h-full bg-gray-900 border-l border-gray-800 flex flex-col overflow-hidden`}>
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-800 shrink-0">
          <div className="flex items-center gap-2 text-white font-semibold">
            {icon}
            {title}
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-white transition-colors">
            <X size={18} />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}

// ── Product Detail Panel ───────────────────────────────────────────────────────
function ProductDetailPanel() {
  const { selectedProduct: p, setPanel, addToCart, toggleWishlist, isWishlisted, addToComparison } = useShoppingStore();
  if (!p) return null;
  const [imgIdx, setImgIdx] = useState(0);
  const wishlisted = isWishlisted(p.id);
  const imgs = p.images?.length ? p.images : [p.thumbnail];
  const trust = p.trustScore || calcTrustScore(p.reviews || []);
  const platforms = p.platformPrices || simulatePlatformPrices(p.priceINR || toINR(p.price), p.title);

  // Smart buy recommendation helpers
  const inStockPlatforms = platforms.filter(pl => pl.inStock);
  const bestPrice   = inStockPlatforms[0]; // already sorted cheapest first
  const fastestPlat = [...inStockPlatforms].sort((a, b) => deliveryRank(a.delivery) - deliveryRank(b.delivery))[0];
  const fastestIdx  = platforms.findIndex(pl => pl.name === fastestPlat?.name);

  return (
    <SlidePanel
      title="Product Details"
      icon={<Package size={16} className="text-orange-400" />}
      onClose={() => setPanel('none')}
      width="w-[480px]"
    >
      {/* Images */}
      <div className="relative h-56 bg-gray-800">
        <img src={imgs[imgIdx]} alt={p.title}
          className="w-full h-full object-contain p-4"
          onError={e => { e.target.src = p.thumbnail; }} />
        {imgs.length > 1 && (
          <div className="absolute bottom-2 left-0 right-0 flex justify-center gap-1">
            {imgs.map((_, i) => (
              <button key={i} onClick={() => setImgIdx(i)}
                className={`w-2 h-2 rounded-full transition-colors ${i === imgIdx ? 'bg-orange-400' : 'bg-gray-600'}`} />
            ))}
          </div>
        )}
      </div>

      <div className="p-5 space-y-4">
        {/* Title & brand */}
        <div>
          <p className="text-xs text-gray-500 capitalize">{p.brand} · {p.category}</p>
          <h2 className="text-lg font-bold text-white mt-1">{p.title}</h2>
          <p className="text-sm text-gray-400 mt-2 leading-relaxed">{p.description}</p>
        </div>

        {/* Price */}
        <div className="flex items-baseline gap-3">
          <span className="text-2xl font-bold text-white">{fmt(p.priceINR || toINR(p.price))}</span>
          {p.discountPercentage > 0 && (
            <>
              <span className="text-gray-500 line-through text-sm">{fmt(Math.round((p.priceINR || toINR(p.price)) / (1 - p.discountPercentage / 100)))}</span>
              <span className="text-orange-400 text-sm font-semibold">{Math.round(p.discountPercentage)}% OFF</span>
            </>
          )}
        </div>

        {/* Smart Buy Recommendation banner */}
        {inStockPlatforms.length > 0 && (
          <div className="bg-orange-500/10 border border-orange-500/25 rounded-xl p-3 space-y-2">
            <p className="text-xs font-bold text-orange-400 flex items-center gap-1">
              🤖 Smart Buy Recommendation
            </p>
            <div className="grid grid-cols-2 gap-2">
              {/* Best price */}
              {bestPrice && (
                <a
                  href={getPlatformUrl(bestPrice.name, p.title)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex flex-col gap-0.5 bg-green-500/10 border border-green-500/25 rounded-lg px-2.5 py-2 hover:bg-green-500/20 transition-colors group"
                >
                  <span className="text-[10px] text-gray-500">💰 Est. Best Price</span>
                  <span className="text-xs font-bold text-green-400">
                    {bestPrice.emoji} {bestPrice.name}
                  </span>
                  <span className="text-xs text-white">~{fmt(bestPrice.price)}</span>
                  <span className="text-[10px] text-green-400 flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                    See real price <ExternalLink size={8} />
                  </span>
                </a>
              )}
              {/* Fastest delivery */}
              {fastestPlat && (
                <a
                  href={getPlatformUrl(fastestPlat.name, p.title)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex flex-col gap-0.5 bg-purple-500/10 border border-purple-500/25 rounded-lg px-2.5 py-2 hover:bg-purple-500/20 transition-colors group"
                >
                  <span className="text-[10px] text-gray-500">⚡ Fastest Delivery</span>
                  <span className="text-xs font-bold text-purple-400">
                    {fastestPlat.emoji} {fastestPlat.name}
                  </span>
                  <span className="text-xs text-white">{fastestPlat.delivery}</span>
                  <span className="text-[10px] text-purple-400 flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                    See real price <ExternalLink size={8} />
                  </span>
                </a>
              )}
            </div>
            <p className="text-[10px] text-gray-600">
              Clicking any platform opens that store with this product pre-searched so you see the real price.
            </p>
          </div>
        )}

        {/* Price comparison */}
        <div>
          <h3 className="text-sm font-semibold text-gray-300 mb-2 flex items-center gap-1">
            <ArrowUpDown size={13} className="text-orange-400" />Price Comparison (6 Platforms)
            <span className="text-xs text-gray-600 font-normal ml-1">— click any row to shop</span>
          </h3>

          {/* ⚠️ Estimated prices disclaimer */}
          <div className="flex items-start gap-2 bg-amber-500/8 border border-amber-500/25 rounded-lg px-3 py-2 mb-2">
            <AlertTriangle size={12} className="text-amber-400 mt-0.5 shrink-0" />
            <p className="text-[11px] text-amber-300/80 leading-snug">
              <span className="font-semibold text-amber-400">Estimated prices only</span> — these platforms don't
              offer a free public API. Prices shown are approximate and may differ from actual platform prices.
              Click <span className="font-semibold">"Shop →"</span> on any row to see the real live price.
            </p>
          </div>

          <div className="space-y-1.5">
            {platforms.map((plat, i) => (
              <PlatformPriceRow
                key={plat.name}
                p={plat}
                cheapest={i === 0 && plat.inStock}
                fastest={plat.name === fastestPlat?.name && plat.name !== bestPrice?.name}
                productTitle={p.title}
              />
            ))}
          </div>
        </div>

        {/* Trust Score */}
        <div className="bg-gray-800/60 rounded-xl p-4 space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-gray-300 flex items-center gap-1">
              <Shield size={13} className="text-orange-400" />Review Trust Score
            </h3>
            <TrustBadge score={trust.score} size="md" />
          </div>
          <div className="w-full bg-gray-700 rounded-full h-1.5">
            <div className="h-1.5 rounded-full transition-all" style={{ width: `${trust.score}%`, backgroundColor: trust.color }} />
          </div>
          {trust.flags.length > 0 && (
            <div className="space-y-1">
              {trust.flags.map((f, i) => (
                <div key={i} className="flex items-start gap-1.5 text-xs text-amber-400">
                  <AlertTriangle size={11} className="mt-0.5 shrink-0" />{f}
                </div>
              ))}
            </div>
          )}

          {/* Review summary */}
          {p.reviewSummary && (
            <div className="grid grid-cols-2 gap-2 mt-2">
              {p.reviewSummary.pros.length > 0 && (
                <div>
                  <p className="text-xs font-semibold text-green-400 mb-1">👍 Pros</p>
                  {p.reviewSummary.pros.map((pro, i) => (
                    <p key={i} className="text-xs text-gray-400 mb-1">• {pro.slice(0, 70)}</p>
                  ))}
                </div>
              )}
              {p.reviewSummary.cons.length > 0 && (
                <div>
                  <p className="text-xs font-semibold text-red-400 mb-1">👎 Cons</p>
                  {p.reviewSummary.cons.map((con, i) => (
                    <p key={i} className="text-xs text-gray-400 mb-1">• {con.slice(0, 70)}</p>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Return policy — shown upfront! */}
        <div className="flex items-start gap-2 bg-blue-500/10 border border-blue-500/20 rounded-xl p-3">
          <RefreshCw size={14} className="text-blue-400 mt-0.5 shrink-0" />
          <div>
            <p className="text-xs font-semibold text-blue-400">Return Policy</p>
            <p className="text-xs text-gray-400 mt-0.5">{p.returnPolicy || '15-day easy return'}</p>
          </div>
        </div>

        {/* Stock status — honest */}
        <div className="flex items-center gap-2 text-sm">
          {p.stock > 20 ? (
            <span className="text-green-400 flex items-center gap-1"><CheckCircle size={13} />In Stock ({p.stock} available)</span>
          ) : p.stock > 0 ? (
            <span className="text-amber-400 flex items-center gap-1"><AlertTriangle size={13} />Only {p.stock} left!</span>
          ) : (
            <span className="text-red-400 flex items-center gap-1"><X size={13} />Out of Stock</span>
          )}
        </div>

        {/* Actions */}
        <div className="flex gap-3">
          <button
            disabled={p.stock === 0}
            onClick={() => { addToCart(p); toast.success('Added to cart!'); setPanel('cart'); }}
            className="flex-1 flex items-center justify-center gap-2 py-3 rounded-xl bg-orange-500 hover:bg-orange-400 disabled:bg-gray-700 disabled:text-gray-500 text-white font-semibold transition-colors"
          >
            <ShoppingCart size={16} />Add to Cart
          </button>
          <button
            onClick={() => toggleWishlist(p)}
            className={`w-12 flex items-center justify-center rounded-xl border-2 transition-colors ${wishlisted ? 'border-red-400 bg-red-400/10' : 'border-gray-700 hover:border-gray-500'}`}
          >
            <Heart size={16} fill={wishlisted ? '#ef4444' : 'none'} className={wishlisted ? 'text-red-400' : 'text-gray-400'} />
          </button>
          <button
            onClick={() => { addToComparison(p); toast.success('Added to comparison'); }}
            className="w-12 flex items-center justify-center rounded-xl border-2 border-gray-700 hover:border-blue-500 hover:text-blue-400 text-gray-400 transition-colors"
          >
            <GitCompare size={16} />
          </button>
        </div>
      </div>
    </SlidePanel>
  );
}

// ── Cart Panel ─────────────────────────────────────────────────────────────────
function CartPanel() {
  const { cart, removeFromCart, updateQty, clearCart, setPanel, getCartTotals } = useShoppingStore();
  const totals = getCartTotals();

  return (
    <SlidePanel
      title={`Cart (${cart.length})`}
      icon={<ShoppingCart size={16} className="text-orange-400" />}
      onClose={() => setPanel('none')}
    >
      {cart.length === 0 ? (
        <div className="flex flex-col items-center justify-center h-64 text-gray-500 gap-3">
          <ShoppingCart size={40} className="opacity-30" />
          <p className="text-sm">Your cart is empty</p>
        </div>
      ) : (
        <div className="flex flex-col h-full">
          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            {cart.map(item => (
              <div key={item.id} className="flex gap-3 bg-gray-800/50 rounded-xl p-3">
                <img src={item.thumbnail} alt={item.title}
                  className="w-16 h-16 object-cover rounded-lg shrink-0"
                  onError={e => { e.target.style.display = 'none'; }} />
                <div className="flex-1 min-w-0">
                  <p className="text-sm text-white font-medium line-clamp-1">{item.title}</p>
                  <p className="text-xs text-gray-400 mt-0.5">{item.brand}</p>
                  <p className="text-sm font-semibold text-orange-400 mt-1">{fmt(item.priceINR || toINR(item.price))}</p>
                  <div className="flex items-center gap-2 mt-2">
                    <button onClick={() => updateQty(item.id, item.qty - 1)}
                      className="w-6 h-6 rounded-full bg-gray-700 hover:bg-gray-600 flex items-center justify-center text-white transition-colors">
                      <Minus size={10} />
                    </button>
                    <span className="text-sm text-white font-medium w-4 text-center">{item.qty}</span>
                    <button onClick={() => updateQty(item.id, item.qty + 1)}
                      className="w-6 h-6 rounded-full bg-gray-700 hover:bg-gray-600 flex items-center justify-center text-white transition-colors">
                      <Plus size={10} />
                    </button>
                    <button onClick={() => removeFromCart(item.id)}
                      className="ml-auto text-red-400 hover:text-red-300 transition-colors">
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Charge breakdown — ALL shown upfront, no surprises */}
          <div className="shrink-0 border-t border-gray-800 p-4 space-y-3">
            <h3 className="text-sm font-semibold text-gray-300 flex items-center gap-1">
              <CheckCircle size={13} className="text-green-400" />Full Charge Breakdown (No Hidden Fees)
            </h3>
            <div className="space-y-1.5 text-sm">
              {[
                ['Subtotal',              fmt(totals.subtotal),           'text-gray-300'],
                ['Delivery',             totals.deliveryFee === 0 ? '🎉 Free' : fmt(totals.deliveryFee), totals.deliveryFee === 0 ? 'text-green-400' : 'text-gray-300'],
                ['Convenience fee (2%)', fmt(totals.convenienceFee),      'text-gray-400'],
                ['Taxes (5% GST)',       fmt(totals.taxes),               'text-gray-400'],
              ].map(([label, val, cls]) => (
                <div key={label} className="flex justify-between">
                  <span className="text-gray-500">{label}</span>
                  <span className={cls}>{val}</span>
                </div>
              ))}
              <div className="flex justify-between border-t border-gray-700 pt-2 mt-2">
                <span className="text-white font-semibold">Total</span>
                <span className="text-orange-400 font-bold text-lg">{fmt(totals.total)}</span>
              </div>
            </div>
            <button className="w-full py-3 rounded-xl bg-orange-500 hover:bg-orange-400 text-white font-bold transition-colors">
              Proceed to Checkout
            </button>
            <button onClick={clearCart} className="w-full py-2 text-gray-400 hover:text-red-400 text-xs transition-colors">
              Clear Cart
            </button>
          </div>
        </div>
      )}
    </SlidePanel>
  );
}

// ── Wishlist Panel ─────────────────────────────────────────────────────────────
function WishlistPanel() {
  const { wishlist, toggleWishlist, addToCart, setPanel, selectProduct } = useShoppingStore();
  return (
    <SlidePanel
      title={`Wishlist (${wishlist.length})`}
      icon={<Heart size={16} className="text-red-400" />}
      onClose={() => setPanel('none')}
    >
      {wishlist.length === 0 ? (
        <div className="flex flex-col items-center justify-center h-64 text-gray-500 gap-3">
          <Heart size={40} className="opacity-30" />
          <p className="text-sm">No saved items yet</p>
        </div>
      ) : (
        <div className="p-4 space-y-3">
          {wishlist.map(item => (
            <div key={item.id} className="flex gap-3 bg-gray-800/50 rounded-xl p-3">
              <img src={item.thumbnail} alt={item.title}
                className="w-16 h-16 object-cover rounded-lg shrink-0 cursor-pointer"
                onClick={() => { selectProduct(item); }}
                onError={e => { e.target.style.display = 'none'; }} />
              <div className="flex-1 min-w-0">
                <p className="text-sm text-white font-medium line-clamp-1 cursor-pointer hover:text-orange-400" onClick={() => selectProduct(item)}>{item.title}</p>
                <p className="text-xs text-gray-400">{item.brand}</p>
                <p className="text-sm font-semibold text-orange-400 mt-1">{fmt(item.priceINR || toINR(item.price))}</p>
                <div className="flex gap-2 mt-2">
                  <button onClick={() => { addToCart(item); toast.success('Added to cart!'); }}
                    className="flex-1 py-1.5 rounded-lg bg-orange-500 hover:bg-orange-400 text-white text-xs font-semibold transition-colors">
                    Add to Cart
                  </button>
                  <button onClick={() => toggleWishlist(item)}
                    className="w-8 flex items-center justify-center rounded-lg border border-gray-700 hover:border-red-400 text-gray-400 hover:text-red-400 transition-colors">
                    <X size={12} />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </SlidePanel>
  );
}

// ── Compare Panel ──────────────────────────────────────────────────────────────
function ComparePanel() {
  const { comparison, removeFromComparison, clearComparison, setPanel, addToCart } = useShoppingStore();
  const fields = [
    { label: 'Price',     key: p => fmt(p.priceINR || toINR(p.price)) },
    { label: 'Discount',  key: p => `${Math.round(p.discountPercentage)}%` },
    { label: 'Rating',    key: p => `⭐ ${p.rating?.toFixed(1)}` },
    { label: 'Brand',     key: p => p.brand },
    { label: 'Category',  key: p => p.category },
    { label: 'Stock',     key: p => p.stock > 0 ? `${p.stock} in stock` : 'Out of stock' },
    { label: 'Trust',     key: p => { const t = p.trustScore || calcTrustScore(p.reviews || []); return `${t.score}% (${t.label})`; } },
    { label: 'Best Buy',  key: p => { const pl = p.platformPrices || simulatePlatformPrices(p.priceINR || toINR(p.price), p.title); return `${pl[0]?.name} at ${fmt(pl[0]?.price)}`; } },
  ];

  return (
    <SlidePanel
      title={`Compare Products (${comparison.length})`}
      icon={<GitCompare size={16} className="text-blue-400" />}
      onClose={() => setPanel('none')}
      width="w-[90vw] max-w-5xl"
    >
      {comparison.length < 2 ? (
        <div className="flex flex-col items-center justify-center h-64 text-gray-500 gap-3">
          <GitCompare size={40} className="opacity-30" />
          <p className="text-sm">Add at least 2 products to compare</p>
        </div>
      ) : (
        <div className="p-4 overflow-x-auto">
          {/* Header row */}
          <div className="grid gap-3 mb-4" style={{ gridTemplateColumns: `120px repeat(${comparison.length}, 1fr)` }}>
            <div />
            {comparison.map(p => (
              <div key={p.id} className="text-center bg-gray-800 rounded-xl p-3">
                <img src={p.thumbnail} alt={p.title} className="w-20 h-20 object-contain mx-auto rounded-lg" />
                <p className="text-xs text-white font-medium mt-2 line-clamp-2">{p.title}</p>
                <button onClick={() => removeFromComparison(p.id)} className="mt-1 text-xs text-red-400 hover:text-red-300">Remove</button>
              </div>
            ))}
          </div>
          {/* Field rows */}
          {fields.map(({ label, key }) => (
            <div key={label} className="grid gap-3 mb-2" style={{ gridTemplateColumns: `120px repeat(${comparison.length}, 1fr)` }}>
              <div className="text-xs text-gray-500 font-medium flex items-center">{label}</div>
              {comparison.map(p => (
                <div key={p.id} className="bg-gray-800/50 rounded-lg px-3 py-2 text-sm text-white text-center">
                  {key(p)}
                </div>
              ))}
            </div>
          ))}
          {/* Action rows */}
          {/* Add to cart row */}
          <div className="grid gap-3 mt-4" style={{ gridTemplateColumns: `120px repeat(${comparison.length}, 1fr)` }}>
            <div className="text-xs text-gray-500 font-medium flex items-center">Add to Cart</div>
            {comparison.map(p => (
              <button key={p.id}
                onClick={() => { addToCart(p); toast.success('Added to cart!'); }}
                disabled={p.stock === 0}
                className="py-2 rounded-xl bg-orange-500 hover:bg-orange-400 disabled:bg-gray-700 text-white text-sm font-semibold transition-colors">
                {p.stock === 0 ? 'Out of Stock' : 'Add to Cart'}
              </button>
            ))}
          </div>
          {/* Buy on cheapest platform row */}
          <div className="grid gap-3 mt-2" style={{ gridTemplateColumns: `120px repeat(${comparison.length}, 1fr)` }}>
            <div className="text-xs text-gray-500 font-medium flex items-center leading-tight">
              Buy Online<br />
              <span className="text-[9px] text-amber-500/70">(est. cheapest)</span>
            </div>
            {comparison.map(p => {
              const pls = p.platformPrices || simulatePlatformPrices(p.priceINR || toINR(p.price), p.title);
              const cheapestAvail = pls.find(pl => pl.inStock);
              return cheapestAvail ? (
                <a
                  key={p.id}
                  href={getPlatformUrl(cheapestAvail.name, p.title)}
                  target="_blank"
                  rel="noopener noreferrer"
                  title="Estimated cheapest platform — click to see real price"
                  className="flex flex-col items-center justify-center gap-0.5 py-2 rounded-xl bg-green-500/20 border border-green-500/40 text-green-400 hover:bg-green-500/30 text-xs font-semibold transition-colors"
                >
                  <span>{cheapestAvail.emoji} {cheapestAvail.name}</span>
                  <span className="text-[9px] text-green-300/70 font-normal flex items-center gap-0.5">
                    ~{fmt(cheapestAvail.price)} <ExternalLink size={7} />
                  </span>
                </a>
              ) : (
                <div key={p.id} className="py-2 rounded-xl bg-gray-800 text-gray-600 text-xs text-center">Unavailable</div>
              );
            })}
          </div>
          <p className="text-[10px] text-amber-500/60 mt-2 flex items-center gap-1">
            <AlertTriangle size={9} />
            Prices are estimated — click any platform button to see the real price.
          </p>
          <button onClick={clearComparison} className="mt-4 text-xs text-gray-500 hover:text-red-400 transition-colors">
            Clear All
          </button>
        </div>
      )}
    </SlidePanel>
  );
}

// ── AI Panel ───────────────────────────────────────────────────────────────────
function AIPanel() {
  const { aiMessages, isAiLoading, sendAIMessage, clearAIChat, setPanel } = useShoppingStore();
  const [input, setInput] = useState('');
  const [budget, setBudget] = useState('');
  const endRef = useRef(null);

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [aiMessages]);

  const send = useCallback(() => {
    if (!input.trim()) return;
    sendAIMessage(input.trim());
    setInput('');
  }, [input, sendAIMessage]);

  const budgetSearch = () => {
    if (!budget.trim()) return;
    sendAIMessage(`Find me the best products under ₹${budget}`);
    setBudget('');
  };

  const quickPrompts = [
    'Best smartphones under ₹30,000',
    'Top deals on groceries today',
    'Compare gaming laptops',
    'Healthy food options with nutrition info',
    'Best value home appliances',
  ];

  return (
    <SlidePanel
      title="Snappr AI"
      icon={<Bot size={16} className="text-orange-400" />}
      onClose={() => setPanel('none')}
    >
      {/* Budget optimizer */}
      <div className="p-4 border-b border-gray-800 bg-orange-500/5">
        <p className="text-xs font-semibold text-orange-400 mb-2">💰 Budget Optimizer</p>
        <div className="flex gap-2">
          <input
            type="number"
            placeholder="Enter budget in ₹"
            value={budget}
            onChange={e => setBudget(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && budgetSearch()}
            className="flex-1 bg-gray-800 border border-gray-700 rounded-lg px-3 py-1.5 text-sm text-white placeholder-gray-500 outline-none focus:border-orange-500"
          />
          <button onClick={budgetSearch}
            className="px-3 py-1.5 bg-orange-500 hover:bg-orange-400 text-white text-sm rounded-lg font-semibold transition-colors">
            Find
          </button>
        </div>
      </div>

      {/* Quick prompts */}
      {aiMessages.length === 0 && (
        <div className="p-4 border-b border-gray-800">
          <p className="text-xs text-gray-500 mb-2">Quick questions:</p>
          <div className="flex flex-wrap gap-2">
            {quickPrompts.map((q, i) => (
              <button key={i} onClick={() => sendAIMessage(q)}
                className="text-xs px-2.5 py-1.5 rounded-full bg-gray-800 border border-gray-700 hover:border-orange-500 text-gray-400 hover:text-orange-400 transition-colors">
                {q}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Chat messages */}
      <div className="flex-1 p-4 space-y-3 min-h-0">
        {aiMessages.map(msg => (
          <div key={msg.id} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            <div className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
              msg.role === 'user'
                ? 'bg-orange-500 text-white'
                : 'bg-gray-800 text-gray-200 border border-gray-700'
            }`}>
              {msg.role === 'ai' && <Bot size={12} className="inline mr-1 text-orange-400" />}
              {msg.content}
            </div>
          </div>
        ))}
        {isAiLoading && (
          <div className="flex justify-start">
            <div className="bg-gray-800 border border-gray-700 rounded-2xl px-4 py-3 flex items-center gap-2">
              <div className="flex gap-1">
                {[0, 1, 2].map(i => (
                  <div key={i} className="w-1.5 h-1.5 bg-orange-400 rounded-full animate-bounce" style={{ animationDelay: `${i * 0.15}s` }} />
                ))}
              </div>
              <span className="text-xs text-gray-500">Snappr AI is thinking...</span>
            </div>
          </div>
        )}
        <div ref={endRef} />
      </div>

      {/* Input */}
      <div className="shrink-0 border-t border-gray-800 p-4 flex gap-2">
        <input
          value={input}
          onChange={e => setInput(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }}
          placeholder="Ask Snappr AI anything..."
          className="flex-1 bg-gray-800 border border-gray-700 rounded-xl px-4 py-2.5 text-sm text-white placeholder-gray-500 outline-none focus:border-orange-500 transition-colors"
        />
        <button onClick={send}
          className="w-10 h-10 flex items-center justify-center rounded-xl bg-orange-500 hover:bg-orange-400 text-white transition-colors">
          <Send size={15} />
        </button>
      </div>
    </SlidePanel>
  );
}

// ── TrendingBar ────────────────────────────────────────────────────────────────
// Horizontal scrollable pill strip of live trending search terms
function TrendingBar({ terms, fetchedAt, loading, onTermClick, onRefresh }) {
  const relativeTime = () => {
    if (!fetchedAt) return '';
    const secs = Math.floor((Date.now() - fetchedAt) / 1000);
    if (secs < 60)    return `${secs}s ago`;
    if (secs < 3600)  return `${Math.floor(secs / 60)}m ago`;
    return `${Math.floor(secs / 3600)}h ago`;
  };

  if (loading && !terms.length) {
    return (
      <div className="shrink-0 bg-gray-900/60 border-b border-orange-500/20 px-4 py-2">
        <div className="flex items-center gap-2 max-w-6xl mx-auto">
          <span className="text-[10px] font-bold text-orange-400 uppercase tracking-wider shrink-0">🔥 Trending</span>
          <div className="flex gap-2">
            {[80, 100, 70, 90, 60].map((w, i) => (
              <div key={i} className="h-5 rounded-full bg-gray-800 animate-pulse" style={{ width: w }} />
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (!terms.length) return null;

  return (
    <div className="shrink-0 bg-gray-900/60 border-b border-orange-500/20 px-4 py-2">
      <div className="flex items-center gap-2 max-w-6xl mx-auto overflow-hidden">
        {/* Label */}
        <div className="shrink-0 flex items-center gap-1.5">
          <span className="text-[10px] font-bold text-orange-400 uppercase tracking-wider">🔥 Trending</span>
          {fetchedAt > 0 && (
            <span className="text-[9px] text-gray-600">· {relativeTime()}</span>
          )}
        </div>

        {/* Scrollable pills */}
        <div className="flex-1 flex items-center gap-1.5 overflow-x-auto scrollbar-hide">
          {terms.map((term, i) => (
            <button
              key={`${term}-${i}`}
              onClick={() => onTermClick(term)}
              className="shrink-0 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-orange-500/10 border border-orange-500/20 text-orange-300 hover:bg-orange-500/25 hover:text-white transition-colors whitespace-nowrap"
            >
              {term}
            </button>
          ))}
        </div>

        {/* Refresh button */}
        <button
          onClick={onRefresh}
          disabled={loading}
          title="Refresh trending"
          className="shrink-0 text-gray-600 hover:text-orange-400 transition-colors disabled:opacity-40"
        >
          <RefreshCw size={11} className={loading ? 'animate-spin' : ''} />
        </button>
      </div>
    </div>
  );
}

// ── NewArrivalsRow ──────────────────────────────────────────────────────────────
// Horizontal scrollable row of "NEW" badge products
function NewArrivalsRow({ products, onSelect }) {
  if (!products || products.length === 0) return null;
  return (
    <div className="shrink-0 border-b border-gray-800/60 px-4 py-3 bg-gray-900/30">
      <div className="max-w-6xl mx-auto">
        <div className="flex items-center gap-2 mb-2">
          <span className="text-xs font-bold text-white">✨ New Arrivals</span>
          <span className="text-[10px] text-gray-500">Just added · scroll →</span>
        </div>
        <div className="flex gap-3 overflow-x-auto scrollbar-hide pb-1">
          {products.slice(0, 20).map(p => {
            const inr = toINR(p.price);
            return (
              <button
                key={p.id}
                onClick={() => onSelect(p)}
                className="shrink-0 flex flex-col w-28 bg-gray-800/80 border border-gray-700/60 rounded-xl overflow-hidden hover:border-orange-500/40 hover:bg-gray-800 transition-all text-left group"
              >
                {/* Image */}
                <div className="relative w-full h-20 bg-gray-900 overflow-hidden">
                  <img
                    src={p.thumbnail}
                    alt={p.title}
                    className="w-full h-full object-contain p-1"
                    onError={e => { e.target.src = `https://picsum.photos/seed/${p.id}/120/120`; }}
                  />
                  <span className="absolute top-1 left-1 text-[8px] font-bold px-1 py-0.5 rounded bg-green-500 text-white leading-none">
                    NEW
                  </span>
                  {p.discountPercentage > 0 && (
                    <span className="absolute top-1 right-1 text-[8px] font-bold px-1 py-0.5 rounded bg-orange-500 text-white leading-none">
                      -{Math.round(p.discountPercentage)}%
                    </span>
                  )}
                </div>
                {/* Info */}
                <div className="p-1.5">
                  <p className="text-[10px] text-gray-300 line-clamp-2 leading-tight group-hover:text-white">
                    {p.title}
                  </p>
                  <p className="text-[11px] font-bold text-orange-400 mt-0.5">{fmt(inr)}</p>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// ── TrendingProductsRow ────────────────────────────────────────────────────────
// Compact horizontal strip showing products matching current trends
function TrendingProductsRow({ products, onSelect }) {
  if (!products || products.length === 0) return null;
  return (
    <div className="mb-6">
      <div className="flex items-center gap-2 mb-3">
        <span className="text-sm font-bold text-white">🔥 Trending Right Now</span>
        <span className="text-[10px] text-gray-500 bg-orange-500/10 px-2 py-0.5 rounded-full text-orange-400">
          Based on live trends
        </span>
      </div>
      <div className="flex gap-3 overflow-x-auto scrollbar-hide pb-2">
        {products.map(p => {
          const inr = toINR(p.price);
          return (
            <button
              key={`trend-${p.id}`}
              onClick={() => onSelect(p)}
              className="shrink-0 flex flex-col w-36 bg-gradient-to-b from-orange-500/5 to-gray-900 border border-orange-500/20 rounded-xl overflow-hidden hover:border-orange-500/50 transition-all text-left group"
            >
              <div className="w-full h-28 bg-gray-900 overflow-hidden">
                <img
                  src={p.thumbnail}
                  alt={p.title}
                  className="w-full h-full object-contain p-2"
                  onError={e => { e.target.src = `https://picsum.photos/seed/${p.id}/150/150`; }}
                />
              </div>
              <div className="p-2">
                <p className="text-[10px] text-gray-300 line-clamp-2 leading-tight group-hover:text-white">
                  {p.title}
                </p>
                <p className="text-xs font-bold text-orange-400 mt-0.5">{fmt(inr)}</p>
                <div className="flex items-center gap-1 mt-0.5">
                  <Star size={8} className="text-yellow-400 fill-yellow-400" />
                  <span className="text-[9px] text-gray-500">{p.rating?.toFixed(1)}</span>
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ── Main ShoppingPage ──────────────────────────────────────────────────────────
export function ShoppingPage() {
  const {
    products, categories, cart, wishlist, comparison,
    activeCategory, activePanel, isLoading, isLoadingMore, hasMore,
    searchQuery,
    sortBy, quickDeliveryOnly, inStockOnly,
    trending, trendsIndia, newArrivals, trendingLoading, trendingFetchedAt,
    fetchProducts, fetchCategories, searchProducts, setPanel, setSortBy,
    setQuickDelivery, setInStockOnly, getFilteredProducts, loadMore,
    fetchTrending, getTrendingProducts, selectProduct,
  } = useShoppingStore();

  const [searchInput, setSearchInput] = useState('');
  const [listening, setListening] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const searchRef = useRef(null);
  const recognitionRef = useRef(null);

  useEffect(() => {
    fetchCategories();
    fetchProducts('all');
    fetchTrending();
    // Auto-refresh trending every 5 minutes
    const trendInterval = setInterval(() => fetchTrending(), 5 * 60 * 1000);
    return () => clearInterval(trendInterval);
  }, []);

  // Voice search
  const startVoice = useCallback(() => {
    if (!('webkitSpeechRecognition' in window) && !('SpeechRecognition' in window)) {
      toast.error('Voice search not supported in this browser');
      return;
    }
    const Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
    const rec = new Rec();
    rec.lang = 'en-IN';
    rec.onstart = () => setListening(true);
    rec.onend   = () => setListening(false);
    rec.onresult = (e) => {
      const text = e.results[0][0].transcript;
      setSearchInput(text);
      searchProducts(text);
    };
    recognitionRef.current = rec;
    rec.start();
  }, [searchProducts]);

  const stopVoice = useCallback(() => {
    recognitionRef.current?.stop();
    setListening(false);
  }, []);

  const handleSearch = useCallback((e) => {
    e.preventDefault();
    searchProducts(searchInput);
  }, [searchInput, searchProducts]);

  const filteredProducts = getFilteredProducts();

  // Category display names for pills
  const CATEGORY_LABELS = {
    all:                 '🛒 All',
    smartphones:         '📱 Phones',
    laptops:             '💻 Laptops',
    tablets:             '📟 Tablets',
    'mobile-accessories':'🔌 Accessories',
    groceries:           '🛒 Grocery',
    beauty:              '💄 Beauty',
    fragrances:          '🌸 Fragrance',
    'skin-care':         '🧴 Skincare',
    furniture:           '🪑 Furniture',
    'home-decoration':   '🏠 Home Décor',
    'kitchen-accessories':'🍳 Kitchen',
    'mens-shirts':       '👔 Men Shirts',
    'womens-dresses':    '👗 Women',
    tops:                '👕 Tops',
    'mens-shoes':        '👟 Men Shoes',
    'womens-shoes':      '👠 Women Shoes',
    'mens-watches':      '⌚ Men Watches',
    'womens-watches':    '⌚ Women Watches',
    'womens-bags':       '👜 Bags',
    'womens-jewellery':  '💍 Jewellery',
    sunglasses:          '🕶️ Sunglasses',
    'sports-accessories':'🏋️ Sports & Fitness',
    vehicle:             '🚗 Vehicles',
    motorcycle:          '🏍️ Bikes',
  };

  // Show top categories in tabs (keep it manageable)
  const TOP_CATS = ['all', 'smartphones', 'laptops', 'groceries', 'beauty', 'skin-care', 'furniture', 'home-decoration', 'mens-shirts', 'womens-dresses'];
  const tabCategories = TOP_CATS.filter(c => c === 'all' || categories.includes(c));

  return (
    <div className="flex flex-col h-full bg-gray-950 overflow-hidden">

      {/* ── Header ──────────────────────────────────────────────────────────── */}
      <div className="shrink-0 bg-gray-900 border-b border-gray-800 px-4 py-3">
        <div className="flex items-center gap-3 max-w-6xl mx-auto">
          {/* Logo */}
          <div className="shrink-0 flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-orange-500/20 flex items-center justify-center text-lg">🛍️</div>
            <span className="font-bold text-white text-base hidden sm:block">Snappr</span>
          </div>

          {/* Search */}
          <form onSubmit={handleSearch} className="flex-1 flex items-center gap-2 bg-gray-800 border border-gray-700 rounded-xl px-3 py-2 focus-within:border-orange-500 transition-colors">
            <Search size={15} className="text-gray-400 shrink-0" />
            <input
              ref={searchRef}
              type="text"
              value={searchInput}
              onChange={e => setSearchInput(e.target.value)}
              placeholder='Search products, brands, categories...'
              className="flex-1 bg-transparent text-sm text-white placeholder-gray-500 outline-none min-w-0"
            />
            <button type="button" onClick={listening ? stopVoice : startVoice}
              className={`shrink-0 transition-colors ${listening ? 'text-red-400 animate-pulse' : 'text-gray-400 hover:text-orange-400'}`}>
              {listening ? <MicOff size={15} /> : <Mic size={15} />}
            </button>
          </form>

          {/* Action buttons */}
          <div className="flex items-center gap-2 shrink-0">
            <button onClick={() => setPanel('ai')}
              className="relative w-9 h-9 flex items-center justify-center rounded-xl bg-orange-500/10 border border-orange-500/30 text-orange-400 hover:bg-orange-500/20 transition-colors"
              title="Snappr AI">
              <Bot size={16} />
            </button>

            <button onClick={() => setPanel('compare')}
              className="relative w-9 h-9 flex items-center justify-center rounded-xl bg-blue-500/10 border border-blue-500/30 text-blue-400 hover:bg-blue-500/20 transition-colors"
              title="Compare Products">
              <GitCompare size={16} />
              {comparison.length > 0 && (
                <span className="absolute -top-1 -right-1 w-4 h-4 bg-blue-500 rounded-full text-white text-[9px] font-bold flex items-center justify-center">
                  {comparison.length}
                </span>
              )}
            </button>

            <button onClick={() => setPanel('wishlist')}
              className="relative w-9 h-9 flex items-center justify-center rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 hover:bg-red-500/20 transition-colors"
              title="Wishlist">
              <Heart size={16} />
              {wishlist.length > 0 && (
                <span className="absolute -top-1 -right-1 w-4 h-4 bg-red-500 rounded-full text-white text-[9px] font-bold flex items-center justify-center">
                  {wishlist.length}
                </span>
              )}
            </button>

            <button onClick={() => setPanel('cart')}
              className="relative flex items-center gap-2 px-3 h-9 rounded-xl bg-orange-500 hover:bg-orange-400 text-white text-sm font-semibold transition-colors">
              <ShoppingCart size={15} />
              <span className="hidden sm:block">Cart</span>
              {cart.length > 0 && (
                <span className="w-5 h-5 bg-white text-orange-500 rounded-full text-[10px] font-bold flex items-center justify-center">
                  {cart.reduce((s, i) => s + i.qty, 0)}
                </span>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* ── Category Tabs ────────────────────────────────────────────────────── */}
      <div className="shrink-0 bg-gray-900/50 border-b border-gray-800 px-4">
        <div className="flex items-center gap-1 overflow-x-auto scrollbar-hide py-2 max-w-6xl mx-auto">
          {tabCategories.map(cat => (
            <button
              key={cat}
              onClick={() => fetchProducts(cat)}
              className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-medium transition-all ${
                activeCategory === cat
                  ? 'bg-orange-500 text-white'
                  : 'text-gray-400 hover:text-white hover:bg-gray-800'
              }`}
            >
              {CATEGORY_LABELS[cat] || cat}
            </button>
          ))}
        </div>
      </div>

      {/* ── Trending Bar ─────────────────────────────────────────────────────── */}
      <TrendingBar
        terms={[...(trending?.searchTerms || []).slice(0, 12), ...trendsIndia.slice(0, 10)]}
        fetchedAt={trendingFetchedAt}
        loading={trendingLoading}
        onTermClick={(term) => {
          setSearchInput(term);
          searchProducts(term);
        }}
        onRefresh={() => fetchTrending(true)}
      />

      {/* ── New Arrivals Row ──────────────────────────────────────────────────── */}
      {!isLoading && newArrivals.length > 0 && (
        <NewArrivalsRow products={newArrivals} onSelect={selectProduct} />
      )}

      {/* ── Filters bar ──────────────────────────────────────────────────────── */}
      <div className="shrink-0 px-4 py-2 bg-gray-950 border-b border-gray-800/50">
        <div className="flex items-center gap-3 max-w-6xl mx-auto">
          {/* Results count */}
          <span className="text-xs text-gray-500 shrink-0">
            {isLoading
              ? 'Loading products from all sources…'
              : `${filteredProducts.length.toLocaleString()} products`}
          </span>

          <div className="flex-1" />

          {/* Sort */}
          <select
            value={sortBy}
            onChange={e => setSortBy(e.target.value)}
            className="text-xs bg-gray-800 border border-gray-700 rounded-lg px-2 py-1.5 text-gray-300 outline-none cursor-pointer"
          >
            <option value="default">Default Sort</option>
            <option value="price-asc">Price: Low → High</option>
            <option value="price-desc">Price: High → Low</option>
            <option value="rating">Best Rated</option>
            <option value="discount">Biggest Discount</option>
          </select>

          {/* Quick delivery toggle */}
          <button
            onClick={() => setQuickDelivery(!quickDeliveryOnly)}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${
              quickDeliveryOnly
                ? 'bg-purple-500/20 border border-purple-500/40 text-purple-300'
                : 'bg-gray-800 border border-gray-700 text-gray-400 hover:text-white'
            }`}
          >
            <Zap size={11} />⚡ Quick
          </button>

          {/* In stock only */}
          <button
            onClick={() => setInStockOnly(!inStockOnly)}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${
              inStockOnly
                ? 'bg-green-500/20 border border-green-500/40 text-green-300'
                : 'bg-gray-800 border border-gray-700 text-gray-400 hover:text-white'
            }`}
          >
            <CheckCircle size={11} />In Stock
          </button>
        </div>
      </div>

      {/* ── Pain Points Fixed Banner ─────────────────────────────────────────── */}
      <div className="shrink-0 bg-green-500/5 border-b border-green-500/20 px-4 py-2">
        <div className="flex items-center gap-4 max-w-6xl mx-auto overflow-x-auto scrollbar-hide">
          {[
            '✅ No hidden charges',
            '🛡️ Verified trust scores',
            '🔄 Return policy shown upfront',
            '💰 Est. price comparison (click Shop for real price)',
            '📦 Honest stock counts',
            '🚫 No dark patterns',
            '🔔 Substitution alerts (never auto-replaced)',
          ].map((item, i) => (
            <span key={i} className="text-xs text-green-400/80 whitespace-nowrap shrink-0">{item}</span>
          ))}
        </div>
      </div>

      {/* ── Product Grid ─────────────────────────────────────────────────────── */}
      <div className="flex-1 overflow-y-auto px-4 py-4">
        <div className="max-w-6xl mx-auto">
          {isLoading ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
              {Array.from({ length: 10 }).map((_, i) => (
                <div key={i} className="bg-gray-900 rounded-2xl overflow-hidden animate-pulse">
                  <div className="h-44 bg-gray-800" />
                  <div className="p-3 space-y-2">
                    <div className="h-3 bg-gray-800 rounded w-2/3" />
                    <div className="h-4 bg-gray-800 rounded" />
                    <div className="h-4 bg-gray-800 rounded w-3/4" />
                    <div className="h-8 bg-gray-800 rounded-xl" />
                  </div>
                </div>
              ))}
            </div>
          ) : filteredProducts.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-64 text-gray-500 gap-4">
              <Package size={48} className="opacity-30" />
              <p className="text-base font-medium">No products found</p>
              <p className="text-sm text-gray-600">Try a different search or remove filters</p>
              <button onClick={() => fetchProducts('all')}
                className="px-4 py-2 bg-orange-500 hover:bg-orange-400 text-white text-sm rounded-xl font-semibold transition-colors">
                Browse All Products
              </button>
            </div>
          ) : (
            <>
              {/* Trending products horizontal row — only show on "all" with no active search */}
              {activeCategory === 'all' && !searchQuery && (
                <TrendingProductsRow
                  products={getTrendingProducts()}
                  onSelect={selectProduct}
                />
              )}

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
                {filteredProducts.map(product => (
                  <ProductCard key={product.id} product={product} />
                ))}
              </div>

              {/* ── Load More ─────────────────────────────────────────────── */}
              {(hasMore || isLoadingMore) && activeCategory === 'all' && (
                <div className="flex flex-col items-center gap-3 pt-8 pb-4">
                  <p className="text-xs text-gray-600">
                    Showing {filteredProducts.length.toLocaleString()} products · More available
                  </p>
                  <button
                    onClick={loadMore}
                    disabled={isLoadingMore}
                    className="flex items-center gap-2 px-6 py-3 rounded-xl bg-orange-500 hover:bg-orange-400 disabled:bg-gray-800 disabled:text-gray-500 text-white font-semibold text-sm transition-colors"
                  >
                    {isLoadingMore ? (
                      <>
                        <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                        Loading more products…
                      </>
                    ) : (
                      <>
                        <Package size={15} />
                        Load More Products
                      </>
                    )}
                  </button>
                </div>
              )}

              {!hasMore && !isLoadingMore && filteredProducts.length > 0 && (
                <p className="text-center text-xs text-gray-700 pt-6 pb-4">
                  ✓ All {filteredProducts.length.toLocaleString()} products loaded
                </p>
              )}
            </>
          )}
        </div>
      </div>

      {/* ── Panels ───────────────────────────────────────────────────────────── */}
      {activePanel === 'detail'   && <ProductDetailPanel />}
      {activePanel === 'cart'     && <CartPanel />}
      {activePanel === 'wishlist' && <WishlistPanel />}
      {activePanel === 'compare'  && <ComparePanel />}
      {activePanel === 'ai'       && <AIPanel />}
    </div>
  );
}
