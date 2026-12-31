import { apiUrl } from '../base';
import { categories as categoryPresentation } from '../data/storeConfig';

export async function fetchCatalog() {
  const response = await fetch(apiUrl('/api/catalog'), {
    headers: { Accept: 'application/json' },
    cache: 'no-store',
  });
  let payload;
  try {
    payload = await response.json();
  } catch {
    throw new Error(`Catalog API returned an invalid response (${response.status})`);
  }

  if (!response.ok) {
    throw new Error(payload.message || `Catalog request failed (${response.status})`);
  }
  if (
    !Array.isArray(payload.products) ||
    !Array.isArray(payload.categories) ||
    !Array.isArray(payload.branches)
  ) {
    throw new Error('Catalog response has an invalid format');
  }

  const presentationById = new Map(categoryPresentation.map((category) => [category.id, category]));
  const categories = payload.categories.map((category) => {
    const id = category.slug;
    const presentation = presentationById.get(id);
    const subcategories = [
      ...new Set(
        payload.products
          .filter((product) => product.category === id && product.sub)
          .map((product) => product.sub)
      ),
    ];

    return {
      ...presentation,
      ...category,
      id,
      emoji: category.emoji || presentation?.emoji || '🛍️',
      subcategories,
      image: presentation?.image?.replace(/^\/categories\//, '/media/categories/') || '',
      tint: presentation?.tint || '#f7f9ef',
      pos: presentation?.pos || 'center',
    };
  });

  return { products: payload.products, categories, branches: payload.branches };
}
