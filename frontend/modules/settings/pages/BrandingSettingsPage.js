'use client';

import { useCallback, useEffect, useState } from 'react';
import AppShell from '@/components/AppShell';
import { apiDelete, apiGet, apiPostForm } from '@/lib/api';
import { useToast, errMsg } from '@/components/Toast';
import { BRANDING_LOGO_UPDATED_EVENT } from '@/components/BrandLogo';

const DEFAULT_LIGHT_LOGO = '/visioner-one-logo.svg';
const DEFAULT_DARK_LOGO = '/visioner-one-logo-dark.svg';
const DEFAULT_FAVICON = '/visioner-one-mark.png';

export default function BrandingSettingsPage() {
  const toast = useToast();
  const [legacyLogoUrl, setLegacyLogoUrl] = useState(null);
  const [lightLogoUrl, setLightLogoUrl] = useState(null);
  const [darkLogoUrl, setDarkLogoUrl] = useState(null);
  const [faviconUrl, setFaviconUrl] = useState(null);
  const [lightLogoFile, setLightLogoFile] = useState(null);
  const [darkLogoFile, setDarkLogoFile] = useState(null);
  const [faviconFile, setFaviconFile] = useState(null);
  const [lightPreviewUrl, setLightPreviewUrl] = useState(null);
  const [darkPreviewUrl, setDarkPreviewUrl] = useState(null);
  const [faviconPreviewUrl, setFaviconPreviewUrl] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');

  const load = useCallback(async () => {
    try {
      const data = await apiGet('/branding');
      setLegacyLogoUrl(data.logo_url || null);
      setLightLogoUrl(data.light_logo_url || null);
      setDarkLogoUrl(data.dark_logo_url || null);
      setFaviconUrl(data.favicon_url || null);
    } catch (error) {
      toast(errMsg(error), 'err');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (!lightLogoFile) { setLightPreviewUrl(null); return undefined; }
    const url = URL.createObjectURL(lightLogoFile);
    setLightPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [lightLogoFile]);

  useEffect(() => {
    if (!darkLogoFile) { setDarkPreviewUrl(null); return undefined; }
    const url = URL.createObjectURL(darkLogoFile);
    setDarkPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [darkLogoFile]);

  useEffect(() => {
    if (!faviconFile) { setFaviconPreviewUrl(null); return undefined; }
    const url = URL.createObjectURL(faviconFile);
    setFaviconPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [faviconFile]);

  const announceBrandingChange = (detail) => {
    window.dispatchEvent(new CustomEvent(BRANDING_LOGO_UPDATED_EVENT, { detail }));
  };

  const uploadLogo = async (variant, event) => {
    event.preventDefault();
    const file = variant === 'light' ? lightLogoFile : darkLogoFile;
    if (!file) return;

    setBusy(`logo-${variant}`);
    try {
      const formData = new FormData();
      formData.append('logo', file);
      const data = await apiPostForm(`/settings/branding/logo/${variant}`, formData);
      const url = data[`${variant}_logo_url`];
      if (variant === 'light') {
        setLightLogoUrl(url);
        setLightLogoFile(null);
      } else {
        setDarkLogoUrl(url);
        setDarkLogoFile(null);
      }
      announceBrandingChange({
        logoUrl: legacyLogoUrl,
        lightLogoUrl: variant === 'light' ? url : lightLogoUrl,
        darkLogoUrl: variant === 'dark' ? url : darkLogoUrl,
        faviconUrl,
      });
      toast(`${variant === 'light' ? 'Light' : 'Dark'}-mode logo updated`);
    } catch (error) {
      toast(errMsg(error), 'err');
    } finally {
      setBusy('');
    }
  };

  const resetLogo = async (variant) => {
    setBusy(`logo-${variant}`);
    try {
      await apiDelete(`/settings/branding/logo/${variant}`);
      if (variant === 'light') {
        setLightLogoUrl(null);
        setLightLogoFile(null);
      } else {
        setDarkLogoUrl(null);
        setDarkLogoFile(null);
      }
      announceBrandingChange({
        logoUrl: legacyLogoUrl,
        lightLogoUrl: variant === 'light' ? null : lightLogoUrl,
        darkLogoUrl: variant === 'dark' ? null : darkLogoUrl,
        faviconUrl,
      });
      toast(`${variant === 'light' ? 'Light' : 'Dark'}-mode logo reset to its fallback`);
    } catch (error) {
      toast(errMsg(error), 'err');
    } finally {
      setBusy('');
    }
  };

  const resetLegacyLogo = async () => {
    setBusy('logo-legacy');
    try {
      await apiDelete('/settings/branding/logo');
      setLegacyLogoUrl(null);
      announceBrandingChange({ logoUrl: null, lightLogoUrl, darkLogoUrl, faviconUrl });
      toast('Shared fallback logo removed');
    } catch (error) {
      toast(errMsg(error), 'err');
    } finally {
      setBusy('');
    }
  };

  const uploadFavicon = async (event) => {
    event.preventDefault();
    if (!faviconFile) return;

    setBusy('favicon');
    try {
      const formData = new FormData();
      formData.append('favicon', faviconFile);
      const data = await apiPostForm('/settings/branding/favicon', formData);
      setFaviconUrl(data.favicon_url);
      setFaviconFile(null);
      announceBrandingChange({ logoUrl: legacyLogoUrl, lightLogoUrl, darkLogoUrl, faviconUrl: data.favicon_url });
      toast('Favicon updated');
    } catch (error) {
      toast(errMsg(error), 'err');
    } finally {
      setBusy('');
    }
  };

  const resetFavicon = async () => {
    setBusy('favicon');
    try {
      await apiDelete('/settings/branding/favicon');
      setFaviconUrl(null);
      setFaviconFile(null);
      announceBrandingChange({ logoUrl: legacyLogoUrl, lightLogoUrl, darkLogoUrl, faviconUrl: null });
      toast('Default favicon restored');
    } catch (error) {
      toast(errMsg(error), 'err');
    } finally {
      setBusy('');
    }
  };

  const renderLogoManager = (variant) => {
    const isLight = variant === 'light';
    const title = isLight ? 'Light mode logo' : 'Dark mode logo';
    const file = isLight ? lightLogoFile : darkLogoFile;
    const setFile = isLight ? setLightLogoFile : setDarkLogoFile;
    const previewUrl = isLight ? lightPreviewUrl : darkPreviewUrl;
    const configuredUrl = isLight ? lightLogoUrl : darkLogoUrl;
    const preview = previewUrl || configuredUrl || legacyLogoUrl || (isLight ? DEFAULT_LIGHT_LOGO : DEFAULT_DARK_LOGO);
    const busyKey = `logo-${variant}`;

    return (
      <section className="card card-pad branding-mode-card" key={variant}>
        <div className="branding-mode-title">
          <div><h3 className="card-title">{title}</h3><p className="card-sub">{isLight ? 'Shown when the CRM is using its light appearance.' : 'Shown when the CRM is using its dark appearance.'}</p></div>
          <span className={`branding-mode-badge ${variant}`}>{isLight ? 'LIGHT' : 'DARK'}</span>
        </div>
        <div className={`branding-preview ${isLight ? 'light-mode-preview' : 'dark-mode-preview'}`} aria-label={`${title} preview`}>
          {loading ? <span className="spinner" /> : <img src={preview} alt={`${title} preview`} />}
        </div>
        <form onSubmit={(event) => uploadLogo(variant, event)} className="mt14">
          <div className="field">
            <label htmlFor={`branding-logo-${variant}`}>Choose {variant} appearance logo</label>
            <input
              id={`branding-logo-${variant}`}
              className="input"
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={(event) => setFile(event.target.files?.[0] || null)}
              disabled={!!busy || loading}
            />
          </div>
          <div className="actions mt14">
            <button type="submit" className="btn primary" disabled={!file || !!busy || loading}>
              {busy === busyKey ? <span className="spinner" /> : `Upload ${variant} logo`}
            </button>
            {configuredUrl && (
              <button type="button" className="btn" onClick={() => resetLogo(variant)} disabled={!!busy || loading}>
                Reset to fallback
              </button>
            )}
          </div>
        </form>
      </section>
    );
  };

  const faviconPreview = faviconPreviewUrl || faviconUrl || DEFAULT_FAVICON;

  return (
    <AppShell title="Settings" crumbs={<><b>Home</b> • Settings • <b>Branding</b></>}>
      <div className="page-head">
        <div>
          <h1>Branding</h1>
          <span className="sub">Manage separate CRM logos for light and dark appearance modes.</span>
        </div>
      </div>

      <div className="branding-mode-grid">
        {renderLogoManager('light')}
        {renderLogoManager('dark')}
      </div>
      <div className="branding-fallback-note">
        <span>If a theme-specific logo is not set, the CRM uses the shared legacy logo when available, then its built-in Visioner One logo for that mode. Transparent PNG works best; PNG, JPG and WebP files up to 4 MB are supported.</span>
        {legacyLogoUrl && <button type="button" className="btn sm mt14" onClick={resetLegacyLogo} disabled={!!busy || loading}>{busy === 'logo-legacy' ? <span className="spinner" /> : 'Remove shared fallback logo'}</button>}
      </div>

      <div className="card card-pad mt14" style={{ maxWidth: 720 }}>
        <h3 className="card-title">Favicon</h3>
        <p className="card-sub">Upload a transparent square PNG between 16 and 512 pixels. It updates the browser tab icon immediately.</p>
        <div className="branding-preview favicon-preview" aria-label="Favicon preview">
          {loading ? <span className="spinner" /> : <img src={faviconPreview} alt="Current favicon preview" />}
        </div>
        <form onSubmit={uploadFavicon} className="mt14">
          <div className="field">
            <label htmlFor="branding-favicon">Choose a favicon (16-512 px square PNG, max 1 MB)</label>
            <input
              id="branding-favicon"
              className="input"
              type="file"
              accept="image/png"
              onChange={(event) => setFaviconFile(event.target.files?.[0] || null)}
              disabled={!!busy || loading}
            />
          </div>
          <div className="actions mt14">
            <button type="submit" className="btn primary" disabled={!faviconFile || !!busy || loading}>
              {busy === 'favicon' ? <span className="spinner" /> : 'Upload favicon'}
            </button>
            {faviconUrl && (
              <button type="button" className="btn" onClick={resetFavicon} disabled={!!busy || loading}>
                Restore default favicon
              </button>
            )}
          </div>
        </form>
      </div>
    </AppShell>
  );
}
