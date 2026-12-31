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
    throw new Error(`Delivery settings API returned an invalid response (${response.status})`);
  }
  if (!response.ok) {
    throw new Error(
      typeof payload?.message === 'string'
        ? payload.message
        : `Delivery settings request failed (${response.status})`
    );
  }

  const settings = payload?.settings;
  if (
    !Number.isInteger(settings?.deliveryFee) ||
    settings.deliveryFee < 0 ||
    !Number.isInteger(settings?.freeDeliveryThreshold) ||
    settings.freeDeliveryThreshold < 0
  ) {
    throw new Error('Delivery settings API returned invalid prices');
  }
  return settings;
}

export function fetchDeliverySettings() {
  return request('/api/ecommerce/delivery-settings');
}

export function fetchAdminDeliverySettings(token) {
  return request('/api/admin/delivery-settings', { token });
}

export function saveAdminDeliverySettings(token, settings) {
  return request('/api/admin/delivery-settings', {
    token,
    method: 'PUT',
    body: settings,
  });
}
