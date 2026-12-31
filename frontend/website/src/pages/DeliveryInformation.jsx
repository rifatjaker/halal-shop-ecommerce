import { Link } from 'react-router-dom';
import { useStore } from '../context/StoreContext';

export default function DeliveryInformation() {
  const {
    branches,
    deliverySettings,
    deliverySettingsLoading,
    deliverySettingsError,
    retryDeliverySettings,
  } = useStore();
  const contactBranches = branches.filter((branch) => branch.phone);

  return (
    <div className="container">
      <div className="page-heading">
        <h1>🚚 Delivery Information</h1>
        <p>Delivery details for Nagoya Cravings online orders.</p>
      </div>

      <div className="cart-wrap" style={{ display: 'block' }}>
        <section className="cart-summary" style={{ width: 'auto', position: 'static', marginBottom: 20 }}>
          <h2>Delivery fee</h2>
          {deliverySettingsLoading && <p role="status">Loading current delivery fees…</p>}
          {!deliverySettingsLoading && deliverySettingsError && (
            <p role="alert">
              {deliverySettingsError}{' '}
              <button type="button" className="btn ghost" onClick={retryDeliverySettings}>Retry</button>
            </p>
          )}
          {deliverySettings && (
            <ul style={{ lineHeight: 2, margin: 0, paddingLeft: 18 }}>
              {deliverySettings.freeDeliveryThreshold === 0 ? (
                <li>Free delivery on all orders</li>
              ) : (
                <>
                  <li>Orders below ¥{deliverySettings.freeDeliveryThreshold.toLocaleString()}: ¥{deliverySettings.deliveryFee.toLocaleString()} delivery fee</li>
                  <li>Free delivery on orders of ¥{deliverySettings.freeDeliveryThreshold.toLocaleString()} or more</li>
                </>
              )}
            </ul>
          )}
        </section>

        <section className="cart-summary" style={{ width: 'auto', position: 'static', marginBottom: 20 }}>
          <h2>Fresh and frozen items</h2>
          <p className="pd-desc">
            If your order contains both fresh and frozen items, they may be delivered together
            in a refrigerated box.
          </p>
        </section>

        <section className="cart-summary" style={{ width: 'auto', position: 'static' }}>
          <h2>Delivery questions</h2>
          <p className="pd-desc">
            For help with an order, contact the store handling it and provide your order number.
          </p>
          {contactBranches.length > 0 && contactBranches.map((branch) => (
            <p key={branch.id}>
              <strong>{branch.name}</strong>
              {branch.address && <><br />{branch.address}</>}
              <br />
              <a href={`tel:${branch.phone}`}>📞 {branch.phone}</a>
            </p>
          ))}
          <Link to="/returns-refunds" className="btn ghost" style={{ marginTop: 12 }}>
            Returns &amp; Refunds
          </Link>
        </section>
      </div>
    </div>
  );
}
