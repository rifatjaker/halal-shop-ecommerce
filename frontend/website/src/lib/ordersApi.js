import { apiUrl } from '../base';

async function request(path, { token, method = 'GET', body } = {}) {
  const headers = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;

  const response = await fetch(apiUrl(path), {
    method,
    headers,
    cache: 'no-store',
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });

  let payload;
  try {
    payload = await response.json();
  } catch {
    throw new Error(`Order API returned an invalid response (${response.status})`);
  }
  if (!response.ok) {
    throw new Error(
      typeof payload?.message === 'string'
        ? payload.message
        : `Order request failed (${response.status})`
    );
  }
  return payload;
}

export async function createEcommerceOrder(order, token) {
  const payload = await request('/api/ecommerce/orders', { token, method: 'POST', body: order });
  if (
    typeof payload?.order?.orderNo !== 'string' ||
    !Number.isInteger(payload.order.total) ||
    typeof payload.order.customerName !== 'string' ||
    typeof payload.order.email !== 'string' ||
    typeof payload.order.createdAt !== 'string' ||
    typeof payload.order.trackingUrl !== 'string' ||
    typeof payload.order.emailSent !== 'boolean' ||
    !Array.isArray(payload.order.items) ||
    payload.order.items.some((item) =>
      typeof item?.name !== 'string' ||
      !Number.isInteger(item.qty) ||
      !Number.isInteger(item.unitPrice) ||
      !Number.isInteger(item.lineTotal)
    ) ||
    !Number.isInteger(payload.order.itemCount) ||
    !['cod', 'paypay'].includes(payload.order.paymentMethod) ||
    payload.order.status !== 'pending' ||
    payload.order.paymentStatus !== 'pending'
  ) {
    throw new Error('Order API returned an invalid order');
  }
  return payload.order;
}

export async function fetchOrderTracking(token) {
  const payload = await request(`/api/ecommerce/orders/track?token=${encodeURIComponent(token)}`);
  if (
    typeof payload?.order?.orderNo !== 'string' ||
    !['pending', 'confirmed', 'out_for_delivery', 'delivered', 'rejected', 'cancelled'].includes(payload.order.status) ||
    !['cod', 'paypay'].includes(payload.order.paymentMethod) ||
    !['pending', 'received'].includes(payload.order.paymentStatus) ||
    typeof payload.order.createdAt !== 'string' ||
    typeof payload.order.updatedAt !== 'string'
  ) {
    throw new Error('Order tracking API returned an invalid response');
  }
  return payload.order;
}

export async function fetchAdminOrderStats(token) {
  const payload = await request('/api/admin/orders/stats', { token });
  const methods = payload?.todayReceived;
  const counts = payload?.statusCounts;
  if (
    !Number.isInteger(payload?.todayOrders) ||
    !Number.isInteger(payload?.todayDeliveries) ||
    !['cod', 'paypay'].every((method) =>
      Number.isInteger(methods?.[method]?.amount) &&
      Number.isInteger(methods?.[method]?.count)
    ) ||
    !['all', 'pending', 'delivery', 'rejected'].every((key) => Number.isInteger(counts?.[key]))
  ) {
    throw new Error('Order statistics API returned an invalid response');
  }
  return payload;
}

export async function fetchAdminOrders(token, view, dateRange = null) {
  const params = new URLSearchParams({ view });
  if (dateRange) {
    params.set('from', dateRange.from);
    params.set('to', dateRange.to);
  }
  const payload = await request(`/api/admin/orders?${params.toString()}`, { token });
  if (
    !Array.isArray(payload?.orders) ||
    payload.orders.some((order) =>
      !Number.isInteger(order?.id) ||
      typeof order.orderNo !== 'string' ||
      typeof order.customerName !== 'string' ||
      !['cod', 'paypay'].includes(order.paymentMethod) ||
      !['pending', 'received'].includes(order.paymentStatus) ||
      !['pending', 'confirmed', 'out_for_delivery', 'delivered', 'rejected', 'cancelled'].includes(order.status) ||
      !Number.isInteger(order.total) ||
      !Array.isArray(order.items) ||
      order.items.some((item) =>
        typeof item?.name !== 'string' ||
        !Number.isInteger(item.qty) ||
        !Number.isInteger(item.lineTotal)
      )
    )
  ) {
    throw new Error('Order list API returned an invalid response');
  }
  return payload.orders;
}

export async function updateAdminOrderStatus(token, id, status, reason = '') {
  return request(`/api/admin/orders/${id}/status`, {
    token,
    method: 'POST',
    body: { status, reason },
  });
}

export async function markAdminOrderPaymentReceived(token, id) {
  return request(`/api/admin/orders/${id}/payment`, {
    token,
    method: 'POST',
    body: { status: 'received' },
  });
}
