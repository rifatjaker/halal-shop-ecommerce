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
    throw new Error(`Social links API returned an invalid response (${response.status})`);
  }
  if (!response.ok) {
    throw new Error(
      typeof payload?.message === 'string'
        ? payload.message
        : `Social links request failed (${response.status})`
    );
  }
  return payload;
}

function readLinks(payload) {
  if (!Array.isArray(payload?.links)) {
    throw new Error('Social links API returned an invalid list');
  }
  return payload.links.map((link) => {
    if (
      !Number.isInteger(link?.id) ||
      typeof link.label !== 'string' ||
      typeof link.icon !== 'string' ||
      typeof link.url !== 'string' ||
      !Number.isInteger(link.sortOrder)
    ) {
      throw new Error('Social links API returned an invalid link');
    }
    return link;
  });
}

export async function fetchSocialLinks() {
  return readLinks(await request('/api/ecommerce/social-links'));
}

export async function fetchAdminSocialLinks(token) {
  return readLinks(await request('/api/admin/social-links', { token }));
}

export async function createAdminSocialLink(token, link) {
  const payload = await request('/api/admin/social-links', {
    token,
    method: 'POST',
    body: link,
  });
  const [created] = readLinks({ links: [payload?.link] });
  return created;
}

export async function updateAdminSocialLink(token, id, link) {
  const payload = await request(`/api/admin/social-links/${id}`, {
    token,
    method: 'PUT',
    body: link,
  });
  const [updated] = readLinks({ links: [payload?.link] });
  return updated;
}

export async function deleteAdminSocialLink(token, id) {
  await request(`/api/admin/social-links/${id}`, { token, method: 'DELETE' });
}
