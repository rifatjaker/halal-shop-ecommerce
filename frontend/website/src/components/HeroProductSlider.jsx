import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import ProductImg from './ProductImg';

export default function HeroProductSlider({ products }) {
  const featuredProducts = products.filter((product) => product.miniSlider).slice(0, 5);
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused || featuredProducts.length < 2) return undefined;
    const timer = window.setInterval(() => {
      setActiveIndex((index) => (index + 1) % featuredProducts.length);
    }, 5000);
    return () => window.clearInterval(timer);
  }, [featuredProducts.length, paused]);

  if (featuredProducts.length === 0) return null;

  const product = featuredProducts[activeIndex % featuredProducts.length];
  const move = (direction) => {
    setActiveIndex((index) => (
      (index + direction + featuredProducts.length) % featuredProducts.length
    ));
  };

  return (
    <section
      className="hero-product-slider"
      aria-label="Featured product advertisements"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setPaused(false);
      }}
    >
      <div className="hero-slider-heading">
        <span>✨ Featured picks</span>
        <span>{activeIndex + 1} / {featuredProducts.length}</span>
      </div>
      <Link className="hero-slide-card" to={`/product/${product.id}`} key={product.id}>
        <span className="hero-slide-image">
          <ProductImg product={product} className="hero-slide-photo" />
        </span>
        <span className="hero-slide-copy">
          <span className="hero-slide-label">Live catalog pick</span>
          <strong className="hero-slide-name">{product.name}</strong>
          <span className="hero-slide-meta">{product.brand} · {product.weight || product.sub}</span>
          <span className="hero-slide-price">¥{product.price.toLocaleString()}</span>
        </span>
      </Link>
      {featuredProducts.length > 1 && (
        <div className="hero-slider-controls" aria-label="Featured products">
          <button type="button" onClick={() => move(-1)} aria-label="Previous featured product">‹</button>
          <div className="hero-slider-dots">
            {featuredProducts.map((item, index) => (
              <button
                key={item.id}
                type="button"
                className={index === activeIndex ? 'active' : ''}
                aria-label={`Show ${item.name}`}
                aria-current={index === activeIndex ? 'true' : undefined}
                onClick={() => setActiveIndex(index)}
              />
            ))}
          </div>
          <button type="button" onClick={() => move(1)} aria-label="Next featured product">›</button>
        </div>
      )}
    </section>
  );
}
