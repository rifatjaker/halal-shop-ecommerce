const formatYen = (value) => `¥${Number(value).toLocaleString('ja-JP')}`;

function formatOrderDate(value) {
  if (typeof value !== 'string') return '';
  return `${value.replace('T', ' ').slice(0, 16)} JST`;
}

export default function OrderInvoice({ order }) {
  return (
    <article className="invoice-print-area">
      <header className="invoice-header">
        <div>
          <span className="invoice-kicker">Nagoya Cravings</span>
          <h3>Order invoice</h3>
          <p>Thank you for shopping with us.</p>
        </div>
        <span className="invoice-status">Order received</span>
      </header>

      <div className="invoice-meta">
        <div><span>Invoice / Order no.</span><strong>{order.orderNo}</strong></div>
        <div><span>Order date</span><strong>{formatOrderDate(order.createdAt)}</strong></div>
      </div>

      <section className="invoice-customer">
        <div>
          <h4>Deliver to</h4>
          <strong>{order.customerName}</strong>
          <p>〒{order.postalCode} {order.address}</p>
          <p>{order.phone}</p>
          <p>{order.email}</p>
        </div>
        <div>
          <h4>Payment</h4>
          <strong>{order.paymentMethod === 'cod' ? 'Cash on Delivery' : 'PayPay'}</strong>
          <p>{order.paymentMethod === 'paypay' ? 'Awaiting store confirmation' : 'Pay when delivered'}</p>
        </div>
      </section>

      <div className="invoice-table-wrap">
        <table className="invoice-table">
          <thead>
            <tr><th>Item</th><th>Qty</th><th>Unit price</th><th>Amount</th></tr>
          </thead>
          <tbody>
            {order.items.map((item, index) => (
              <tr key={`${item.productId ?? item.name}-${index}`}>
                <td>{item.name}</td>
                <td>{item.qty}</td>
                <td>{formatYen(item.unitPrice)}</td>
                <td>{formatYen(item.lineTotal)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="invoice-totals">
        <div><span>Subtotal</span><strong>{formatYen(order.subtotal)}</strong></div>
        <div><span>Delivery</span><strong>{formatYen(order.deliveryFee)}</strong></div>
        <div className="invoice-grand-total"><span>Total</span><strong>{formatYen(order.total)}</strong></div>
      </div>
    </article>
  );
}
