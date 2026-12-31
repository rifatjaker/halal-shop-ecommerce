import { Link } from 'react-router-dom';
import { useStore } from '../context/StoreContext';

export default function ReturnsRefunds() {
  const { branches } = useStore();
  const contactBranches = branches.filter((branch) => branch.phone);

  return (
    <div className="container">
      <div className="page-heading">
        <h1>↩️ Returns &amp; Refunds</h1>
        <p>Need help with an order? Contact us and we’ll review it with you.</p>
      </div>

      <div className="cart-wrap" style={{ display: 'block' }}>
        <section className="cart-summary" style={{ width: 'auto', position: 'static', marginBottom: 20 }}>
          <h2>Report an order issue</h2>
          <p className="pd-desc">
            If an item is damaged, incorrect, or missing, contact one of our stores with your
            order number and a brief description of the issue. Photos of the item and packaging
            can help us review your request.
          </p>
          <p className="pd-desc">
            Please contact us before sending or bringing an item back. We’ll review the request
            and confirm the available next steps.
          </p>
        </section>

        <section className="cart-summary" style={{ width: 'auto', position: 'static', marginBottom: 20 }}>
          <h2>Refunds</h2>
          <p className="pd-desc">
            Refund eligibility, method, and timing are confirmed by our team after reviewing
            the order issue. Contact the store that handled your order for assistance.
          </p>
        </section>

        <section className="cart-summary" style={{ width: 'auto', position: 'static' }}>
          <h2>Contact a store</h2>
          {contactBranches.length > 0 ? (
            contactBranches.map((branch) => (
              <p key={branch.id}>
                <strong>{branch.name}</strong>
                {branch.address && <><br />{branch.address}</>}
                <br />
                <a href={`tel:${branch.phone}`}>📞 {branch.phone}</a>
              </p>
            ))
          ) : (
            <p className="pd-desc">Store contact details are not available right now. Please visit one of our stores for assistance.</p>
          )}
          <Link to="/shop" className="btn primary" style={{ marginTop: 12 }}>
            Continue Shopping →
          </Link>
        </section>
      </div>
    </div>
  );
}
