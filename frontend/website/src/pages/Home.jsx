import { Link, useNavigate } from 'react-router-dom';
import ProductCard from '../components/ProductCard';
import HeroProductSlider from '../components/HeroProductSlider';
import { SkeletonGrid } from '../components/Skeletons';
import { img } from '../data/storeConfig';
import { useStore } from '../context/StoreContext';
import CatalogError from '../components/CatalogError';
import {
  HalalQuote,
  BestSales,
  MostLoved,
  CustomerReviews,
  StoreLocationsSection,
} from '../components/HomeSections';

export default function Home() {
  const navigate = useNavigate();
  const {
    products,
    categories,
    catalogLoading: loading,
    catalogError,
    retryCatalog,
    deliverySettings,
  } = useStore();
  const featured = products.filter((product) => product.popular).slice(0, 8);
  const newArrivals = products.filter((product) => product.isNew).slice(0, 8);
  const heroPicks = [
    products.find((product) => product.slug === 'tipo-cream-egg-cookies-220g'),
    products.find((product) => product.slug === 'chicken-leg-whole-big-size-2kg'),
    products.find((product) => product.slug === 'lal-shak-250gm'),
  ].filter(Boolean);

  return (
    <div className="container">
      {/* Hero */}
      <section className="hero">
        <div className="hero-text">
          <span className="hero-eyebrow">🌙 HALAL RESTAURANT & MART</span>
          <h1>100% Halal.<br />100% Authentic.</h1>
          <p>
            Halal certified meat, masala, rice, snacks and Ramadan specials —
            fresh & frozen groceries delivered across Japan.
          </p>
          <div className="hero-cta">
            <button className="btn" onClick={() => navigate('/shop')}>🛍️ Shop Now →</button>
            <Link className="btn outline-light" to="/shop?cat=ramadan-special">🌙 Ramadan Special</Link>
          </div>
          <div className="hero-trust">
            <span>✅ Zabiha Halal</span>
            <span>❄️ Fresh & Frozen</span>
            <span>🚚 Free over ¥10,000</span>
          </div>
        </div>

        <HeroProductSlider products={products} />

        <div className="hero-visual">
          <div className="hero-main-img">
            <img src={img('/media/categories/meat-fish.webp')} alt="Fresh halal meat and fish" />
          </div>
          {heroPicks.map((product, index) => (
            <div className={`hero-chip hc-${index + 1}`} key={product.id}>
              <img src={img(product.image)} alt="" />
              <div><strong>{product.name}</strong><span>¥{product.price.toLocaleString()}</span></div>
            </div>
          ))}
          <div className="hero-badge">
            <strong>{products.length}+ products</strong>
            <span>imported & halal verified</span>
          </div>
        </div>
      </section>

      {catalogError ? (
        <CatalogError message={catalogError} onRetry={retryCatalog} />
      ) : (
        <>
      {/* Categories */}
      <div className="section-title">
        <h2><span aria-hidden="true">🛍️</span> Shop by Category</h2>
        <Link className="see-all" to="/shop">See all →</Link>
      </div>
      <div className="cat-tiles">
        {categories.map((c) => (
          <Link
            key={c.id}
            to={`/shop?cat=${c.id}`}
            className="cat-tile"
            style={{ '--tint': c.tint }}
          >
            <div className="tile-img">
              <img
                src={img(c.image)}
                alt={c.name}
                loading="lazy"
                style={{ objectPosition: c.pos }}
              />
            </div>
            <div className="tile-label">
              <span className="tile-emoji">{c.emoji}</span> {c.name}
            </div>
          </Link>
        ))}
      </div>

      {/* New arrivals */}
      <div className="section-title">
        <h2>✦ New Arrivals</h2>
        <Link className="see-all" to="/shop?sort=new">See all →</Link>
      </div>
      <div className="product-grid">
        {loading ? <SkeletonGrid count={8} /> : newArrivals.map((p) => <ProductCard key={p.id} product={p} />)}
      </div>

      {/* Most popular */}
      <div className="section-title">
        <h2>🔥 Most Popular</h2>
        <Link className="see-all" to="/shop?cat=most-popular">See all →</Link>
      </div>
      <div className="product-grid">
        {loading ? <SkeletonGrid count={8} /> : featured.map((p) => <ProductCard key={p.id} product={p} />)}
      </div>

      {/* Halal certification quote */}
      <HalalQuote />

      {/* Best sales & most loved */}
      <BestSales products={products} loading={loading} />
      <MostLoved products={products} loading={loading} />

      {/* Customer reviews */}
      <CustomerReviews />

      {/* Physical stores */}
      <StoreLocationsSection />
        </>
      )}

      {/* Feature strip */}
      <div className="features">
        <div className="feature">
          <div className="f-emoji">✅</div>
          <div>
            <strong>Halal Certified</strong>
            <span>All meat is zabiha slaughtered</span>
          </div>
        </div>
        <div className="feature">
          <div className="f-emoji">❄️</div>
          <div>
            <strong>Fresh & Frozen</strong>
            <span>Refrigerated box delivery</span>
          </div>
        </div>
        <div className="feature">
          <div className="f-emoji">🚚</div>
          <div>
            <strong>{deliverySettings?.freeDeliveryThreshold === 0 ? 'Free Delivery' : 'Delivery'}</strong>
            <span>{deliverySettings
              ? deliverySettings.freeDeliveryThreshold === 0
                ? 'On all online orders'
                : `Free on orders of ¥${deliverySettings.freeDeliveryThreshold.toLocaleString()} or more`
              : 'See delivery information'}</span>
          </div>
        </div>
        <div className="feature">
          <div className="f-emoji">💬</div>
          <div>
            <strong>Support</strong>
            <span>English / বাংলা / 日本語</span>
          </div>
        </div>
      </div>
    </div>
  );
}
