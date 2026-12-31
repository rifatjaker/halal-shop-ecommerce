import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { BASENAME } from "./base";
import SIGNIN_POS from "./pages/POSLogin";
import RequirePOSAuth from "./pages/RequirePOSAuth";
import ManagerDashboard from "./pages/ManagerDashboard";
import Returns from "./pages/Returns";
import MemoHistory from "./pages/MemoHistory";
import RestaurantMenu from "./pages/RestaurantMenu";
import RestaurantDashboard from "./pages/RestaurantDashboard";
import "./index.css";

createRoot(document.getElementById("root")).render(
  <StrictMode>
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
        <Route path="/" element={<Navigate to="/pos" replace />} />
        <Route path="*" element={<Navigate to="/pos" replace />} />
      </Routes>
    </BrowserRouter>
  </StrictMode>,
);
