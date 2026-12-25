# POTRIFY — Pakistan-focused art store

A responsive art storefront with a Node.js backend, SQLite order database, secure custom-photo upload, Pakistan-only order gate, and password-protected studio dashboard.

## Run locally

1. Install Node.js 20 or newer.
2. In this folder run `npm install`.
3. Copy `.env.example` to `.env` and set `ADMIN_PASSWORD` to a long unique password. The server loads `.env` automatically.
4. Run `npm start`.
5. Open http://localhost:3000.

The local development server allows localhost requests for testing. In production, order and custom-commission submissions are accepted only when the server verifies the visitor's IP country as `PK`. If country lookup is unavailable, the server fails closed. The customer must also select Pakistan as the delivery country, provide a Pakistan mobile number, and complete a Pakistan delivery address. IP geolocation is not proof of nationality and VPNs can bypass location checks; the enforceable commercial rule is Pakistan-only delivery.

## Included functionality

- Curated product collection, search, category filters, price sorting and cart.
- Expanded art library genres including history and civilisations, war machines and military history, ancient warfare, medieval armour and castles, naval and aviation history, South Asian heritage, Islamic art and architecture, mythology, engineering, maps, automotive art, wildlife, travel posters, surrealism and more.
- The storefront shows the full genre directory; empty genres display a coming-soon message until artwork is published into them.
- Server-side product pricing: checkout sends product IDs and quantities; the server recalculates the total from its database.
- Pakistan-only checkout, local mobile-number validation, province and postal code fields.
- COD, Easypaisa manual transfer, JazzCash manual transfer and bank transfer.
- Order references, persistent SQLite records, order statuses and CSV export.
- Custom portrait commission form with JPG/PNG/WEBP upload (10 MB maximum).
- Password-protected admin dashboard for products, orders and commission requests.
- Rate limiting, HTTP security headers, server-side validation and admin authentication.

## Payment integration — important

Easypaisa, JazzCash and bank transfer are manual payment choices. The store does not automatically collect or verify payment. Add only your verified merchant/payment details to the environment variables, and confirm each transfer in your own merchant/bank account. To accept automated wallet/card payments, obtain an approved merchant account and integrate the provider's official API/webhook flow on the server. Never put merchant secrets in browser JavaScript.

## Production deployment checklist

- Deploy this Node app on a host that supports persistent disk storage (SQLite and uploaded photos are stored in `data/` and `public/uploads/`).
- Use HTTPS, a trusted reverse proxy, and set `TRUST_PROXY_HOPS` correctly. Do not trust arbitrary client-supplied country headers.
- Set a strong `ADMIN_PASSWORD`; keep `.env` private.
- Use a persistent encrypted backup for the SQLite database and uploaded portraits. Set an upload retention/deletion policy and publish a privacy policy.
- Replace all sample Unsplash images with artwork you own or have licensed.
- Configure verified business contact details, shipping fees, delivery timelines, returns/refunds, privacy and terms pages.
- Test IP-country blocking from Pakistan and from outside Pakistan. Country lookup uses ipapi.co; a lookup outage blocks new submissions.
- Before launch, arrange courier fulfilment and merchant onboarding for the payment methods you intend to offer.

## Reference design principles

The experience borrows broad ecommerce patterns from curated art retailers: editorial discovery, collection filters, product details, format clarity and an intentional custom-commission path. All copy and implementation are original; sample product imagery is illustrative.


## Add your own artwork

Sign in to the Studio dashboard from the storefront. Choose a title, price, genre and print format, then upload a JPG, PNG or WEBP image directly from your computer (up to 10 MB). The image is stored in `public/uploads/` and its product record is stored in SQLite. You may also use a direct HTTPS image URL instead of uploading a file. Available genres include Portraits, Space & Cosmos, Movie-inspired Posters, Anime & Manga, Gaming, Music & Pop Culture, Abstract, Vintage, Modern, Nature & Landscapes, Architecture, Typography and Photography. Only upload and sell artwork you own or are licensed to use; movie characters, logos and official poster artwork may be protected by copyright or trademark.
