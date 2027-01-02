import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { BASENAME } from './base';
import { StoreProvider } from './context/StoreContext';
import Layout from './components/Layout';
import About from './pages/About';
import AdminHome from './pages/AdminHome';
import AdminLogin from './pages/AdminLogin';
import Cart from './pages/Cart';
import DeliveryInformation from './pages/DeliveryInformation';
import Home from './pages/Home';
import Login from './pages/Login';
import OrderTracking from './pages/OrderTracking';
import ProductDetail from './pages/ProductDetail';
import PrayerTimes from './pages/PrayerTimes';
import ReturnsRefunds from './pages/ReturnsRefunds';
import Shop from './pages/Shop';
import './index.css';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter basename={BASENAME}>
      <Routes>
        <Route path="/admin/login" element={<AdminLogin />} />
        <Route path="/admin" element={<AdminHome />} />
        <Route
          element={
            <StoreProvider>
              <Layout />
            </StoreProvider>
          }
        >
          <Route path="/" element={<Home />} />
          <Route path="/shop" element={<Shop />} />
          <Route path="/product/:id" element={<ProductDetail />} />
          <Route path="/cart" element={<Cart />} />
          <Route path="/order-tracking/:token" element={<OrderTracking />} />
          <Route path="/about" element={<About />} />
          <Route path="/delivery-information" element={<DeliveryInformation />} />
          <Route path="/returns-refunds" element={<ReturnsRefunds />} />
          <Route path="/prayer-times" element={<PrayerTimes />} />
          <Route path="/login" element={<Login />} />
          <Route path="*" element={<Home />} />
        </Route>
      </Routes>
    </BrowserRouter>
  </StrictMode>,
);
