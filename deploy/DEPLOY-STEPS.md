# 🚀 Nagoya Cravings — POS Deploy Steps (upload & run)

> ⚠️ এই guide POS/backend deploy-এর জন্য। Website-এর আলাদা build
> `deploy/public_html/website/`-এ থাকে; সেটি `nagoyacravings.com`-এ আলাদাভাবে upload হবে।
> Website-এর live product/category/branch data পেতে নিচের `GET /api/catalog` backend
> route deploy এবং verify করতে হবে। POS-এর product images DB থেকে
> `private/NagoyaCravings/uploads/` দিয়ে serve হয়।
> Restaurant menu photos-ও private storage থেকে serve হয় → `uploads/restaurant/`।

> 📁 **Deploy location: SUB-FOLDER.** পুরো app টা একটা ফোল্ডারের ভেতরে থাকবে:
> `domains/soft.a2technologiesbd.com/public_html/NagoyaCravings/`
> Final URL → `https://soft.a2technologiesbd.com/NagoyaCravings/`
> (frontend build-এর base, API path, .htaccess redirect সব এই sub-folder অনুযায়ী configured)

## What is in this package
```
deploy/
├── public_html/
│   └── NagoyaCravings/           ← এই ফোল্ডারটা পুরোটা upload করুন → domains/soft.a2technologiesbd.com/public_html/
│   ├── index.html · assets/ · favicon.svg · icons.svg   (React SPA — এর ভেতরেই /pos আছে)
│   ├── index.php                 (POS API front controller)
│   ├── ecommerce-api.php         (separate ecommerce API routes)
│   ├── bootstrap.php             (shared API configuration/bootstrap)
│   ├── .htaccess                 (routing + security — POS-only redirect সহ, নিচে দেখুন)
│   └── route.php                 (শুধু php -S টেস্টের জন্য — Apache-তে unused, ডিলিট করা যায়)
│
└── private/
    └── NagoyaCravings/           ← এই ফোল্ডারটা পুরোটা upload করুন → domains/soft.a2technologiesbd.com/private/ (public_html এর বাইরে!)
        ├── .env                  ← ✅ DB pass + JWT_SECRET + PRIVATE_ROOT আগেই বসানো আছে
        ├── backend/{lib,config}/ ← PHP API code (web থেকে পৌঁছানো যায় না)
        ├── uploads/{products,categories,restaurant}/ ← Restaurant menu photos-সহ DB থেকে serve হওয়া ইমেজ
        └── logs/

(sql/ ফোল্ডারটা project root-এ আছে — phpMyAdmin import-এর জন্য; public_html-এ upload করবেন না)
```

## Website (separate domain)
- Build: `npm run build:website` from `frontend/`
- Upload everything in `deploy/public_html/website/` to `nagoyacravings.com/public_html/`
- Routine UI builds preserve `.htaccess`; upload that file again only if Website routing rules change.
- আগে backend-এর `GET /api/catalog` route deploy করুন; না হলে Website live catalog দেখাতে পারবে না।

💡 **দুটো ফোল্ডারের নাম একই (NagoyaCravings) কিন্তু জায়গা আলাদা:**
- `deploy/public_html/NagoyaCravings/` → server-এর `public_html/`-এর ভেতরে যাবে (web-এ accessible)
- `deploy/private/NagoyaCravings/` → server-এর `private/`-এর ভেতরে যাবে (web থেকে পৌঁছানো যায় না)

## Steps (cPanel)
1. **MySQL**: cPanel → MySQL Database Wizard
   - DB: `a2techno_nagoya_cravings`, user + strong password নিন
