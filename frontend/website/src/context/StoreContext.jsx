import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { fetchCatalog } from '../lib/catalogApi';
import { fetchDeliverySettings } from '../lib/deliverySettingsApi';

const StoreContext = createContext(null);

const load = (key, fallback) => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
};

export function StoreProvider({ children }) {
  const [cart, setCart] = useState(() => load('hm_cart', [])); // [{id, qty}]
  const [wishlist, setWishlist] = useState(() => load('hm_wishlist', [])); // [id]
  const [user, setUser] = useState(() => load('hm_user', null)); // authenticated customer
  const [toast, setToast] = useState(null);
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [branches, setBranches] = useState([]);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogError, setCatalogError] = useState('');
  const [catalogRequest, setCatalogRequest] = useState(0);
  const [deliverySettings, setDeliverySettings] = useState(null);
  const [deliverySettingsLoading, setDeliverySettingsLoading] = useState(true);
  const [deliverySettingsError, setDeliverySettingsError] = useState('');
  const [deliverySettingsRequest, setDeliverySettingsRequest] = useState(0);

  useEffect(() => localStorage.setItem('hm_cart', JSON.stringify(cart)), [cart]);
  useEffect(() => localStorage.setItem('hm_wishlist', JSON.stringify(wishlist)), [wishlist]);
  useEffect(() => localStorage.setItem('hm_user', JSON.stringify(user)), [user]);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2200);
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    let alive = true;
    fetchCatalog()
      .then((catalog) => {
        if (!alive) return;
        setProducts(catalog.products);
        setCategories(catalog.categories);
        setBranches(catalog.branches);
      })
      .catch((error) => {
        if (!alive) return;
        setCatalogError(error.message || 'Unable to load products');
      })
      .finally(() => {
        if (alive) setCatalogLoading(false);
      });

    return () => {
      alive = false;
    };
  }, [catalogRequest]);

  useEffect(() => {
    let alive = true;
    fetchDeliverySettings()
      .then((settings) => {
        if (alive) setDeliverySettings(settings);
      })
      .catch((error) => {
        if (alive) setDeliverySettingsError(error.message || 'Unable to load delivery pricing');
      })
      .finally(() => {
        if (alive) setDeliverySettingsLoading(false);
      });

    return () => {
      alive = false;
    };
  }, [deliverySettingsRequest]);

  const retryCatalog = useCallback(() => {
    setCatalogLoading(true);
    setCatalogError('');
    setCatalogRequest((request) => request + 1);
  }, []);

  const retryDeliverySettings = useCallback(() => {
    setDeliverySettingsLoading(true);
    setDeliverySettingsError('');
    setDeliverySettingsRequest((request) => request + 1);
  }, []);

  const cartItems = useMemo(
    () =>
      cart
        .map((c) => ({ ...c, product: products.find((product) => product.id === c.id) }))
        .filter((c) => c.product),
    [cart, products]
  );

  const cartCount = cart.reduce((n, c) => n + c.qty, 0);
  const cartTotal = cartItems.reduce((n, c) => n + c.product.price * c.qty, 0);

  const addToCart = (id, qty = 1) => {
    const product = products.find((item) => item.id === id);
    setCart((prev) => {
      const existing = prev.find((c) => c.id === id);
      if (existing) {
        return prev.map((c) => (c.id === id ? { ...c, qty: c.qty + qty } : c));
      }
      return [...prev, { id, qty }];
    });
    setToast(`Added to bag ✓ ${product?.name ?? ''}`);
  };

  const updateQty = (id, qty) => {
    if (qty <= 0) {
      setCart((prev) => prev.filter((c) => c.id !== id));
    } else {
      setCart((prev) => prev.map((c) => (c.id === id ? { ...c, qty } : c)));
    }
  };

  const removeFromCart = (id) => setCart((prev) => prev.filter((c) => c.id !== id));
  const clearCart = () => setCart([]);

  const toggleWishlist = (id) => {
    setWishlist((prev) => {
      const has = prev.includes(id);
      setToast(has ? 'Removed from wishlist' : 'Added to wishlist ♥');
      return has ? prev.filter((w) => w !== id) : [...prev, id];
    });
  };

  const login = (customer) => {
    setUser(customer);
    setToast(`Welcome, ${customer.name}! 🌙`);
  };

  const updateCustomerProfile = (profile) => {
    setUser((current) => current ? { ...current, ...profile } : current);
  };

  const logout = () => {
    setUser(null);
    setToast('Logged out');
  };

  const value = {
    products,
    categories,
    branches,
    catalogLoading,
    catalogError,
    retryCatalog,
    deliverySettings,
    deliverySettingsLoading,
    deliverySettingsError,
    retryDeliverySettings,
    user,
    login,
    logout,
    updateCustomerProfile,
    cart,
    cartItems,
    cartCount,
    cartTotal,
    wishlist,
    toast,
    addToCart,
    updateQty,
    removeFromCart,
    clearCart,
    toggleWishlist,
  };

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export const useStore = () => useContext(StoreContext);
