import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Leather Handbag Guides Kenya | Mel\'s Fashion Knowledge Hub',
  description: 'Practical guides on choosing, identifying, styling, cleaning, and protecting leather handbags in Kenya, with buying advice for Nairobi shoppers.',
  alternates: {
    canonical: '/knowledge-hub',
  },
  openGraph: {
    title: 'Leather Handbag Guides Kenya | Mel\'s Fashion Knowledge Hub',
    description: 'Practical leather handbag buying and care guides for shoppers in Kenya.',
    url: 'https://www.mellsfashion.co.ke/knowledge-hub',
    type: 'website',
  },
};

export default function KnowledgeHubLayout({ children }: { children: React.ReactNode }) {
  return children;
}