2. **Schema + Seed**: cPanel → phpMyAdmin → DB সিলেক্ট → Import
   - `sql/schema.sql`
   - `sql/seed_products.sql`  ← ৬০ প্রোডাক্ট + বারকোড সহ
   - ⚠️ **আগের ডিবি আপডেট করতে হলে**: `sql/migration_returns.sql` একবার import করুন
     (শুধু return টেবিল যোগ করে — আগের প্রোডাক্ট/স্টক/সেলস ডেটা অক্ষত থাকে।
     `seed_products.sql` আবার import করবেন না — ওটা `DELETE FROM products` করে!)
   - Ecommerce admin login-এর জন্য `admin_users` table `schema.sql`-এ আছে;
     পুরোনো DB-তে table না থাকলে `sql/migration_ecommerce_admin_users.sql` import করুন।
     Schema-র demo admin password production-এর আগে পরিবর্তন করুন।
   - Website footer social links চালু করতে `sql/migration_ecommerce_social_links.sql`
     import করুন (নতুন DB-তে table `schema.sql`-এই তৈরি হবে)।
   - Website delivery fee ও free-delivery threshold EC Control Panel থেকে edit করতে
     `sql/migration_ecommerce_delivery_settings.sql` import করুন (নতুন DB-তে table
     এবং initial ¥900/¥10,000 settings `schema.sql`-এই তৈরি হবে)।
   - Footer-এর Halal Certificate URL, contact number ও WhatsApp link EC Control Panel-এর
     Customer Care menu থেকে edit করতে `sql/migration_ecommerce_customer_care.sql`
     import করুন (`admin_users` table আগে থাকতে হবে; নতুন DB-তে empty settings-সহ
     table `schema.sql`-এই তৈরি হবে)।
     Certificate PDF public HTTPS URL হিসেবে দিতে হবে; blank রাখলে footer-এ link দেখাবে না।
   - Footer newsletter signup চালু করতে `sql/migration_ecommerce_newsletter.sql`
     import করুন (নতুন DB-তে table `schema.sql`-এই তৈরি হবে)। Signup email DB-তে
     সংরক্ষণ হবে; এই সিস্টেম নিজে newsletter email পাঠায় না।
   - Website customer Register/Login চালু করতে `sql/migration_ecommerce_customers.sql`
     import করুন (নতুন DB-তে table `schema.sql`-এই তৈরি হবে)। Password hash করে
     সংরক্ষণ হয়; সফল register/login customer JWT দেয়।
   - Signed-in checkout-এ delivery details পরের order-এও prefill করতে
     `sql/migration_ecommerce_customer_profiles.sql` import করুন (নতুন DB-তে table
     `schema.sql`-এই তৈরি হবে)। Online order সফলভাবে place হলেই সর্বশেষ phone,
     postal code ও address customer account-এ সেভ হবে; guest checkout অপরিবর্তিত।
   - Website checkout/order dashboard চালু করতে `sql/migration_ecommerce_orders.sql`
     import করুন (নতুন DB-তে দুটো order table `schema.sql`-এই তৈরি হবে)।
     PayPay payment gateway যুক্ত নেই; admin receipt externally verify করে received mark করবে।
   - Online order-এর stock main branch থেকে reserve করতে
     `sql/migration_ecommerce_main_branch_stock.sql` import করুন (আগে
     `migration_branch_system.sql` এবং `migration_ecommerce_orders.sql` থাকতে হবে;
     নতুন DB-তে fieldগুলো `schema.sql`-এই তৈরি হবে)। প্রথম active branch—সাধারণত
     Branch-1—main হবে। Migration-এর আগে পুরোনো pending/confirmed/out-for-delivery
     orderগুলো resolve করুন; সেগুলো stock reserve করেনি। Migration ও নতুন API
     deploy শেষ না হওয়া পর্যন্ত online checkout সাময়িক বন্ধ রাখুন।
     এরপর POS Branch Management থেকে অন্য branch-কে main করা যাবে। Online order
     checkout-এ main branch-এর stock কমবে; reject/cancel করলে সেই branch-এই stock
     ফেরত যাবে। Delivered order-এর stock কাটা থাকবে।
   - Checkout invoice email ও customer tracking link চালু করতে
     `sql/migration_ecommerce_order_tracking.sql` import করুন (আগে
     `migration_ecommerce_main_branch_stock.sql` চালানো থাকতে হবে; নতুন DB-তে
     tracking column `sql/schema.sql`-এই তৈরি হবে)।
   - Restaurant Menu Management-এর জন্য `sql/migration_restaurant.sql` এবং
     `sql/seed_restaurant_menu.sql` import করুন (আগে `schema.sql` import থাকতে হবে)।
     Menu photos আগে থেকেই `deploy/private/NagoyaCravings/uploads/restaurant/`-এ রাখা আছে।
3. **.env** — `private/NagoyaCravings/.env`-এ DB pass + JWT_SECRET + PRIVATE_ROOT-এর পাশাপাশি storefront এবং SMTP settings বসান। SMTP password শুধু private `.env`-এ রাখুন:
   ```
   DB_NAME=a2techno_nagoya_cravings
   DB_USER=a2techno_nagoya_cravings
   DB_PASS=<set securely on server>
   JWT_SECRET=<generate a unique value on server>
   PRIVATE_ROOT=/home/a2techno/domains/soft.a2technologiesbd.com/private/NagoyaCravings
   CORS_ORIGINS=https://nagoyacravings.com,https://www.nagoyacravings.com,https://soft.a2technologiesbd.com
   FRONTEND_URL=https://nagoyacravings.com
   SMTP_HOST=<your SMTP host>
   SMTP_PORT=587
   SMTP_USERNAME=<your SMTP username>
   SMTP_PASSWORD=<your SMTP password>
   SMTP_ENCRYPTION=tls
   SMTP_FROM_EMAIL=<verified sender address>
   SMTP_FROM_NAME="Nagoya Cravings"
   ```
