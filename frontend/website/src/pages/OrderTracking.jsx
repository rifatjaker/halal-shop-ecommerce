import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { fetchOrderTracking } from '../lib/ordersApi';

const progressStatuses = ['pending', 'confirmed', 'out_for_delivery', 'delivered'];
const statusLabels = {
  pending: 'Order received',
  confirmed: 'Confirmed',
  out_for_delivery: 'Out for delivery',
  delivered: 'Delivered',
  rejected: 'Unavailable / rejected',
  cancelled: 'Cancelled',
};

function formatDate(value) {
  if (typeof value !== 'string') return '—';
  return `${value.replace('T', ' ').slice(0, 16)} JST`;
}

export default function OrderTracking() {
  const { token } = useParams();
  const [order, setOrder] = useState(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');

  const refresh = () => {
    setBusy(true);
    setError('');
    fetchOrderTracking(token)
      .then(setOrder)
      .catch((requestError) => {
        setError(requestError instanceof Error ? requestError.message : 'Could not load order status.');
      })
      .finally(() => setBusy(false));
  };

  useEffect(() => {
    let active = true;
    fetchOrderTracking(token)
      .then((nextOrder) => {
        if (active) setOrder(nextOrder);
      })
      .catch((requestError) => {
        if (active) {
          setError(requestError instanceof Error ? requestError.message : 'Could not load order status.');
        }
      })
      .finally(() => {
        if (active) setBusy(false);
      });
    return () => {
      active = false;
    };
  }, [token]);

  const currentStep = progressStatuses.indexOf(order?.status);
  const finalStatus = order && ['rejected', 'cancelled'].includes(order.status);

  return (
    <main className="order-tracking-page">
      <section className="order-tracking-card">
        <div className="tracking-heading">
          <div>
            <span className="tracking-kicker">Nagoya Cravings</span>
            <h1>Track your order</h1>
          </div>
          <button type="button" className="btn secondary" onClick={refresh} disabled={busy}>
            {busy ? 'Checking…' : 'Refresh status'}
          </button>
        </div>

        {busy && !order && <p role="status">Loading your order…</p>}
        {error && <p className="tracking-error" role="alert">{error}</p>}

        {order && (
          <>
            <div className="tracking-order-number">
              <span>Order number</span>
              <strong>{order.orderNo}</strong>
            </div>

            {finalStatus ? (
              <div className="tracking-final-status">
                <strong>{statusLabels[order.status] ?? order.status}</strong>
                {order.rejectionReason && <p>{order.rejectionReason}</p>}
              </div>
            ) : (
              <ol className="tracking-steps">
                {progressStatuses.map((status, index) => (
                  <li className={index <= currentStep ? 'is-complete' : ''} key={status}>
                    <span className="tracking-step-dot">{index < currentStep ? '✓' : index + 1}</span>
                    <span>{statusLabels[status]}</span>
                  </li>
                ))}
              </ol>
            )}

            <dl className="tracking-details">
              <div><dt>Current status</dt><dd>{statusLabels[order.status] ?? order.status}</dd></div>
              <div>
                <dt>Payment</dt>
                <dd>
                  {order.paymentMethod === 'cod' ? 'Cash on Delivery' : 'PayPay'}
                  {' · '}
                  {order.paymentStatus === 'received' ? 'Received' : 'Pending'}
                </dd>
              </div>
              <div><dt>Order placed</dt><dd>{formatDate(order.createdAt)}</dd></div>
              {order.deliveredAt && <div><dt>Delivered</dt><dd>{formatDate(order.deliveredAt)}</dd></div>}
              <div><dt>Last updated</dt><dd>{formatDate(order.updatedAt)}</dd></div>
            </dl>
          </>
        )}

        <Link className="tracking-back-link" to="/shop">Continue shopping</Link>
      </section>
    </main>
  );
}
