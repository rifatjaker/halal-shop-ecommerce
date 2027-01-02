import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const frontend = resolve(here, '..');
const project = resolve(frontend, '..');
const appName = process.argv[2];

if (!['pos', 'website'].includes(appName)) {
  throw new Error('App must be pos or website');
}

const source = resolve(frontend, appName, 'dist');
const targetName = appName === 'pos' ? 'NagoyaCravings' : 'website';
const target = resolve(project, 'deploy', 'public_html', targetName);

mkdirSync(target, { recursive: true });
rmSync(resolve(target, 'assets'), { recursive: true, force: true });
cpSync(source, target, { recursive: true });

if (appName === 'website') {
  const htaccessPath = resolve(target, '.htaccess');
  const htaccessContent = `DirectoryIndex index.html

RewriteEngine On

# API and private media stay on the backend domain.
RewriteRule ^(api|media)(/.*)?$ https://soft.a2technologiesbd.com/NagoyaCravings/$1$2 [R=302,L]

# Open the POS login on the backend domain.
RewriteRule ^pos/?$ https://soft.a2technologiesbd.com/NagoyaCravings/pos/login [R=302,L]

# React Router fallback.
RewriteCond %{REQUEST_FILENAME} !-f
RewriteCond %{REQUEST_FILENAME} !-d
RewriteRule ^ index.html [L]
`;

  if (!existsSync(htaccessPath)) {
    writeFileSync(htaccessPath, htaccessContent);
  } else if (readFileSync(htaccessPath, 'utf8').replace(/\r\n/g, '\n') !== htaccessContent) {
    console.warn('Preserved existing Website .htaccess; review routing changes before deployment.');
  }
}
