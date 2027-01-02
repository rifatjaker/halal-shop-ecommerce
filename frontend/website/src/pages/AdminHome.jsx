import { useEffect, useRef, useState } from 'react';
import { getAdminAuth, clearAdminAuth } from '../adminAuth';
import { Navigate } from 'react-router-dom';
import { absolutePath } from '../lib/paths';
import { apiUrl } from '../base';
import {
  createAdminSocialLink,
  deleteAdminSocialLink,
  fetchAdminSocialLinks,
  updateAdminSocialLink,
} from '../lib/socialLinksApi';
import { getSocialPlatformIcon } from '../lib/socialPlatformIcon';
import {
  fetchAdminDeliverySettings,
  saveAdminDeliverySettings,
} from '../lib/deliverySettingsApi';
import {
  fetchAdminCustomerCareSettings,
  saveAdminCustomerCareSettings,
} from '../lib/customerCareApi';
import { fetchAdminCustomers } from '../lib/customersApi';
import SocialPlatformIcon from '../components/SocialPlatformIcon';
import {
  fetchAdminOrderStats,
  fetchAdminOrders,
  markAdminOrderPaymentReceived,
  updateAdminOrderStatus,
} from '../lib/ordersApi';
import BrandLogo from '../components/BrandLogo';

const COPYRIGHT_YEAR = new Date().getFullYear();
const ORDER_SECTIONS = ['orders', 'delivery', 'pending', 'rejected'];

const formatYen = (amount) => `¥${amount.toLocaleString('ja-JP')}`;

const formatOrderDate = (value) => value ? `${value} JST` : '—';

const orderStatusLabel = {
  pending: 'Pending',
  confirmed: 'Confirmed',
  out_for_delivery: 'Out for delivery',
  delivered: 'Delivered',
  rejected: 'Rejected / delivery failed',
  cancelled: 'Cancelled',
};

const paymentMethodLabel = {
  cod: 'Cash on Delivery',
  paypay: 'PayPay',
};

