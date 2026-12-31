import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { cpSync, rmSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const frontendRoot = dirname(fileURLToPath(import.meta.url));
const projectRoot = resolve(frontendRoot, '..');
const publicDir = resolve(frontendRoot, 'public');

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function createAppConfig(appRoot, defaultBase) {
  const base = process.env.DEPLOY_BASE || defaultBase;
  const apiPrefix = `${base.replace(/\/$/, '')}/api`;
  const mediaPrefix = `${base.replace(/\/$/, '')}/media`;
  const stripBase = new RegExp(`^${escapeRegex(base)}`);
  const proxy = {
    target: 'http://127.0.0.1:8010',
    changeOrigin: true,
    rewrite: (path) => path.replace(stripBase, '/'),
  };

  const deployPrivateMedia = {
    name: 'deploy-private-media',
    closeBundle() {
      rmSync(resolve(appRoot, 'dist', 'products'), { recursive: true, force: true });
      rmSync(resolve(appRoot, 'dist', 'categories'), { recursive: true, force: true });
      cpSync(
        resolve(publicDir, 'products'),
        resolve(projectRoot, 'deploy', 'private', 'NagoyaCravings', 'uploads', 'products'),
        { recursive: true, force: true },
      );
      cpSync(
        resolve(publicDir, 'categories'),
        resolve(projectRoot, 'deploy', 'private', 'NagoyaCravings', 'uploads', 'categories'),
        { recursive: true, force: true },
      );
    },
  };

  return defineConfig({
    root: appRoot,
    publicDir,
    plugins: [react(), tailwindcss(), deployPrivateMedia],
    base,
    server: {
      proxy: {
        [apiPrefix]: proxy,
        [mediaPrefix]: proxy,
      },
    },
    preview: {
      proxy: {
        [apiPrefix]: proxy,
        [mediaPrefix]: proxy,
      },
    },
  });
}
