# Nagoya Cravings — Live Server Path View

> cPanel subdomain root: `/home/a2techno/domains/soft.a2technologiesbd.com/`
> App URL: `https://soft.a2technologiesbd.com/NagoyaCravings/` (sub-folder deploy — এই ডোমেইনে অন্য প্রজেক্টও আছে)
> Frontend: React (Vite build, base=`/NagoyaCravings/`) · Backend: PHP 8 API · DB: MySQL 8 · Auth: JWT

```
deploy/public_html/ to /domains/soft.a2technologiesbd.com/public_html/NagoyaCravings
├── index.html
├── .htaccess
├── index.php
├── route.php
├── favicon.svg · icons.svg · logo.png
└── assets/  (index-BABEGCtL.js · index-9zOx2ZAY.css)
```

## Sub-folder deploy কীভাবে কাজ করে

- **Frontend**: `vite.config.js` → `base: '/NagoyaCravings/'` → asset URL গুলো `/NagoyaCravings/assets/...`,
  React Router `basename='/NagoyaCravings'`, API call গুলো `/NagoyaCravings/api/...` (runtime-এ base prefix)
- **Backend**: `index.php` REQUEST_URI থেকে `/NagoyaCravings` prefix স্ট্রিপ করে, তাই route গুলো ভেতরে `/api/...`,
  `/media/...` হিসেবেই match হয় — root deploy-এও একই কোড কাজ করে
- **.htaccess**: ফোল্ডারের ভেতরে থাকে, তাই relative rewrite (api|media → index.php) ঠিকঠাক কাজ করে

## index.php কীভাবে private backend খোঁজে (auto-detect)

`index.php` নিচের ক্রমে প্রথম যেটাতে `lib/Db.php` পায় সেটা ব্যবহার করে — কোনো hard-code এডিট লাগে না:

```php
$candidates = [
    getenv('NC_BACKEND_BASE'),                              // manual override (চাইলে vhost SetEnv)
    __DIR__ . '/../private/NagoyaCravings/backend',         // LIVE cPanel: public_html এর ভাই
    __DIR__ . '/../../private/NagoyaCravings/backend',      // LIVE alternate (এক লেভেল গভীর হলে)
    __DIR__ . '/..',                                        // DEV: backend/public → backend
];
```

আপনার server path অনুযায়ী কাজ করবে:
- `public_html/NagoyaCravings/index.php` → `../../private/NagoyaCravings/backend/lib/Db.php`
  = `/home/a2techno/domains/soft.a2technologiesbd.com/private/NagoyaCravings/backend` ✅

## .htaccess routing (public_html/NagoyaCravings/)

```
DirectoryIndex index.html index.php    → app root = storefront (API নয়)
/api/*  → index.php                    → PHP API      (URL: /NagoyaCravings/api/...)
/media/* → index.php                    → private uploads থেকে image stream
/shop, /pos, /admin → index.html        → SPA fallback (React Router, basename=/NagoyaCravings)
/private, /backend, dotfiles → 403      → blocked
Authorization header → PHP-তে pass      → JWT Bearer কাজ করে
```

## API endpoints (এখন পর্যন্ত)

```
POST /NagoyaCravings/api/pos/auth/login   {staffId, password} → {token, staff, expiresIn}  (aud="pos", 12h)
GET  /NagoyaCravings/api/pos/auth/me      Bearer → staff verify
POST /NagoyaCravings/api/admin/media/upload  Bearer(admin) multipart file + ?type=products|categories
                                         → PRIVATE_ROOT/uploads/<type>/ এ সেভ, url রিটার্ন
GET  /NagoyaCravings/media/{type}/{file}  private থেকে public image stream (immutable cache)

# Customer product returns (manager only)
GET  /NagoyaCravings/api/pos/sales/recent              recent sales list (no receipt lookup)
GET  /NagoyaCravings/api/pos/returns/search?receipt=…  → original sale + returnable units
POST /NagoyaCravings/api/pos/returns                   {saleId, items:[{saleItemId,qty}], reason?, refundMethod?}
                                                     → refund + stock restore (transactional)
GET  /NagoyaCravings/api/pos/returns?limit=20          recent returns (audit list)

# Stock report (manager only)
GET  /NagoyaCravings/api/pos/stock-report              → {summary, byCategory, items} for the report + print
```

## Deploy checklist

1. cPanel MySQL: DB + user তৈরি, পাসওয়ার্ড রাখুন
2. phpMyAdmin → `deploy/sql/schema.sql` + `deploy/sql/seed_products.sql` import
   (schema.sql-এ `pos_returns` + `pos_return_items` টেবিলও আছে — customer return feature)
   - ⚠️ আগের ডিবি আপডেট: শুধু `deploy/sql/migration_returns.sql` import করুন
     (seed_products.sql আবার import করবেন না — ওটা প্রোডাক্ট ডিলিট করে!)
3. `private/NagoyaCravings/.env` এডিট: DB_* + JWT_SECRET (openssl rand -base64 48)
   - `PRIVATE_ROOT=/home/a2techno/domains/soft.a2technologiesbd.com/private/NagoyaCravings`
   - `CORS_ORIGINS=https://soft.a2technologiesbd.com`
4. Upload: `deploy/public_html/*` → `public_html/NagoyaCravings/` (ফোল্ডারের ভেতরের কনটেন্ট), `deploy/private/*` → `domains/soft.a2technologiesbd.com/private/`
5. PHP 8.2+ (extensions: pdo_mysql, openssl, fileinfo, mbstring)
6. Verify: `/NagoyaCravings/` → POS login redirect · `/NagoyaCravings/pos` TANAKA/1234 login → Network এ `/NagoyaCravings/api/pos/auth/login` 200
7. Hardening: demo staff password বদল, নতুন JWT_SECRET, route.php ডিলিট
