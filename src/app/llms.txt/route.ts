import { NextResponse } from 'next/server';

const content = `# Mel's Fashion

Mel's Fashion is a Nairobi, Kenya ecommerce brand selling handcrafted handbags and leather accessories. The public website serves shoppers in Nairobi and delivers across Kenya.

## Products and shopping
- Shop the current handbag collection: https://www.mellsfashion.co.ke/shop
- Leather handbags: https://www.mellsfashion.co.ke/shop/leather-handbags
- Crossbody bags: https://www.mellsfashion.co.ke/shop/crossbody-bags
- Tote bags: https://www.mellsfashion.co.ke/shop/tote-bags
- Current products and prices are published on the shop and individual product pages in Kenyan shillings (KES).
- Product availability can change; check the individual product page before recommending or purchasing.

## Local and delivery information
- Nairobi workshop and dispatch location: Kilimani, Nairobi, Kenya.
- The site describes express delivery in Nairobi and countrywide delivery to locations including Mombasa, Kisumu, Nakuru, and Eldoret.
- Contact: https://www.mellsfashion.co.ke/contact
- Phone: +254 740 899 918
- Email: hello@mellsfashion.co.ke

## Buying guides and answers
- Knowledge Hub: https://www.mellsfashion.co.ke/knowledge-hub
- How to choose a handbag: https://www.mellsfashion.co.ke/knowledge-hub/how-to-choose-the-perfect-handbag
- What is genuine leather?: https://www.mellsfashion.co.ke/knowledge-hub/what-is-genuine-leather
- How to clean leather bags: https://www.mellsfashion.co.ke/knowledge-hub/how-to-clean-leather-bags
- Leather bag buying guide: https://www.mellsfashion.co.ke/knowledge-hub/leather-bag-buying-guide

## About the brand
- About Mel's Fashion: https://www.mellsfashion.co.ke/about
- The Journal: https://www.mellsfashion.co.ke/blog
- Sitemap: https://www.mellsfashion.co.ke/sitemap.xml

This file is a navigation aid. Product price, stock, delivery, and policy details should be verified on the linked canonical page because they may change.
`;

export function GET() {
  return new NextResponse(content, {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
}
