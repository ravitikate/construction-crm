'use client';

import { useEffect, useRef, useState } from 'react';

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

export default function BrandLogo({ alt = 'Visioner One', ...props }) {
  const [src, setSrc] = useState(DEFAULT_LIGHT_LOGO);
  const logosRef = useRef({ light: null, dark: null, legacy: null });
  const updatedInPage = useRef(false);

  useEffect(() => {
    let active = true;
    setSrc(selectLogo(logosRef.current, currentTheme()));

    const loadLogo = async () => {
      try {
        const response = await fetch('/api/branding', { cache: 'no-store' });
        if (response.status === 404) return;
        if (!response.ok) throw new Error(`Could not load branding (${response.status})`);
        const data = await response.json();
        if (!active || updatedInPage.current) return;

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
  }, []);

  return (
    <img
      {...props}
      alt={alt}
      src={src}
      onError={() => {
        const fallback = defaultLogo(currentTheme());
        if (src !== fallback) setSrc(fallback);
      }}
    />
  );
}
