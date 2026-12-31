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
    throw new Error(`Customer Care API returned an invalid response (${response.status})`);
  }
  if (!response.ok) {
    throw new Error(
      typeof payload?.message === 'string'
        ? payload.message
        : `Customer Care request failed (${response.status})`
    );
  }
  return payload;
}

function readSettings(payload) {
  const settings = payload?.settings;
  if (
    typeof settings?.halalCertificateUrl !== 'string' ||
    typeof settings.contactPhone !== 'string' ||
    typeof settings.whatsappUrl !== 'string'
  ) {
    throw new Error('Customer Care API returned invalid settings');
  }
  return settings;
}

export async function fetchCustomerCareSettings() {
  return readSettings(await request('/api/ecommerce/customer-care-settings'));
}

export async function fetchAdminCustomerCareSettings(token) {
  return readSettings(await request('/api/admin/customer-care-settings', { token }));
}

export async function saveAdminCustomerCareSettings(token, settings) {
  return readSettings(await request('/api/admin/customer-care-settings', {
    token,
    method: 'PUT',
    body: settings,
  }));
}
