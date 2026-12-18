import { SITE_URL } from './page';

/** Single-entry sitemap for the marketing page. */
export default function sitemap() {
  return [
    {
      url: SITE_URL,
      lastModified: new Date(),
      changeFrequency: 'weekly',
      priority: 1,
    },
  ];
}
