import { Outlet, useLocation } from 'react-router-dom';
import Header from './Header';
import { TopBanner, Footer } from './Shared';
import { useStore } from '../context/StoreContext';
import ScrollToTop from './ScrollToTop';
import CatalogLoading from './CatalogLoading';

export default function Layout() {
  const { toast, catalogLoading } = useStore();
  const location = useLocation();

  return (
    <>
      <ScrollToTop />
      <TopBanner />
      <Header />
      {catalogLoading && <CatalogLoading />}
      <main key={location.pathname + location.search}>
        <Outlet />
      </main>
      <Footer />
      {toast && <div className="toast">{toast}</div>}
    </>
  );
}
