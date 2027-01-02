# ============================================================
# Nagoya Cravings — Backend
# PHP 8.2+ · MySQL 8 · JWT (HS256) · PHPMailer via Composer
# ============================================================

## Folder layout
```
backend/
├── .env.example                ← copy → private/NagoyaCravings/.env (production)
├── config/config.php           ← reads everything from .env
├── lib/                        Env.php · Db.php · Jwt.php · http.php
├── composer.json               ← PHPMailer SMTP dependency
├── public/                     ← THIS is the web root (public_html)
│   ├── index.php               front controller (routes)
│   ├── ecommerce-api.php       ecommerce API routes, isolated from POS routes
│   ├── bootstrap.php           shared database/config/CORS initialization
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
GET  /api/catalog                Public ecommerce catalog + categories; products/stock from the configured main branch
GET  /api/ecommerce/social-links Public footer social links from ecommerce_social_links
GET  /api/ecommerce/customer-care-settings
                                 Public customer-care links for the footer (certificate, phone, WhatsApp)
GET  /api/ecommerce/delivery-settings
                                 Public global delivery fee + free-delivery threshold
POST /api/ecommerce/auth/register
                                 Public {name,email,password} → creates customer + JWT
POST /api/ecommerce/auth/login   Public {email,password} → verifies password + JWT
POST /api/ecommerce/newsletter-subscriptions
                                 Public {email} → saves or reactivates an email signup
POST /api/ecommerce/orders       Public checkout; reserves stock, sends HTML invoice email, returns invoice details
GET  /api/ecommerce/orders/track?token=…
                                 Public tracking link → latest fulfillment/payment status
POST /api/pos/auth/login        {staffId,password} → {token, staff, expiresIn}
GET  /api/pos/auth/me           Bearer → staff info
POST /api/admin/auth/login      {email,password} → admin_users password_hash + admin JWT
POST /api/admin/auth/change-password
                                 Bearer admin + {currentPassword,newPassword}
                                 → verifies current password; stores a new hash (12-72 bytes)
GET  /api/admin/social-links     Bearer admin → saved footer social links
POST /api/admin/social-links    Bearer admin + {label,icon,url,sortOrder} → creates a footer link
PUT/PATCH /api/admin/social-links/{id}
                                 Bearer admin + {label,icon,url,sortOrder} → updates a footer link
DELETE /api/admin/social-links/{id}
                                 Bearer admin → removes the footer link
GET  /api/admin/delivery-settings
                                 Bearer admin → current global delivery pricing
PUT  /api/admin/delivery-settings
                                 Bearer admin + {deliveryFee,freeDeliveryThreshold} (whole yen, 0-1,000,000)
GET  /api/admin/customer-care-settings
                                 Bearer admin → current footer certificate, phone and WhatsApp details
PUT  /api/admin/customer-care-settings
                                 Bearer admin + {halalCertificateUrl,contactPhone,whatsappUrl}
GET  /api/admin/customers       Bearer admin; optional page=1&search=… → customer list (25/page)
GET  /api/admin/orders/stats     Bearer admin → today’s JST orders/deliveries and received totals by method
GET  /api/admin/orders?view=…    Bearer admin; view=all|pending|delivery|rejected;
                                 optional inclusive from=YYYY-MM-DD&to=YYYY-MM-DD
                                 (JST; delivery view filters by delivered_at, others by created_at)
POST /api/admin/orders/{id}/status
                                 Bearer admin + {status,reason}; reject/cancel restores reserved stock
GET  /api/pos/admin/branches     Bearer(POS admin) → branches including main-branch selection
POST /api/pos/admin/branches     Bearer(POS admin) → create branch; optional {isMain:true}
PATCH /api/pos/admin/branches/{id}
                                 Bearer(POS admin) → edit branch or set it as main for online orders
POST /api/admin/orders/{id}/payment
                                 Bearer admin + {status:"received"}; COD only after delivery, PayPay manually confirmed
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

Ecommerce endpoints are handled by `public/ecommerce-api.php`; POS routes
remain in `public/index.php`. Both use the shared `public/bootstrap.php`.
Footer social links are stored in `ecommerce_social_links`. Import
`../sql/migration_ecommerce_social_links.sql` for an existing database; new
databases get the table from `../sql/schema.sql`.
Global online delivery fee and free-delivery threshold are stored in
`ecommerce_delivery_settings`. Import
`../sql/migration_ecommerce_delivery_settings.sql` for an existing database
after `admin_users` exists; new databases get the table and initial ¥900/¥10,000
settings from `../sql/schema.sql`. The EC Control Panel manages these settings;
the storefront displays them and the checkout recalculates totals from the
database for every new order.
Website Customer Care footer links are stored in
`ecommerce_customer_care_settings` and managed from the EC Control Panel.
Import `../sql/migration_ecommerce_customer_care.sql` after `admin_users` exists
for an existing database;
new databases get the table and empty initial settings from `../sql/schema.sql`.
The certificate is configured as a public HTTPS URL, not uploaded in the panel.
Blank values hide their corresponding footer link.
Website newsletter signups are stored in `ecommerce_newsletter_subscribers`.
Import `../sql/migration_ecommerce_newsletter.sql` for an existing database;
new databases get the table from `../sql/schema.sql`. This API stores signup
consent only; it does not send emails or manage campaigns.
Website customer accounts are stored in `ecommerce_customers`; passwords are
hashed with PHP `password_hash()`, and successful register/login responses
return a customer-audience JWT. Import
`../sql/migration_ecommerce_customers.sql` for an existing database; new
databases get the table from `../sql/schema.sql`. The customer JWT is distinct
from POS and admin tokens.
Storefront orders and item price snapshots are stored in `ecommerce_orders`
and `ecommerce_order_items`. Import `../sql/migration_ecommerce_orders.sql`
for an existing database after `schema.sql` has created `products` and
`admin_users`; new databases get both tables from `../sql/schema.sql`.
Import `../sql/migration_ecommerce_main_branch_stock.sql` after the branch
system and ecommerce order migrations on an existing database. It selects the
first active branch as main (normally Branch-1), adds stock-reservation
tracking, and enables cancellation status. New databases get these fields from
`../sql/schema.sql`. Online catalog prices and stock come only from the active
main branch. Each successful online checkout atomically deducts its quantities
from that branch, so POS sales cannot consume reserved units. Rejecting or
cancelling an order restores those quantities to the same branch; delivered
orders remain deducted. Existing orders created before this migration are not
reserved, so resolve open orders before rollout. PayPay is recorded as received
only after an admin confirms the payment outside this system; no PayPay gateway
is configured.
Ecommerce admin login is handled by `public/index.php` and reads active
accounts from `admin_users`; passwords are verified with `password_verify()`.
The EC panel supports password changes for the authenticated account. Product
and inventory management remain in the POS register.
For an existing database, import `../sql/migration_ecommerce_admin_users.sql`
if the table is missing. The schema's demo admin password must be changed
before production use.
The public storefront catalog reads active products from the configured main
branch and returns active branch addresses separately. This keeps online
availability, checkout pricing, and stock reservation aligned to the one
branch that fulfills online orders.
Allow the storefront origin in `CORS_ORIGINS` before deploying the API change.
Order tracking links use random bearer tokens; only their SHA-256 hashes are
stored in `ecommerce_orders`. Existing databases need
`../sql/migration_ecommerce_order_tracking.sql` after the main-branch stock
migration. Configure `FRONTEND_URL` and SMTP settings in the private `.env`.
Install the PHP mail dependency with `composer install --no-dev` in `backend/`
before deployment. If SMTP delivery fails, the order is still confirmed and
the checkout screen tells the customer the invoice email could not be sent.

## Production deploy (cPanel)
1. Upload `backend/public/*` → `public_html/`, frontend `dist/*` → `public_html/`
   (`vite build` excludes legacy `dist/products/` and `dist/categories/`; images stay in private uploads)
2. Create `private/NagoyaCravings/` one level ABOVE public_html
3. Copy `.env.example` → `private/NagoyaCravings/.env`, fill real DB_PASS + JWT_SECRET
4. Import `sql/schema.sql`, create DB user, grant only `halalmart.*`
5. PHP 8.2+ with extensions: pdo_mysql, mbstring, openssl, fileinfo
