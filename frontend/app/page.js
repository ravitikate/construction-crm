import { cache } from 'react';
import ConstructionLandingPage from '@/components/landing/ConstructionLandingPage';

/**
 * Server half of the public landing page. Content is fetched once per render
 * (cached per request) from the CRM API so <title>, meta description, Open
 * Graph, Twitter cards, the canonical link and JSON-LD structured data all
 * reflect exactly what the admin / SEO role saves — not a build-time snapshot.
 */
const API_BASE = (process.env.API_URL || 'http://127.0.0.1:8010').replace(/\/$/, '');
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000').replace(/\/$/, '');

const getLandingContent = cache(async () => {
  try {
    const response = await fetch(`${API_BASE}/api/landing-page`, { next: { revalidate: 60 } });
    if (!response.ok) return null;
    return await response.json();
  } catch {
    return null; // backend offline — page renders with local defaults; metadata falls back too
  }
});

function absoluteUrl(path) {
  if (!path) return `${SITE_URL}/visioner-one-demo-poster.jpg`;
  if (/^https?:\/\//i.test(path)) return path;
  return `${SITE_URL}${path.startsWith('/') ? path : `/${path}`}`;
}

function parseInr(value) {
  const n = parseFloat(String(value).replace(/[^0-9.]/g, ''));
  return Number.isFinite(n) ? n : null;
}

export async function generateMetadata() {
  const c = await getLandingContent();
  const brand = c?.brandName || 'Visioner One';
  const product = c?.productName || 'Construction Project CRM';
  const seo = c?.seo || {};
  const title = seo.title?.trim() || `${brand} — ${product} | From first plan to final payment`;
  const description = seo.description?.trim() || c?.hero?.description || 'Plan projects, coordinate drawings, manage purchase, track inspections and trace bills in one connected construction CRM.';
  const keywords = (seo.keywords || 'construction CRM, construction project management software India, RA bill approval, BOQ management, builder CRM')
    .split(',').map((k) => k.trim()).filter(Boolean);
  const ogImage = absoluteUrl(seo.ogImage);
  const canonical = seo.canonical?.trim() || SITE_URL;

  return {
    metadataBase: new URL(SITE_URL),
    title,
    description,
    keywords,
    alternates: { canonical },
    robots: { index: true, follow: true, googleBot: { index: true, follow: true, 'max-image-preview': 'large', 'max-snippet': -1 } },
    openGraph: {
      type: 'website',
      locale: 'en_IN',
      url: canonical,
      siteName: brand,
      title,
      description,
      images: [{ url: ogImage, width: 1280, height: 720, alt: `${brand} — product walkthrough` }],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: [ogImage],
    },
  };
}

export const viewport = {
  themeColor: '#142922',
};

export default async function Home() {
  const c = await getLandingContent();
  const brand = c?.brandName || 'Visioner One';
  const product = c?.productName || 'Construction Project CRM';
  const description = (c?.seo?.description || '').trim() || c?.hero?.description || 'Plan projects, coordinate drawings, manage purchase, track inspections and trace bills in one connected construction CRM.';
  const logo = `${SITE_URL}/visioner-one-mark.svg`;

  // SoftwareApplication offers derived from the live pricing plans (numeric amounts only).
  const offers = (c?.pricing?.plans || [])
    .map((plan) => {
      const price = parseInr(plan.monthlyAmount);
      if (price === null) return null;
      return {
        '@type': 'Offer',
        name: `${plan.name} plan`,
        price: String(price),
        priceCurrency: 'INR',
        description: plan.desc || undefined,
        url: `${SITE_URL}/#pricing`,
      };
    })
    .filter(Boolean);

  const jsonLd = [
    {
      '@context': 'https://schema.org',
      '@type': 'Organization',
      name: brand,
      url: SITE_URL,
      logo,
      description,
    },
    {
      '@context': 'https://schema.org',
      '@type': 'WebSite',
      name: `${brand} — ${product}`,
      url: SITE_URL,
      inLanguage: 'en-IN',
    },
    {
      '@context': 'https://schema.org',
      '@type': 'SoftwareApplication',
      name: `${brand} — ${product}`,
      applicationCategory: 'BusinessApplication',
      operatingSystem: 'Web',
      url: SITE_URL,
      description,
      offers: offers.length ? offers : undefined,
    },
  ];

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <ConstructionLandingPage />
    </>
  );
}
