# Mells Fashion storefront redesign baseline

Date: 2026-12-09
Scope: local-only customer-facing visual redesign on branch `storefront-luxury-redesign`.

## Preserved route surface

The existing App Router routes remain in place: `/`, `/shop`, `/shop/[category]`, `/product/[id]`, `/wishlist`, `/checkout`, `/auth`, `/auth/forgot-password`, `/auth/reset-password`, `/dashboard`, `/admin`, `/blog`, `/blog/[id]`, `/reviews`, `/about`, `/contact`, the four SEO landing routes (`/crossbody-bags-kenya`, `/genuine-leather-bags-kenya`, `/leather-bags-nairobi`, `/luxury-handbags-kenya`, `/tote-bags-nairobi`, `/womens-handbags-kenya`), `/knowledge-hub`, `/knowledge-hub/[slug]`, `/payment/callback`, `/llms.txt`, `/robots.txt`, and `/sitemap.xml`. Existing API routes under `/api` are not changed.

## Preserved business systems

- Supabase products, profiles, orders, storage, authentication, wishlist, cart snapshots, stock and reservation records.
- Server-side price verification, inventory reservation, Paystack initialization/verification/callback/webhook handling.
- Admin product and order management, including the verified product PATCH endpoint.
- Customer registration, login, verification, recovery, dashboard, cart, wishlist, reviews, blog, WhatsApp and contact links.

## Preserved SEO assets

Root and page metadata, canonical URLs, Open Graph/Twitter metadata, server-rendered product reads, product/breadcrumb/organization/local-business structured data, sitemap, robots, llms.txt, article slugs, internal links, product names/descriptions, and image alt text remain owned by their existing files. The redesign changes presentation classes and shared storefront components only.

## Visual baseline and redesign direction

The current storefront already uses Inter and Playfair Display, but relies heavily on a full-screen photographic hero, broad centered navigation, and dense utility styling. The local redesign introduces a quieter maison-style system: warm ivory surfaces, espresso text, a terracotta accent, editorial split hero, compact utility strip, restrained borders, clearer product information, exact stock labels, and more deliberate whitespace.

## Known risks and validation targets

1. Shared components affect many routes, so the local preview must check homepage, shop/category grids, product detail, wishlist, cart drawer and checkout.
2. Product images continue to use the existing public Supabase URLs and `ProductImage` component; no storage or image records are changed.
3. Product cards keep add-to-cart and wishlist handlers and expose name, category, price and available stock directly.
4. Production is not deployed from this branch. Any future publication requires explicit approval after regression review.
