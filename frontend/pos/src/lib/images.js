import { apiUrl } from '../base';

const BASE = (import.meta.env.BASE_URL || '/').replace(/\/?$/, '/');

export const img = (path) => {
  const value = String(path);
  if (/^https?:\/\//.test(value)) return value;
  if (value.startsWith('/media/')) return apiUrl(value);
  return BASE + value.replace(/^\/+/, '');
};
