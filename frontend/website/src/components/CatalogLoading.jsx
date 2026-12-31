export default function CatalogLoading() {
  return (
    <div className="catalog-loading" role="status" aria-live="polite" aria-atomic="true">
      <span className="catalog-loading-spinner" aria-hidden="true" />
      <span>Loading live products and branch information from the server…</span>
    </div>
  );
}
