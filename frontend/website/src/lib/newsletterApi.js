import { apiUrl } from '../base';

export async function subscribeToNewsletter(email) {
  const response = await fetch(apiUrl('/api/ecommerce/newsletter-subscriptions'), {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
    },
    cache: 'no-store',
    body: JSON.stringify({ email: email.trim().toLowerCase() }),
  });

  let payload;
  try {
    payload = await response.json();
  } catch {
    throw new Error(`Newsletter API returned an invalid response (${response.status})`);
  }

  if (!response.ok) {
    throw new Error(
      typeof payload?.message === 'string'
        ? payload.message
        : `Newsletter subscription failed (${response.status})`
    );
  }
}
