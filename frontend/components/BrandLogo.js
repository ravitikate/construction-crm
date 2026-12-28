'use client';

import { useEffect, useRef, useState } from 'react';
import { useAuth } from '@/lib/auth';

const DEFAULT_LIGHT_LOGO = '/visioner-one-logo.svg';
const DEFAULT_DARK_LOGO = '/visioner-one-logo-dark.svg';
const DEFAULT_FAVICON = '/visioner-one-mark.png';
export const BRANDING_LOGO_UPDATED_EVENT = 'branding:logo-updated';
const hasOwn = (value, key) => Object.prototype.hasOwnProperty.call(value || {}, key);
const currentTheme = () => document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
const defaultLogo = (theme) => theme === 'dark' ? DEFAULT_DARK_LOGO : DEFAULT_LIGHT_LOGO;

function selectLogo(logos, theme) {
  if (theme === 'dark') return logos.dark || logos.legacy || DEFAULT_DARK_LOGO;
  return logos.light || logos.legacy || DEFAULT_LIGHT_LOGO;
}

const withCacheBust = (url) => url ? `${url}${url.includes('?') ? '&' : '?'}v=${Date.now()}` : DEFAULT_FAVICON;

function applyFavicon(href) {
  let links = Array.from(document.querySelectorAll('link[rel~="icon"]'));
  if (links.length === 0) {
    const link = document.createElement('link');
    link.rel = 'icon';
    document.head.appendChild(link);
    links = [link];
  }
  links.forEach((link) => {
    link.href = href;
    link.type = 'image/png';
    link.sizes = '64x64';
  });
}

function updateFavicon(url) {
  applyFavicon(withCacheBust(url));
}

// Module-level cache & inflight dedup so /api/branding is fetched ONCE per session
// instead of 3–4 times on every single sidebar click!
let brandingCache = null;
let brandingInflight = null;

function fetchBrandingOnce() {
  if (brandingCache) return Promise.resolve(brandingCache);
  if (brandingInflight) return brandingInflight;
  brandingInflight = fetch('/api/branding', { cache: 'force-cache' })
    .then(async (response) => {
      if (response.status === 404) return null;
      if (!response.ok) throw new Error(`Could not load branding (${response.status})`);
      const data = await response.json();
      brandingCache = data;
      return data;
    })
    .finally(() => {
      brandingInflight = null;
    });
  return brandingInflight;
}

if (typeof window !== 'undefined') {
  window.addEventListener('buildbill:auth-change', () => {
    brandingCache = null;
    brandingInflight = null;
  });
}

export default function BrandLogo({ alt = 'Visioner One', ...props }) {
  const { user } = useAuth() || {};
  const tenantLogoUrl = user?.tenant_logo_url || null;
  const [src, setSrc] = useState(tenantLogoUrl || DEFAULT_LIGHT_LOGO);
  const logosRef = useRef({
    light: brandingCache?.light_logo_url || null,
    dark: brandingCache?.dark_logo_url || null,
    legacy: brandingCache?.logo_url || null,
  });
  const updatedInPage = useRef(false);

  useEffect(() => {
    if (tenantLogoUrl) {
      setSrc(tenantLogoUrl);
      return undefined;
    }
    let active = true;
    setSrc(selectLogo(logosRef.current, currentTheme()));

    const loadLogo = async () => {
      try {
        const data = await fetchBrandingOnce();
        if (!data || !active || updatedInPage.current) return;

        logosRef.current = {
          light: data.light_logo_url || null,
          dark: data.dark_logo_url || null,
          legacy: data.logo_url || null,
        };
        setSrc(selectLogo(logosRef.current, currentTheme()));
        updateFavicon(data.favicon_url);
      } catch (error) {
        console.error('Could not load the configured logo.', error);
      }
    };

    const updateLogo = (event) => {
      updatedInPage.current = true;
      const detail = event.detail || {};
      const next = { ...logosRef.current };
      if (hasOwn(detail, 'logoUrl')) next.legacy = detail.logoUrl || null;
      if (hasOwn(detail, 'lightLogoUrl')) next.light = detail.lightLogoUrl || null;
      if (hasOwn(detail, 'darkLogoUrl')) next.dark = detail.darkLogoUrl || null;
      logosRef.current = next;
      brandingCache = {
        ...(brandingCache || {}),
        logo_url: next.legacy,
        light_logo_url: next.light,
        dark_logo_url: next.dark,
        ...(hasOwn(detail, 'faviconUrl') ? { favicon_url: detail.faviconUrl } : {}),
      };
      setSrc(selectLogo(next, currentTheme()));
      if (hasOwn(detail, 'faviconUrl')) updateFavicon(detail.faviconUrl);
    };
    const updateForTheme = (event) => {
      const theme = event.detail?.theme || currentTheme();
      setSrc(selectLogo(logosRef.current, theme));
    };

    loadLogo();
    window.addEventListener(BRANDING_LOGO_UPDATED_EVENT, updateLogo);
    window.addEventListener('buildbill:appearance-change', updateForTheme);
    return () => {
      active = false;
      window.removeEventListener(BRANDING_LOGO_UPDATED_EVENT, updateLogo);
      window.removeEventListener('buildbill:appearance-change', updateForTheme);
    };
  }, [tenantLogoUrl]);

  return (
    <img
      {...props}
      alt={user?.tenant_name || alt}
      src={src}
      onError={() => {
        const fallback = defaultLogo(currentTheme());
        if (src !== fallback) setSrc(fallback);
      }}
    />
  );
}
