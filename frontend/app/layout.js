import { DEFAULT_APPEARANCE, initializeAppearance } from '@/lib/appearance';
import './globals.css';
import 'sweetalert2/dist/sweetalert2.min.css';
import { AuthProvider } from '@/lib/auth';
import { ToastProvider } from '@/components/Toast';
import GlobalProcessingLoader from '@/components/GlobalProcessingLoader';

const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000').replace(/\/$/, '');

/** Fallback metadata — the public page (app/page.js) overrides this with content saved by the admin / SEO role. */
export const metadata = {
  metadataBase: new URL(SITE_URL),
  title: 'Visioner One — Construction Project Management CRM',
  description: 'Plan projects, coordinate drawings, manage purchase, track inspections and trace bills in one connected construction CRM.',
  applicationName: 'Visioner One',
  keywords: ['construction CRM', 'construction project management', 'BOQ', 'RA bill approval'],
  icons: { icon: '/visioner-one-mark.png', shortcut: '/visioner-one-mark.png' },
};

export default function RootLayout({ children }) {
  return (
    <html lang="en-IN" data-theme={DEFAULT_APPEARANCE.theme} data-accent={DEFAULT_APPEARANCE.accent} data-font={DEFAULT_APPEARANCE.font} data-font-size={DEFAULT_APPEARANCE.fontSize} suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: initializeAppearance }} /></head>
      <body>
        <AuthProvider>
          <ToastProvider>
            {children}
            <GlobalProcessingLoader />
          </ToastProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
