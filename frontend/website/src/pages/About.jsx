import { Link } from 'react-router-dom';
import { storeInfo } from '../data/storeConfig';
import { useStore } from '../context/StoreContext';

export default function About() {
  const { deliverySettings } = useStore();
  return (
    <div className="container">
      <div className="page-heading">
        <h1>ℹ️ About {storeInfo.name}</h1>
        <p>Explore Nagoya Cravings products and branch information.</p>
      </div>

      <div className="cart-wrap" style={{ display: 'block' }}>
        <div className="cart-summary" style={{ width: 'auto', position: 'static', marginBottom: 20 }}>
          <h3>🌙 Our Story</h3>
          <p className="pd-desc">
            {storeInfo.name} is a halal grocery e-commerce demo for customers living in Japan —
            Bangladeshis, Pakistanis, Indonesians, Malaysians, Turkish, Sri Lankans, Arabs
            and Japanese Muslim families. We bring certified halal meat, authentic spices,
            rice, atta, fresh & frozen foods and Ramadan essentials to your door.
          </p>
        </div>

        <div className="cart-summary" style={{ width: 'auto', position: 'static', marginBottom: 20 }}>
          <h3>✅ Why shop with us</h3>
          <ul style={{ lineHeight: 2, margin: 0, paddingLeft: 18 }}>
            <li>100% halal certified meat — zabiha slaughtered</li>
            <li>Fresh & frozen items shipped in a refrigerated box ❄️</li>
            {deliverySettings && (
              <li>{deliverySettings.freeDeliveryThreshold === 0
                ? 'Free delivery on all online orders'
                : `Free delivery on orders of ¥${deliverySettings.freeDeliveryThreshold.toLocaleString()} or more`}</li>
            )}
            <li>Customer support in English, বাংলা and 日本語</li>
            <li>Cash on Delivery & PayPay</li>
          </ul>
          <Link to="/shop" className="btn primary" style={{ marginTop: 16 }}>Start Shopping →</Link>
        </div>
      </div>
    </div>
  );
}
