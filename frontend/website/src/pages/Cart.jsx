import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useStore } from '../context/StoreContext';
import OrderInvoice from '../components/OrderInvoice';
import ProductImg from '../components/ProductImg';
import { createEcommerceOrder } from '../lib/ordersApi';

export default function Cart() {
  const navigate = useNavigate();
  const {
    cartItems,
    cartTotal,
    updateQty,
    removeFromCart,
    clearCart,
    deliverySettings,
    deliverySettingsLoading,
    deliverySettingsError,
    retryDeliverySettings,
    user,
    updateCustomerProfile,
  } = useStore();
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [placed, setPlaced] = useState(null);
  const [checkout, setCheckout] = useState(() => ({
    customerName: user?.token ? user.name : '',
    email: user?.token ? user.email : '',
    postalCode: user?.token ? user.postalCode ?? '' : '',
    address: user?.token ? user.address ?? '' : '',
    phone: user?.token ? user.phone ?? '' : '',
    paymentMethod: '',
  }));
  const [checkoutBusy, setCheckoutBusy] = useState(false);
  const [checkoutError, setCheckoutError] = useState('');

  const freeDelivery = deliverySettings !== null &&
    cartTotal >= deliverySettings.freeDeliveryThreshold;
  const delivery = deliverySettings === null
    ? null
    : cartItems.length === 0 || freeDelivery
      ? 0
      : deliverySettings.deliveryFee;
  const total = delivery === null ? null : cartTotal + delivery;

  const placeOrder = async (e) => {
    e.preventDefault();
    setCheckoutError('');
    setCheckoutBusy(true);
    try {
      const order = await createEcommerceOrder({
        ...checkout,
        items: cartItems.map(({ product, qty }) => ({ productId: product.id, qty })),
      }, user?.token);
      if (user?.token) {
        updateCustomerProfile({
          postalCode: checkout.postalCode,
          address: checkout.address,
          phone: checkout.phone,
        });
      }
      setPlaced(order);
      clearCart();
    } catch (error) {
      setCheckoutError(error instanceof Error ? error.message : 'Could not place your order.');
    } finally {
      setCheckoutBusy(false);
    }
  };

  const closeAndGo = () => {
    setCheckout({
      customerName: '',
      email: '',
      postalCode: '',
      address: '',
      phone: '',
      paymentMethod: '',
    });
    setCheckoutError('');
    setCheckoutOpen(false);
    setPlaced(null);
    navigate('/shop');
  };

  const updateCheckout = (event) => {
    setCheckout((current) => ({ ...current, [event.target.name]: event.target.value }));
    setCheckoutError('');
  };

  const openCheckout = () => {
    if (user?.token) {
      setCheckout((current) => ({
        ...current,
        customerName: user.name,
        email: user.email,
        postalCode: user.postalCode ?? '',
        address: user.address ?? '',
        phone: user.phone ?? '',
      }));
    }
    setCheckoutOpen(true);
  };

  return (
    <div className="container">
      <div className="page-heading">
        <h1>🛒 Shopping Bag</h1>
        <p>{cartItems.length} item type(s) in your bag</p>
      </div>

      {cartItems.length === 0 ? (
        <div className="empty-state">
          <div className="big">🛒</div>
          <h2>Your bag is empty</h2>
          <p>Add some halal goodness from the shop!</p>
          <Link to="/shop" className="btn primary">Browse Products</Link>
        </div>
      ) : (
        <div className="cart-wrap">
          <div className="cart-table">
            {cartItems.map(({ product, qty }) => (
              <div className="cart-row" key={product.id}>
                <div className="cart-emoji">
                  <ProductImg product={product} className="cart-photo" />
                </div>
                <div className="cart-info">
                  <strong>
                    <Link to={`/product/${product.id}`}>{product.name}</Link>
                  </strong>
                  <span>{product.brand} · {product.weight} · ¥{product.price.toLocaleString()} each</span>
                </div>
                <div className="qty-box">
                  <button onClick={() => updateQty(product.id, qty - 1)}>−</button>
                  <span>{qty}</span>
                  <button onClick={() => updateQty(product.id, qty + 1)}>＋</button>
                </div>
                <div className="cart-price">¥{(product.price * qty).toLocaleString()}</div>
                <button className="cart-remove" onClick={() => removeFromCart(product.id)} title="Remove">
                  ✕
                </button>
              </div>
            ))}
          </div>

          <div className="cart-summary">
            <h3>Order Summary</h3>
            <div className="sum-line"><span>Subtotal</span><span>¥{cartTotal.toLocaleString()}</span></div>
            <div className="sum-line"><span>Delivery</span><span>{delivery === null ? '—' : delivery === 0 ? 'FREE 🎉' : `¥${delivery.toLocaleString()}`}</span></div>
            <div className="sum-line total"><span>Total</span><span>{total === null ? '—' : `¥${total.toLocaleString()}`}</span></div>

            {deliverySettingsLoading && (
              <div className="free-delivery-note" role="status">Loading current delivery fees…</div>
            )}
            {!deliverySettingsLoading && deliverySettingsError && (
              <div className="free-delivery-note" role="alert">
                Delivery fees could not be loaded.{' '}
                <button type="button" className="btn ghost" onClick={retryDeliverySettings}>Retry</button>
              </div>
            )}
            {deliverySettings && deliverySettings.freeDeliveryThreshold === 0 && (
              <div className="free-delivery-note">✅ Free delivery on all online orders!</div>
            )}
            {deliverySettings && deliverySettings.freeDeliveryThreshold > 0 && freeDelivery ? (
              <div className="free-delivery-note">✅ You've unlocked FREE delivery!</div>
            ) : deliverySettings && deliverySettings.freeDeliveryThreshold > 0 ? (
              <div className="free-delivery-note">
                🚚 Add ¥{(deliverySettings.freeDeliveryThreshold - cartTotal).toLocaleString()} more for free delivery
              </div>
            ) : null}

            <button
              className="btn primary btn-block"
              onClick={openCheckout}
              disabled={!deliverySettings || deliverySettingsLoading || Boolean(deliverySettingsError)}
            >
              {deliverySettingsLoading ? 'Loading delivery fees…' : 'Proceed to Checkout →'}
            </button>
            <button className="btn ghost btn-block" style={{ marginTop: 8 }} onClick={clearCart}>
              Clear Bag
            </button>
          </div>
        </div>
      )}

      {checkoutOpen && !placed && (
        <div className="modal-backdrop" onClick={() => !checkoutBusy && setCheckoutOpen(false)}>
          <form className="modal" onClick={(e) => e.stopPropagation()} onSubmit={placeOrder}>
            <h2>Checkout</h2>
            <p style={{ color: '#6b7280', fontSize: 14, margin: 0 }}>
              Cash on Delivery or PayPay. PayPay receipt is confirmed by store staff.
            </p>
            <div className="form-grid">
              <input required name="customerName" value={checkout.customerName} onChange={updateCheckout} maxLength={120} autoComplete="name" placeholder="Full name" />
              <input required name="email" value={checkout.email} onChange={updateCheckout} type="email" maxLength={190} autoComplete="email" placeholder="Email address" />
              <input required name="postalCode" value={checkout.postalCode} onChange={updateCheckout} maxLength={20} autoComplete="postal-code" placeholder="Postal code (〒)" />
              <input required name="address" value={checkout.address} onChange={updateCheckout} maxLength={500} autoComplete="street-address" placeholder="Address (address, city, prefecture)" />
              <input required name="phone" value={checkout.phone} onChange={updateCheckout} type="tel" maxLength={32} autoComplete="tel" placeholder="Phone number" />
              <select required className="sort-select" name="paymentMethod" value={checkout.paymentMethod} onChange={updateCheckout}>
                <option value="" disabled>Payment method</option>
                <option value="cod">Cash on Delivery</option>
                <option value="paypay">PayPay</option>
              </select>
            </div>
            {checkoutError && (
              <p role="alert" style={{ color: '#b91c1c', fontSize: 13, margin: '12px 0 0' }}>
                {checkoutError}
              </p>
            )}
            <div className="sum-line total" style={{ border: 'none', padding: 0 }}>
              <span>Total</span><span>¥{total?.toLocaleString() ?? '—'}</span>
            </div>
            <button type="submit" disabled={checkoutBusy} className="btn primary btn-block" style={{ marginTop: 14 }}>
              {checkoutBusy ? 'Placing order…' : 'Place Order'}
            </button>
          </form>
        </div>
      )}

      {placed && (
        <div className="modal-backdrop">
          <div className="modal invoice-confirmation-modal">
            <div className="invoice-confirmation-heading">
              <div className="success-icon">🌙</div>
              <div>
                <h2>Order confirmed!</h2>
                <p>JazakAllah khair — your order was saved. Store staff will confirm availability.</p>
              </div>
            </div>
            <OrderInvoice order={placed} />
            <div className="invoice-actions no-print">
              <button className="btn secondary" onClick={() => window.print()}>Print invoice</button>
              <button className="btn primary" onClick={() => window.print()}>Download / print PDF</button>
              <a className="btn secondary" href={placed.trackingUrl}>Track order</a>
            </div>
            <p className="invoice-print-hint no-print">To save a PDF, choose “Save as PDF” in the print dialog.</p>
            <p className={`invoice-email-notice no-print ${placed.emailSent ? 'is-sent' : 'is-failed'}`} role="status">
              {placed.emailSent
                ? `A copy of your invoice and tracking link was emailed to ${placed.email}.`
                : `Your order is confirmed, but the invoice email could not be sent. Please save or print this invoice.`}
            </p>
            <button className="btn primary btn-block no-print" onClick={closeAndGo}>
              Continue Shopping
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
