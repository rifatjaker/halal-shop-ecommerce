import { apiUrl } from '../base';

const BASE = (import.meta.env.BASE_URL || '/').replace(/\/?$/, '/');

export const img = (path) => {
  const value = String(path);
  if (/^https?:\/\//.test(value)) return value;
  if (value.startsWith('/media/')) return apiUrl(value);
  return BASE + value.replace(/^\/+/, '');
};

export const storeInfo = {
  name: 'Nagoya Cravings',
  tagline: 'Halal Restaurant & Mart',
  currency: '¥',
};

// Presentation metadata only; product and branch data come from the live API.
export const categories = [
  {
    id: 'most-popular',
    name: 'Most Popular',
    emoji: '🔥',
    subcategories: [],
    image: '/categories/most-popular.webp',
    tint: '#e8f8ef',
    pos: 'right center',
  },
  {
    id: 'ramadan-special',
    name: 'Ramadan Special',
    emoji: '🌙',
    subcategories: [],
    image: '/categories/ramadan-special.webp',
    tint: '#fdf0e6',
    pos: 'right center',
  },
  {
    id: 'meat-fish',
    name: 'Meat & Fish',
    emoji: '🍗',
    subcategories: ['Halal Chicken', 'Fish & Seafood', 'Frozen Snacks'],
    image: '/categories/meat-fish.webp',
    tint: '#eef7ee',
    pos: 'center bottom',
  },
  {
    id: 'masala-spice',
    name: 'Masala & Spice',
    emoji: '🌶️',
    subcategories: ['Spice Mix', 'Whole Spices'],
    image: '/categories/masala-spice.webp',
    tint: '#fdf3e7',
    pos: 'center bottom',
  },
  {
    id: 'fruits-vegetables',
    name: 'Fruits & Vegetables',
    emoji: '🥬',
    subcategories: ['Fresh Vegetables', 'Frozen & Canned'],
    image: '/categories/fruits-vegetables.webp',
    tint: '#eefaf1',
    pos: 'center bottom',
  },
  {
    id: 'cooking',
    name: 'Cooking',
    emoji: '🍛',
    subcategories: ['Rice & Grains', 'Flour & Baking', 'Sauces & Paste', 'Canned & Jarred'],
    image: '/categories/cooking.webp',
    tint: '#eef2fb',
    pos: 'center bottom',
  },
  {
    id: 'drinks-beverages',
    name: 'Drinks & Beverages',
    emoji: '🥤',
    subcategories: ['Tea & Coffee', 'Juice & Milk'],
    image: '/categories/drinks-beverages.webp',
    tint: '#f0f8fd',
    pos: 'center bottom',
  },
  {
    id: 'snacks-sweets',
    name: 'Snacks & Sweets',
    emoji: '🍪',
    subcategories: ['Biscuits & Cookies', 'Chips & Noodles', 'Chocolate & Sweets'],
    image: '/categories/snacks-sweets.webp',
    tint: '#fbf0f4',
    pos: 'center bottom',
  },
  {
    id: 'beans-dry-fruits',
    name: 'Beans & Dry Fruits',
    emoji: '🥜',
    subcategories: ['Lentils & Beans', 'Dry Fruits & Nuts'],
    image: '/categories/beans-dry-fruits.webp',
    tint: '#f7f9ef',
    pos: 'center bottom',
  },
];
