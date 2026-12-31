import { apiUrl } from '../base';

async function authenticate(path, credentials) {
  const response = await fetch(apiUrl(path), {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
    },
    cache: 'no-store',
    body: JSON.stringify(credentials),
  });

  let payload;
  try {
    payload = await response.json();
  } catch {
    throw new Error(`Account API returned an invalid response (${response.status})`);
  }

  if (!response.ok) {
    throw new Error(
      typeof payload?.message === 'string'
        ? payload.message
        : `Account request failed (${response.status})`
    );
  }
  if (
    typeof payload?.token !== 'string' ||
    !Number.isInteger(payload?.user?.id) ||
    typeof payload.user.name !== 'string' ||
    typeof payload.user.email !== 'string'
  ) {
    throw new Error('Account API returned an invalid user');
  }

  return { ...payload.user, token: payload.token };
}

export function registerCustomer({ name, email, password }) {
  return authenticate('/api/ecommerce/auth/register', { name, email, password });
}

export function loginCustomer({ email, password }) {
  return authenticate('/api/ecommerce/auth/login', { email, password });
}
