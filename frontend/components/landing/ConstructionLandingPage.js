'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { useAuth } from '@/lib/auth';
import { DEFAULT_LANDING_PAGE, mergeLandingPage } from '@/lib/landing-page-defaults';

const FONT_STACKS = {
  avenir: '"Avenir Next", Avenir, "Segoe UI", Inter, -apple-system, sans-serif',
  system: 'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
  inter: 'Inter, "Segoe UI", system-ui, -apple-system, sans-serif',
  georgia: 'Georgia, "Times New Roman", serif',
  trebuchet: '"Trebuchet MS", "Segoe UI", Verdana, sans-serif',
  verdana: 'Verdana, Geneva, Tahoma, sans-serif',
  tahoma: 'Tahoma, Geneva, sans-serif',
  arial: 'Arial, "Helvetica Neue", Helvetica, sans-serif',
  calibri: 'Calibri, "Segoe UI", "Helvetica Neue", sans-serif',
  cambria: 'Cambria, Georgia, "Times New Roman", serif',
  palatino: '"Palatino Linotype", "Book Antiqua", Palatino, serif',
  garamond: 'Garamond, "EB Garamond", "Times New Roman", serif',
  times: '"Times New Roman", Times, serif',
  century: '"Century Gothic", Futura, "Avenir Next", sans-serif',
  courier: '"Courier New", Courier, monospace',
  mono: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
  didone: '"Playfair Display", Didot, "Bodoni MT", Georgia, "Times New Roman", serif',
  cormorant: '"Cormorant Garamond", "Playfair Display", Georgia, serif',
};
const BASE_SIZES = { compact: '13px', small: '14px', base: '15.5px', large: '16.5px', 'x-large': '18px', 'xx-large': '20px' };
const ACCENT_STYLES = {
  'serif-italic': { font: '"Cormorant Garamond", "Playfair Display", Georgia, serif', style: 'italic', weight: '500' },
  'serif-upright': { font: '"Cormorant Garamond", "Playfair Display", Georgia, serif', style: 'normal', weight: '500' },
  'serif-bold': { font: '"Cormorant Garamond", "Playfair Display", Georgia, serif', style: 'normal', weight: '700' },
  'serif-bold-italic': { font: '"Cormorant Garamond", "Playfair Display", Georgia, serif', style: 'italic', weight: '700' },
  'sans-italic': { font: 'inherit', style: 'italic', weight: '600' },
  'sans-semibold': { font: 'inherit', style: 'normal', weight: '600' },
  'sans-bold': { font: 'inherit', style: 'normal', weight: '800' },
  mono: { font: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace', style: 'normal', weight: '700' },
};
/* Per-section size override — rendered as layout zoom with width compensation so the section still fits the column. */
const SIZE_ZOOM = {
  smaller: { zoom: 0.85, width: '117.65%' },
  larger: { zoom: 1.15, width: '86.96%' },
  largest: { zoom: 1.3, width: '76.92%' },
};
/* Line height — global page default and per-section tuning. Unitless for inheritance. */
const LINE_HEIGHTS = { tight: '1.35', normal: '1.6', relaxed: '1.9' };
/* Font style override for a whole section. */
const FONT_STYLES = { normal: 'normal', italic: 'italic' };
/* Per-section curated text tones — each redefines --v1-text / --v1-muted / --v1-muted-2 for that slot so the whole section's copy pivots together. */
const TEXT_COLORS = {
  paper: { text: '#f4f2ea', muted: '#c4cfc2', muted2: '#93a294' },
  ink: { text: '#101f18', muted: '#3d5045', muted2: '#62766a' },
  amber: { text: '#f6c87e', muted: '#d9a960', muted2: '#a87f47' },
  sage: { text: '#cfe3b6', muted: '#a3bb86', muted2: '#7d9463' },
  sky: { text: '#bfe3f5', muted: '#7fb4d4', muted2: '#5d89a3' },
  mint: { text: '#a9e8c7', muted: '#6fc498', muted2: '#4f8d6d' },
  champagne: { text: '#f5efe0', muted: '#cbb37f', muted2: '#8f8265' },
};

const MODULE_ICONS = {
  calendar: <><rect x="3.5" y="5" width="17" height="16" rx="2.5" /><path d="M7.5 3v4M16.5 3v4M3.5 10h17M8 14h3M8 17h6" /></>,
  tender: <><path d="m14 12-7.8 7.8a2 2 0 0 1-2.8-2.8L11.2 9" /><path d="m16 15 5-5M8 7l5-5M9 6l8 8M20 10l-8-8" /><path d="M12 18h8M16 15v3" /></>,
  drawing: <><path d="m4 18 9.2-11.1a2.5 2.5 0 0 1 3.8-.1l3 3.3a2.5 2.5 0 0 1-.1 3.5L11 21H5a1 1 0 0 1-1-1z" /><path d="m11.4 9.1 5.2 4.4M7 18h.01M15.4 6.7 18 4l2.8 2.5-2.6 2.8" /></>,
  budget: <><rect x="3" y="5" width="18" height="14" rx="2.5" /><path d="M3 10h18M7.5 15h3M16 14v3M14.5 15.5h3" /></>,
  cart: <><circle cx="9" cy="20" r="1.5" /><circle cx="18" cy="20" r="1.5" /><path d="M3 4h2l2.5 11.2a2 2 0 0 0 2 1.6h7.8a2 2 0 0 0 2-1.6L21 8H6" /><path d="M12 7v6M9 10h6" /></>,
  shield: <><path d="M12 3 20 6v5.5c0 4.5-3.1 7.9-8 9.5-4.9-1.6-8-5-8-9.5V6z" /><path d="m8.5 12 2.3 2.3 4.8-5" /></>,
  bill: <><path d="M7 3.5h8l4 4V21l-3-1.8L13 21l-3-1.8L7 21z" /><path d="M14.5 3.5v4h4M10 12h6M10 16h6" /></>,
};

function ModuleIcon({ name, size = 23 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {MODULE_ICONS[name] || MODULE_ICONS.budget}
    </svg>
  );
}

function Arrow({ diagonal = false, size = 16 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={diagonal ? 'M7 17 17 7M9 7h8v8' : 'M5 12h14M13 6l6 6-6 6'} />
    </svg>
  );
}

function Check({ size = 17, strokeWidth = 2.6 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M20 6 9 17l-5-5" />
    </svg>
  );
}

function BrandMark({ name, product }) {
  return (
    <a className="v1-logo" href="#top" aria-label={`${name} home`}>
      <img src="/visioner-one-mark.svg" alt="" width="38" height="38" />
      <span><strong>{name}</strong><small>{product}</small></span>
    </a>
  );
}

const CLIENT_GLYPHS = [
  <circle key="a" cx="9" cy="9" r="8" fill="currentColor" opacity=".9" />,
  <path key="b" d="M2 16 8.5 5l4 7 3-4.5L23 16Z" fill="currentColor" />,
  <path key="c" d="M3 17 12 4l9 13Z" fill="currentColor" />,
  <rect key="d" x="3" y="3" width="12" height="12" rx="2" fill="currentColor" />,
  <path key="e" d="M12 2v6M12 16v6M2 12h6M16 12h6" stroke="currentColor" strokeWidth="2.4" />,
  <path key="f" d="M4 4h14v6H4zM4 14h14v6H4z" fill="currentColor" />,
  <path key="g" d="M11 2a9 9 0 1 0 9 9" stroke="currentColor" strokeWidth="2.6" fill="none" strokeLinecap="round" />,
  <circle key="h" cx="11" cy="11" r="5" fill="currentColor" />,
];
const TESTI_HUES = [
  'linear-gradient(135deg,#F5C887,#D48E42)',
  'linear-gradient(135deg,#B5CC98,#5E8A4C)',
  'linear-gradient(135deg,#C9B8FF,#7C6FF0)',
  'linear-gradient(135deg,#8FD3FF,#4E9FE8)',
  'linear-gradient(135deg,#FFD6A5,#FF9E7D)',
  'linear-gradient(135deg,#9DF2E4,#2EBFA5)',
  'linear-gradient(135deg,#FFE08A,#F0B429)',
  'linear-gradient(135deg,#D3C0FF,#8B7CF6)',
];
const PLAN_ICONS = [
  <svg key="pl1" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="7" width="18" height="13" rx="2.5" /><path d="M8 7V5.5A2.5 2.5 0 0 1 10.5 3h3A2.5 2.5 0 0 1 16 5.5V7M3 13h18" /></svg>,
  <svg key="pl2" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3 20 6v5.5c0 4.6-3.1 8.1-8 9.9-4.9-1.8-8-5.3-8-9.9V6z" /><path d="m8.8 12 2.2 2.2 4.4-4.6" /></svg>,
  <svg key="pl3" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M3 21h18M5 21V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v16M15 9h4a1.6 1.6 0 0 1 1.6 1.6V21M9 7h2M9 11h2M9 15h2" /></svg>,
];
const RELAY_STYLE = [
  { path: 'M9 4 7 20M15 4l-2 16M4.5 9.5h16M3.5 14.5h16', color: '#f5c887', bg: 'rgba(233,173,98,.14)' },
  { path: 'M12 19h9M16.5 3.5a2.1 2.1 0 0 1 3 3L11 15l-4 1 1-4 8.5-8.5Z', color: '#e9ad62', bg: 'rgba(233,173,98,.2)' },
  { path: 'M12 3 20 6v5.5c0 4.6-3.1 8.1-8 9.9-4.9-1.8-8-5.3-8-9.9V6z', color: '#c9b8ff', bg: 'rgba(201,184,255,.15)' },
  { path: 'M3 9.5 12 4l9 5.5M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 21h18', color: '#b5cc98', bg: 'rgba(181,204,152,.15)' },
];
const DEMO_STAT_ICONS = [
  <svg key="ds1" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3 3 8l9 5 9-5-9-5Z" /><path d="M3 13l9 5 9-5" /></svg>,
  <svg key="ds2" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3 20 6v5.5c0 4.6-3.1 8.1-8 9.9-4.9-1.8-8-5.3-8-9.9V6z" /><path d="m8.8 12 2.2 2.2 4.4-4.6" /></svg>,
];

export default function ConstructionLandingPage() {
  const { user, loading: authLoading } = useAuth();
  const [page, setPage] = useState(DEFAULT_LANDING_PAGE);
  const [menuOpen, setMenuOpen] = useState(false);
  const [yearly, setYearly] = useState(false);
  const [toast, setToast] = useState(null);
  const rootRef = useRef(null);
  const lightsRef = useRef(null);
  const navRef = useRef(null);
  const toastTimer = useRef(null);

  const workspaceHref = user && !authLoading ? '/dashboard' : '/login';
  const workspaceLabel = user && !authLoading ? 'Open workspace' : page.nav.signIn;
  const typo = page.typography || {};
  const fontStack = FONT_STACKS[typo.fontFamily] || FONT_STACKS.cormorant;
  const baseSize = BASE_SIZES[typo.baseSize] || BASE_SIZES.base;
  const accentStyle = ACCENT_STYLES[typo.accent] || ACCENT_STYLES['serif-italic'];
  const lineHeight = LINE_HEIGHTS[typo.lineHeight] || LINE_HEIGHTS.normal;
  const themeVars = {
    '--v1-amber': page.theme?.accent || '#e9ad62',
    '--v1-amber-deep': page.theme?.darkAlt || '#d48e42',
    '--v1-font': fontStack,
    '--v1-font-size': baseSize,
    '--v1-line-height': lineHeight,
    '--v1-accent-font': accentStyle.font,
    '--v1-accent-style': accentStyle.style,
    '--v1-accent-weight': accentStyle.weight,
  };
  /* Section visibility — admin / SEO can hide any block from the public page. Defaults keep everything visible. */
  const vis = (key) => !page.sections || page.sections[key] !== false;
  const hiddenAnchors = new Set();
  if (!vis('demo')) hiddenAnchors.add('#demo');
  if (!vis('workflow')) hiddenAnchors.add('#workflow');
  if (!vis('platform')) hiddenAnchors.add('#platform');
  if (!vis('integrations')) hiddenAnchors.add('#integrations');
  if (!vis('testimonials')) hiddenAnchors.add('#testimonials');
  if (!vis('pricing')) hiddenAnchors.add('#pricing');

  useEffect(() => {
    let active = true;
    fetch('/api/landing-page', { cache: 'no-store' })
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => { if (active && data) setPage(mergeLandingPage(data)); })
      .catch(() => { /* local defaults keep the page fully functional offline */ });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return undefined;
    const RM = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    /* ---- nav shadow on scroll ---- */
    const nav = navRef.current;
    const onScroll = () => { if (nav) nav.classList.toggle('is-scrolled', window.scrollY > 32); };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();

    /* ---- hero lights layer — keep dots glued to the cover-cropped image ---- */
    const lightsEl = lightsRef.current;
    if (lightsEl) {
      const IW = 1376; const IH = 768; const FX = 0.72; const FY = 0.30;
      const placeLights = () => {
        const rect = lightsEl.parentElement.getBoundingClientRect();
        const scale = Math.max(rect.width / IW, rect.height / IH);
        const w = IW * scale; const h = IH * scale;
        lightsEl.style.width = `${w}px`;
        lightsEl.style.height = `${h}px`;
        lightsEl.style.transform = `translate3d(${((rect.width - w) * FX).toFixed(1)}px, ${((rect.height - h) * FY).toFixed(1)}px, 0)`;
      };
      placeLights();
      window.addEventListener('resize', placeLights, { passive: true });
    }

    /* ---- hero particle canvas — data dust & rising embers (no reduced motion) ---- */
    const pCanvas = root.querySelector('#v1HeroParticleCanvas');
    if (pCanvas && !RM) {
      const ctx2 = pCanvas.getContext('2d');
      let pw = (pCanvas.width = pCanvas.offsetWidth || window.innerWidth);
      let ph = (pCanvas.height = pCanvas.offsetHeight || window.innerHeight);
      const onResize = () => {
        pw = pCanvas.width = pCanvas.offsetWidth || window.innerWidth;
        ph = pCanvas.height = pCanvas.offsetHeight || window.innerHeight;
      };
      window.addEventListener('resize', onResize, { passive: true });
      const PARTICLES = Array.from({ length: 38 }, (_, i) => {
        const isAmber = i % 3 === 0;
        return {
          x: (0.42 + Math.random() * 0.54) * pw,
          y: Math.random() * ph,
          vx: (Math.random() - 0.5) * 0.32,
          vy: -(0.25 + Math.random() * 0.65),
          size: 0.8 + Math.random() * 2.2,
          alpha: 0.2 + Math.random() * 0.75,
          isAmber,
          seed: Math.random() * 100,
        };
      });
      let t2 = 0;
      const tick = () => {
        ctx2.clearRect(0, 0, pw, ph);
        t2 += 0.02;
        PARTICLES.forEach((p) => {
          p.y += p.vy;
          p.x += p.vx + Math.sin(t2 + p.seed) * 0.24;
          if (p.y < -10) { p.y = ph + 10; p.x = (0.42 + Math.random() * 0.54) * pw; }
          ctx2.beginPath();
          ctx2.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx2.fillStyle = p.isAmber ? `rgba(233, 173, 98, ${(p.alpha * 0.65).toFixed(3)})` : `rgba(84, 214, 255, ${(p.alpha * 0.75).toFixed(3)})`;
          ctx2.shadowBlur = p.size * 3.5;
          ctx2.shadowColor = p.isAmber ? 'rgba(233, 173, 98, 0.85)' : 'rgba(84, 214, 255, 0.85)';
          ctx2.fill();
        });
        ctx2.shadowBlur = 0;
        pCanvas._raf = window.requestAnimationFrame(tick);
      };
      tick();
    }

    /* ---- hero scene parallax (pointer fine + no reduced motion) ---- */
    const heroCine = root.querySelector('.v1-hero-cine');
    let onHeroMove = null; let onHeroLeave = null;
    if (heroCine && window.matchMedia('(pointer: fine)').matches && !RM) {
      const scene = heroCine.querySelector('.v1-hero-scene');
      const chips = heroCine.querySelectorAll('.v1-holo-chip');
      onHeroMove = (event) => {
        const r = heroCine.getBoundingClientRect();
        const tx = ((event.clientX - r.left) / r.width - 0.5) * 2;
        const ty = ((event.clientY - r.top) / r.height - 0.5) * 2;
        if (scene) scene.style.transform = `translate3d(${(-tx * 16).toFixed(2)}px, ${(-ty * 10).toFixed(2)}px, 0)`;
        chips.forEach((chip) => { chip.style.transform = `translate3d(${(tx * 18).toFixed(2)}px, ${(ty * 12).toFixed(2)}px, 0)`; });
      };
      onHeroLeave = () => { if (scene) scene.style.transform = 'translate3d(0,0,0)'; chips.forEach((chip) => { chip.style.transform = 'translate3d(0,0,0)'; }); };
      heroCine.addEventListener('mousemove', onHeroMove, { passive: true });
      heroCine.addEventListener('mouseleave', onHeroLeave, { passive: true });
    }

    /* ---- reveal on scroll ---- */
    const io = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) { entry.target.classList.add('is-in'); io.unobserve(entry.target); }
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -60px 0px' });
    root.querySelectorAll('.v1-reveal').forEach((el) => io.observe(el));
    const revealSafety = window.setTimeout(() => root.querySelectorAll('.v1-reveal:not(.is-in)').forEach((el) => el.classList.add('is-in')), 1200);

    /* ---- video autoplay fallback ---- */
    ['#v1DemoVideo', '#v1HeroHoloVideo'].forEach((sel) => {
      const video = root.querySelector(sel);
      if (video && !RM) {
        const tryPlay = () => { const r = video.play(); if (r && typeof r.catch === 'function') r.catch(() => {}); };
        tryPlay();
        video.addEventListener('canplay', tryPlay, { once: true });
      }
    });
    const video = root.querySelector('#v1DemoVideo');
    if (video && !RM) {
      const tryPlay = () => { const r = video.play(); if (r && typeof r.catch === 'function') r.catch(() => {}); };
      tryPlay();
      video.addEventListener('canplay', tryPlay, { once: true });
    }

    return () => {
      window.removeEventListener('scroll', onScroll);
      if (heroCine && onHeroMove) { heroCine.removeEventListener('mousemove', onHeroMove); heroCine.removeEventListener('mouseleave', onHeroLeave); }
      window.clearTimeout(revealSafety);
      io.disconnect();
    };
  }, []);

  const showToast = (message) => {
    setToast(message);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 3400);
  };

  const steps = (page.workflow?.steps || []);
  const modules = page.platform?.modules || [];
  const clips = page.moduleClips?.items || [];
  /* Dynamic section order + admin-added custom sections. sectionOrder controls
     every block (built-in + custom); hidden/removed built-ins keep their content. */
  const BUILTIN_ORDER = ['hero', 'trusted', 'demo', 'workflow', 'platform', 'moduleClips', 'integrations', 'testimonials', 'pricing', 'cta', 'footer'];
  const customSectionList = (Array.isArray(page.customSections) ? page.customSections : [])
    .filter((block) => block && block.id && (block.type === 'text' || block.type === 'banner'));
  const validCustomKeys = new Set(customSectionList.map((block) => `custom:${block.id}`));
  const rawOrder = Array.isArray(page.sectionOrder) ? page.sectionOrder : [];
  const filteredOrder = rawOrder.filter((key) => BUILTIN_ORDER.includes(key) || validCustomKeys.has(key));
  const sectionOrder = [...filteredOrder];
  BUILTIN_ORDER.forEach((key) => {
    if (sectionOrder.includes(key)) return;
    const defIdx = BUILTIN_ORDER.indexOf(key);
    const before = sectionOrder.findIndex((x) => { const i = BUILTIN_ORDER.indexOf(x); return i !== -1 && i > defIdx; });
    if (before === -1) sectionOrder.push(key); else sectionOrder.splice(before, 0, key);
  });
  const slotOrder = {};
  sectionOrder.forEach((key, index) => { slotOrder[key] = index + 1; });
  const sectionStyles = (page.sectionStyles && typeof page.sectionStyles === 'object') ? page.sectionStyles : {};
  const slotStyle = (key) => {
    const style = { order: slotOrder[key] || 999 };
    const override = sectionStyles[key];
    if (!override || typeof override !== 'object') return style;
    if (FONT_STACKS[override.fontFamily]) style['--v1-font'] = FONT_STACKS[override.fontFamily];
    const accent = ACCENT_STYLES[override.accent];
    if (accent) {
      style['--v1-accent-font'] = accent.font;
      style['--v1-accent-style'] = accent.style;
      style['--v1-accent-weight'] = accent.weight;
    }
    const size = SIZE_ZOOM[override.size];
    if (size) {
      style.zoom = size.zoom;
      style.width = size.width;
      style.marginLeft = 'auto';
      style.marginRight = 'auto';
    }
    if (LINE_HEIGHTS[override.lineHeight]) style.lineHeight = LINE_HEIGHTS[override.lineHeight];
    if (FONT_STYLES[override.fontStyle]) style.fontStyle = FONT_STYLES[override.fontStyle];
    const tone = TEXT_COLORS[override.textColor];
    if (tone) {
      style['--v1-text'] = tone.text;
      style['--v1-muted'] = tone.muted;
      style['--v1-muted-2'] = tone.muted2;
      style.color = tone.text;
    }
    return style;
  };
  /* ---- Ambient artwork + mono section-index labels (admin: settings → Ambient & section index) ---- */
  const DEFAULT_SEC_LABELS = { demo: 'Product clip', workflow: 'How it works', platform: 'Platform modules', moduleClips: 'Inside the modules', integrations: 'Integrations', testimonials: 'What teams say', pricing: 'Pricing', cta: 'A clearer way to build' };
  const ambient = page.ambient && typeof page.ambient === 'object' ? page.ambient : {};
  const ambientOn = ambient.enabled !== false;
  const secIndexOn = ambient.secIndex !== false;
  const storedLabels = ambient.labels && typeof ambient.labels === 'object' ? ambient.labels : {};
  const secLabels = {};
  Object.keys(DEFAULT_SEC_LABELS).forEach((key) => {
    const value = storedLabels[key];
    secLabels[key] = typeof value === 'string' && value.trim() ? value.trim() : DEFAULT_SEC_LABELS[key];
  });
  const visibleBuiltins = sectionOrder.filter((key) => BUILTIN_ORDER.includes(key) && vis(key) && DEFAULT_SEC_LABELS[key]);
  const secTotal = String(visibleBuiltins.length).padStart(2, '0');
  const secIndex = (key) => {
    if (!secIndexOn) return null;
    const pos = visibleBuiltins.indexOf(key);
    if (pos === -1 || !secLabels[key]) return null;
    return <span className="v1-sec-index"><b>{String(pos + 1).padStart(2, '0')}</b> / {secTotal} — {secLabels[key]}</span>;
  };
  const AMBIENT_ALT = { workflow: true, moduleClips: true, testimonials: true, cta: true };
  const ambientLayer = (key) => (ambientOn ? (
    <div className={`v1-ambient${AMBIENT_ALT[key] ? ' alt' : ''}`} aria-hidden="true">
      <svg className="v1-ambient-tower" viewBox="0 0 720 920" fill="none" aria-hidden="true"><g stroke="#54d6ff" strokeWidth="2.4" strokeOpacity=".9"><polygon points="235,195 545,195 545,845 235,845" /><polygon points="545,195 625,155 625,805 545,845" /><line x1="235" y1="300" x2="545" y2="300" /><line x1="235" y1="420" x2="545" y2="420" /><line x1="235" y1="540" x2="545" y2="540" /><line x1="235" y1="660" x2="545" y2="660" /><line x1="235" y1="780" x2="545" y2="780" /><line x1="297" y1="195" x2="297" y2="845" /><line x1="421" y1="195" x2="421" y2="845" /><line x1="172" y1="52" x2="702" y2="52" /><line x1="561" y1="20" x2="561" y2="152" /><line x1="561" y1="20" x2="250" y2="51" /><line x1="561" y1="20" x2="676" y2="51" /></g><circle cx="561" cy="17" r="7" fill="#e9ad62" /><ellipse cx="392" cy="505" rx="332" ry="402" stroke="#54d6ff" strokeWidth="1.6" strokeDasharray="3 15" /></svg>
    </div>
  ) : null);
  const clampPct = (value) => { const n = Number(value); return Number.isFinite(n) ? Math.min(100, Math.max(0, Math.round(n))) : 0; };
  const barTone = (tone) => (tone === 'amber' || tone === 'green' || tone === 'cyan' ? tone : 'cyan');
  const multiline = (text) => String(text || '').split('\n').map((line, index, arr) => <span key={index}>{line}{index < arr.length - 1 && <br />}</span>);

  const testiItems = page.testimonials?.items || [];
  const testiHalf = Math.ceil(testiItems.length / 2);
  const testiRows = [testiItems.slice(0, testiHalf), testiItems.slice(testiHalf)];
  const stepIcons = [
    <svg key="s1" width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3.5" y="5" width="17" height="16" rx="2.5" /><path d="M7.5 3v4M16.5 3v4M3.5 10h17M8 14h3" /></svg>,
    <svg key="s2" width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 16.5V13a8 8 0 0 1 6-7.7V4.5A1.5 1.5 0 0 1 11.5 3h1A1.5 1.5 0 0 1 14 4.5v.8a8 8 0 0 1 6 7.7v3.5" /><path d="M2.5 20h19" /></svg>,
    <svg key="s3" width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09z" /><path d="m12 15-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2z" /></svg>,
  ];
  const wfIconColors = ['#e9ad62', '#f5c887', '#c9b8ff', '#b5cc98'];
  /* Reduced motion — freeze the walkthrough clips on their poster frame. */
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const apply = () => {
      document.querySelectorAll('.v1-clip-video, #v1HeroHoloVideo').forEach((video) => {
        if (query.matches) { video.pause(); } else { video.play().catch(() => {}); }
      });
    };
    apply();
    if (query.addEventListener) query.addEventListener('change', apply); else query.addListener(apply);
    return () => { if (query.removeEventListener) query.removeEventListener('change', apply); else query.removeListener(apply); };
  }, []);

  return (
    <main className="construction-landing" id="main-content" ref={rootRef} style={themeVars} tabIndex={-1}>
      <a className="v1-skip" href="#main-content" style={{ order: -2 }}>Skip to content</a>
      {!vis('hero') && <h1 className="sr-only" style={{ order: -1 }}>{page.brandName} — {page.productName}</h1>}
      {/* ══════════ NAV ══════════ */}
      <header className="v1-nav" ref={navRef} style={{ order: 0 }}>
        <div className="v1-nav-inner">
          <BrandMark name={page.brandName} product={page.productName} />
          <nav aria-label="Primary">
            <ul className="v1-nav-links">
              {vis('platform') && <li><a href="#platform">{page.nav.platform}</a></li>}
              {vis('workflow') && <li><a href="#workflow">{page.nav.workflow}</a></li>}
              {vis('integrations') && <li><a href="#integrations">{page.nav.integrations}</a></li>}
              {vis('pricing') && <li><a href="#pricing">{page.nav.pricing}</a></li>}
            </ul>
          </nav>
          <div className="v1-nav-cta">
            <Link className="v1-signin" href={workspaceHref}>{user && !authLoading ? 'Dashboard' : page.nav.signIn}</Link>
            <Link className="v1-btn v1-btn-primary v1-btn-sm" href={workspaceHref}>Open workspace <Arrow size={14} /></Link>
            <button className="v1-hamburger" type="button" aria-label={menuOpen ? 'Close menu' : 'Open menu'} aria-expanded={menuOpen} onClick={() => setMenuOpen((v) => !v)}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M4 7h16M4 12h16M4 17h16" /></svg>
            </button>
          </div>
        </div>
        <div className={`v1-mobile-menu ${menuOpen ? 'open' : ''}`}>
          {vis('platform') && <a href="#platform" onClick={() => setMenuOpen(false)}>{page.nav.platform}</a>}
          {vis('workflow') && <a href="#workflow" onClick={() => setMenuOpen(false)}>{page.nav.workflow}</a>}
          {vis('integrations') && <a href="#integrations" onClick={() => setMenuOpen(false)}>{page.nav.integrations}</a>}
          {vis('pricing') && <a href="#pricing" onClick={() => setMenuOpen(false)}>{page.nav.pricing}</a>}
          <Link href={workspaceHref} onClick={() => setMenuOpen(false)}>{workspaceLabel} →</Link>
        </div>
      </header>

      <div className="v1-section-slot" style={slotStyle('hero')}>
      {/* ══════════ HERO — cinematic 3D studio scene (reference-style format; every word here is still admin-editable) ══════════ */}
      {vis('hero') && (
      <section className="v1-hero v1-hero-cine" aria-labelledby="v1-hero-heading">
        <div className="v1-hero-scene" aria-hidden="true">
          {/* Ambient holographic projection — last-created walkthrough clip, screen-blended as a light overlay over the tower */}
          <video className="v1-hero-holo-video" id="v1HeroHoloVideo" autoPlay muted loop playsInline preload="metadata" poster="/visioner-one-drawings-poster.jpg" tabIndex={-1} aria-hidden="true">
            <source src="/visioner-one-drawings.mp4" type="video/mp4" />
          </video>
          {/* LiDAR blueprint laser scanner sweeping the wireframe floors */}
          <div className="v1-lidar-scanner" aria-hidden="true">
            <div className="v1-lidar-beam" />
            <div className="v1-lidar-wave" />
          </div>
          <div className="v1-hero-lights" ref={lightsRef}>
            {/* Crane mast apex — FAA white double-flash strobe */}
            <span className="v1-strobe" style={{ left: '58.0%', top: '3.9%' }} />
            {/* Main jib tip (far right) — pulsing red obstruction light */}
            <span className="v1-red-obstr" style={{ left: '84.7%', top: '4.3%' }} />
            {/* Counter-jib tip (left arm) — alternating red obstruction light */}
            <span className="v1-red-alt" style={{ left: '49.0%', top: '13.1%' }} />
            {/* Tower crown, high slab — red obstruction light */}
            <span className="v1-red-obstr b2" style={{ left: '66.5%', top: '20.8%' }} />
            {/* Tower roof corner — amber aviation safety light */}
            <span className="v1-amber-obstr" style={{ left: '73.2%', top: '20.9%' }} />
            {/* Active deck, top glowing floor — warm golden worklight on/off */}
            <span className="v1-worklight" style={{ left: '64.7%', top: '32.6%' }} />
            {/* Weld point above the top deck — electric-blue arc flash bursts */}
            <span className="v1-weld" style={{ left: '61.5%', top: '30.2%' }} />
            {/* Wireframe BIM hologram nodes — cyan on/off telemetry pings */}
            <span className="v1-holo-node" style={{ left: '54.5%', top: '41.5%' }} />
            <span className="v1-holo-node" style={{ left: '81.4%', top: '36.5%', animationDelay: '.8s' }} />
            <span className="v1-holo-node" style={{ left: '72.0%', top: '48.5%', animationDelay: '1.6s' }} />
            <span className="v1-wl" style={{ left: '58.3%', top: '18.9%', animationDuration: '3.2s', animationDelay: '-.8s' }} />
            <span className="v1-wl" style={{ left: '70.4%', top: '28.8%', animationDuration: '4.7s', animationDelay: '-2.1s', width: 5, height: 5 }} />
            <span className="v1-wl" style={{ left: '64.3%', top: '32.0%', animationDuration: '5.6s', animationDelay: '-1.5s' }} />
            <span className="v1-wl" style={{ left: '57.8%', top: '34.8%', animationDuration: '3.9s', animationDelay: '-2.8s', width: 5, height: 5 }} />
            <span className="v1-wl" style={{ left: '66.1%', top: '54.0%', animationDuration: '4.2s', animationDelay: '-1.1s' }} />
            <span className="v1-wl" style={{ left: '65.4%', top: '66.7%', animationDuration: '5.1s', animationDelay: '-.4s' }} />
            <span className="v1-wl" style={{ left: '75.6%', top: '65.7%', animationDuration: '3.6s', animationDelay: '-2.4s', width: 5, height: 5 }} />
            <span className="v1-wl" style={{ left: '58.3%', top: '70.3%', animationDuration: '4.9s', animationDelay: '-1.9s' }} />
            <span className="v1-wl" style={{ left: '65.5%', top: '73.6%', animationDuration: '3.4s', animationDelay: '-.6s' }} />
            <span className="v1-wl" style={{ left: '58.4%', top: '81.5%', animationDuration: '5.4s', animationDelay: '-3.1s' }} />
            <span className="v1-wl" style={{ left: '61.2%', top: '81.4%', animationDuration: '4.1s', animationDelay: '-1.7s', width: 5, height: 5 }} />
            <span className="v1-wl" style={{ left: '75.4%', top: '80.2%', animationDuration: '3.8s', animationDelay: '-2.6s' }} />
            <span className="v1-wl" style={{ left: '82.6%', top: '81.6%', animationDuration: '4.4s', animationDelay: '-.2s' }} />
            <span className="v1-wl" style={{ left: '83.6%', top: '75.5%', animationDuration: '5.8s', animationDelay: '-1.3s', width: 5, height: 5 }} />
          </div>
          {/* Ambient luminous motes — digital data dust & rising work embers */}
          <canvas className="v1-hero-particle-canvas" id="v1HeroParticleCanvas" aria-hidden="true" />
        </div>
        <div className="v1-hero-shade" aria-hidden="true" />
        {/* Floating hologram telemetry — decorative, mirrors the in-scene blueprint/plan/budget holograms */}
        <div className="v1-holo-chip v1-holo-a" aria-hidden="true">
          <span className="v1-chip-beacon cyan"><span className="v1-chip-dot" /></span>
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="m4 18 9.2-11.1a2.5 2.5 0 0 1 3.8-.1l3 3.3a2.5 2.5 0 0 1-.1 3.5L11 21H5a1 1 0 0 1-1-1z" /><path d="m11.4 9.1 5.2 4.4" /></svg>
          <span><b>Sheet A-104 · REV 04</b><small>Drawing · issued for construction</small></span>
        </div>
        <div className="v1-holo-chip v1-holo-b" aria-hidden="true">
          <span className="v1-chip-beacon green"><span className="v1-chip-dot" /></span>
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><rect x="3.5" y="5" width="17" height="16" rx="2.5" /><path d="M7.5 3v4M16.5 3v4M3.5 10h17M8 14h3M8 17h6" /></svg>
          <span><b>Tower 02 · Week 12</b><small>Plan · milestone on track</small></span>
        </div>
        <div className="v1-holo-chip gold v1-holo-c" aria-hidden="true">
          <span className="v1-chip-beacon gold"><span className="v1-chip-dot" /></span>
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="5" width="18" height="14" rx="2.5" /><path d="M3 10h18M7.5 15h3M16 14v3M14.5 15.5h3" /></svg>
          <span><b>₹84.6 Cr BOQ</b><small>Budget · 92% reconciled</small></span>
        </div>
        <div className="v1-container v1-hero-cine-inner">
          <span className="v1-eyebrow v1-hero-eyebrow"><span className="v1-dot" />{page.hero.eyebrow}</span>
          <div className="v1-hero-foot">
            <h1 className="v1-h1 v1-hero-cine-h1" id="v1-hero-heading">{page.hero.title}<br /><span className="v1-serif">{page.hero.highlight}</span></h1>
            <div className="v1-hero-side">
              <p className="v1-hero-sub">{page.hero.description}</p>
              <div className="v1-ctas v1-hero-ctas">
                <a className="v1-btn v1-btn-primary" href="#platform">{page.hero.primaryLabel} <Arrow /></a>
                {vis('demo') && (
                  <a className="v1-btn v1-btn-ghost v1-hero-ghost" href="#demo">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.5v13a1 1 0 0 0 1.52.86l10.2-6.5a1 1 0 0 0 0-1.72L9.52 4.64A1 1 0 0 0 8 5.5Z" /></svg>
                    {page.hero.secondaryLabel}
                  </a>
                )}
              </div>
              <div className="v1-micro v1-hero-micro">
                <div className="v1-avatar-stack" aria-hidden="true">
                  {[['RI', 'linear-gradient(135deg,#F5C887,#D48E42)'], ['NR', 'linear-gradient(135deg,#B5CC98,#5E8A4C)'], ['VS', 'linear-gradient(135deg,#C9B8FF,#7C6FF0)'], ['AP', 'linear-gradient(135deg,#8FD3FF,#4E9FE8)'], ['SN', 'linear-gradient(135deg,#FFD6A5,#FF9E7D)']].map(([i, g]) => <span key={i} className="v1-avatar" style={{ background: g }}>{i}</span>)}
                </div>
                <span><span className="v1-stars">★★★★★</span><br /><strong>1,200+ site &amp; office teams</strong> build on Visioner One</span>
              </div>
            </div>
          </div>
        </div>
      </section>
      )}

      </div>
      <div className="v1-section-slot" style={slotStyle('trusted')}>
      {/* ══════════ TRUSTED BY ══════════ */}
      {vis('trusted') && (
      <section className="v1-trusted" aria-label={page.trusted.label}>
        <div className="v1-container"><p>{page.trusted.label}</p></div>
        <div className="v1-marquee">
          <div className="v1-marquee-track">
            {[...page.trusted.items, ...page.trusted.items].map((client, index) => (
              <span className="v1-client" key={`${client}-${index}`}>
                <svg width="21" height="21" viewBox="0 0 24 24" aria-hidden="true">{CLIENT_GLYPHS[index % CLIENT_GLYPHS.length]}</svg>
                {client}
              </span>
            ))}
          </div>
        </div>
      </section>
      )}

      </div>
      <div className="v1-section-slot" style={slotStyle('demo')}>
      {/* ══════════ PRODUCT CLIP ══════════ */}
      {vis('demo') && (
      <section className="v1-section v1-demo" id="demo" aria-labelledby="v1-demo-heading">
        {ambientLayer('demo')}
        <div className="v1-container">
          <div className="v1-head v1-reveal">
            {secIndex('demo')}
            <span className="v1-eyebrow"><span className="v1-dot" />{page.demo.eyebrow}</span>
            <h2 className="v1-h2" id="v1-demo-heading">{page.demo.title}<br /><span className="v1-serif">{page.demo.highlight}</span></h2>
          </div>
          <div className="v1-stage v1-reveal" role="region" aria-label="Visioner One product clip">
            <video className="v1-video" id="v1DemoVideo" autoPlay muted loop playsInline controls preload="metadata" poster={page.demo.poster} aria-label="Vendor abstract submitted, approved and paid — a nine second walkthrough">
              <source src={page.demo.video} type="video/mp4" />
              Your browser cannot play this video. <a href={page.demo.video}>Download the clip</a>.
            </video>
            <span className="v1-stage-pill"><span className="v1-dot" style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--v1-amber)', display: 'inline-block' }} />{page.demo.pill}</span>
          </div>
          <div className="v1-demo-bottom v1-reveal">
            <div className="v1-demo-copy">
              <h3>{page.demo.captionTitle}</h3>
              <p>{page.demo.caption}</p>
              <Link className="v1-btn v1-btn-primary" href={workspaceHref} style={{ marginTop: 18 }}>{workspaceLabel} <Arrow /></Link>
            </div>
            {(page.demo.stats || []).slice(0, 4).map((stat, index) => (
              <div className="v1-stat" key={`${stat.title}-${index}`}>
                <span className="v1-stat-ic">{DEMO_STAT_ICONS[index % DEMO_STAT_ICONS.length]}</span>
                <span><b>{stat.title}</b><span>{stat.text}</span></span>
              </div>
            ))}
          </div>
        </div>
      </section>
      )}

      </div>
      <div className="v1-section-slot" style={slotStyle('workflow')}>
      {/* ══════════ HOW IT WORKS ══════════ */}
      {vis('workflow') && (
      <section className="v1-section" id="workflow" aria-labelledby="v1-workflow-heading">
        {ambientLayer('workflow')}
        <div className="v1-container">
          <div className="v1-head v1-reveal">
            {secIndex('workflow')}
            <span className="v1-eyebrow"><span className="v1-dot" />{page.workflow.eyebrow}</span>
            <h2 className="v1-h2" id="v1-workflow-heading">{page.workflow.title}</h2>
            <p>{page.workflow.description}</p>
          </div>
          <div className="v1-steps">
            {steps.map((step, index) => (
              <article className="v1-step v1-reveal" key={step.number} data-step={step.number} style={{ transitionDelay: `${index * 0.12}s` }}>
                <span className="v1-step-num">{step.number}</span>
                <div className="v1-step-icon">{stepIcons[index % stepIcons.length]}</div>
                <p className="v1-step-tag">Step {index + 1}</p>
                <h3>{step.title}</h3>
                <p>{step.text}</p>
              </article>
            ))}
          </div>
        </div>
      </section>
      )}

      </div>
      <div className="v1-section-slot" style={slotStyle('platform')}>
      {/* ══════════ MODULES (#platform) ══════════ */}
      {vis('platform') && (
      <section className="v1-section v1-modules" id="platform" aria-labelledby="v1-platform-heading">
        {ambientLayer('platform')}
        <div className="v1-container">
          <div className="v1-head v1-reveal">
            {secIndex('platform')}
            <span className="v1-eyebrow"><span className="v1-dot" />{page.platform.eyebrow}</span>
            <h2 className="v1-h2" id="v1-platform-heading">{page.platform.title}</h2>
            <p>{page.platform.description}</p>
          </div>
          {page.platform.card && page.platform.card.enabled !== false && (
            <aside className="v1-hcard v1-reveal" aria-label="Shared project record — Tower 02 at a glance">
              <span className="v1-hcard-kicker"><span className="v1-hcard-dot" aria-hidden="true" />{page.platform.card.kicker}</span>
              <h3 className="v1-hcard-title">{page.platform.card.title}</h3>
              {(page.platform.card.items || []).slice(0, 6).map((item, index) => (
                <div className="v1-hbar-row" key={index}>
                  <div className="v1-hbar-top"><b>{item.label}</b><span>{item.meta}</span></div>
                  <div className="v1-hbar"><span className={`v1-hbar-fill tone-${barTone(item.tone)}`} style={{ width: `${clampPct(item.pct)}%` }} /></div>
                </div>
              ))}
              {page.platform.card.foot && <p className="v1-hcard-foot">{page.platform.card.foot}</p>}
            </aside>
          )}
          <div className="v1-modules-grid v1-reveal">
            {modules.map((module) => (
              <article className="v1-module" key={module.title}>
                <span className={`v1-module-icon tone-${module.accent || 'amber'}`}><ModuleIcon name={module.icon} /></span>
                <h3>{module.title}</h3>
                <p>{module.description}</p>
                <a className="v1-module-link" href={vis('workflow') ? '#workflow' : '#platform'}>{page.nav.workflow} <Arrow size={13} /></a>
              </article>
            ))}
          </div>
          {Array.isArray(page.platform.metrics) && page.platform.metrics.length > 0 && (
            <dl className="v1-principles v1-reveal">
              {page.platform.metrics.map((metric, index) => (
                <div key={`${metric.value}-${index}`}>
                  <dt>{metric.label}</dt>
                  <dd>{metric.value}</dd>
                </div>
              ))}
            </dl>
          )}
          {page.platform.note && <p className="v1-platform-note v1-reveal">{page.platform.note}</p>}
        </div>
      </section>
      )}

      </div>
      <div className="v1-section-slot" style={slotStyle('moduleClips')}>
      {/* ══════════ MODULE CLIPS ══════════ */}
      {vis('moduleClips') && clips.length > 0 && (
      <section className="v1-section v1-clips" id="module-clips" aria-labelledby="v1-clips-heading">
        {ambientLayer('moduleClips')}
        <div className="v1-container">
          <div className="v1-head v1-reveal">
            {secIndex('moduleClips')}
            <span className="v1-eyebrow"><span className="v1-dot" />{page.moduleClips?.eyebrow}</span>
            <h2 className="v1-h2" id="v1-clips-heading">{page.moduleClips?.title}</h2>
            {page.moduleClips?.description && <p>{page.moduleClips.description}</p>}
          </div>
          {page.moduleClips.card && page.moduleClips.card.enabled !== false && (
            <aside className="v1-hcard v1-hcard-warm v1-reveal" aria-label="Clip index — what the three walkthroughs cover">
              <span className="v1-hcard-kicker warm">{page.moduleClips.card.kicker}</span>
              <h3 className="v1-hcard-title">{multiline(page.moduleClips.card.title)}</h3>
              {(page.moduleClips.card.items || []).slice(0, 6).map((item, index) => (
                <div className="v1-ix-row" key={index}>
                  <span className="v1-ix-num">{String(index + 1).padStart(2, '0')}</span>
                  <span className="v1-ix-body"><b>{item.title}</b><span>{item.text}</span></span>
                  {item.pill && <span className="v1-ix-pill">{item.pill}</span>}
                </div>
              ))}
              {page.moduleClips.card.foot && <p className="v1-hcard-foot warm">{page.moduleClips.card.foot}</p>}
            </aside>
          )}
          <div className="v1-clips-list">
            {clips.map((clip, index) => (
              <article className={`v1-clip-row v1-reveal${index % 2 === 1 ? ' v1-clip-row-flip' : ''}`} key={`${clip.video}-${index}`}>
                <figure className="v1-clip-media">
                  <video className="v1-clip-video" autoPlay muted loop playsInline preload="metadata" poster={clip.poster} aria-label={`${clip.kicker || 'Walkthrough'} — ${clip.title}`}>
                    <source src={clip.video} type="video/mp4" />
                    Your browser cannot play this video. <a href={clip.video}>Download the clip</a>.
                  </video>
                  {clip.pill && <span className="v1-clip-pill">{clip.pill}</span>}
                </figure>
                <div className="v1-clip-copy">
                  <span className="v1-clip-kicker">{clip.kicker}</span>
                  <h3>{clip.title}</h3>
                  <p>{clip.description}</p>
                  {clip.metric && <span className="v1-clip-metric"><span className="v1-dot" aria-hidden="true" />{clip.metric}</span>}
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>
      )}

      </div>
      <div className="v1-section-slot" style={slotStyle('integrations')}>
      {/* ══════════ INTEGRATIONS ══════════ */}
      {vis('integrations') && (
      <section className="v1-section" id="integrations" aria-labelledby="v1-integrations-heading">
        {ambientLayer('integrations')}
        <div className="v1-container v1-integ">
          <div className="v1-reveal">
            {secIndex('integrations')}
            <span className="v1-eyebrow"><span className="v1-dot" />{page.integrations.eyebrow}</span>
            <h2 id="v1-integrations-heading">{page.integrations.title} <span className="v1-serif">{page.integrations.highlight}</span></h2>
            <p>{page.integrations.description}</p>
            <div className="v1-chips">
              {(page.integrations.apps || []).map((app) => (
                <span className="v1-app-chip" key={app}>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--v1-amber)" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6 9 17l-5-5" /></svg>
                  {app}
                </span>
              ))}
            </div>
            <Link className="v1-btn v1-btn-primary" href={workspaceHref}>{workspaceLabel} <Arrow /></Link>
          </div>
          <div className="v1-wf-card v1-reveal" style={{ transitionDelay: '.15s' }} role="group" aria-label={page.integrations.relayTitle}>
            <div className="v1-wf-head"><b>{page.integrations.relayTitle}</b><span className="v1-wf-badge">{page.integrations.relayKicker}</span></div>
            {(page.integrations.relayNodes || []).slice(0, 6).map((node, index) => {
              const style = RELAY_STYLE[index % RELAY_STYLE.length];
              return (
                <div className="v1-wf-node" key={`${node.title}-${index}`}>
                  <span className="v1-wf-ic" style={{ background: style.bg, color: style.color }}>
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d={style.path} /></svg>
                  </span>
                  <span><b>{node.title}</b><span className="s">{node.sub}</span></span>
                  <span className="v1-wf-status">{node.status}</span>
                </div>
              );
            })}
          </div>
        </div>
      </section>
      )}

      </div>
      <div className="v1-section-slot" style={slotStyle('testimonials')}>
      {/* ══════════ TESTIMONIALS ══════════ */}
      {vis('testimonials') && (
      <section className="v1-section v1-testi" id="testimonials" style={{ paddingTop: 30 }} aria-labelledby="v1-testimonials-heading">
        {ambientLayer('testimonials')}
        <div className="v1-container">
          <div className="v1-head v1-reveal" style={{ marginBottom: 40 }}>
            {secIndex('testimonials')}
            <span className="v1-eyebrow"><span className="v1-dot" />{page.testimonials.eyebrow}</span>
            <h2 className="v1-h2" id="v1-testimonials-heading">{page.testimonials.title}<br /><span className="v1-serif">{page.testimonials.highlight}</span></h2>
            <p>{page.testimonials.description}</p>
          </div>
          {page.testimonials.card && page.testimonials.card.enabled !== false && (
            <aside className="v1-hcard v1-hcard-warm v1-reveal" aria-label="Team feedback at a glance">
              <span className="v1-hcard-kicker warm">{page.testimonials.card.kicker}</span>
              <div className="v1-proof-big">
                <span className="v1-proof-score">{page.testimonials.card.score}</span>
                <span className="v1-proof-side"><span className="v1-proof-stars">★★★★★</span>{page.testimonials.card.scoreLabel && <small>{page.testimonials.card.scoreLabel}</small>}</span>
              </div>
              {(page.testimonials.card.stats || []).slice(0, 6).map((stat, index) => (
                <div className="v1-hbar-row" key={index}>
                  <div className="v1-hbar-top"><b>{stat.label}</b><span>{clampPct(stat.pct)}%</span></div>
                  <div className="v1-hbar"><span className={`v1-hbar-fill tone-${barTone(stat.tone)}`} style={{ width: `${clampPct(stat.pct)}%` }} /></div>
                </div>
              ))}
              {page.testimonials.card.foot && <p className="v1-hcard-foot warm">{page.testimonials.card.foot}</p>}
            </aside>
          )}
        </div>
        <div className="v1-testi-rows v1-reveal">
          {testiRows.map((rowItems, row) => rowItems.length > 0 && (
            <div className={`v1-testi-row ${row === 1 ? 'reverse' : ''}`} key={row}>
              {[...rowItems, ...rowItems].map((t, index) => (
                <figure className="v1-tcard" key={`${t.name}-${index}`}>
                  <div className="v1-t-stars" role="img" aria-label="Rated 5 out of 5">★★★★★</div>
                  <blockquote className="v1-t-quote">“{t.quote}”</blockquote>
                  <figcaption className="v1-t-foot">
                    <span className="v1-avatar" style={{ background: TESTI_HUES[(row * 4 + index) % TESTI_HUES.length] }}>{t.initials}</span>
                    <span><b>{t.name}</b><span>{t.role}</span></span>
                  </figcaption>
                </figure>
              ))}
            </div>
          ))}
        </div>
      </section>
      )}

      </div>
      <div className="v1-section-slot" style={slotStyle('pricing')}>
      {/* ══════════ PRICING ══════════ */}
      {vis('pricing') && (
      <section className="v1-section v1-pricing" id="pricing" aria-labelledby="v1-pricing-heading">
        {ambientLayer('pricing')}
        <div className="v1-container">
          <div className="v1-head v1-reveal" style={{ marginBottom: 6 }}>
            {secIndex('pricing')}
            <span className="v1-eyebrow"><span className="v1-dot" />{page.pricing.eyebrow}</span>
            <h2 className="v1-h2" id="v1-pricing-heading">{page.pricing.title} <span className="v1-serif">{page.pricing.highlight}</span></h2>
            <p>{page.pricing.description}</p>
          </div>
          <div className="v1-toggle-row v1-reveal">
            <span className={yearly ? '' : 'on'}>{page.pricing.monthlyLabel}</span>
            <button type="button" className="v1-switch" role="switch" aria-checked={yearly} aria-label={`Toggle ${page.pricing.yearlyLabel} billing`} onClick={() => setYearly((v) => !v)} />
            <span className={yearly ? 'on' : ''}>{page.pricing.yearlyLabel} <span className="v1-save">{page.pricing.saveBadge}</span></span>
          </div>
          <div className="v1-plans v1-reveal">
            {(page.pricing.plans || []).map((plan, index) => (
              <article className={`v1-plan ${plan.featured ? 'featured' : ''}`} key={`${plan.name}-${index}`}>
                {plan.featured && <span className="v1-popular">{page.pricing.mostPopular}</span>}
                <div className="v1-plan-head">
                  <span className="v1-plan-ic">{PLAN_ICONS[index % PLAN_ICONS.length]}</span>
                  <b>{plan.name}</b>
                </div>
                <div className="v1-price"><span className="v1-amount">{yearly ? plan.yearlyAmount : plan.monthlyAmount}</span><span className="v1-per">{yearly ? plan.yearlyPer : plan.monthlyPer}</span></div>
                <p className="v1-desc">{plan.desc}</p>
                <button type="button" className={`v1-btn ${plan.featured ? 'v1-btn-primary' : 'v1-btn-ghost'}`} onClick={() => showToast(`${plan.name} plan — we will set up your workspace right away.`)}>{plan.cta} <Arrow size={15} /></button>
                <small style={{ fontSize: 9.5, letterSpacing: '.14em', textTransform: 'uppercase', color: 'var(--v1-muted-2)', fontWeight: 800, marginBottom: 11 }}>Features</small>
                <ul className="v1-features" style={{ borderTop: 'none', paddingTop: 0 }}>
                  {(plan.features || []).map((feature) => (
                    <li key={feature}><Check size={16} strokeWidth={2.4} />{feature}</li>
                  ))}
                </ul>
              </article>
            ))}
          </div>
        </div>
      </section>
      )}

      </div>
      <div className="v1-section-slot" style={slotStyle('cta')}>
      {/* ══════════ FINAL CTA ══════════ */}
      {vis('cta') && (
      <section className="v1-cta-wrap" aria-labelledby="v1-cta-heading">
        {ambientLayer('cta')}
        <div className="v1-container">
          <div className="v1-cta-panel v1-reveal">
            {secIndex('cta')}
            <span className="v1-eyebrow" style={{ marginBottom: 18 }}><span className="v1-dot" />{page.cta.eyebrow}</span>
            <h2 id="v1-cta-heading">{page.cta.title}</h2>
            <p>{page.cta.description}</p>
            <Link className="v1-btn v1-btn-primary" href={workspaceHref} style={{ fontSize: 16, padding: '17px 34px' }}>{page.cta.buttonLabel} <Arrow size={17} /></Link>
          </div>
        </div>
      </section>
      )}

      </div>
      <div className="v1-section-slot" style={slotStyle('footer')}>
      {/* ══════════ FOOTER ══════════ */}
      {vis('footer') && (
      <footer className="v1-footer">
        <div className="v1-container">
          <div className="v1-footer-grid">
            <div className="v1-footer-brand">
              <BrandMark name={page.brandName} product={page.productName} />
              <p>{page.footer.tagline}</p>
            </div>
            {(page.footer.columns || []).map((column, columnIndex) => (
              <nav className="v1-f-col" aria-label={column.heading} key={`${column.heading}-${columnIndex}`}>
                <b>{column.heading}</b>
                <ul>
                  {(column.links || [])
                    .filter((link) => !hiddenAnchors.has(link.href))
                    .map((link, linkIndex) => {
                      const isInternal = typeof link.href === 'string' && link.href.startsWith('/');
                      return (
                        <li key={`${link.label}-${linkIndex}`}>
                          {isInternal
                            ? <Link href={link.href}>{link.label}</Link>
                            : <a href={link.href}>{link.label}</a>}
                        </li>
                      );
                    })}
                </ul>
              </nav>
            ))}
          </div>
          <div className="v1-footer-bottom">
            <span>{page.footer.copyright}</span>
            <span>{page.brandName.toUpperCase()} · {page.productName.toUpperCase()}</span>
          </div>
        </div>
      </footer>
      )}

      </div>
      {/* ══════════ CUSTOM SECTIONS ══════════ */}
      {customSectionList.filter((block) => !block.hidden && sectionOrder.includes(`custom:${block.id}`)).map((block) => (
        <div className="v1-section-slot" style={slotStyle(`custom:${block.id}`)} key={block.id}>
          {block.type === 'banner' ? (
            <section className="v1-section v1-custom-banner" aria-labelledby={`custom-${block.id}`}>
              <div className="v1-container">
                <div className="v1-custom-banner-inner">
                  {block.eyebrow && <span className="v1-eyebrow"><span className="v1-dot" />{block.eyebrow}</span>}
                  <h2 className="v1-h2" id={`custom-${block.id}`}>{block.title}</h2>
                  {block.body && <p>{block.body}</p>}
                  {block.primaryLabel && <Link className="v1-btn v1-btn-primary v1-btn-lg" href={block.primaryHref || '/login'} style={{ alignSelf: 'center', marginTop: 6 }}>{block.primaryLabel} <Arrow /></Link>}
                </div>
              </div>
            </section>
          ) : (
            <section className="v1-section v1-custom-text" aria-labelledby={`custom-${block.id}`}>
              <div className="v1-container v1-custom-text-inner">
                {block.eyebrow && <span className="v1-eyebrow"><span className="v1-dot" />{block.eyebrow}</span>}
                <h2 className="v1-h2" id={`custom-${block.id}`}>{block.title}</h2>
                {block.body && <p>{block.body}</p>}
              </div>
            </section>
          )}
        </div>
      ))}

      {/* ══════════ TOAST ══════════ */}
      <div className={`v1-toast ${toast ? 'show' : ''}`} role="status" aria-live="polite" style={{ order: 1000 }}>
        <Check size={17} />
        <span>{toast || ''}</span>
      </div>
    </main>
  );
}