4. **PHP mail dependency** — `deploy/private/NagoyaCravings/backend/`-এ `composer install --no-dev --optimize-autoloader` চালান এবং তৈরি হওয়া `vendor/` folder-সহ private backend upload করুন। cPanel-এ Composer না থাকলে PHP 8.2+ environment-এ install করে `vendor/` folder upload করুন।
5. **Upload** (File Manager-এ দুটো ফোল্ডারই পুরোটা drag করুন):
   - `deploy/public_html/NagoyaCravings/` (ফোল্ডারটা) → `public_html/`-এর ভেতরে
   - `deploy/private/NagoyaCravings/` (ফোল্ডারটা) → `domains/soft.a2technologiesbd.com/private/`-এর ভেতরে
   - ⚠️ আগের upload-এর পুরনো ফাইল (পুরনো index.html, assets/, products/, categories/) আগে delete করুন
6. **PHP version**: cPanel → Select PHP Version → 8.2+; extensions: pdo_mysql, mbstring, openssl, fileinfo (সাধারণত on থাকে)
7. **Permissions**: private/NagoyaCravings → 750 (uploads + logs → 755)

## .htaccess — backend-domain POS root redirect
- `https://soft.a2technologiesbd.com/NagoyaCravings/` খুললে সরাসরি **/NagoyaCravings/pos**-এ redirect হবে — EC ডেমো পেজ কেউ দেখবে না
- `/NagoyaCravings/api/catalog` → separate ecommerce API; POS API/media → POS API controller
- Storefront আলাদা `nagoyacravings.com` domain-এ থাকবে, তাই Website deploy হলেও backend domain-এর POS root redirect সরাবেন না
- Website-এর live product catalog পেতে backend-এর নতুন `GET /api/catalog` route deploy করুন:
  `backend/public/ecommerce-api.php` ও `backend/public/bootstrap.php` → একই public folder-এ upload করুন।
  `backend/public/.htaccess`-ও upload করুন, যাতে `/api/catalog` আলাদা ecommerce controller-এ route হয়।
  `backend/public/index.php` শুধু shared bootstrap ব্যবহার করবে; POS route logic অপরিবর্তিত।
  `backend/config/config.php` → `private/NagoyaCravings/backend/config/config.php`।
  `.env`-এর `CORS_ORIGINS`-এ `https://nagoyacravings.com` থাকতে হবে।
  Catalog active main branch-এর product/price/stock দেখায়; branch locations আলাদা করে দেখায়।

## Verify (ব্রাউজারে)
- `https://soft.a2technologiesbd.com/NagoyaCravings/api/catalog` → HTTP 200 JSON; `products`, `categories`, `branches` arrays থাকতে হবে
- `https://nagoyacravings.com` → Home/Shop-এ DB catalog; DevTools Network-এ `/api/catalog` request 200
- `https://soft.a2technologiesbd.com/NagoyaCravings/` → POS login-এ redirect হবে
- Login: `TANAKA` / `1234` → register খুলবে, ৬০ প্রোডাক্ট DB থেকে আসবে
- Scan test: প্রোডাক্ট ১ এর barcode `4500000000001` টাইপ + Enter → cart-এ যোগ হবে
- Checkout → receipt + DB তে `sales`, `sale_items` row + stock decrement
- DevTools Network: সব `/NagoyaCravings/api/pos/*` কল 200 → live backend ✅

### ↩️ Product return (manager only)
- `MANAGER` / `1234` দিয়ে login → Dashboard → **↩️ Product returns**
- Receipt no. (`R-YYYYMMDD-XXXXXX`) লিখে **🔍 Find sale** → sale-এর সব item আসবে
- যে পরিমাণ ফেরত দেবেন সেটা লিখে **↩️ PROCESS RETURN** → refund receipt + স্টক ফেরত যাবে
- নতুন sale ছাড়া রিটার্ন হবে না, আর একই ইউনিট দুইবার ফেরত নেওয়া যাবে না (DB lock)
- নিচে "Recent returns" লিস্টে সব রিটার্নের audit লগ দেখা যাবে

### 📦 Stock report (manager only)
- Dashboard → **📦 Stock report** (POS register ট্যাব বারেও আছে)
- Full-screen ওভারলে — সব প্রোডাক্ট, ক্যাটাগরি ব্রেকডাউন, টোটাল ইউনিট ও স্টক ভ্যালু
- ফিল্টার: সার্চ / ক্যাটাগরি / স্টক লেভেল (sold out · low · ok) / hidden প্রোডাক্ট
- **🖨️ Print / PDF** → A4 রিপোর্ট (টেবিল হেডার প্রতি পেজে রিপিট হয়, টিক-বক্স দিয়ে শেল্ফ গোনা যায়)
- **⬇️ CSV** → এক্সেলে খোলার জন্য CSV এক্সপোর্ট
- ℹ️ রিপোর্টের প্রিন্ট স্টাইলশিট রানটাইমে inject হয়, তাই থার্মাল রিসিটের 80mm প্রিন্ট অপর্যায়িত হয় না

## Test শেষে (production hardening)
- Demo staff password বদলান: DB তে bcrypt hash আপডেট করুন
- `route.php` ডিলিট করুন public_html থেকে
- নতুন `JWT_SECRET` জেনারেট করুন
