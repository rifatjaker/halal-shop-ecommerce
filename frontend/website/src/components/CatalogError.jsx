export default function CatalogError({ message, onRetry }) {
  return (
    <div className="empty-state" role="alert">
      <div className="big">⚠️</div>
      <h2>Product catalog unavailable</h2>
      <p>{message}</p>
      <button className="btn primary" onClick={onRetry}>Retry</button>
    </div>
  );
}
