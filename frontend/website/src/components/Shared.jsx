import { Link, useNavigate } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { storeInfo } from '../data/storeConfig';
import { useStore } from '../context/StoreContext';
import { fetchSocialLinks } from '../lib/socialLinksApi';
import { fetchCustomerCareSettings } from '../lib/customerCareApi';
import { subscribeToNewsletter } from '../lib/newsletterApi';
import BrandLogo from './BrandLogo';
import SocialPlatformIcon from './SocialPlatformIcon';

export function TopBanner() {
  const { deliverySettings } = useStore();
  const deliveryMessage = deliverySettings
    ? deliverySettings.freeDeliveryThreshold === 0
      ? 'Enjoy FREE DELIVERY on all orders.'
      : `Enjoy FREE DELIVERY on orders of ¥${deliverySettings.freeDeliveryThreshold.toLocaleString()} or more.`
    : 'Check our delivery information for current fees.';
  return (
    <div className="top-banner">
      {deliveryMessage} If you order fresh and frozen items together, your order may be delivered together in a refrigerated box.
    </div>
  );
}

export function Footer() {
  const { categories, branches, deliverySettings } = useStore();
  const [email, setEmail] = useState('');
  const [subscribed, setSubscribed] = useState(false);
  const [subscribeBusy, setSubscribeBusy] = useState(false);
  const [subscribeError, setSubscribeError] = useState('');
  const [socialLinks, setSocialLinks] = useState([]);
  const [socialLoading, setSocialLoading] = useState(true);
  const [socialError, setSocialError] = useState('');
  const [customerCareSettings, setCustomerCareSettings] = useState(null);
  const [customerCareError, setCustomerCareError] = useState('');

  const handleSubscribe = async (event) => {
    event.preventDefault();
    setSubscribeBusy(true);
    setSubscribeError('');
    const normalizedEmail = email.trim().toLowerCase();
    try {
      await subscribeToNewsletter(normalizedEmail);
      setEmail(normalizedEmail);
      setSubscribed(true);
    } catch (error) {
      setSubscribeError(error instanceof Error ? error.message : 'Could not subscribe right now. Please try again.');
    } finally {
      setSubscribeBusy(false);
    }
  };

  useEffect(() => {
    let active = true;
    fetchSocialLinks()
      .then((links) => {
        if (active) setSocialLinks(links);
      })
      .catch(() => {
        if (active) setSocialError('Social links could not be loaded.');
      })
      .finally(() => {
        if (active) setSocialLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    fetchCustomerCareSettings()
      .then((settings) => {
        if (active) setCustomerCareSettings(settings);
      })
      .catch(() => {
        if (active) setCustomerCareError('Customer Care links could not be loaded.');
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <footer className="footer">
      <div className="foot-news">
        <div className="fn-inner container">
          <div>
            <h3>🌙 Get Weekly Deals & Ramadan Updates</h3>
            <p>Sign up for fresh arrival alerts, deals and iftar recipe ideas.</p>
          </div>
          {subscribed ? (
            <div className="fn-done" role="status">✅ JazakAllah khair! <strong>{email}</strong> is on our updates list.</div>
          ) : (
            <div className="fn-signup">
              <form className="fn-form" onSubmit={handleSubscribe}>
                <input
                  type="email"
                  name="email"
                  required
                  placeholder="Your email address"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  disabled={subscribeBusy}
                />
                <button className="btn" type="submit" disabled={subscribeBusy}>
                  {subscribeBusy ? 'Subscribing…' : 'Subscribe →'}
                </button>
              </form>
              {subscribeError && <p className="fn-error" role="alert">{subscribeError}</p>}
            </div>
          )}
        </div>
      </div>

      <div className="footer-main">
        <div className="footer-inner container">
          <div className="foot-brand">
            <div className="foot-logo">
              <BrandLogo className="h-12 w-12 shrink-0 object-contain" />
              <div>
                <h4>Nagoya Cravings</h4>
                <p className="foot-tag brand-tagline">{storeInfo.tagline}</p>
              </div>
            </div>
            <p>
              Your trusted halal grocery store in Japan — certified zabiha meat, South Asian,
              Southeast Asian & Middle Eastern groceries delivered nationwide.
            </p>
            {socialLoading && <p className="m-0 mt-2 text-xs text-[#a8dcc4]" role="status">Loading social links…</p>}
            {socialLinks.length > 0 && (
              <div className="foot-social">
                {socialLinks.map((link) => (
                  <a
                    key={link.id}
                    href={link.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    title={link.label}
                    aria-label={link.label}
                  >
                    <SocialPlatformIcon label={link.label} fallback={link.icon} className="h-5 w-5" dark />
                  </a>
                ))}
              </div>
            )}
            {socialError && <p className="m-0 mt-2 text-xs text-amber-200" role="status">{socialError}</p>}
            <div className="foot-halal">✅ Certified Halal · Zabiha Slaughtered</div>
          </div>

          <div>
            <h4>Shop Categories</h4>
            {categories.slice(2, 8).map((c) => (
              <Link key={c.id} to={`/shop?cat=${c.id}`}>{c.emoji} {c.name}</Link>
            ))}
          </div>

          <div>
            <h4>Customer Care</h4>
            <Link to="/about">ℹ️ About Us</Link>
            <Link to="/delivery-information">🚚 Delivery Information</Link>
            <Link to="/returns-refunds">↩️ Returns &amp; Refunds</Link>
            {customerCareSettings?.halalCertificateUrl && (
              <a href={customerCareSettings.halalCertificateUrl} target="_blank" rel="noopener noreferrer">
                🧾 Halal Certificate (PDF)
              </a>
            )}
            {customerCareSettings?.contactPhone && (
              <a href={`tel:${customerCareSettings.contactPhone.replace(/[^\d+]/g, '')}`}>
                📞 {customerCareSettings.contactPhone}
              </a>
            )}
            {customerCareSettings?.whatsappUrl && (
              <a href={customerCareSettings.whatsappUrl} target="_blank" rel="noopener noreferrer">
                💬 WhatsApp Support
              </a>
            )}
            {customerCareError && <p className="m-0 mt-2 text-xs text-amber-200" role="status">{customerCareError}</p>}
          </div>

          <div>
            <h4>Visit Our Stores</h4>
            {branches.length ? branches.map((branch) => (
              <p key={branch.id}>
                🏪 <strong>{branch.name}</strong>
                {branch.address && <><br />📍 {branch.address}</>}
                {branch.phone && <><br />📞 {branch.phone}</>}
              </p>
            )) : <p>No active branch locations available.</p>}
          </div>

          <div>
            <h4>We Accept</h4>
            <div className="foot-pay">
              {['💳', '🏦', '📦', '📱'].map((p, i) => (
                <span key={i} className="pay-chip">{p}</span>
              ))}
            </div>
            <p style={{ marginTop: 10, fontSize: 12.5 }}>
              Cash on Delivery · PayPay
            </p>
            {deliverySettings && (
              <div className="foot-free">
                🚚 {deliverySettings.freeDeliveryThreshold === 0
                  ? 'Free delivery on all orders'
                  : `Free delivery over ¥${deliverySettings.freeDeliveryThreshold.toLocaleString()}`}
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="footer-bottom">
        <span>© {new Date().getFullYear()} Nagoya Cravings</span>
        <span className="whitespace-nowrap">Developed by <a href="https://a2technologiesbd.com/" target="_blank" rel="noopener noreferrer">A2 Technologies</a></span>
      </div>
    </footer>
  );
}

const countFor = (products, catId, sub = null) =>
  catId === 'most-popular'
    ? products.filter((p) => p.popular).length
    : catId === 'ramadan-special'
      ? products.filter((p) => p.ramadan).length
      : products.filter((p) => p.category === catId && (sub ? p.sub === sub : true)).length;

export function CategorySidebar({ activeCat, activeSub }) {
  const navigate = useNavigate();
  const { categories, products } = useStore();
  // accordion: only ONE category open at a time (plus the active one auto-opens)
  const [openCat, setOpenCat] = useState(null);

  // navigating to a category auto-opens just that one, collapsing the rest
  useEffect(() => {
    setOpenCat(activeCat ?? null);
  }, [activeCat]);

  const toggle = (id) => setOpenCat((prev) => (prev === id ? null : id));

  return (
    <aside className="sidebar">
      {categories.map((cat) => {
        const isActive = activeCat === cat.id;
        const isOpen = openCat === cat.id;
        const hasSubs = cat.subcategories.length > 0;
        return (
          <div key={cat.id} className={`sidebar-group ${isOpen ? 'open' : ''}`}>
            <div className={`sidebar-item ${isActive ? 'active' : ''}`}>
              <Link to={`/shop?cat=${cat.id}`} className="sidebar-link" title={cat.name}>
                <span className="side-emoji">{cat.emoji}</span>
                <span className="side-name">{cat.name}</span>
              </Link>
              {hasSubs ? (
                <button
                  className={`chevron ${isOpen ? 'rot' : ''}`}
                  onClick={() => toggle(cat.id)}
                  aria-label={isOpen ? `Collapse ${cat.name}` : `Expand ${cat.name}`}
                  title={isOpen ? 'Collapse' : 'Expand'}
                >
                  <svg width="12" height="12" viewBox="0 0 16 16" fill="none">
                    <path d="M3 6l5 5 5-5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </button>
              ) : (
                <span className="side-count" title={`${countFor(products, cat.id)} products`}>
                  {countFor(products, cat.id)}
                </span>
              )}
            </div>

            {hasSubs && isOpen && (
              <div className="sidebar-sub">
                <button
                  className={`sub-btn ${isActive && !activeSub ? 'active' : ''}`}
                  onClick={() => navigate(`/shop?cat=${cat.id}`)}
                >
                  <span className="dot" /> All {cat.name}
                  <span className="side-count">{countFor(products, cat.id)}</span>
                </button>
                {cat.subcategories.map((sub) => (
                  <button
                    key={sub}
                    className={`sub-btn ${activeSub === sub ? 'active' : ''}`}
                    onClick={() => navigate(`/shop?cat=${cat.id}&sub=${encodeURIComponent(sub)}`)}
                  >
                    <span className="dot" /> {sub}
                    <span className="side-count">{countFor(products, cat.id, sub)}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </aside>
  );
}
