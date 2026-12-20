import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { BASENAME } from "./base";
import { StoreProvider } from "./context/StoreContext";
import Layout from "./components/Layout";
import Home from "./pages/Home";
import Shop from "./pages/Shop";
import ProductDetail from "./pages/ProductDetail";
import Cart from "./pages/Cart";
import About from "./pages/About";
import Login from "./pages/Login";
import SIGNIN_POS from "./pages/POSLogin";
import RequirePOSAuth from "./pages/RequirePOSAuth";
import ManagerDashboard from "./pages/ManagerDashboard";
import Returns from "./pages/Returns";
import MemoHistory from "./pages/MemoHistory";
import AdminLogin from "./pages/AdminLogin";
import AdminHome from "./pages/AdminHome";
import RestaurantMenu from "./pages/RestaurantMenu";
import RestaurantDashboard from "./pages/RestaurantDashboard";
import "./index.css";

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <StoreProvider>
      <BrowserRouter basename={BASENAME}>
        <Routes>
          {/* In-store POS — its own JWT login, fully separate from the EC admin panel */}
          <Route path="/pos/login" element={<SIGNIN_POS />} />
          <Route path="/pos" element={<RequirePOSAuth />} />
          {/* Manager dashboard — manager/staff login lands here first;
              cashiers are redirected to the register (/pos). */}
          <Route path="/pos/dashboard" element={<ManagerDashboard />} />
          {/* Product returns — manager-only (a customer brings goods back) */}
          <Route path="/pos/returns" element={<Returns />} />
          {/* Previous POS memo lookup and reprint */}
          <Route path="/pos/memos" element={<MemoHistory />} />
          <Route path="/restaurant/dashboard" element={<RestaurantDashboard />} />
          <Route path="/restaurant/table/:token" element={<RestaurantMenu />} />
          <Route path="/t/:token" element={<RestaurantMenu />} />
          {/* Ecommerce ADMIN panel — separate login system from the POS */}
          <Route path="/admin/login" element={<AdminLogin />} />
          <Route path="/admin" element={<AdminHome />} />
          <Route element={<Layout />}>
            <Route path="/" element={<Home />} />
            <Route path="/shop" element={<Shop />} />
            <Route path="/product/:id" element={<ProductDetail />} />
            <Route path="/cart" element={<Cart />} />
            <Route path="/about" element={<About />} />
            <Route path="/login" element={<Login />} />
            <Route path="*" element={<Home />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </StoreProvider>
  </StrictMode>,
);
