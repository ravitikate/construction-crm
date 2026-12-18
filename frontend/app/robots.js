import { SITE_URL } from './page';

/** robots.txt — public marketing site indexable; app screens and API are not. */
export default function robots() {
  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: [
          '/api/',
          '/login',
          '/dashboard',
          '/projects',
          '/subprojects',
          '/bills',
          '/tax-bills',
          '/budgets',
          '/work-orders',
          '/purchase-orders',
          '/vendors',
          '/clients',
          '/members',
          '/notifications',
          '/approvals',
          '/accounts-queue',
          '/billing-delay',
          '/instance-debits',
          '/settings',
          '/permissions',
        ],
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
