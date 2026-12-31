import { apiUrl } from '../base';

export async function fetchAdminCustomers(token, { page = 1, search = '' } = {}) {
  const params = new URLSearchParams({ page: String(page), search });
  const response = await fetch(apiUrl(`/api/admin/customers?${params.toString()}`), {
    headers: {
      Accept: 'application/json',
      Authorization: `Bearer ${token}`,
    },
    cache: 'no-store',
  });

  let payload;
  try {
    payload = await response.json();
  } catch {
    throw new Error(`Customer list API returned an invalid response (${response.status})`);
  }
  if (!response.ok) {
    throw new Error(
      typeof payload?.message === 'string'
        ? payload.message
        : `Customer list request failed (${response.status})`
    );
  }
  if (
    !Array.isArray(payload?.customers) ||
    !Number.isInteger(payload.page) ||
    !Number.isInteger(payload.pageSize) ||
    !Number.isInteger(payload.total) ||
    !Number.isInteger(payload.totalPages)
  ) {
    throw new Error('Customer list API returned invalid data');
  }

  const customers = payload.customers.map((customer) => {
    if (
      !Number.isInteger(customer?.id) ||
      typeof customer.name !== 'string' ||
      typeof customer.email !== 'string' ||
      typeof customer.isActive !== 'boolean' ||
      typeof customer.createdAt !== 'string'
    ) {
      throw new Error('Customer list API returned an invalid customer');
    }
    return customer;
  });

  return {
    customers,
    page: payload.page,
    pageSize: payload.pageSize,
    total: payload.total,
    totalPages: payload.totalPages,
  };
}
