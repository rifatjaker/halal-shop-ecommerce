# 🚀 Nagoya Cravings — POS Deploy Steps (upload & run)

> ⚠️ **এই phase-এ শুধু POS লাইভ হবে।** EC সাইট (ecommerce) এখনো deploy হবে না —
> তাই ডেমো প্রোডাক্ট ইমেজ (`products/`, `categories/`) এই package-এ নেই।
> POS-এর সব প্রোডাক্ট ইমেজ DB থেকে আসে → `private/NagoyaCravings/uploads/` থেকে serve হয়।
> Restaurant menu photos-ও private storage থেকে serve হয় → `uploads/restaurant/`।
> যা আছে তা POS-এর জন্য দরকারি জিনিসই।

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
│   ├── index.php                 (PHP API front controller)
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
   - Restaurant Menu Management-এর জন্য `sql/migration_restaurant.sql` এবং
     `sql/seed_restaurant_menu.sql` import করুন (আগে `schema.sql` import থাকতে হবে)।
     Menu photos আগে থেকেই `deploy/private/NagoyaCravings/uploads/restaurant/`-এ রাখা আছে।
3. **.env** — আর এডিট লাগবে না: `private/NagoyaCravings/.env`-এ DB pass + JWT_SECRET + PRIVATE_ROOT আগেই বসানো আছে। শুধু server-এ upload করার পর মিলিয়ে নিন:
   ```
   DB_NAME=a2techno_nagoya_cravings
   DB_USER=a2techno_nagoya_cravings
   DB_PASS=eLzJjx32BmGf3cacwbR5   ← cPanel-এ এই user+pass আছে কিনা মিলিয়ে নিন
   JWT_SECRET=oKKQJK074iKsY4lxDrmR2GfWy7Ra2SQiJvKhUw1KEQasJYqyQMwLp/mWxwOC4mDl
   PRIVATE_ROOT=/home/a2techno/domains/soft.a2technologiesbd.com/private/NagoyaCravings
   CORS_ORIGINS=https://soft.a2technologiesbd.com
   ```
4. **Upload** (File Manager-এ দুটো ফোল্ডারই পুরোটা drag করুন):
   - `deploy/public_html/NagoyaCravings/` (ফোল্ডারটা) → `public_html/`-এর ভেতরে
   - `deploy/private/NagoyaCravings/` (ফোল্ডারটা) → `domains/soft.a2technologiesbd.com/private/`-এর ভেতরে
   - ⚠️ আগের upload-এর পুরনো ফাইল (পুরনো index.html, assets/, products/, categories/) আগে delete করুন
5. **PHP version**: cPanel → Select PHP Version → 8.2+; extensions: pdo_mysql, mbstring, openssl, fileinfo (সাধারণত on থাকে)
6. **Permissions**: private/NagoyaCravings → 750 (uploads + logs → 755)

## .htaccess — POS-only mode (already configured)
- `https://soft.a2technologiesbd.com/NagoyaCravings/` খুললে সরাসরি **/NagoyaCravings/pos**-এ redirect হবে — EC ডেমো পেজ কেউ দেখবে না
- `/NagoyaCravings/api/*` + `/NagoyaCravings/media/*` → PHP API · বাকি সব → SPA
- 🔔 **EC সাইট পরে লাইভ করার দিন**: `.htaccess` খুলে "POS-ONLY PHASE" ব্লকের ২ লাইন ডিলিট করুন (মার্ক করা আছে)

## Verify (ব্রাউজারে)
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
