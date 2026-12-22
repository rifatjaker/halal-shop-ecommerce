# ============================================================
# Nagoya Cravings — Backend
# PHP 8.2+ · MySQL 8 · JWT (HS256) — no composer dependencies
# ============================================================

## Folder layout
```
backend/
├── .env.example                ← copy → private/NagoyaCravings/.env (production)
├── config/config.php           ← reads everything from .env
├── lib/                        Env.php · Db.php · Jwt.php · http.php
├── public/                     ← THIS is the web root (public_html)
│   ├── index.php               front controller (routes)
│   ├── route.php               php -S router shim
│   └── .htaccess               Apache rewrite + security
├── private/NagoyaCravings/     ← PRIVATE (dev mirror of prod private folder)
│   ├── .env                    secrets — NEVER in git / never in public_html
│   ├── uploads/                one subfolder per asset type
│   │   ├── products/           product images (via /media/products/*)
│   │   └── categories/         category banners (via /media/categories/*)
│   └── logs/                   app logs (uploads, auth, …)
(sql/ moved to project root — see ../sql/)
└── data/                       local-only: mysql datadir, server logs
```

## Run locally (Windows)
```
# 1. MySQL (datadir under backend/data/mysql, config backend/data/my.ini)
mysqld --defaults-file=backend/data/my.ini

# 2. PHP API on :8010
php -S 127.0.0.1:8010 -t backend/public backend/public/route.php

# 3. Frontend dev server proxies /api → :8010
npm run dev        # in frontend/
```

## API (implemented so far)
```
POST /api/pos/auth/login        {staffId,password} → {token, staff, expiresIn}
GET  /api/pos/auth/me           Bearer → staff info
GET  /api/pos/dashboard         Bearer(manager) → stats + low stock + sales report
GET  /api/pos/stock-report      Bearer(manager) → stock report (summary + byCategory + items)
GET  /api/pos/categories        Bearer(pos) → category tabs
GET  /api/pos/products          Bearer(pos) → catalog + stock
                                 manufacturer_barcodes[] includes existing packet barcodes
POST /api/pos/admin/products    Bearer(manager) → create product
                                 duplicate name returns 409 and no product is created
POST /api/pos/admin/products/{id}/restock
                                 Bearer(manager) {quantity,manufacturer_barcodes[]} → stock + barcode add
POST /api/restaurant/takeaway/orders
                                 Bearer(restaurant staff) {items,customerName,paymentMethod} → paid takeaway + print data
POST /api/pos/sales             Bearer(pos) → transactional checkout + stock decrement
POST /api/admin/media/upload     Bearer(admin) multipart file=<image> &type=products|categories
                                 → saves to PRIVATE_ROOT/uploads/<type>/
                                   returns {type, file, url:"/media/<type>/<name>"}
POST /api/admin/products/upload  legacy alias (type=products)
GET  /media/<type>/<name>        public image stream (from private folder)

# ---- customer product returns (manager/admin only) ----
GET  /api/pos/sales/recent              ?limit=15 → recent sales (customer lost the receipt)
GET  /api/pos/returns/search            ?receipt=R-… → original sale + returnable units
POST /api/pos/returns                   {saleId, items:[{saleItemId,qty}], reason?, refundMethod?}
                                        → refund record + stock restored (transactional)
GET  /api/pos/returns                   ?limit=20 → recent returns (audit list)
```

## Production deploy (cPanel)
1. Upload `backend/public/*` → `public_html/`, frontend `dist/*` → `public_html/`
   (`vite build` excludes legacy `dist/products/` and `dist/categories/`; images stay in private uploads)
2. Create `private/NagoyaCravings/` one level ABOVE public_html
3. Copy `.env.example` → `private/NagoyaCravings/.env`, fill real DB_PASS + JWT_SECRET
4. Import `sql/schema.sql`, create DB user, grant only `halalmart.*`
5. PHP 8.2+ with extensions: pdo_mysql, mbstring, openssl, fileinfo