const jstDateString = (date) => {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Tokyo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${values.year}-${values.month}-${values.day}`;
};

const dateOnlyAsUtc = (value) => new Date(`${value}T00:00:00Z`);

const getPresetDateRange = (preset) => {
  const today = jstDateString(new Date());
  const end = dateOnlyAsUtc(today);
  const start = new Date(end);

  if (preset === 'week') {
    const daysSinceMonday = (end.getUTCDay() + 6) % 7;
    start.setUTCDate(start.getUTCDate() - daysSinceMonday);
  } else if (preset === 'month') {
    start.setUTCDate(1);
  } else if (preset === 'lastMonth') {
    start.setUTCDate(1);
    start.setUTCMonth(start.getUTCMonth() - 1);
    end.setUTCDate(0);
  }

  return { from: jstDateString(start), to: jstDateString(end) };
};

/* EC account settings; product and inventory management stay in the POS. */
export default function AdminHome() {
  const auth = getAdminAuth();
  const [passwords, setPasswords] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [passwordError, setPasswordError] = useState('');
  const [passwordSuccess, setPasswordSuccess] = useState('');
  const [passwordBusy, setPasswordBusy] = useState(false);
  const [visiblePasswords, setVisiblePasswords] = useState({
    currentPassword: false,
    newPassword: false,
    confirmPassword: false,
  });
  const [activeSection, setActiveSection] = useState('overview');
  const [socialLinks, setSocialLinks] = useState([]);
  const [socialLoading, setSocialLoading] = useState(false);
  const [socialBusy, setSocialBusy] = useState(false);
  const [socialEditingId, setSocialEditingId] = useState(null);
  const [socialDeletingId, setSocialDeletingId] = useState(null);
  const [socialError, setSocialError] = useState('');
  const [socialLoadError, setSocialLoadError] = useState('');
  const [socialNotice, setSocialNotice] = useState('');
  const [socialReload, setSocialReload] = useState(0);
  const [socialForm, setSocialForm] = useState({
    label: '',
    icon: '🔗',
    url: '',
    sortOrder: '0',
  });
  const socialFormRef = useRef(null);
  const [deliveryForm, setDeliveryForm] = useState({
    deliveryFee: '',
    freeDeliveryThreshold: '',
  });
  const [deliverySettingsLoading, setDeliverySettingsLoading] = useState(false);
  const [deliverySettingsBusy, setDeliverySettingsBusy] = useState(false);
  const [deliverySettingsError, setDeliverySettingsError] = useState('');
  const [deliverySettingsNotice, setDeliverySettingsNotice] = useState('');
  const [deliverySettingsReload, setDeliverySettingsReload] = useState(0);
  const [customerCareForm, setCustomerCareForm] = useState({
    halalCertificateUrl: '',
    contactPhone: '',
    whatsappUrl: '',
  });
  const [customerCareLoading, setCustomerCareLoading] = useState(false);
  const [customerCareBusy, setCustomerCareBusy] = useState(false);
  const [customerCareError, setCustomerCareError] = useState('');
  const [customerCareLoadError, setCustomerCareLoadError] = useState('');
  const [customerCareNotice, setCustomerCareNotice] = useState('');
  const [customerCareReload, setCustomerCareReload] = useState(0);
  const [customers, setCustomers] = useState([]);
  const [customersLoading, setCustomersLoading] = useState(false);
  const [customersError, setCustomersError] = useState('');
  const [customerSearchInput, setCustomerSearchInput] = useState('');
  const [customerSearch, setCustomerSearch] = useState('');
  const [customerPage, setCustomerPage] = useState(1);
  const [customerTotal, setCustomerTotal] = useState(0);
  const [customerTotalPages, setCustomerTotalPages] = useState(1);
  const [customersReload, setCustomersReload] = useState(0);
  const [orderStats, setOrderStats] = useState(null);
  const [statsLoading, setStatsLoading] = useState(true);
  const [statsError, setStatsError] = useState('');
  const [statsReload, setStatsReload] = useState(0);
  const [orders, setOrders] = useState([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [ordersError, setOrdersError] = useState('');
  const [ordersReload, setOrdersReload] = useState(0);
  const [ordersBusyId, setOrdersBusyId] = useState(null);
  const [datePreset, setDatePreset] = useState('today');
  const [dateRange, setDateRange] = useState(() => getPresetDateRange('today'));
  const [customDates, setCustomDates] = useState(() => getPresetDateRange('today'));

  useEffect(() => {
    if (activeSection !== 'social' || !auth?.token) return undefined;
    let active = true;
    fetchAdminSocialLinks(auth.token)
      .then((links) => {
        if (active) setSocialLinks(links);
      })
      .catch((error) => {
        if (active) setSocialLoadError(error instanceof Error ? error.message : 'Could not load social links.');
      })
      .finally(() => {
        if (active) setSocialLoading(false);
      });
    return () => {
      active = false;
    };
  }, [activeSection, auth?.token, socialReload]);

  useEffect(() => {
    if (activeSection !== 'delivery-settings' || !auth?.token) return undefined;
    let active = true;
    fetchAdminDeliverySettings(auth.token)
      .then((settings) => {
        if (!active) return;
        setDeliveryForm({
          deliveryFee: String(settings.deliveryFee),
          freeDeliveryThreshold: String(settings.freeDeliveryThreshold),
        });
      })
      .catch((error) => {
        if (active) {
          setDeliverySettingsError(error instanceof Error ? error.message : 'Could not load delivery settings.');
        }
      })
      .finally(() => {
        if (active) setDeliverySettingsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [activeSection, auth?.token, deliverySettingsReload]);

  useEffect(() => {
    if (activeSection !== 'customer-care' || !auth?.token) return undefined;
    let active = true;
    fetchAdminCustomerCareSettings(auth.token)
      .then((settings) => {
        if (active) setCustomerCareForm(settings);
      })
      .catch((error) => {
        if (active) {
          setCustomerCareLoadError(error instanceof Error ? error.message : 'Could not load Customer Care settings.');
        }
      })
      .finally(() => {
        if (active) setCustomerCareLoading(false);
      });
    return () => {
      active = false;
    };
  }, [activeSection, auth?.token, customerCareReload]);

  useEffect(() => {
    if (activeSection !== 'customers' || !auth?.token) return undefined;
    let active = true;
    fetchAdminCustomers(auth.token, { page: customerPage, search: customerSearch })
      .then((result) => {
        if (!active) return;
        setCustomers(result.customers);
        setCustomerPage(result.page);
        setCustomerTotal(result.total);
        setCustomerTotalPages(result.totalPages);
      })
      .catch((error) => {
        if (active) setCustomersError(error instanceof Error ? error.message : 'Could not load customers.');
      })
      .finally(() => {
        if (active) setCustomersLoading(false);
      });
    return () => {
      active = false;
    };
  }, [activeSection, auth?.token, customerPage, customerSearch, customersReload]);

  useEffect(() => {
    if (!auth?.token) return undefined;
    let active = true;
    fetchAdminOrderStats(auth.token)
      .then((stats) => {
        if (active) setOrderStats(stats);
      })
      .catch((error) => {
        if (active) setStatsError(error instanceof Error ? error.message : 'Could not load order statistics.');
      })
      .finally(() => {
        if (active) setStatsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [auth?.token, statsReload]);

  useEffect(() => {
    if (!auth?.token || !ORDER_SECTIONS.includes(activeSection)) return undefined;
    let active = true;
    const view = activeSection === 'orders' ? 'all' : activeSection;
    const filterDates = ['orders', 'delivery'].includes(activeSection) ? dateRange : null;
    fetchAdminOrders(auth.token, view, filterDates)
      .then((records) => {
        if (active) setOrders(records);
      })
      .catch((error) => {
        if (active) setOrdersError(error instanceof Error ? error.message : 'Could not load orders.');
      })
      .finally(() => {
        if (active) setOrdersLoading(false);
      });
    return () => {
      active = false;
    };
  }, [activeSection, auth?.token, dateRange, ordersReload]);

  if (!auth?.token) return <Navigate to="/admin/login" replace />;

  const updatePasswordField = (event) => {
    setPasswords((current) => ({ ...current, [event.target.name]: event.target.value }));
    setPasswordError('');
    setPasswordSuccess('');
  };

  const changePassword = async (event) => {
    event.preventDefault();
    setPasswordError('');
    setPasswordSuccess('');
    if (passwords.newPassword !== passwords.confirmPassword) {
      setPasswordError('New password and confirmation do not match.');
      return;
    }
    if (passwords.newPassword.length < 12) {
      setPasswordError('New password must be at least 12 characters.');
      return;
    }

    setPasswordBusy(true);
    try {
      const response = await fetch(apiUrl('/api/admin/auth/change-password'), {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          Authorization: `Bearer ${auth.token}`,
        },
        body: JSON.stringify({
          currentPassword: passwords.currentPassword,
          newPassword: passwords.newPassword,
        }),
      });

      let payload;
      try {
        payload = await response.json();
      } catch {
        throw new Error(`Password service returned an invalid response (${response.status})`);
      }
      if (!response.ok) {
        throw new Error(
          typeof payload?.message === 'string'
            ? payload.message
            : `Password change failed (${response.status})`
        );
      }

      setPasswords({ currentPassword: '', newPassword: '', confirmPassword: '' });
      setPasswordSuccess(payload.message || 'Password changed successfully.');
    } catch (error) {
      setPasswordError(error instanceof Error ? error.message : 'Unable to change password.');
    } finally {
      setPasswordBusy(false);
    }
  };

  const updateSocialField = (event) => {
    const { name, value } = event.target;
    setSocialForm((current) => ({
      ...current,
      [name]: value,
      ...(name === 'label' ? { icon: getSocialPlatformIcon(value) } : {}),
    }));
    setSocialError('');
    setSocialNotice('');
  };

  const resetSocialForm = () => {
    setSocialEditingId(null);
    setSocialForm({ label: '', icon: '🔗', url: '', sortOrder: '0' });
    setSocialError('');
  };

  const editSocialLink = (link) => {
    setSocialEditingId(link.id);
    setSocialForm({
      label: link.label,
      icon: getSocialPlatformIcon(link.label, link.icon),
      url: link.url,
      sortOrder: String(link.sortOrder),
    });
    setSocialError('');
    setSocialNotice('');
    socialFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const saveSocialLink = async (event) => {
    event.preventDefault();
    setSocialError('');
    setSocialNotice('');
    const sortOrder = Number(socialForm.sortOrder);
    if (!Number.isInteger(sortOrder) || sortOrder < 0 || sortOrder > 65535) {
      setSocialError('Display order must be between 0 and 65535.');
      return;
    }
    let parsedUrl;
    try {
      parsedUrl = new URL(socialForm.url);
    } catch {
      setSocialError('Enter a valid social link URL.');
      return;
    }
    if (!['http:', 'https:'].includes(parsedUrl.protocol)) {
      setSocialError('Social link URLs must use http or https.');
      return;
    }

    setSocialBusy(true);
    try {
      const details = {
        label: socialForm.label.trim(),
        icon: getSocialPlatformIcon(socialForm.label, socialForm.icon.trim()),
        url: parsedUrl.href,
        sortOrder,
      };
      if (socialEditingId === null) {
        const link = await createAdminSocialLink(auth.token, details);
        setSocialLinks((current) =>
          [...current, link].sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id)
        );
        resetSocialForm();
        setSocialNotice('Social link added to the website footer.');
      } else {
        const link = await updateAdminSocialLink(auth.token, socialEditingId, details);
        setSocialLinks((current) =>
          current.map((item) => item.id === link.id ? link : item)
            .sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id)
        );
        resetSocialForm();
        setSocialNotice('Social link updated in the website footer.');
      }
    } catch (error) {
      setSocialError(error instanceof Error ? error.message : 'Could not save social link.');
    } finally {
      setSocialBusy(false);
    }
  };

  const removeSocialLink = async (link) => {
    if (!window.confirm(`Remove the ${link.label} footer link?`)) return;
    setSocialError('');
    setSocialNotice('');
    setSocialDeletingId(link.id);
    try {
      await deleteAdminSocialLink(auth.token, link.id);
      setSocialLinks((current) => current.filter((item) => item.id !== link.id));
      if (socialEditingId === link.id) resetSocialForm();
      setSocialNotice('Social link removed from the website footer.');
    } catch (error) {
      setSocialError(error instanceof Error ? error.message : 'Could not remove social link.');
    } finally {
      setSocialDeletingId(null);
    }
  };

  const saveDeliverySettings = async (event) => {
    event.preventDefault();
    setDeliverySettingsError('');
    setDeliverySettingsNotice('');
    const deliveryFee = Number(deliveryForm.deliveryFee);
    const freeDeliveryThreshold = Number(deliveryForm.freeDeliveryThreshold);
    const validAmount = (value, raw) =>
      raw.trim() !== '' &&
      /^\d+$/.test(raw) &&
      Number.isInteger(value) &&
      value >= 0 &&
      value <= 1000000;
    if (
      !validAmount(deliveryFee, deliveryForm.deliveryFee) ||
      !validAmount(freeDeliveryThreshold, deliveryForm.freeDeliveryThreshold)
    ) {
      setDeliverySettingsError('Enter whole yen amounts between ¥0 and ¥1,000,000.');
      return;
    }

    setDeliverySettingsBusy(true);
    try {
      const settings = await saveAdminDeliverySettings(auth.token, {
        deliveryFee,
        freeDeliveryThreshold,
      });
      setDeliveryForm({
        deliveryFee: String(settings.deliveryFee),
        freeDeliveryThreshold: String(settings.freeDeliveryThreshold),
      });
      setDeliverySettingsNotice('Delivery pricing saved. New online orders will use these settings.');
    } catch (error) {
      setDeliverySettingsError(error instanceof Error ? error.message : 'Could not save delivery settings.');
    } finally {
      setDeliverySettingsBusy(false);
    }
  };

  const updateCustomerCareField = (event) => {
    setCustomerCareForm((current) => ({ ...current, [event.target.name]: event.target.value }));
    setCustomerCareError('');
    setCustomerCareNotice('');
  };

  const saveCustomerCareSettings = async (event) => {
    event.preventDefault();
    setCustomerCareError('');
    setCustomerCareNotice('');

    const certificateUrl = customerCareForm.halalCertificateUrl.trim();
    const contactPhone = customerCareForm.contactPhone.trim();
    const whatsappUrl = customerCareForm.whatsappUrl.trim();
    const isSecurePublicUrl = (value) => {
      if (!value) return true;
      try {
        const parsed = new URL(value);
        return parsed.protocol === 'https:' && parsed.hostname && !parsed.username && !parsed.password;
      } catch {
        return false;
      }
    };
    if (!isSecurePublicUrl(certificateUrl)) {
      setCustomerCareError('Enter a valid HTTPS URL for the Halal Certificate PDF.');
      return;
    }
    if (
      contactPhone.length > 32 ||
      (contactPhone && (!/^[+0-9().\-\s]+$/.test(contactPhone) || !/\d/.test(contactPhone)))
    ) {
      setCustomerCareError('Enter a valid contact phone number.');
      return;
    }
    if (!isSecurePublicUrl(whatsappUrl)) {
      setCustomerCareError('Enter a valid HTTPS WhatsApp URL.');
      return;
    }

    setCustomerCareBusy(true);
    try {
      const settings = await saveAdminCustomerCareSettings(auth.token, {
        halalCertificateUrl: certificateUrl,
        contactPhone,
        whatsappUrl,
      });
      setCustomerCareForm(settings);
      setCustomerCareNotice('Customer Care details saved to the website footer.');
    } catch (error) {
      setCustomerCareError(error instanceof Error ? error.message : 'Could not save Customer Care settings.');
    } finally {
      setCustomerCareBusy(false);
    }
  };

  const searchCustomers = (event) => {
    event.preventDefault();
    setCustomersError('');
    setCustomersLoading(true);
    setCustomerPage(1);
    setCustomerSearch(customerSearchInput.trim());
    setCustomersReload((current) => current + 1);
  };

  const refreshCustomers = () => {
    setCustomersError('');
    setCustomersLoading(true);
    setCustomersReload((current) => current + 1);
  };

  const showSection = (section) => {
    if (section === 'delivery-settings' && activeSection !== section) {
      setDeliverySettingsLoading(true);
      setDeliverySettingsError('');
      setDeliverySettingsNotice('');
    }
    if (section === 'customer-care' && activeSection !== section) {
      setCustomerCareLoading(true);
      setCustomerCareError('');
      setCustomerCareLoadError('');
      setCustomerCareNotice('');
    }
    if (section === 'customers') {
      setCustomersError('');
      setCustomersLoading(true);
      if (activeSection === section) {
        setCustomersReload((current) => current + 1);
      }
    }
    if (ORDER_SECTIONS.includes(section)) {
      setOrdersError('');
      setOrdersLoading(true);
      if (activeSection === section) {
        setOrdersReload((current) => current + 1);
      }
    }
    setActiveSection(section);
  };

  const refreshOrderList = () => {
    setOrdersError('');
    setOrdersLoading(true);
    setOrdersReload((current) => current + 1);
  };

  const selectDatePreset = (preset) => {
    setDatePreset(preset);
    if (preset === 'custom') return;

    const nextRange = getPresetDateRange(preset);
    setDateRange(nextRange);
    setCustomDates(nextRange);
    setOrdersError('');
    setOrdersLoading(true);
    setOrdersReload((current) => current + 1);
  };

  const applyCustomDateRange = (event) => {
    event.preventDefault();
    if (!customDates.from || !customDates.to || customDates.from > customDates.to) {
      setOrdersError('Choose a valid start and end date.');
      return;
    }
    setDateRange({ ...customDates });
    setOrdersError('');
    setOrdersLoading(true);
    setOrdersReload((current) => current + 1);
  };

  const refreshOrderStats = () => {
    setStatsError('');
    setStatsLoading(true);
    setStatsReload((current) => current + 1);
  };

  const changeOrderStatus = async (order, status) => {
    let reason = '';
    if (status === 'rejected' || status === 'cancelled') {
      const response = window.prompt(
        status === 'cancelled'
          ? 'Enter the reason for cancelling this order:'
          : 'Enter the reason for rejecting this order or delivery:'
      );
      if (response === null) return;
      reason = response.trim();
      if (!reason) {
        setOrdersError('A reason is required.');
        return;
      }
    }

    setOrdersError('');
    setOrdersBusyId(order.id);
    try {
      await updateAdminOrderStatus(auth.token, order.id, status, reason);
      refreshOrderList();
      refreshOrderStats();
    } catch (error) {
      setOrdersError(error instanceof Error ? error.message : 'Could not update order status.');
    } finally {
      setOrdersBusyId(null);
    }
  };

  const confirmOrderPayment = async (order) => {
    setOrdersError('');
    setOrdersBusyId(order.id);
    try {
      await markAdminOrderPaymentReceived(auth.token, order.id);
      refreshOrderList();
      refreshOrderStats();
    } catch (error) {
      setOrdersError(error instanceof Error ? error.message : 'Could not update payment status.');
    } finally {
      setOrdersBusyId(null);
    }
  };

  const menuItems = [
    { id: 'overview', label: 'Dashboard', icon: '📊' },
    { id: 'orders', label: 'Order Management', icon: '📦', count: orderStats?.statusCounts.all ?? '—' },
    { id: 'delivery', label: 'Delivery List', icon: '🚚', count: orderStats?.statusCounts.delivery ?? '—' },
    { id: 'pending', label: 'Pending List', icon: '⏳', count: orderStats?.statusCounts.pending ?? '—' },
    { id: 'rejected', label: 'Rejected / Delivery Failed', icon: '🚫', count: orderStats?.statusCounts.rejected ?? '—' },
    { id: 'delivery-settings', label: 'Delivery Settings', icon: '⚙️' },
    { id: 'customer-care', label: 'Customer Care', icon: '☎️' },
    { id: 'customers', label: 'Customer List', icon: '👥' },
    { id: 'social', label: 'Footer Social Links', icon: '🔗' },
    { id: 'password', label: 'Change Password', icon: '🔐' },
  ];

  const statCards = [
    {
      id: 'orders',
      label: "Today's Orders",
      icon: '📦',
      value: orderStats?.todayOrders ?? '—',
      note: 'Placed today · Japan time',
    },
    {
      id: 'delivery',
      label: "Today's Deliveries",
      icon: '🚚',
      value: orderStats?.todayDeliveries ?? '—',
      note: 'Completed today · Japan time',
    },
    {
      id: 'orders',
      label: 'COD Received Today',
      icon: '💴',
      value: orderStats ? formatYen(orderStats.todayReceived.cod.amount) : '—',
      note: `${orderStats?.todayReceived.cod.count ?? '—'} payments collected`,
    },
    {
      id: 'orders',
      label: 'PayPay Received Today',
      icon: '📱',
      value: orderStats ? formatYen(orderStats.todayReceived.paypay.amount) : '—',
      note: `${orderStats?.todayReceived.paypay.count ?? '—'} payments confirmed`,
    },
  ];

  const listSections = {
    orders: {
      title: 'Order Management',
      description: 'Confirm orders, update delivery progress, and record collected payments.',
      emptyMessage: 'No ecommerce orders yet. New storefront orders will appear here.',
    },
    delivery: {
      title: 'Delivery List',
      description: 'Successfully delivered ecommerce orders.',
      emptyMessage: 'No deliveries have been completed yet.',
    },
    pending: {
      title: 'Pending List',
      description: 'Orders awaiting confirmation, delivery, or payment collection.',
      emptyMessage: 'No pending orders.',
    },
    rejected: {
      title: 'Rejected / Delivery Not Successful',
      description: 'Every rejected order or failed delivery includes a recorded reason.',
      emptyMessage: 'No rejected orders or failed deliveries.',
    },
  };

  return (
    <div className="flex min-h-screen flex-col bg-slate-100 font-jp">
      <header className="flex items-center gap-3 px-5 py-3 text-white" style={{ background: 'var(--ink,#111827)' }}>
        <BrandLogo className="h-10 w-10 object-contain" />
        <strong className="text-sm">EC Control Panel</strong>
        <span className="ml-auto text-xs text-slate-300">
          👤 {auth.name}（{auth.role}）
        </span>
        <button
          type="button"
          onClick={() => {
            clearAdminAuth();
            location.href = absolutePath('/admin/login');
          }}
          className="inline-flex items-center gap-2 rounded-lg border border-red-400/40 bg-red-600 px-3 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-red-500 hover:shadow-md active:scale-95"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M10 17l5-5-5-5" />
            <path d="M15 12H3" />
            <path d="M12 3h7a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-7" />
          </svg>
          Logout
        </button>
      </header>
      <main className="w-full flex-1 p-4 sm:p-6 lg:p-8">
        <div role="note" className="mb-5 flex items-center gap-3 rounded-xl border-l-4 border-brand bg-brand-light px-4 py-3 text-sm font-semibold text-brand-dark shadow-soft">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand text-white shadow-sm" aria-hidden="true">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <rect x="4" y="4" width="16" height="12" rx="2" />
              <path d="M8 8h8M8 12h3M9 20v-4m6 4v-4m-4 4h4" />
            </svg>
          </span>
          <p className="m-0 leading-relaxed">Product management and inventory are handled from the POS register, not this EC Control Panel.</p>
        </div>

        <div className="grid gap-5 md:grid-cols-[280px_minmax(0,1fr)]">
          <nav aria-label="EC control panel menu" className="h-fit rounded-2xl bg-white p-3 shadow-soft">
            <p className="px-3 pb-2 pt-1 text-[10px] font-black uppercase tracking-widest text-slate-400">Menu</p>
            <div className="grid grid-cols-2 gap-2 md:flex md:flex-col">
              {menuItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    if (item.id === 'social' && activeSection !== 'social') {
                      setSocialLoading(true);
                      setSocialLoadError('');
                    }
                    showSection(item.id);
                  }}
                  aria-current={activeSection === item.id ? 'page' : undefined}
                  className={`flex min-h-11 items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-bold transition ${
                    activeSection === item.id
                      ? 'bg-brand text-white shadow-sm'
                      : 'text-slate-600 hover:bg-brand-light hover:text-brand-dark'
                  }`}
                >
                  <span aria-hidden="true">{item.icon}</span>
                  <span className="min-w-0 flex-1 md:whitespace-nowrap">{item.label}</span>
                  {item.count !== undefined && (
                    <span className={`rounded-full px-2 py-0.5 text-[10px] ${
                      activeSection === item.id ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-500'
                    }`}>
                      {item.count}
                    </span>
                  )}
                </button>
              ))}
            </div>
          </nav>

          <section className="min-w-0">
            {activeSection === 'overview' && (
              <>
                <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <h1 className="text-2xl font-black text-slate-800">Dashboard Overview</h1>
                    <p className="mt-1 text-sm text-slate-500">Today’s EC orders, deliveries, and received payments.</p>
                  </div>
                  <button
                    type="button"
                    onClick={refreshOrderStats}
                    disabled={statsLoading}
                    className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50 disabled:opacity-50"
                  >
                    {statsLoading ? 'Refreshing…' : 'Refresh'}
                  </button>
                </div>
                <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                  {statCards.map((stat) => (
                    <button
                      key={stat.label}
                      type="button"
                      onClick={() => showSection(stat.id)}
                      className="rounded-2xl border border-slate-100 bg-white p-5 text-left shadow-soft transition hover:-translate-y-0.5 hover:shadow-card"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-500">{stat.label}</span>
                        <span className="text-xl" aria-hidden="true">{stat.icon}</span>
                      </div>
                      <strong className="mt-3 block text-3xl font-black text-slate-800">
                        {statsLoading && orderStats === null ? '…' : stat.value}
                      </strong>
                      <span className="mt-1 block text-[11px] text-slate-400">{stat.note}</span>
                    </button>
                  ))}
                </div>
                {statsError && (
                  <p role="alert" className="mb-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
                    {statsError}
                  </p>
                )}
                <div className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm leading-relaxed text-blue-900">
                  COD is counted only after delivery and cash collection. PayPay is counted after staff confirms receipt. All “today” figures use Japan time. Online orders reserve stock from the main branch, reducing POS inventory; cancelled or rejected orders restore the reserved stock.
                </div>
              </>
            )}

            {listSections[activeSection] && (
              <>
                <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <h1 className="text-2xl font-black text-slate-800">{listSections[activeSection].title}</h1>
                    <p className="mt-1 text-sm text-slate-500">{listSections[activeSection].description}</p>
                  </div>
                  <button
                    type="button"
                    onClick={refreshOrderList}
                    disabled={ordersLoading}
                    className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50 disabled:opacity-50"
                  >
                    {ordersLoading ? 'Refreshing…' : 'Refresh'}
                  </button>
                </div>
                {['orders', 'delivery'].includes(activeSection) && (
                  <div className="mb-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-soft">
                    <div className="flex flex-wrap gap-2" role="group" aria-label="Filter orders by date">
                      {[
                        ['today', 'Today'],
                        ['week', 'This week'],
                        ['month', 'This month'],
                        ['lastMonth', 'Last month'],
                        ['custom', 'Custom'],
                      ].map(([preset, label]) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => selectDatePreset(preset)}
                          aria-pressed={datePreset === preset}
                          className={`rounded-lg px-3 py-2 text-xs font-bold transition ${
                            datePreset === preset
                              ? 'bg-brand text-white shadow-sm'
                              : 'border border-slate-200 text-slate-600 hover:bg-slate-50'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                    {datePreset === 'custom' && (
                      <form onSubmit={applyCustomDateRange} className="mt-3 flex flex-wrap items-end gap-3">
                        <label className="grid gap-1 text-xs font-bold text-slate-600">
                          From
                          <input
                            type="date"
                            required
                            value={customDates.from}
                            onChange={(event) => setCustomDates((current) => ({ ...current, from: event.target.value }))}
                            className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal"
                          />
                        </label>
                        <label className="grid gap-1 text-xs font-bold text-slate-600">
                          To
                          <input
                            type="date"
                            required
                            value={customDates.to}
                            onChange={(event) => setCustomDates((current) => ({ ...current, to: event.target.value }))}
                            className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal"
                          />
                        </label>
                        <button
                          type="submit"
                          disabled={ordersLoading}
                          className="rounded-lg bg-brand px-4 py-2.5 text-xs font-bold text-white hover:bg-brand-dark disabled:opacity-50"
                        >
                          Apply dates
                        </button>
                      </form>
                    )}
                    <p className="mb-0 mt-3 text-[11px] text-slate-500">
                      {activeSection === 'delivery' ? 'Filtered by delivery completion date' : 'Filtered by order date'} · Japan time · Showing up to 100 results ({dateRange.from} to {dateRange.to})
                    </p>
                  </div>
                )}
                {ordersError && (
                  <p role="alert" className="mb-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
                    {ordersError}
                  </p>
                )}
                {ordersLoading && (
                  <p role="status" className="rounded-xl bg-white px-4 py-8 text-center text-sm text-slate-500 shadow-soft">
                    Loading orders…
                  </p>
                )}
                {!ordersLoading && orders.length === 0 && (
                  <p role="status" className="rounded-xl bg-white px-4 py-12 text-center text-sm text-slate-500 shadow-soft">
                    {listSections[activeSection].emptyMessage}
                  </p>
                )}
                {!ordersLoading && orders.length > 0 && (
                  <div className="space-y-4">
                    {orders.map((order) => {
                      const statusActions = ({
                        pending: [['confirmed', 'Confirm order'], ['rejected', 'Reject order'], ['cancelled', 'Cancel order']],
                        confirmed: [['out_for_delivery', 'Mark out for delivery'], ['rejected', 'Reject order'], ['cancelled', 'Cancel order']],
                        out_for_delivery: [['delivered', 'Mark delivered'], ['rejected', 'Mark delivery failed']],
                      }[order.status] || []).filter(([status]) =>
                        !['rejected', 'cancelled'].includes(status) || order.paymentStatus !== 'received'
                      );
                      const canConfirmPayment =
                        order.paymentStatus === 'pending' &&
                        !['rejected', 'cancelled'].includes(order.status) &&
                        (order.paymentMethod === 'paypay' || order.status === 'delivered');

                      return (
                        <article key={order.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-soft sm:p-5">
                          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-3">
                            <div>
                              <h2 className="m-0 text-sm font-black text-slate-800">{order.orderNo}</h2>
                              <p className="mb-0 mt-1 text-xs text-slate-500">Placed {formatOrderDate(order.createdAt)}</p>
                            </div>
                            <span className={`rounded-full px-3 py-1 text-[11px] font-bold ${
                              ['rejected', 'cancelled'].includes(order.status)
                                ? 'bg-red-100 text-red-700'
                                : order.status === 'delivered'
                                  ? 'bg-emerald-100 text-emerald-700'
                                  : 'bg-amber-100 text-amber-800'
                            }`}>
                              {orderStatusLabel[order.status] || order.status}
                            </span>
                          </div>

                          <div className="grid gap-4 py-4 md:grid-cols-2">
                            <div className="space-y-1 text-xs text-slate-600">
                              <p className="m-0 font-bold text-slate-800">{order.customerName}</p>
                              <p className="m-0">{order.phone} · {order.email}</p>
                              <p className="m-0">{order.postalCode} · {order.address}</p>
                              {order.deliveredAt && (
                                <p className="m-0 pt-1 text-emerald-700">Delivered {formatOrderDate(order.deliveredAt)}</p>
                              )}
                              {order.rejectionReason && (
                                <p className="m-0 rounded-lg bg-red-50 px-3 py-2 text-red-700">
                                  <strong>Reason:</strong> {order.rejectionReason}
                                </p>
                              )}
                            </div>
                            <div className="space-y-2 text-xs">
                              <div className="flex justify-between gap-3 text-slate-600">
                                <span>{paymentMethodLabel[order.paymentMethod] || order.paymentMethod}</span>
                                <span className={order.paymentStatus === 'received' ? 'font-bold text-emerald-700' : 'font-bold text-amber-700'}>
                                  {order.paymentStatus === 'received' ? 'Received' : 'Payment pending'}
                                </span>
                              </div>
                              {order.items.map((item, index) => (
                                <div key={`${order.id}-${index}`} className="flex justify-between gap-3 text-slate-600">
                                  <span className="min-w-0 truncate">{item.name} × {item.qty}</span>
                                  <span className="shrink-0">{formatYen(item.lineTotal)}</span>
                                </div>
                              ))}
                              <div className="border-t border-slate-100 pt-2 text-slate-500">
                                <div className="flex justify-between"><span>Subtotal</span><span>{formatYen(order.subtotal)}</span></div>
                                <div className="flex justify-between"><span>Delivery</span><span>{order.deliveryFee ? formatYen(order.deliveryFee) : 'Free'}</span></div>
                                <div className="mt-1 flex justify-between text-sm font-black text-slate-800"><span>Total</span><span>{formatYen(order.total)}</span></div>
                              </div>
                            </div>
                          </div>

                          {(statusActions.length > 0 || canConfirmPayment) && (
                            <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-3">
                              {statusActions.map(([status, label]) => (
                                <button
                                  key={status}
                                  type="button"
                                  onClick={() => changeOrderStatus(order, status)}
                                  disabled={ordersBusyId !== null}
                                  className={`rounded-lg px-3 py-2 text-xs font-bold disabled:opacity-50 ${
                                    ['rejected', 'cancelled'].includes(status)
                                      ? 'border border-red-200 text-red-700 hover:bg-red-50'
                                      : 'bg-brand text-white hover:bg-brand-dark'
                                  }`}
                                >
                                  {ordersBusyId === order.id ? 'Saving…' : label}
                                </button>
                              ))}
                              {canConfirmPayment && (
                                <button
                                  type="button"
                                  onClick={() => confirmOrderPayment(order)}
                                  disabled={ordersBusyId !== null}
                                  className="rounded-lg border border-emerald-200 px-3 py-2 text-xs font-bold text-emerald-700 hover:bg-emerald-50 disabled:opacity-50"
                                >
                                  {ordersBusyId === order.id
                                    ? 'Saving…'
                                    : order.paymentMethod === 'cod'
                                      ? 'Mark COD collected'
                                      : 'Confirm PayPay received'}
                                </button>
                              )}
                            </div>
                          )}
                        </article>
                      );
                    })}
                  </div>
                )}
              </>
            )}

            {activeSection === 'customers' && (
              <div className="space-y-5">
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <h1 className="text-2xl font-black text-slate-800">Customer List</h1>
                    <p className="mt-1 text-sm text-slate-500">Registered website customers and account status.</p>
                  </div>
                  <button
                    type="button"
                    onClick={refreshCustomers}
                    disabled={customersLoading}
                    className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50 disabled:opacity-50"
                  >
                    {customersLoading ? 'Loading…' : 'Refresh'}
                  </button>
                </div>

                <form onSubmit={searchCustomers} className="flex flex-wrap gap-2 rounded-2xl bg-white p-4 shadow-soft">
                  <label htmlFor="customer-search" className="sr-only">Search customers by name or email</label>
                  <input
                    id="customer-search"
                    type="search"
                    value={customerSearchInput}
                    onChange={(event) => setCustomerSearchInput(event.target.value)}
                    maxLength={120}
                    placeholder="Search name or email…"
                    className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand-light"
                  />
                  <button
                    type="submit"
                    disabled={customersLoading}
                    className="rounded-lg bg-brand px-4 py-2.5 text-xs font-bold text-white hover:bg-brand-dark disabled:opacity-50"
                  >
                    Search
                  </button>
                </form>

                {customersError && (
                  <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
                    {customersError}
                  </p>
                )}
                {customersLoading && (
                  <p role="status" className="rounded-xl bg-white px-4 py-8 text-center text-sm text-slate-500 shadow-soft">
                    Loading customers…
                  </p>
                )}
                {!customersLoading && !customersError && customerTotal === 0 && (
                  <p role="status" className="rounded-xl bg-white px-4 py-12 text-center text-sm text-slate-500 shadow-soft">
                    {customerSearch ? 'No customers match your search.' : 'No website customers have registered yet.'}
                  </p>
                )}
                {!customersLoading && !customersError && customers.length > 0 && (
                  <div className="overflow-hidden rounded-2xl bg-white shadow-soft">
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[640px] text-left text-sm">
                        <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
                          <tr>
                            <th scope="col" className="px-4 py-3 font-bold">Customer</th>
                            <th scope="col" className="px-4 py-3 font-bold">Email</th>
                            <th scope="col" className="px-4 py-3 font-bold">Status</th>
                            <th scope="col" className="px-4 py-3 font-bold">Registered</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {customers.map((customer) => (
                            <tr key={customer.id} className="text-slate-700">
                              <td className="px-4 py-3 font-semibold">{customer.name}</td>
                              <td className="px-4 py-3">{customer.email}</td>
                              <td className="px-4 py-3">
                                <span className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${
                                  customer.isActive ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'
                                }`}>
                                  {customer.isActive ? 'Active' : 'Inactive'}
                                </span>
                              </td>
                              <td className="px-4 py-3 text-xs text-slate-500">{customer.createdAt.slice(0, 10)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-4 py-3">
                      <span className="text-xs text-slate-500">
                        Showing {(customerPage - 1) * 25 + 1}–{Math.min(customerPage * 25, customerTotal)} of {customerTotal}
                      </span>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setCustomersError('');
                            setCustomersLoading(true);
                            setCustomerPage((page) => Math.max(1, page - 1));
                          }}
                          disabled={customersLoading || customerPage <= 1}
                          className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          Previous
                        </button>
                        <span className="self-center text-xs text-slate-500">Page {customerPage} of {customerTotalPages}</span>
                        <button
                          type="button"
                          onClick={() => {
                            setCustomersError('');
                            setCustomersLoading(true);
                            setCustomerPage((page) => Math.min(customerTotalPages, page + 1));
                          }}
                          disabled={customersLoading || customerPage >= customerTotalPages}
                          className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          Next
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {activeSection === 'delivery-settings' && (
              <div className="space-y-5">
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <h1 className="text-2xl font-black text-slate-800">Delivery Settings</h1>
                    <p className="mt-1 text-sm text-slate-500">Set the delivery fee and free-delivery threshold for all online orders.</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setDeliverySettingsLoading(true);
                      setDeliverySettingsError('');
                      setDeliverySettingsReload((current) => current + 1);
                    }}
                    disabled={deliverySettingsLoading || deliverySettingsBusy}
                    className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50 disabled:opacity-50"
                  >
                    {deliverySettingsLoading ? 'Loading…' : 'Refresh'}
                  </button>
                </div>

                {deliverySettingsLoading && (
                  <p role="status" className="rounded-xl bg-white px-4 py-8 text-center text-sm text-slate-500 shadow-soft">
                    Loading saved delivery settings…
                  </p>
                )}
                {!deliverySettingsLoading && deliverySettingsError && (
                  <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
                    {deliverySettingsError}
                  </p>
                )}
                {!deliverySettingsLoading && !deliverySettingsError && (
                  <form className="max-w-2xl rounded-2xl bg-white p-5 shadow-soft sm:p-6" onSubmit={saveDeliverySettings}>
                    <h2 className="mb-2 text-base font-black text-slate-800">Online delivery pricing</h2>
                    <p className="mb-5 text-xs leading-relaxed text-slate-500">
                      These global settings apply to every branch. Existing orders keep their saved totals; only new orders use updated pricing.
                    </p>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <label className="block">
                        <span className="text-xs font-bold text-slate-600">Delivery fee (¥)</span>
                        <input
                          type="number"
                          name="deliveryFee"
                          value={deliveryForm.deliveryFee}
                          onChange={(event) => {
                            setDeliveryForm((current) => ({ ...current, deliveryFee: event.target.value }));
                            setDeliverySettingsError('');
                            setDeliverySettingsNotice('');
                          }}
                          min="0"
                          max="1000000"
                          step="1"
                          required
                          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand-light"
                        />
                      </label>
                      <label className="block">
                        <span className="text-xs font-bold text-slate-600">Free delivery from (¥)</span>
                        <input
                          type="number"
                          name="freeDeliveryThreshold"
                          value={deliveryForm.freeDeliveryThreshold}
                          onChange={(event) => {
                            setDeliveryForm((current) => ({ ...current, freeDeliveryThreshold: event.target.value }));
                            setDeliverySettingsError('');
                            setDeliverySettingsNotice('');
                          }}
                          min="0"
                          max="1000000"
                          step="1"
                          required
                          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand-light"
                        />
                      </label>
                    </div>
                    {deliverySettingsError && (
                      <p role="alert" className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm font-medium text-red-700">
                        {deliverySettingsError}
                      </p>
                    )}
                    {deliverySettingsNotice && (
                      <p role="status" className="mt-4 rounded-lg bg-emerald-50 px-3 py-2 text-sm font-medium text-emerald-700">
                        {deliverySettingsNotice}
                      </p>
                    )}
                    <button
                      type="submit"
                      disabled={deliverySettingsBusy}
                      className="mt-5 inline-flex items-center justify-center rounded-xl bg-brand px-5 py-2.5 text-sm font-bold text-white shadow-md transition hover:bg-brand-dark hover:shadow-lg disabled:cursor-wait disabled:opacity-60"
                    >
                      {deliverySettingsBusy ? 'Saving…' : 'Save delivery settings'}
                    </button>
                  </form>
                )}
              </div>
            )}

            {activeSection === 'customer-care' && (
              <div className="space-y-5">
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <h1 className="text-2xl font-black text-slate-800">Customer Care</h1>
                    <p className="mt-1 text-sm text-slate-500">Manage the certificate, phone number and WhatsApp link shown in the website footer.</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setCustomerCareLoading(true);
                      setCustomerCareError('');
                      setCustomerCareLoadError('');
                      setCustomerCareNotice('');
                      setCustomerCareReload((current) => current + 1);
                    }}
                    disabled={customerCareLoading || customerCareBusy}
                    className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50 disabled:opacity-50"
                  >
                    {customerCareLoading ? 'Loading…' : 'Refresh'}
                  </button>
                </div>

                {customerCareLoading && (
                  <p role="status" className="rounded-xl bg-white px-4 py-8 text-center text-sm text-slate-500 shadow-soft">
                    Loading saved Customer Care details…
                  </p>
                )}
                {!customerCareLoading && customerCareLoadError && (
                  <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
                    {customerCareLoadError}
                  </p>
                )}
                {!customerCareLoading && !customerCareLoadError && (
                  <form className="max-w-2xl rounded-2xl bg-white p-5 shadow-soft sm:p-6" onSubmit={saveCustomerCareSettings}>
                    <div className="space-y-4">
                      <label className="block">
                        <span className="text-xs font-bold text-slate-600">Halal Certificate PDF URL</span>
                        <input
                          type="url"
                          name="halalCertificateUrl"
                          value={customerCareForm.halalCertificateUrl}
                          onChange={updateCustomerCareField}
                          placeholder="https://example.com/halal-certificate.pdf"
                          maxLength={2048}
                          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand-light"
                        />
                        <span className="mt-1 block text-[11px] text-slate-500">Use a public HTTPS link. Leave blank to hide it from the footer.</span>
                      </label>
                      <label className="block">
                        <span className="text-xs font-bold text-slate-600">Contact phone number</span>
                        <input
                          type="tel"
                          name="contactPhone"
                          value={customerCareForm.contactPhone}
                          onChange={updateCustomerCareField}
                          placeholder="+81 80-1234-5678"
                          maxLength={32}
                          autoComplete="tel"
                          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand-light"
                        />
                        <span className="mt-1 block text-[11px] text-slate-500">Leave blank to hide the phone link.</span>
                      </label>
                      <label className="block">
                        <span className="text-xs font-bold text-slate-600">WhatsApp Support URL</span>
                        <input
                          type="url"
                          name="whatsappUrl"
                          value={customerCareForm.whatsappUrl}
                          onChange={updateCustomerCareField}
                          placeholder="https://wa.me/..."
                          maxLength={2048}
                          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand-light"
                        />
                        <span className="mt-1 block text-[11px] text-slate-500">Use a public HTTPS WhatsApp link. Leave blank to hide it.</span>
                      </label>
                    </div>
                    {customerCareError && (
                      <p role="alert" className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm font-medium text-red-700">
                        {customerCareError}
                      </p>
                    )}
                    {customerCareNotice && (
                      <p role="status" className="mt-4 rounded-lg bg-emerald-50 px-3 py-2 text-sm font-medium text-emerald-700">
                        {customerCareNotice}
                      </p>
                    )}
                    <button
                      type="submit"
                      disabled={customerCareBusy}
                      className="mt-5 inline-flex items-center justify-center rounded-xl bg-brand px-5 py-2.5 text-sm font-bold text-white shadow-md transition hover:bg-brand-dark hover:shadow-lg disabled:cursor-wait disabled:opacity-60"
                    >
                      {customerCareBusy ? 'Saving…' : 'Save Customer Care details'}
                    </button>
                  </form>
                )}
              </div>
            )}

            {activeSection === 'password' && (
              <div className="max-w-xl rounded-2xl bg-white p-6 shadow-card sm:p-8">
                <div className="mb-6 flex items-center gap-3">
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-700 ring-1 ring-emerald-100">
                    <svg className="h-6 w-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <rect x="4" y="10" width="16" height="11" rx="2" />
                      <path d="M8 10V7a4 4 0 0 1 8 0v3m-4 5v2" />
                    </svg>
                  </span>
                  <div>
                    <h1 className="text-xl font-black text-slate-800">Change Password</h1>
                    <p className="mt-1 text-sm text-slate-500">Update your EC Control Panel password.</p>
                  </div>
                </div>
                <form className="space-y-4" onSubmit={changePassword}>
                  {[
                    ['currentPassword', 'Current password', 'current-password'],
                    ['newPassword', 'New password', 'new-password'],
                    ['confirmPassword', 'Confirm new password', 'new-password'],
                  ].map(([name, label, autoComplete]) => (
                    <label key={name} className="block">
                      <span className="text-xs font-bold text-slate-600">{label}</span>
                      <span className="relative mt-1 block">
                        <svg className="pointer-events-none absolute left-3 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-slate-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <rect x="4" y="10" width="16" height="11" rx="2" />
                          <path d="M8 10V7a4 4 0 0 1 8 0v3" />
                        </svg>
                        <input
                          type={visiblePasswords[name] ? 'text' : 'password'}
                          name={name}
                          value={passwords[name]}
                          onChange={updatePasswordField}
                          autoComplete={autoComplete}
                          required
                          maxLength={name === 'currentPassword' ? 128 : 72}
                          minLength={name === 'currentPassword' ? undefined : 12}
                          className="w-full rounded-lg border border-slate-300 py-2.5 pl-10 pr-11 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand-light"
                        />
                        <button
                          type="button"
                          onClick={() => setVisiblePasswords((visible) => ({
                            ...visible,
                            [name]: !visible[name],
                          }))}
                          aria-label={`${visiblePasswords[name] ? 'Hide' : 'Show'} ${label.toLowerCase()}`}
                          aria-pressed={visiblePasswords[name]}
                          title={`${visiblePasswords[name] ? 'Hide' : 'Show'} ${label.toLowerCase()}`}
                          className="absolute right-2 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-brand focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand"
                        >
                          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            {visiblePasswords[name] ? (
                              <>
                                <path d="M3 3l18 18" />
                                <path d="M10.6 10.6a2 2 0 0 0 2.8 2.8" />
                                <path d="M9.9 5.2A11 11 0 0 1 12 5c6.5 0 10 7 10 7a15.8 15.8 0 0 1-4 4.8" />
                                <path d="M6.6 6.6C3.8 8.2 2 12 2 12s3.5 7 10 7c1.4 0 2.7-.3 3.8-.8" />
                              </>
                            ) : (
                              <>
                                <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" />
                                <circle cx="12" cy="12" r="3" />
                              </>
                            )}
                          </svg>
                        </button>
                      </span>
                    </label>
                  ))}
                  <p className="text-[11px] text-slate-500">New password must be 12-72 characters.</p>
                  {passwordError && (
                    <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm font-medium text-red-700">
                      {passwordError}
                    </p>
                  )}
                  {passwordSuccess && (
                    <p role="status" className="rounded-lg bg-emerald-50 px-3 py-2 text-sm font-medium text-emerald-700">
                      {passwordSuccess}
                    </p>
                  )}
                  <button
                    type="submit"
                    disabled={passwordBusy}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-brand px-4 py-3 text-sm font-bold text-white shadow-md transition hover:bg-brand-dark hover:shadow-lg disabled:cursor-wait disabled:opacity-60"
                  >
                    {passwordBusy ? 'Updating password…' : 'Update password'}
                  </button>
                </form>
              </div>
            )}

            {activeSection === 'social' && (
              <div className="space-y-5">
                <div>
                  <h1 className="text-2xl font-black text-slate-800">Footer Social Links</h1>
                  <p className="mt-1 text-sm text-slate-500">Add, edit, or remove the social links shown in the public website footer.</p>
                </div>

                <form ref={socialFormRef} id="social-link-form" className="rounded-2xl bg-white p-5 shadow-soft sm:p-6" onSubmit={saveSocialLink}>
                  <h2 className="mb-4 text-base font-black text-slate-800">{socialEditingId === null ? 'Add a social link' : 'Edit social link'}</h2>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <label className="block">
                      <span className="text-xs font-bold text-slate-600">Platform name</span>
                      <input
                        name="label"
                        value={socialForm.label}
                        onChange={updateSocialField}
                        placeholder="e.g. Instagram"
                        maxLength={80}
                        required
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand-light"
                      />
                    </label>
                    <label className="block">
                      <span className="text-xs font-bold text-slate-600">Platform icon (automatic)</span>
                      <span className="mt-1 flex min-h-10 w-full items-center rounded-lg border border-slate-300 bg-slate-50 px-3">
                        <SocialPlatformIcon
                          label={socialForm.label}
                          fallback={socialForm.icon}
                          className="h-5 w-5"
                        />
                      </span>
                      <span id="social-icon-hint" className="mt-1 block text-[11px] font-normal text-slate-500">
                        Brand logo selected automatically from the platform name.
                      </span>
                    </label>
                    <label className="block sm:col-span-2">
                      <span className="text-xs font-bold text-slate-600">Social profile URL</span>
                      <input
                        type="url"
                        name="url"
                        value={socialForm.url}
                        onChange={updateSocialField}
                        placeholder="https://..."
                        maxLength={2048}
                        required
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand-light"
                      />
                    </label>
                    <label className="block">
                      <span className="text-xs font-bold text-slate-600">Display order</span>
                      <input
                        type="number"
                        name="sortOrder"
                        value={socialForm.sortOrder}
                        onChange={updateSocialField}
                        min="0"
                        max="65535"
                        step="1"
                        required
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand-light"
                      />
                    </label>
                  </div>
                  {socialError && (
                    <p role="alert" className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm font-medium text-red-700">
                      {socialError}
                    </p>
                  )}
                  {socialNotice && (
                    <p role="status" className="mt-4 rounded-lg bg-emerald-50 px-3 py-2 text-sm font-medium text-emerald-700">
                      {socialNotice}
                    </p>
                  )}
                  <button
                    type="submit"
                    disabled={socialBusy}
                    className="mt-4 inline-flex items-center justify-center rounded-xl bg-brand px-5 py-2.5 text-sm font-bold text-white shadow-md transition hover:bg-brand-dark hover:shadow-lg disabled:cursor-wait disabled:opacity-60"
                  >
                    {socialBusy ? 'Saving…' : socialEditingId === null ? 'Add social link' : 'Save changes'}
                  </button>
                  {socialEditingId !== null && (
                    <button
                      type="button"
                      onClick={resetSocialForm}
                      disabled={socialBusy}
                      className="ml-2 mt-4 inline-flex items-center justify-center rounded-xl border border-slate-300 px-5 py-2.5 text-sm font-bold text-slate-600 transition hover:bg-slate-50 disabled:opacity-60"
                    >
                      Cancel
                    </button>
                  )}
                </form>

                <section className="rounded-2xl bg-white p-5 shadow-soft sm:p-6" aria-labelledby="saved-social-links">
                  <div className="mb-4 flex items-center justify-between gap-3">
                    <h2 id="saved-social-links" className="text-base font-black text-slate-800">Current footer links</h2>
                    <button
                      type="button"
                      onClick={() => {
                        setSocialLoading(true);
                        setSocialLoadError('');
                        setSocialReload((current) => current + 1);
                      }}
                      disabled={socialLoading}
                      className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50 disabled:opacity-50"
                    >
                      Refresh
                    </button>
                  </div>
                  {socialLoading && <p role="status" className="m-0 text-sm text-slate-500">Loading saved social links…</p>}
                  {!socialLoading && !socialLoadError && socialLinks.length === 0 && (
                    <p className="m-0 rounded-lg bg-slate-50 px-4 py-6 text-center text-sm text-slate-500">
                      No social links yet. Add one above to show it in the website footer.
                    </p>
                  )}
                  {!socialLoading && socialLinks.length > 0 && (
                    <div className="divide-y divide-slate-100">
                      {socialLinks.map((link) => (
                        <div key={link.id} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
                          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-light text-xl" aria-hidden="true">
                            <SocialPlatformIcon
                              label={link.label}
                              fallback={link.icon}
                              className="h-5 w-5"
                            />
                          </span>
                          <div className="min-w-0 flex-1">
                            <strong className="block text-sm text-slate-800">{link.label}</strong>
                            <a
                              className="block truncate text-xs text-brand-dark underline underline-offset-2"
                              href={link.url}
                              target="_blank"
                              rel="noopener noreferrer"
                            >
                              {link.url}
                            </a>
                          </div>
                          <button
                            type="button"
                            onClick={() => editSocialLink(link)}
                            disabled={socialBusy || socialDeletingId === link.id}
                            aria-label={`Edit ${link.label} link`}
                            className="rounded-lg border border-brand/30 px-3 py-2 text-xs font-bold text-brand-dark transition hover:bg-brand-light disabled:opacity-50"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => removeSocialLink(link)}
                            disabled={socialBusy || socialDeletingId === link.id}
                            aria-label={`Remove ${link.label} link`}
                            className="rounded-lg border border-red-200 px-3 py-2 text-xs font-bold text-red-700 transition hover:bg-red-50 disabled:opacity-50"
                          >
                            {socialDeletingId === link.id ? 'Removing…' : 'Remove'}
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                  {!socialLoading && socialLoadError && (
                    <p role="alert" className="m-0 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
                      {socialLoadError}
                    </p>
                  )}
                </section>
              </div>
            )}
          </section>
        </div>
      </main>
      <footer className="flex flex-wrap items-center justify-between gap-2 bg-[#0b2d22] px-5 py-3.5 text-[12.5px] text-[#8fb5a8]">
        <span>© {COPYRIGHT_YEAR} Nagoya Cravings</span>
        <span className="whitespace-nowrap">
          Developed by{' '}
          <a
            className="font-bold text-white underline decoration-white/40 underline-offset-2 hover:text-brand-soft"
            href="https://a2technologiesbd.com/"
            target="_blank"
            rel="noopener noreferrer"
          >
            A2 Technologies
          </a>
        </span>
      </footer>
    </div>
  );
}
