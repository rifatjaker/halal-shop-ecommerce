হ্যাঁ, আমি বুঝতে পেরেছি।

নির্ধারিত structure:

Frontend: https://nagoyacravings.com
Backend/API: https://soft.a2technologiesbd.com/NagoyaCravings
User-এর লেখা URL-টি /nagoyaCravings নামে থাকলেও server-এর actual folder হবে NagoyaCravings
Database: POS এবং Website একই MySQL database ব্যবহার করবে
Files: Product/category images POS-এর private upload folder থেকে website-ও load করবে
বর্তমান backend ও frontend cross-domain setup-এর জন্য প্রস্তুত।

কাজের ধাপ
১. Domain ও SSL প্রস্তুত
nagoyacravings.com cPanel-এর addon/domain হিসেবে attach করতে হবে
CNAME/NS বা domain DNS pointing করতে হবে
SSL/Let’s Encrypt চালু করতে হবে
Frontend ও backend উভয় domain-ই HTTPS হবে
Backend public URL যেন HTTP না হয়ে হয়: https://soft.a2technologiesbd.com/NagoyaCravings/

২. POS backend live আছে কিনা verify
আগে এই URLগুলো test করতে হবে:
https://soft.a2technologiesbd.com/NagoyaCravings/api/pos/auth/me
https://soft.a2technologiesbd.com/NagoyaCravings/media/products/

POS login, sales, stock decrement এবং existing database চালু আছে কিনা নিশ্চিত করতে হবে।

৩. একই database-এর data structure update
Existing POS database maintain করতে হবে। Ecommerce-এর জন্য নতুন tables লাগতে পারে:

ecommerce_users
addresses
orders
order_items
order_status_history
customer_carts
customer_sessions
Payment/status fields
POS sales table এবং ecommerce orders table আলাদা রাখতে হবে। Checkout থেকে ecommerce order তৈরি হবে, তারপর POS-এর stock/update tables sync হবে। টেবিল-নামে conflict এড়াতে migration ও foreign keys আগে review করতে হবে।

৪. Ecommerce backend API তৈরি
Frontend-এর জন্য backend API যোগ হবে:

Customer registration/login
Product/category list
Product details
Cart
Checkout
Order placement
Order history
Address management
Stock availability
Cancel/refund request
Promo/coupon support, যদি লাগবে
Payment gateway integration
Transactional stock reservation ও decrement
POS এবং ecommerce sales একই database ব্যবহার করলেও দুই system-এর জন্য transaction-safe stock update লাগবে।

৫. CORS configuration
Server-এর .env-এ এই domain allow করতে হবে: CORS_ORIGINS=https://nagoyacravings.com

৬. Frontend production build
Website source আলাদা `frontend/website/` app-এ থাকে। Production build:
cd "D:\my projects\halal-shop-ecommerce\frontend"
npm run build:website

Build output হবে `frontend/website/dist/`; deploy copy তৈরি হবে `deploy/public_html/website/`।

৭. Frontend upload
`deploy/public_html/website/`-এর সব content upload করতে হবে: nagoyacravings.com/public_html/
যে মূল files/ফোল্ডার থাকবে:
public_html/index.html
public_html/assets/
public_html/.htaccess

React SPA routing-এর জন্য .htaccess-এ /shop, /cart, /product/... route-গুলো index.html-এ redirect করতে হবে।

৮. Backend deploy ও private database update
Existing:
soft.a2technologiesbd.com/public_html/NagoyaCravings
soft.a2technologiesbd.com/private/NagoyaCravings

এখানকার backend রাখতে হবে। New ecommerce migration run করা হবে। Existing POS data delete বা reseed নয়—database update preserving existing sales, stock এবং staff records।

৯. Backend domain-এর POS redirect
Website আলাদা domain-এ থাকে, তাই `soft.a2technologiesbd.com/NagoyaCravings/`-এর POS root redirect সরাবেন না।

Backend subfolder তবুও POS ও ecommerce-এর API serve করবে।

১০. Testing sequence
লাইভ হওয়ার আগে:

Frontend opens at nagoyacravings.com
Homepage loads
Product list backend থেকে আসে
Product images private backend থেকে আসে
POS /pos login এখনও কাজ করে
Ecommerce cart works
Test order creates
Stock decreases in same database
POS stock report immediately updated stock দেখায়
POS sale এবং ecommerce order দুটোই record হয়
Refund/return flow কাজ করে
Mobile, desktop ও browser console test
CORS এবং mixed-content error নেই
Demo credentials এবং JWT secrets production-ready

# Deploy FOlder Structure:
deploy/
└── public_html/
    ├── NagoyaCravings/   # POS ও backend frontend
    └── website/          # nagoyacravings.com-এর ecommerce frontend

Build-এর API endpoint: https://soft.a2technologiesbd.com/NagoyaCravings/


ভবিষ্যতের deployment command
POS rebuild:
cd "D:\my projects\halal-shop-ecommerce\frontend"
npm run build:pos


deploy/public_html/NagoyaCravings ফোল্ডারের কোন file এখন এই website build দ্বারা পরিবর্তিত হয়নি। React SPA routing-এর জন্য website folder-এ .htaccess তৈরি করা হয়েছে।

Server upload:

NagoyaCravings → soft.a2technologiesbd.com/public_html/NagoyaCravings
website → nagoyacravings.com/public_html
এইভাবে POS ও Website আলাদাভাবে upload করা যাবে।

Frontend source-ও আলাদা:
`frontend/pos/` → `npm run build:pos`
`frontend/website/` → `npm run build:website`

# Admin login: https://nagoyacravings.com/admin/login
Email: admin@halalmart.jp
Password: admin1234