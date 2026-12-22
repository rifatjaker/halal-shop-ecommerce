import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'
import { cpSync, rmSync } from 'node:fs'

// https://vite.dev/config/
// base must match the deploy location (SPA is served under /NagoyaCravings/)
const BASE = process.env.DEPLOY_BASE || '/NagoyaCravings/'

// Product/category images are served from private/NagoyaCravings/uploads via
// /media/*. Keep them out of public_html and copy them to private uploads.
const deployPrivateMedia = {
  name: 'deploy-private-media',
  closeBundle() {
    rmSync(new URL('./dist/products', import.meta.url), { recursive: true, force: true })
    rmSync(new URL('./dist/categories', import.meta.url), { recursive: true, force: true })
    cpSync(
      new URL('./public/products', import.meta.url),
      new URL('../deploy/private/NagoyaCravings/uploads/products', import.meta.url),
      { recursive: true, force: true }
    )
    cpSync(
      new URL('./public/categories', import.meta.url),
      new URL('../deploy/private/NagoyaCravings/uploads/categories', import.meta.url),
      { recursive: true, force: true }
    )
  },
}

export default defineConfig({
  plugins: [react(), tailwindcss(), deployPrivateMedia],
  base: BASE,
  // dev + preview proxy → PHP8 API (POS & admin auth, later /api/pos/* sales)
  // The SPA calls "<base>api/..." so the proxy strips the base prefix.
  server: {
    proxy: {
      [`${BASE}api`]: {
        target: 'http://127.0.0.1:8010',
        changeOrigin: true,
        rewrite: (p) => p.replace(new RegExp(`^${BASE.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`), ''),
      },
      // product/category images served by the PHP API in dev too
      // (on cPanel .htaccess routes /media — this only affects `vite dev`)
      [`${BASE}media`]: {
        target: 'http://127.0.0.1:8010',
        changeOrigin: true,
        rewrite: (p) => p.replace(new RegExp(`^${BASE.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`), ''),
      },
    },
  },
  preview: {
    proxy: {
      [`${BASE}api`]: {
        target: 'http://127.0.0.1:8010',
        changeOrigin: true,
        rewrite: (p) => p.replace(new RegExp(`^${BASE.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`), ''),
      },
    },
  },
})
