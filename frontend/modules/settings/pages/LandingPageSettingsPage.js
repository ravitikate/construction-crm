'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import AppShell from '@/components/AppShell';
import { apiGet, apiPut } from '@/lib/api';
import { errMsg, useToast } from '@/components/Toast';
import { DEFAULT_LANDING_PAGE, mergeLandingPage } from '@/lib/landing-page-defaults';
import { IcArrowDown, IcArrowUp, IcEye, IcEyeOff, IcPlus, IcTrash } from '@/components/Icons';

const ICON_OPTIONS = [
  ['calendar', 'Planning'], ['tender', 'Bidding & tenders'], ['drawing', 'Drawings'], ['budget', 'Budget / BOQ'],
  ['cart', 'Purchase'], ['shield', 'Quality'], ['bill', 'Bill tracking'],
];
const ACCENT_OPTIONS = [
  ['amber', 'Amber'], ['blue', 'Blue'], ['green', 'Green'],
  ['purple', 'Purple'], ['rose', 'Rose'], ['orange', 'Orange'],
];
const FONT_OPTIONS = [
  ['avenir', 'Avenir Next / Avenir'],
  ['system', 'System UI'],
  ['inter', 'Inter'],
  ['georgia', 'Georgia (serif)'],
  ['trebuchet', 'Trebuchet MS'],
  ['verdana', 'Verdana'],
  ['tahoma', 'Tahoma'],
  ['arial', 'Arial'],
  ['calibri', 'Calibri'],
  ['cambria', 'Cambria (serif)'],
  ['palatino', 'Palatino'],
  ['garamond', 'Garamond (serif)'],
  ['times', 'Times New Roman (serif)'],
  ['century', 'Century Gothic'],
  ['courier', 'Courier New'],
  ['mono', 'Monospace (ui-monospace)'],
  ['didone', 'Playfair Display — editorial Didone'],
  ['cormorant', 'Cormorant Garamond — editorial serif (default)'],
];
const SIZE_OPTIONS = [
  ['compact', 'Compact — 13px'],
  ['small', 'Small — 14px'],
  ['base', 'Base — 15.5px (default)'],
  ['large', 'Large — 16.5px'],
  ['x-large', 'X-large — 18px'],
  ['xx-large', 'XX-large — 20px'],
];
const SECTION_SIZE_OPTIONS = [
  ['inherit', 'Inherit global'],
  ['smaller', 'Smaller (85%)'],
  ['larger', 'Larger (115%)'],
  ['largest', 'Largest (130%)'],
];
const LINE_HEIGHT_OPTIONS = [
  ['tight', 'Tight — 1.35'],
  ['normal', 'Normal — 1.6 (default)'],
  ['relaxed', 'Relaxed — 1.9'],
];
const SECTION_LINE_HEIGHT_OPTIONS = [
  ['inherit', 'Inherit global'],
  ['tight', 'Tight (1.35)'],
  ['normal', 'Normal (1.6)'],
  ['relaxed', 'Relaxed (1.9)'],
];
const FONT_STYLE_OPTIONS = [
  ['inherit', 'Inherit global'],
  ['normal', 'Normal'],
  ['italic', 'Italic'],
];
const TEXT_COLOR_OPTIONS = [
  ['inherit', 'Inherit global'],
  ['paper', 'Paper (light text)'],
  ['ink', 'Ink (dark text)'],
  ['amber', 'Amber'],
  ['sage', 'Sage green'],
  ['sky', 'Sky blue'],
  ['mint', 'Mint'],
  ['champagne', 'Champagne (reference look)'],
];
const ACCENT_OPTIONS_TYPO = [
  ['serif-italic', 'Serif italic (default)'],
  ['serif-upright', 'Serif roman'],
  ['serif-bold', 'Serif bold'],
  ['serif-bold-italic', 'Serif bold italic'],
  ['sans-italic', 'Sans italic'],
  ['sans-semibold', 'Sans semibold'],
  ['sans-bold', 'Sans bold'],
  ['mono', 'Monospace'],
];
const TONE_OPTIONS = [['cyan', 'Cyan'], ['amber', 'Amber'], ['green', 'Green']];
const AMBIENT_LABEL_FIELDS = [
  ['demo', 'Product clip'], ['workflow', 'How it works'], ['platform', 'Platform & capabilities'], ['moduleClips', 'Module clips'],
  ['integrations', 'Integrations'], ['testimonials', 'Testimonials'], ['pricing', 'Pricing'], ['cta', 'Closing CTA'],
];

const THEME_FIELDS = [
  ['accent', 'Button / detail accent'], ['highlight', 'Hero highlight'],
  ['dark', 'Dark section base'], ['darkAlt', 'Dark section blend'],
  ['paper', 'Page background'], ['surface', 'Alternate section background'],
  ['ink', 'Heading / primary text'], ['muted', 'Supporting text'],
  ['darkText', 'Heading color on dark panels'], ['darkMuted', 'Text color on dark panels'],
];
const SECTION_TOGGLES = [
  ['hero', 'Hero', 'Headline, buttons, animated console mock'],
  ['trusted', 'Trusted by marquee', 'Scrolling builder / PMC logos strip'],
  ['demo', 'Product clip', 'Embedded walkthrough video section'],
  ['workflow', 'How it works', 'Numbered handoff steps'],
  ['platform', 'Platform & capabilities', 'Module cards grid and principles'],
  ['moduleClips', 'Module clips', 'Alternating Planning / Bidding / Drawings walkthrough rows'],
  ['integrations', 'Integrations', 'App chips and Approval Relay card'],
  ['testimonials', 'Testimonials', 'Two-row customer quote marquee'],
  ['pricing', 'Pricing', 'Plans with monthly / yearly toggle'],
  ['cta', 'Closing call to action', 'Final panel with workspace button'],
  ['footer', 'Footer', 'Link columns and copyright bar'],
];

function Field({ label, children, full = false, hint }) {
  return <div className={`field ${full ? 'span-full' : ''}`}>
    <label>{label}</label>
    {children}
    {hint && <span className="hint">{hint}</span>}
  </div>;
}

function Section({ number, title, description, children }) {
  return <section className="card landing-admin-section">
    <div className="landing-admin-section-head">
      <span className="landing-admin-section-number">{number}</span>
      <div><h2>{title}</h2><p>{description}</p></div>
    </div>
    <div className="landing-admin-section-body">{children}</div>
  </section>;
}

export default function LandingPageSettingsPage() {
  const toast = useToast();
  const [content, setContent] = useState(DEFAULT_LANDING_PAGE);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');
  const [dirty, setDirty] = useState(false);
  const [styleEditorFor, setStyleEditorFor] = useState(null);

  const load = useCallback(async () => {
    try {
      const data = await apiGet('/landing-page');
      setContent(mergeLandingPage(data));
      setDirty(false);
    } catch (error) {
      toast(errMsg(error), 'err');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => { load(); }, [load]);

  const setPath = (path, value) => {
    const keys = path.split('.');
    setContent((current) => {
      const next = { ...current };
      let nextCursor = next;
      let currentCursor = current;
      keys.slice(0, -1).forEach((key) => {
        nextCursor[key] = { ...currentCursor[key] };
        nextCursor = nextCursor[key];
        currentCursor = currentCursor[key];
      });
      nextCursor[keys[keys.length - 1]] = value;
      return next;
    });
    setDirty(true);
  };

  const updateListItem = (section, listName, index, value) => {
    setContent((current) => ({
      ...current,
      [section]: {
        ...current[section],
        [listName]: current[section][listName].map((item, itemIndex) => itemIndex === index ? value : item),
      },
    }));
    setDirty(true);
  };

  const addListItem = (section, listName, value) => {
    setContent((current) => ({
      ...current,
      [section]: { ...current[section], [listName]: [...current[section][listName], value] },
    }));
    setDirty(true);
  };

  const removeListItem = (section, listName, index) => {
    setContent((current) => ({
      ...current,
      [section]: { ...current[section], [listName]: current[section][listName].filter((_, itemIndex) => itemIndex !== index) },
    }));
    setDirty(true);
  };

  const updateCardListItem = (section, listKey, index, key, value) => {
    setContent((current) => {
      const sectionData = current[section] || {};
      const card = sectionData.card || {};
      const list = Array.isArray(card[listKey]) ? card[listKey] : [];
      return { ...current, [section]: { ...sectionData, card: { ...card, [listKey]: list.map((item, itemIndex) => (itemIndex === index ? { ...item, [key]: value } : item)) } } };
    });
    setDirty(true);
  };
  const addCardListItem = (section, listKey, value, max = 6) => {
    setContent((current) => {
      const sectionData = current[section] || {};
      const card = sectionData.card || {};
      const list = Array.isArray(card[listKey]) ? card[listKey] : [];
      if (list.length >= max) return current;
      return { ...current, [section]: { ...sectionData, card: { ...card, [listKey]: [...list, value] } } };
    });
    setDirty(true);
  };
  const removeCardListItem = (section, listKey, index, min = 1) => {
    setContent((current) => {
      const sectionData = current[section] || {};
      const card = sectionData.card || {};
      const list = Array.isArray(card[listKey]) ? card[listKey] : [];
      if (list.length <= min) return current;
      return { ...current, [section]: { ...sectionData, card: { ...card, [listKey]: list.filter((_, itemIndex) => itemIndex !== index) } } };
    });
    setDirty(true);
  };

  const BUILTIN_ORDER = SECTION_TOGGLES.map(([key]) => key);
  const order = Array.isArray(content.sectionOrder) && content.sectionOrder.length ? content.sectionOrder : BUILTIN_ORDER;
  const customSections = Array.isArray(content.customSections) ? content.customSections : [];
  const removedBuiltins = BUILTIN_ORDER.filter((key) => !order.includes(key));
  const labelFor = (key) => {
    const builtin = SECTION_TOGGLES.find(([builtinKey]) => builtinKey === key);
    if (builtin) return builtin[1];
    const custom = customSections.find((block) => `custom:${block.id}` === key);
    return custom ? (custom.title || 'Custom section') : 'Removed section';
  };
  const moveSection = (key, dir) => {
    const index = order.indexOf(key);
    const target = index + dir;
    if (index < 0 || target < 0 || target >= order.length) return;
    const next = [...order];
    [next[index], next[target]] = [next[target], next[index]];
    setPath('sectionOrder', next);
  };
  const removeSection = (key) => setPath('sectionOrder', order.filter((item) => item !== key));
  const restoreSection = (key) => {
    const next = [...order];
    const defIdx = BUILTIN_ORDER.indexOf(key);
    const before = next.findIndex((item) => { const i = BUILTIN_ORDER.indexOf(item); return i !== -1 && i > defIdx; });
    if (before === -1) next.push(key); else next.splice(before, 0, key);
    setPath('sectionOrder', next);
  };
  const addCustomSection = (type) => {
    const id = `s${Math.random().toString(36).slice(2, 9)}`;
    const block = type === 'banner'
      ? { id, type, hidden: false, eyebrow: 'NEW', title: 'Your headline here.', body: 'Short, calm, confident — say the one thing this page is for.', primaryLabel: 'Open your workspace', primaryHref: '/login' }
      : { id, type, hidden: false, eyebrow: 'NEW', title: 'Your headline here.', body: 'Two or three sentences that say exactly what the visitor gets. Keep it short.' };
    setContent((current) => ({
      ...current,
      customSections: [...(Array.isArray(current.customSections) ? current.customSections : []), block],
      sectionOrder: [...(Array.isArray(current.sectionOrder) && current.sectionOrder.length ? current.sectionOrder : BUILTIN_ORDER), `custom:${id}`],
    }));
    setDirty(true);
  };
  const updateCustomSection = (id, key, value) => {
    setContent((current) => ({
      ...current,
      customSections: current.customSections.map((block) => (block.id === id ? { ...block, [key]: value } : block)),
    }));
    setDirty(true);
  };
  const removeCustomSection = (id) => {
    setContent((current) => ({
      ...current,
      customSections: current.customSections.filter((block) => block.id !== id),
      sectionOrder: (current.sectionOrder || BUILTIN_ORDER).filter((item) => item !== `custom:${id}`),
    }));
    setDirty(true);
  };

  const sectionStyles = (content.sectionStyles && typeof content.sectionStyles === 'object') ? content.sectionStyles : {};
  const sectionStyleSummary = (key) => {
    const override = sectionStyles[key];
    if (!override) return null;
    const parts = [];
    const font = FONT_OPTIONS.find(([value]) => value === override.fontFamily);
    if (font) parts.push(font[1].split(' (')[0]);
    const size = SECTION_SIZE_OPTIONS.find(([value]) => value === override.size);
    if (size) parts.push(size[1].split(' (')[0]);
    const accent = ACCENT_OPTIONS_TYPO.find(([value]) => value === override.accent);
    if (accent) parts.push(accent[1]);
    const lineHeight = SECTION_LINE_HEIGHT_OPTIONS.find(([value]) => value === override.lineHeight);
    if (lineHeight && override.lineHeight !== 'inherit') parts.push(lineHeight[1].split(' (')[0]);
    const fontStyle = FONT_STYLE_OPTIONS.find(([value]) => value === override.fontStyle);
    if (fontStyle && override.fontStyle !== 'inherit') parts.push(fontStyle[1]);
    const textColor = TEXT_COLOR_OPTIONS.find(([value]) => value === override.textColor);
    if (textColor && override.textColor !== 'inherit') parts.push(textColor[1].split(' (')[0]);
    return parts.length ? parts.join(' · ') : null;
  };
  const setSectionStyle = (key, prop, value) => {
    setContent((current) => {
      const map = { ...(current.sectionStyles || {}) };
      const entry = { ...(map[key] || {}) };
      if (value === 'inherit') delete entry[prop]; else entry[prop] = value;
      if (Object.keys(entry).length) map[key] = entry; else delete map[key];
      return { ...current, sectionStyles: map };
    });
    setDirty(true);
  };
  const resetSectionStyle = (key) => {
    setContent((current) => {
      const map = { ...(current.sectionStyles || {}) };
      delete map[key];
      return { ...current, sectionStyles: map };
    });
    setDirty(true);
  };

  const updateModuleClip = (index, key, value) => {
    setContent((current) => ({
      ...current,
      moduleClips: {
        ...current.moduleClips,
        items: current.moduleClips.items.map((item, itemIndex) => (itemIndex === index ? { ...item, [key]: value } : item)),
      },
    }));
    setDirty(true);
  };

  const updateModule = (index, key, value) => {
    setContent((current) => ({
      ...current,
      platform: {
        ...current.platform,
        modules: current.platform.modules.map((item, itemIndex) => (itemIndex === index ? { ...item, [key]: value } : item)),
      },
    }));
    setDirty(true);
  };

  const addModule = () => {
    setContent((current) => ({
      ...current,
      platform: {
        ...current.platform,
        modules: [...current.platform.modules, { icon: 'budget', title: 'New capability', description: 'Describe how this workflow helps your project teams.', accent: 'amber' }],
      },
    }));
    setDirty(true);
  };

  const updateMetric = (index, key, value) => {
    setContent((current) => ({
      ...current,
      platform: {
        ...current.platform,
        metrics: current.platform.metrics.map((metric, itemIndex) => (itemIndex === index ? { ...metric, [key]: value } : metric)),
      },
    }));
    setDirty(true);
  };

  const updateStep = (index, key, value) => {
    setContent((current) => ({
      ...current,
      workflow: {
        ...current.workflow,
        steps: current.workflow.steps.map((step, itemIndex) => (itemIndex === index ? { ...step, [key]: value } : step)),
      },
    }));
    setDirty(true);
  };

  const addStep = () => {
    setContent((current) => ({
      ...current,
      workflow: {
        ...current.workflow,
        steps: [...current.workflow.steps, { number: String(current.workflow.steps.length + 1).padStart(2, '0'), title: 'New step', text: 'Describe this handoff in your project workflow.' }],
      },
    }));
    setDirty(true);
  };

  const updateStat = (index, key, value) => {
    setContent((current) => ({
      ...current,
      demo: {
        ...current.demo,
        stats: current.demo.stats.map((stat, itemIndex) => (itemIndex === index ? { ...stat, [key]: value } : stat)),
      },
    }));
    setDirty(true);
  };

  const updateRelayNode = (index, key, value) => {
    setContent((current) => ({
      ...current,
      integrations: {
        ...current.integrations,
        relayNodes: current.integrations.relayNodes.map((node, itemIndex) => (itemIndex === index ? { ...node, [key]: value } : node)),
      },
    }));
    setDirty(true);
  };

  const updateTestimonial = (index, key, value) => {
    setContent((current) => ({
      ...current,
      testimonials: {
        ...current.testimonials,
        items: current.testimonials.items.map((item, itemIndex) => (itemIndex === index ? { ...item, [key]: value } : item)),
      },
    }));
    setDirty(true);
  };

  const updatePlan = (planIndex, key, value) => {
    setContent((current) => ({
      ...current,
      pricing: {
        ...current.pricing,
        plans: current.pricing.plans.map((plan, itemIndex) => (itemIndex === planIndex ? { ...plan, [key]: value } : plan)),
      },
    }));
    setDirty(true);
  };

  const updatePlanFeature = (planIndex, featureIndex, value) => {
    setContent((current) => ({
      ...current,
      pricing: {
        ...current.pricing,
        plans: current.pricing.plans.map((plan, itemIndex) => (itemIndex === planIndex
          ? { ...plan, features: plan.features.map((feature, fi) => (fi === featureIndex ? value : feature)) }
          : plan)),
      },
    }));
    setDirty(true);
  };

  const addPlanFeature = (planIndex) => {
    setContent((current) => ({
      ...current,
      pricing: {
        ...current.pricing,
        plans: current.pricing.plans.map((plan, itemIndex) => (itemIndex === planIndex
          ? { ...plan, features: [...plan.features, 'New feature'] }
          : plan)),
      },
    }));
    setDirty(true);
  };

  const removePlanFeature = (planIndex, featureIndex) => {
    setContent((current) => ({
      ...current,
      pricing: {
        ...current.pricing,
        plans: current.pricing.plans.map((plan, itemIndex) => (itemIndex === planIndex
          ? { ...plan, features: plan.features.filter((_, fi) => fi !== featureIndex) }
          : plan)),
      },
    }));
    setDirty(true);
  };

  const updateColumnHeading = (columnIndex, value) => {
    setContent((current) => ({
      ...current,
      footer: {
        ...current.footer,
        columns: current.footer.columns.map((column, itemIndex) => (itemIndex === columnIndex ? { ...column, heading: value } : column)),
      },
    }));
    setDirty(true);
  };

  const updateLink = (columnIndex, linkIndex, key, value) => {
    setContent((current) => ({
      ...current,
      footer: {
        ...current.footer,
        columns: current.footer.columns.map((column, itemIndex) => (itemIndex === columnIndex
          ? { ...column, links: column.links.map((link, li) => (li === linkIndex ? { ...link, [key]: value } : link)) }
          : column)),
      },
    }));
    setDirty(true);
  };

  const addLink = (columnIndex) => {
    setContent((current) => ({
      ...current,
      footer: {
        ...current.footer,
        columns: current.footer.columns.map((column, itemIndex) => (itemIndex === columnIndex
          ? { ...column, links: [...column.links, { label: 'New link', href: '/' }] }
          : column)),
      },
    }));
    setDirty(true);
  };

  const removeLink = (columnIndex, linkIndex) => {
    setContent((current) => ({
      ...current,
      footer: {
        ...current.footer,
        columns: current.footer.columns.map((column, itemIndex) => (itemIndex === columnIndex
          ? { ...column, links: column.links.filter((_, li) => li !== linkIndex) }
          : column)),
      },
    }));
    setDirty(true);
  };

  const addColumn = () => {
    setContent((current) => ({
      ...current,
      footer: {
        ...current.footer,
        columns: [...current.footer.columns, { heading: 'New column', links: [{ label: 'New link', href: '/' }] }],
      },
    }));
    setDirty(true);
  };

  const removeColumn = (columnIndex) => {
    setContent((current) => ({
      ...current,
      footer: {
        ...current.footer,
        columns: current.footer.columns.filter((_, itemIndex) => itemIndex !== columnIndex),
      },
    }));
    setDirty(true);
  };

  const save = async (event) => {
    event.preventDefault();
    setBusy('save');
    try {
      const data = await apiPut('/settings/landing-page', content);
      setContent(mergeLandingPage(data.content || content));
      setDirty(false);
      toast('Landing page changes saved');
    } catch (error) {
      toast(error?.errors ? Object.values(error.errors).flat()[0] : errMsg(error), 'err');
    } finally {
      setBusy('');
    }
  };

  const body = (
    <div className="landing-admin-page">
      <div className="landing-admin-head">
        <div className="page-head">
          <div><h1>Landing Page</h1><span className="sub">Every section, headline, plan, link and SEO tag on the public website. Visible to Super Admin and the SEO role.</span></div>
        </div>
        <div className="landing-admin-actions">
          <Link className="btn" href="/" target="_blank" rel="noreferrer"><IcEye /> View public page</Link>
          <button className="btn primary" type="submit" form="landing-page-form" disabled={!!busy || loading || !dirty}>
            {busy === 'save' ? <span className="spinner" /> : 'Save changes'}
          </button>
        </div>
      </div>

      <div className="landing-admin-note"><span>✦</span><span><strong>Changes are saved to the CRM database.</strong> The public landing page updates as soon as you save — no deploy needed. The sample dashboard inside the hero is an illustrative mock; everything around it (copy, plans, testimonials, video, footer links, SEO tags, section visibility) is editable here.</span></div>

      {loading ? <div className="card card-pad" style={{ textAlign: 'center', padding: 38 }}><span className="spinner" /> Loading page content…</div> : (
        <form id="landing-page-form" onSubmit={save}>
          <Section number="00" title="Sections — order, show & add" description="Full control over the page: reorder any block with the arrows, toggle visibility, delete a built-in section from the page (its content is kept and can be restored), or add your own custom text / banner sections. Every word on the page is editable in the sections below. Changes apply to the public page after saving.">
            <div className="landing-admin-organizer">
              {order.map((key, index) => {
                const isCustom = key.startsWith('custom:');
                const builtin = isCustom ? null : SECTION_TOGGLES.find(([builtinKey]) => builtinKey === key);
                const custom = isCustom ? customSections.find((block) => `custom:${block.id}` === key) : null;
                if (isCustom && !custom) return null;
                const label = labelFor(key);
                const hint = builtin ? builtin[2] : (custom.type === 'banner' ? 'Custom banner call-to-action' : 'Custom text block');
                const hidden = isCustom ? !!custom.hidden : (content.sections && content.sections[key] === false);
                const styleOpen = styleEditorFor === key;
                const styleOverride = sectionStyles[key];
                const styleLine = sectionStyleSummary(key);
                return (
                  <div className="landing-admin-org-item" key={key}>
                    <div className={`landing-admin-org-row is-visible${hidden ? ' is-off' : ''}`}>
                      <span className="landing-admin-org-pos" aria-hidden="true">{index + 1}</span>
                      <span className="txt"><b>{label}{isCustom && <em className="landing-admin-org-badge">CUSTOM</em>}</b><small>{hint}</small>{styleLine && <small className="landing-admin-org-styleline">{styleLine}</small>}</span>
                      <button type="button" className="btn icon-action" aria-label={`Move ${label} up`} onClick={() => moveSection(key, -1)} disabled={index === 0}><IcArrowUp /></button>
                      <button type="button" className="btn icon-action" aria-label={`Move ${label} down`} onClick={() => moveSection(key, 1)} disabled={index === order.length - 1}><IcArrowDown /></button>
                      <button type="button" className="btn icon-action" aria-label={hidden ? `Show ${label}` : `Hide ${label}`} aria-pressed={hidden} onClick={() => isCustom ? updateCustomSection(custom.id, 'hidden', !custom.hidden) : setPath(`sections.${key}`, !hidden)}>{hidden ? <IcEyeOff /> : <IcEye />}</button>
                      <button type="button" className={`btn icon-action${styleOpen ? ' active' : ''}`} aria-label={`Typography for ${label}`} aria-pressed={styleOpen} onClick={() => setStyleEditorFor(styleOpen ? null : key)}><span className="landing-admin-org-aa">Aa</span></button>
                      <button type="button" className="btn icon-action danger" aria-label={`Remove ${label} from the page`} onClick={() => isCustom ? removeCustomSection(custom.id) : removeSection(key)}><IcTrash /></button>
                    </div>
                    {styleOpen && (
                      <div className="landing-admin-org-style" role="group" aria-label={`Typography for ${label}`}>
                        <Field label="Font family"><select className="input sm" value={(styleOverride && styleOverride.fontFamily) || 'inherit'} onChange={(event) => setSectionStyle(key, 'fontFamily', event.target.value)}><option value="inherit">Inherit global</option>{FONT_OPTIONS.map(([value, optionLabel]) => <option key={value} value={value}>{optionLabel}</option>)}</select></Field>
                        <Field label="Section size"><select className="input sm" value={(styleOverride && styleOverride.size) || 'inherit'} onChange={(event) => setSectionStyle(key, 'size', event.target.value)}>{SECTION_SIZE_OPTIONS.map(([value, optionLabel]) => <option key={value} value={value}>{optionLabel}</option>)}</select></Field>
                        <Field label="Highlight word style"><select className="input sm" value={(styleOverride && styleOverride.accent) || 'inherit'} onChange={(event) => setSectionStyle(key, 'accent', event.target.value)}><option value="inherit">Inherit global</option>{ACCENT_OPTIONS_TYPO.map(([value, optionLabel]) => <option key={value} value={value}>{optionLabel}</option>)}</select></Field>
                        <Field label="Line height"><select className="input sm" value={(styleOverride && styleOverride.lineHeight) || 'inherit'} onChange={(event) => setSectionStyle(key, 'lineHeight', event.target.value)}>{SECTION_LINE_HEIGHT_OPTIONS.map(([value, optionLabel]) => <option key={value} value={value}>{optionLabel}</option>)}</select></Field>
                        <Field label="Font style"><select className="input sm" value={(styleOverride && styleOverride.fontStyle) || 'inherit'} onChange={(event) => setSectionStyle(key, 'fontStyle', event.target.value)}>{FONT_STYLE_OPTIONS.map(([value, optionLabel]) => <option key={value} value={value}>{optionLabel}</option>)}</select></Field>
                        <Field label="Text color"><select className="input sm" value={(styleOverride && styleOverride.textColor) || 'inherit'} onChange={(event) => setSectionStyle(key, 'textColor', event.target.value)}>{TEXT_COLOR_OPTIONS.map(([value, optionLabel]) => <option key={value} value={value}>{optionLabel}</option>)}</select></Field>
                        <button type="button" className="btn sm" onClick={() => resetSectionStyle(key)} disabled={!styleOverride}>Reset to global</button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="divider" />
            <div className="landing-admin-subhead"><h3>Add a section</h3><p>Restore a built-in section that was deleted, or add a custom block. Custom blocks show up in the organizer above like any other section and can be reordered, hidden, edited or deleted.</p></div>
            <div className="landing-admin-addbar">
              {removedBuiltins.map((key) => {
                const builtin = SECTION_TOGGLES.find(([builtinKey]) => builtinKey === key);
                return <button type="button" className="btn sm" key={key} onClick={() => restoreSection(key)}><IcPlus /> Add {builtin[1]}</button>;
              })}
              <button type="button" className="btn sm primary" onClick={() => addCustomSection('text')}><IcPlus /> Add text section</button>
              <button type="button" className="btn sm primary" onClick={() => addCustomSection('banner')}><IcPlus /> Add banner / CTA section</button>
            </div>

            {customSections.length > 0 && (<>
              <div className="divider" />
              <div className="landing-admin-subhead"><h3>Custom sections</h3><p>Text shown on the public page for your added sections. Internal links (starting with /) open the app; ‘#’ anchors jump to page sections.</p></div>
              <div className="landing-admin-modules">
                {customSections.map((block) => (
                  <div className="landing-admin-module" key={block.id}>
                    <div className="landing-admin-module-head"><strong>{block.type === 'banner' ? 'Banner / CTA' : 'Text section'} · {block.id}</strong>
                      <button type="button" className="btn icon-action danger" aria-label="Delete custom section" onClick={() => removeCustomSection(block.id)}><IcTrash /></button>
                    </div>
                    <div className="landing-admin-fields">
                      <Field label="Eyebrow"><input className="input" value={block.eyebrow || ''} onChange={(event) => updateCustomSection(block.id, 'eyebrow', event.target.value)} maxLength={100} /></Field>
                      <Field label="Headline"><input className="input" value={block.title} onChange={(event) => updateCustomSection(block.id, 'title', event.target.value)} maxLength={150} /></Field>
                      <Field label="Body copy" full><textarea className="input" value={block.body || ''} onChange={(event) => updateCustomSection(block.id, 'body', event.target.value)} maxLength={600} /></Field>
                      {block.type === 'banner' && (<>
                        <Field label="Button label"><input className="input" value={block.primaryLabel || ''} onChange={(event) => updateCustomSection(block.id, 'primaryLabel', event.target.value)} maxLength={60} /></Field>
                        <Field label="Button target" hint="/login, /signup, #pricing or https://…"><input className="input" value={block.primaryHref || ''} onChange={(event) => updateCustomSection(block.id, 'primaryHref', event.target.value)} maxLength={200} /></Field>
                      </>)}
                    </div>
                  </div>
                ))}
              </div>
            </>)}
          </Section>

          <Section number="00A" title="Ambient artwork & section index" description="The faint blueprint grid, corner glow and wireframe tower watermark behind every section — plus the mono “01 / 08 — LABEL” line above each section header. Numbering derives from the visible section order automatically; only the labels and on/off switches are editable here.">
            <div className="landing-admin-fields">
              <label style={{ display: 'flex', gap: 10, alignItems: 'center', fontSize: 13 }}><input type="checkbox" checked={content.ambient?.enabled !== false} onChange={(event) => setPath('ambient.enabled', event.target.checked)} /> Ambient artwork (grid · glow · wireframe tower)</label>
              <label style={{ display: 'flex', gap: 10, alignItems: 'center', fontSize: 13 }}><input type="checkbox" checked={content.ambient?.secIndex !== false} onChange={(event) => setPath('ambient.secIndex', event.target.checked)} /> Section index line (01 / 08 — …) above headers</label>
            </div>
            <div className="landing-admin-subhead" style={{ marginTop: 16 }}><h3>Section index labels</h3><p>A short label per section. Hidden or deleted sections are skipped in the numbering automatically.</p></div>
            <div className="landing-admin-fields">
              {AMBIENT_LABEL_FIELDS.map(([key, label]) => (
                <Field label={label} key={key}><input className="input" value={content.ambient?.labels?.[key] ?? ''} onChange={(event) => setPath(`ambient.labels.${key}`, event.target.value)} maxLength={48} /></Field>
              ))}
            </div>
          </Section>

          <Section number="01" title="Brand & navigation" description="The public brand lockup, header labels and the page color system.">
            <div className="landing-admin-fields">
              <Field label="Brand name"><input className="input" value={content.brandName} onChange={(event) => setPath('brandName', event.target.value)} maxLength={80} /></Field>
              <Field label="Product descriptor"><input className="input" value={content.productName} onChange={(event) => setPath('productName', event.target.value)} maxLength={80} /></Field>
              <Field label="Platform navigation"><input className="input" value={content.nav.platform} onChange={(event) => setPath('nav.platform', event.target.value)} maxLength={40} /></Field>
              <Field label="Workflow navigation"><input className="input" value={content.nav.workflow} onChange={(event) => setPath('nav.workflow', event.target.value)} maxLength={40} /></Field>
              <Field label="Integrations navigation"><input className="input" value={content.nav.integrations} onChange={(event) => setPath('nav.integrations', event.target.value)} maxLength={40} /></Field>
              <Field label="Pricing navigation"><input className="input" value={content.nav.pricing} onChange={(event) => setPath('nav.pricing', event.target.value)} maxLength={40} /></Field>
              <Field label="Sign-in button / header CTA"><input className="input" value={content.nav.signIn} onChange={(event) => setPath('nav.signIn', event.target.value)} maxLength={40} /></Field>
            </div>
            <div className="divider" />
            <div className="landing-admin-subhead"><h3>Typography</h3><p>Controls the typeface used across the whole landing page, the base font size, line height, and the style of the highlighted accent words (the italic amber words in headlines). Changes apply across the public page immediately after saving. Use the Aa button on any row in Section 00 to override the font, size or highlight style for that one section only.</p></div>
            <div className="landing-admin-fields">
              <Field label="Font family"><select className="input" value={(content.typography && content.typography.fontFamily) || 'didone'} onChange={(event) => setPath('typography.fontFamily', event.target.value)}>{FONT_OPTIONS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></Field>
              <Field label="Base font size"><select className="input" value={(content.typography && content.typography.baseSize) || 'base'} onChange={(event) => setPath('typography.baseSize', event.target.value)}>{SIZE_OPTIONS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></Field>
              <Field label="Line height"><select className="input" value={(content.typography && content.typography.lineHeight) || 'normal'} onChange={(event) => setPath('typography.lineHeight', event.target.value)}>{LINE_HEIGHT_OPTIONS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></Field>
              <Field label="Highlight word style" full><select className="input" value={(content.typography && content.typography.accent) || 'serif-italic'} onChange={(event) => setPath('typography.accent', event.target.value)}>{ACCENT_OPTIONS_TYPO.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></Field>
            </div>
            <div className="divider" />
            <div className="landing-admin-subhead"><h3>Landing page color system</h3><p>Set the accent, dark sections, page surfaces and text colors. Changes apply across the public page immediately after saving.</p></div>
            <div className="landing-admin-color-grid">
              {THEME_FIELDS.map(([key, label]) => <label className="landing-admin-color" key={key}>
                <span>{label}</span>
                <div><input type="color" value={content.theme[key]} aria-label={label} onChange={(event) => setPath(`theme.${key}`, event.target.value.toUpperCase())} /><code>{content.theme[key]}</code></div>
              </label>)}
            </div>
          </Section>

          <Section number="02" title="Hero section" description="The first message visitors read. The animated console beneath it is an illustrative sample of the workspace.">
            <div className="landing-admin-fields">
              <Field label="Eyebrow"><input className="input" value={content.hero.eyebrow} onChange={(event) => setPath('hero.eyebrow', event.target.value)} maxLength={100} /></Field>
              <Field label="Headline — first line"><input className="input" value={content.hero.title} onChange={(event) => setPath('hero.title', event.target.value)} maxLength={150} /></Field>
              <Field label="Headline — highlighted line"><input className="input" value={content.hero.highlight} onChange={(event) => setPath('hero.highlight', event.target.value)} maxLength={100} /></Field>
              <Field label="Primary button"><input className="input" value={content.hero.primaryLabel} onChange={(event) => setPath('hero.primaryLabel', event.target.value)} maxLength={60} /></Field>
              <Field label="Video button"><input className="input" value={content.hero.secondaryLabel} onChange={(event) => setPath('hero.secondaryLabel', event.target.value)} maxLength={60} /></Field>
              <Field label="Introduction" full><textarea className="input" value={content.hero.description} onChange={(event) => setPath('hero.description', event.target.value)} maxLength={500} /></Field>
            </div>
          </Section>

          <Section number="03" title="Trusted by marquee" description="The scrolling strip of builder, PMC and vendor names below the hero.">
            <Field label="Strip label"><input className="input" value={content.trusted.label} onChange={(event) => setPath('trusted.label', event.target.value)} maxLength={80} /></Field>
            <div className="landing-admin-list mt14">
              {content.trusted.items.map((item, index) => <div className="landing-admin-list-row" key={`trusted-${index}`}>
                <input className="input" aria-label={`Trusted-by name ${index + 1}`} value={item} onChange={(event) => updateListItem('trusted', 'items', index, event.target.value)} maxLength={60} />
                <button type="button" className="btn icon-action danger" aria-label={`Remove name ${index + 1}`} onClick={() => removeListItem('trusted', 'items', index)} disabled={content.trusted.items.length <= 1}><IcTrash /></button>
              </div>)}
            </div>
            <button type="button" className="btn sm mt14" onClick={() => addListItem('trusted', 'items', 'New builder or PMC')} disabled={content.trusted.items.length >= 14}><IcPlus /> Add name</button>
          </Section>

          <Section number="04" title="Product clip" description="The embedded walkthrough video and the copy around it.">
            <div className="landing-admin-fields">
              <Field label="Eyebrow"><input className="input" value={content.demo.eyebrow} onChange={(event) => setPath('demo.eyebrow', event.target.value)} maxLength={100} /></Field>
              <Field label="Video badge (top-right pill)"><input className="input" value={content.demo.pill} onChange={(event) => setPath('demo.pill', event.target.value)} maxLength={60} /></Field>
              <Field label="Headline — first line"><input className="input" value={content.demo.title} onChange={(event) => setPath('demo.title', event.target.value)} maxLength={150} /></Field>
              <Field label="Headline — highlighted line"><input className="input" value={content.demo.highlight} onChange={(event) => setPath('demo.highlight', event.target.value)} maxLength={100} /></Field>
              <Field label="Video file (URL or /public path)" hint="Defaults to the bundled /visioner-one-demo.mp4"><input className="input" value={content.demo.video} onChange={(event) => setPath('demo.video', event.target.value)} maxLength={300} /></Field>
              <Field label="Poster image (URL or /public path)"><input className="input" value={content.demo.poster} onChange={(event) => setPath('demo.poster', event.target.value)} maxLength={300} /></Field>
              <Field label="Caption title" full><input className="input" value={content.demo.captionTitle} onChange={(event) => setPath('demo.captionTitle', event.target.value)} maxLength={150} /></Field>
              <Field label="Caption body" full><textarea className="input" value={content.demo.caption} onChange={(event) => setPath('demo.caption', event.target.value)} maxLength={300} /></Field>
            </div>
            <div className="divider" />
            <div className="landing-admin-subhead"><h3>Proof points below the clip</h3><p>Two to four short value statements with icons.</p></div>
            <div className="landing-admin-modules">
              {content.demo.stats.map((stat, index) => <div className="landing-admin-module" key={`stat-${index}`}>
                <div className="landing-admin-module-head"><strong>Proof point {index + 1}</strong>
                  <button type="button" className="btn icon-action danger" aria-label={`Remove proof point ${index + 1}`} onClick={() => removeListItem('demo', 'stats', index)} disabled={content.demo.stats.length <= 1}><IcTrash /></button>
                </div>
                <div className="landing-admin-inline">
                  <Field label="Bold lead"><input className="input" value={stat.title} onChange={(event) => updateStat(index, 'title', event.target.value)} maxLength={80} /></Field>
                  <Field label="Detail"><input className="input" value={stat.text} onChange={(event) => updateStat(index, 'text', event.target.value)} maxLength={200} /></Field>
                </div>
              </div>)}
            </div>
            <button type="button" className="btn sm mt14" onClick={() => addListItem('demo', 'stats', { title: 'New proof point', text: 'Describe the outcome in one line.' })} disabled={content.demo.stats.length >= 4}><IcPlus /> Add proof point</button>
          </Section>

          <Section number="05" title="How it works" description="The numbered handoff sequence. The grid adapts as you add or remove steps.">
            <div className="landing-admin-fields" style={{ marginBottom: 15 }}>
              <Field label="Eyebrow"><input className="input" value={content.workflow.eyebrow} onChange={(event) => setPath('workflow.eyebrow', event.target.value)} maxLength={100} /></Field>
              <Field label="Section title"><input className="input" value={content.workflow.title} onChange={(event) => setPath('workflow.title', event.target.value)} maxLength={150} /></Field>
              <Field label="Introduction" full><textarea className="input" value={content.workflow.description} onChange={(event) => setPath('workflow.description', event.target.value)} maxLength={500} /></Field>
            </div>
            <div className="landing-admin-modules">
              {content.workflow.steps.map((step, index) => <div className="landing-admin-module" key={`step-${index}`}>
                <div className="landing-admin-module-head"><strong>Step {String(index + 1).padStart(2, '0')}</strong>
                  <button type="button" className="btn icon-action danger" aria-label={`Remove step ${index + 1}`} onClick={() => removeListItem('workflow', 'steps', index)} disabled={content.workflow.steps.length <= 2}><IcTrash /></button>
                </div>
                <div className="landing-admin-stepgrid">
                  <Field label="Display number"><input className="input" value={step.number} onChange={(event) => updateStep(index, 'number', event.target.value)} maxLength={5} /></Field>
                  <Field label="Step title"><input className="input" value={step.title} onChange={(event) => updateStep(index, 'title', event.target.value)} maxLength={60} /></Field>
                  <Field label="Short description"><textarea className="input" value={step.text} onChange={(event) => updateStep(index, 'text', event.target.value)} maxLength={180} /></Field>
                </div>
              </div>)}
            </div>
            <button type="button" className="btn sm mt14" onClick={addStep} disabled={content.workflow.steps.length >= 6}><IcPlus /> Add workflow step</button>
          </Section>

          <Section number="06" title="Platform & capabilities" description="Module cards, the closing note and the principles strip shown beneath the grid.">
            <div className="landing-admin-fields" style={{ marginBottom: 18 }}>
              <Field label="Eyebrow"><input className="input" value={content.platform.eyebrow} onChange={(event) => setPath('platform.eyebrow', event.target.value)} maxLength={100} /></Field>
              <Field label="Section title"><input className="input" value={content.platform.title} onChange={(event) => setPath('platform.title', event.target.value)} maxLength={150} /></Field>
              <Field label="Introduction" full><textarea className="input" value={content.platform.description} onChange={(event) => setPath('platform.description', event.target.value)} maxLength={500} /></Field>
              <Field label="Closing note under module cards" full><input className="input" value={content.platform.note} onChange={(event) => setPath('platform.note', event.target.value)} maxLength={160} /></Field>
            </div>
            <div className="landing-admin-modules">
              {content.platform.modules.map((module, index) => <div className="landing-admin-module" key={`module-${index}`}>
                <div className="landing-admin-module-head">
                  <strong>Capability {String(index + 1).padStart(2, '0')}</strong>
                  <select className="input sm" value={module.icon} onChange={(event) => updateModule(index, 'icon', event.target.value)} aria-label={`Capability ${index + 1} icon`}>
                    {ICON_OPTIONS.map(([value, label]) => <option value={value} key={value}>{label} icon</option>)}
                  </select>
                  <select className="input sm" value={module.accent || 'amber'} onChange={(event) => updateModule(index, 'accent', event.target.value)} aria-label={`Capability ${index + 1} accent`}>
                    {ACCENT_OPTIONS.map(([value, label]) => <option value={value} key={value}>{label} tone</option>)}
                  </select>
                  <button type="button" className="btn icon-action danger" aria-label={`Remove capability ${index + 1}`} onClick={() => removeListItem('platform', 'modules', index)} disabled={content.platform.modules.length <= 3}><IcTrash /></button>
                </div>
                <div className="landing-admin-inline">
                  <Field label="Card title"><input className="input" value={module.title} onChange={(event) => updateModule(index, 'title', event.target.value)} maxLength={90} /></Field>
                  <Field label="Short description"><textarea className="input" value={module.description} onChange={(event) => updateModule(index, 'description', event.target.value)} maxLength={280} /></Field>
                </div>
              </div>)}
            </div>
            <button type="button" className="btn sm mt14" onClick={addModule} disabled={content.platform.modules.length >= 12}><IcPlus /> Add capability</button>
            <div className="divider" />
            <h3 className="card-title" style={{ marginBottom: 12 }}>Principles strip</h3>
            <div className="landing-admin-metrics">
              {content.platform.metrics.map((metric, index) => <div className="landing-admin-metric" key={`metric-${index}`}>
                <input className="input" aria-label={`Principle ${index + 1} value`} value={metric.value} onChange={(event) => updateMetric(index, 'value', event.target.value)} maxLength={20} />
                <div className="landing-admin-list-row">
                  <input className="input" aria-label={`Principle ${index + 1} label`} value={metric.label} onChange={(event) => updateMetric(index, 'label', event.target.value)} maxLength={70} />
                  <button type="button" className="btn icon-action danger" aria-label={`Remove principle ${index + 1}`} onClick={() => removeListItem('platform', 'metrics', index)} disabled={content.platform.metrics.length <= 2}><IcTrash /></button>
                </div>
              </div>)}
            </div>
            <button type="button" className="btn sm mt14" onClick={() => addListItem('platform', 'metrics', { value: 'NEW', label: 'New principle' })} disabled={content.platform.metrics.length >= 4}><IcPlus /> Add principle</button>
            <div className="divider" />
            <div className="landing-admin-subhead"><h3>Header snapshot card</h3><p>The “One record, already moving.” glimpse — rendered as a card between the head and the module grid. Uncheck to hide it.</p></div>
            <label style={{ display: 'flex', gap: 10, alignItems: 'center', fontSize: 13, margin: '4px 0 12px' }}><input type="checkbox" checked={content.platform.card?.enabled !== false} onChange={(event) => setPath('platform.card.enabled', event.target.checked)} /> Show the snapshot card on the page</label>
            <div className="landing-admin-fields">
              <Field label="Kicker"><input className="input" value={content.platform.card?.kicker ?? ''} onChange={(event) => setPath('platform.card.kicker', event.target.value)} maxLength={60} /></Field>
              <Field label="Card title"><input className="input" value={content.platform.card?.title ?? ''} onChange={(event) => setPath('platform.card.title', event.target.value)} maxLength={80} /></Field>
              <Field label="Footer line" full><input className="input" value={content.platform.card?.foot ?? ''} onChange={(event) => setPath('platform.card.foot', event.target.value)} maxLength={140} /></Field>
            </div>
            <div className="landing-admin-modules" style={{ marginTop: 14 }}>
              {(content.platform.card?.items || []).map((item, index) => <div className="landing-admin-module" key={`card-item-${index}`}>
                <div className="landing-admin-module-head"><strong>Row {index + 1}</strong>
                  <button type="button" className="btn icon-action danger" aria-label={`Remove row ${index + 1}`} onClick={() => removeCardListItem('platform', 'items', index)} disabled={(content.platform.card?.items || []).length <= 1}><IcTrash /></button>
                </div>
                <div className="landing-admin-inline" style={{ gridTemplateColumns: '2fr 1.6fr .7fr .8fr' }}>
                  <Field label="Label"><input className="input" value={item.label ?? ''} onChange={(event) => updateCardListItem('platform', 'items', index, 'label', event.target.value)} maxLength={60} /></Field>
                  <Field label="Status line (right)"><input className="input" value={item.meta ?? ''} onChange={(event) => updateCardListItem('platform', 'items', index, 'meta', event.target.value)} maxLength={48} /></Field>
                  <Field label="Fill %"><input className="input" type="number" min={0} max={100} value={item.pct ?? 0} onChange={(event) => updateCardListItem('platform', 'items', index, 'pct', event.target.value === '' ? 0 : Math.max(0, Math.min(100, Number(event.target.value) || 0)))} /></Field>
                  <Field label="Bar tone"><select className="input" value={item.tone || 'cyan'} onChange={(event) => updateCardListItem('platform', 'items', index, 'tone', event.target.value)}>{TONE_OPTIONS.map(([value, optionLabel]) => <option key={value} value={value}>{optionLabel}</option>)}</select></Field>
                </div>
              </div>)}
            </div>
            <button type="button" className="btn sm mt14" onClick={() => addCardListItem('platform', 'items', { label: 'New row', meta: 'In progress', pct: 50, tone: 'cyan' })} disabled={(content.platform.card?.items || []).length >= 6}><IcPlus /> Add snapshot row</button>
          </Section>

          <Section number="07" title="Module clips" description="Alternating video rows for the Planning, Bidding and Drawings walkthroughs. Odd rows render video left / copy right; even rows flip sides automatically. Hidden entirely via the toggle in Section 00.">
            <div className="landing-admin-fields">
              <Field label="Eyebrow"><input className="input" value={content.moduleClips.eyebrow} onChange={(event) => setPath('moduleClips.eyebrow', event.target.value)} maxLength={100} /></Field>
              <Field label="Headline"><input className="input" value={content.moduleClips.title} onChange={(event) => setPath('moduleClips.title', event.target.value)} maxLength={150} /></Field>
              <Field label="Introduction" full><textarea className="input" value={content.moduleClips.description} onChange={(event) => setPath('moduleClips.description', event.target.value)} maxLength={300} /></Field>
            </div>
            <div className="landing-admin-modules" style={{ marginTop: 14 }}>
              {content.moduleClips.items.map((clip, index) => <div className="landing-admin-module" key={`clip-${index}`}>
                <div className="landing-admin-module-head"><strong>Clip {String(index + 1).padStart(2, '0')} · {index % 2 === 0 ? 'video left / copy right' : 'copy left / video right'}</strong></div>
                <div className="landing-admin-fields">
                  <Field label="Kicker"><input className="input" value={clip.kicker} onChange={(event) => updateModuleClip(index, 'kicker', event.target.value)} maxLength={60} /></Field>
                  <Field label="Video pill badge"><input className="input" value={clip.pill} onChange={(event) => updateModuleClip(index, 'pill', event.target.value)} maxLength={60} /></Field>
                  <Field label="Clip title" full><input className="input" value={clip.title} onChange={(event) => updateModuleClip(index, 'title', event.target.value)} maxLength={120} /></Field>
                  <Field label="Description" full><textarea className="input" value={clip.description} onChange={(event) => updateModuleClip(index, 'description', event.target.value)} maxLength={400} /></Field>
                  <Field label="Video path (mp4)" hint="Served from the frontend /public folder — e.g. /visioner-one-planning.mp4"><input className="input" value={clip.video} onChange={(event) => updateModuleClip(index, 'video', event.target.value)} maxLength={300} /></Field>
                  <Field label="Poster image path"><input className="input" value={clip.poster} onChange={(event) => updateModuleClip(index, 'poster', event.target.value)} maxLength={300} /></Field>
                  <Field label="Metric chip" full><input className="input" value={clip.metric} onChange={(event) => updateModuleClip(index, 'metric', event.target.value)} maxLength={160} /></Field>
                </div>
              </div>)}
            </div>
            <div className="divider" />
            <div className="landing-admin-subhead"><h3>Header clip-index card</h3><p>The “clip index” card rendered between the head and the walkthrough rows. Uncheck to hide it.</p></div>
            <label style={{ display: 'flex', gap: 10, alignItems: 'center', fontSize: 13, margin: '4px 0 12px' }}><input type="checkbox" checked={content.moduleClips.card?.enabled !== false} onChange={(event) => setPath('moduleClips.card.enabled', event.target.checked)} /> Show the clip-index card on the page</label>
            <div className="landing-admin-fields">
              <Field label="Kicker"><input className="input" value={content.moduleClips.card?.kicker ?? ''} onChange={(event) => setPath('moduleClips.card.kicker', event.target.value)} maxLength={60} /></Field>
              <Field label="Card title" full hint="Press Enter for a line break — two lines render best"><textarea className="input" value={content.moduleClips.card?.title ?? ''} onChange={(event) => setPath('moduleClips.card.title', event.target.value)} maxLength={140} /></Field>
            </div>
            <div className="landing-admin-modules" style={{ marginTop: 14 }}>
              {(content.moduleClips.card?.items || []).map((item, index) => <div className="landing-admin-module" key={`card-clip-${index}`}>
                <div className="landing-admin-module-head"><strong>Entry {String(index + 1).padStart(2, '0')}</strong>
                  <button type="button" className="btn icon-action danger" aria-label={`Remove entry ${index + 1}`} onClick={() => removeCardListItem('moduleClips', 'items', index)} disabled={(content.moduleClips.card?.items || []).length <= 1}><IcTrash /></button>
                </div>
                <div className="landing-admin-inline" style={{ gridTemplateColumns: '1.7fr 2.6fr .55fr' }}>
                  <Field label="Entry title"><input className="input" value={item.title ?? ''} onChange={(event) => updateCardListItem('moduleClips', 'items', index, 'title', event.target.value)} maxLength={80} /></Field>
                  <Field label="Detail line"><input className="input" value={item.text ?? ''} onChange={(event) => updateCardListItem('moduleClips', 'items', index, 'text', event.target.value)} maxLength={160} /></Field>
                  <Field label="Pill"><input className="input" value={item.pill ?? ''} onChange={(event) => updateCardListItem('moduleClips', 'items', index, 'pill', event.target.value)} maxLength={12} /></Field>
                </div>
              </div>)}
            </div>
            <div className="landing-admin-fields" style={{ marginTop: 14 }}>
              <Field label="Footer line" full><input className="input" value={content.moduleClips.card?.foot ?? ''} onChange={(event) => setPath('moduleClips.card.foot', event.target.value)} maxLength={120} /></Field>
            </div>
            <button type="button" className="btn sm mt14" onClick={() => addCardListItem('moduleClips', 'items', { title: 'New entry', text: 'What this clip shows, in one line.', pill: '8s' })} disabled={(content.moduleClips.card?.items || []).length >= 6}><IcPlus /> Add clip-index entry</button>
          </Section>

          <Section number="08" title="Integrations & Approval Relay" description="The tools the page claims to connect with, and the animated work-order → payment trace card.">
            <div className="landing-admin-fields">
              <Field label="Eyebrow"><input className="input" value={content.integrations.eyebrow} onChange={(event) => setPath('integrations.eyebrow', event.target.value)} maxLength={100} /></Field>
              <Field label="Headline — leading line"><input className="input" value={content.integrations.title} onChange={(event) => setPath('integrations.title', event.target.value)} maxLength={150} /></Field>
              <Field label="Headline — highlighted line"><input className="input" value={content.integrations.highlight} onChange={(event) => setPath('integrations.highlight', event.target.value)} maxLength={100} /></Field>
              <Field label="Introduction" full><textarea className="input" value={content.integrations.description} onChange={(event) => setPath('integrations.description', event.target.value)} maxLength={500} /></Field>
            </div>
            <Field label="Integration chips">
              <div className="landing-admin-list">
                {content.integrations.apps.map((app, index) => <div className="landing-admin-list-row" key={`app-${index}`}>
                  <input className="input" aria-label={`Integration ${index + 1}`} value={app} onChange={(event) => updateListItem('integrations', 'apps', index, event.target.value)} maxLength={60} />
                  <button type="button" className="btn icon-action danger" aria-label={`Remove integration ${index + 1}`} onClick={() => removeListItem('integrations', 'apps', index)} disabled={content.integrations.apps.length <= 1}><IcTrash /></button>
                </div>)}
              </div>
              <button type="button" className="btn sm mt14" onClick={() => addListItem('integrations', 'apps', 'New integration')} disabled={content.integrations.apps.length >= 16}><IcPlus /> Add integration</button>
            </Field>
            <div className="divider" />
            <div className="landing-admin-subhead"><h3>Approval Relay card</h3><p>The numbered trace shown beside the chips. Icons and colors are fixed; every label and status is editable.</p></div>
            <div className="landing-admin-fields">
              <Field label="Card title"><input className="input" value={content.integrations.relayTitle} onChange={(event) => setPath('integrations.relayTitle', event.target.value)} maxLength={100} /></Field>
              <Field label="Card badge"><input className="input" value={content.integrations.relayKicker} onChange={(event) => setPath('integrations.relayKicker', event.target.value)} maxLength={60} /></Field>
            </div>
            <div className="landing-admin-modules" style={{ marginTop: 14 }}>
              {content.integrations.relayNodes.map((node, index) => <div className="landing-admin-module" key={`relay-${index}`}>
                <div className="landing-admin-module-head"><strong>Trace step {index + 1}</strong></div>
                <div className="landing-admin-inline" style={{ gridTemplateColumns: '1fr 2fr auto' }}>
                  <Field label="Stage"><input className="input" value={node.title} onChange={(event) => updateRelayNode(index, 'title', event.target.value)} maxLength={80} /></Field>
                  <Field label="Detail line"><input className="input" value={node.sub} onChange={(event) => updateRelayNode(index, 'sub', event.target.value)} maxLength={140} /></Field>
                  <Field label="Status"><input className="input" value={node.status} onChange={(event) => updateRelayNode(index, 'status', event.target.value)} maxLength={20} /></Field>
                </div>
              </div>)}
            </div>
          </Section>

          <Section number="09" title="Testimonials" description="The two-row quote marquee. Names, quotes and roles are fully editable.">
            <div className="landing-admin-fields">
              <Field label="Eyebrow"><input className="input" value={content.testimonials.eyebrow} onChange={(event) => setPath('testimonials.eyebrow', event.target.value)} maxLength={100} /></Field>
              <Field label="Headline — highlighted line"><input className="input" value={content.testimonials.highlight} onChange={(event) => setPath('testimonials.highlight', event.target.value)} maxLength={100} /></Field>
              <Field label="Headline — first line"><input className="input" value={content.testimonials.title} onChange={(event) => setPath('testimonials.title', event.target.value)} maxLength={150} /></Field>
              <Field label="Introduction" full><textarea className="input" value={content.testimonials.description} onChange={(event) => setPath('testimonials.description', event.target.value)} maxLength={300} /></Field>
            </div>
            <div className="landing-admin-modules" style={{ marginTop: 14 }}>
              {content.testimonials.items.map((item, index) => <div className="landing-admin-module" key={`testi-${index}`}>
                <div className="landing-admin-module-head"><strong>Quote {String(index + 1).padStart(2, '0')}</strong>
                  <button type="button" className="btn icon-action danger" aria-label={`Remove quote ${index + 1}`} onClick={() => removeListItem('testimonials', 'items', index)} disabled={content.testimonials.items.length <= 2}><IcTrash /></button>
                </div>
                <Field label="Quote"><textarea className="input" value={item.quote} onChange={(event) => updateTestimonial(index, 'quote', event.target.value)} maxLength={280} /></Field>
                <div className="landing-admin-fields" style={{ marginTop: 10 }}>
                  <Field label="Name"><input className="input" value={item.name} onChange={(event) => updateTestimonial(index, 'name', event.target.value)} maxLength={60} /></Field>
                  <Field label="Role · Company"><input className="input" value={item.role} onChange={(event) => updateTestimonial(index, 'role', event.target.value)} maxLength={80} /></Field>
                  <Field label="Initials (avatar)"><input className="input" value={item.initials} onChange={(event) => updateTestimonial(index, 'initials', event.target.value)} maxLength={4} /></Field>
                </div>
              </div>)}
            </div>
            <button type="button" className="btn sm mt14" onClick={() => addListItem('testimonials', 'items', { quote: 'Add what this team got out of Visioner One.', name: 'New customer', role: 'Role · Company', initials: 'NC' })} disabled={content.testimonials.items.length >= 16}><IcPlus /> Add testimonial</button>
            <div className="divider" />
            <div className="landing-admin-subhead"><h3>Proof-at-a-glance card</h3><p>The rating glimpse rendered between the head and the quote marquee. Uncheck to hide it.</p></div>
            <label style={{ display: 'flex', gap: 10, alignItems: 'center', fontSize: 13, margin: '4px 0 12px' }}><input type="checkbox" checked={content.testimonials.card?.enabled !== false} onChange={(event) => setPath('testimonials.card.enabled', event.target.checked)} /> Show the proof card on the page</label>
            <div className="landing-admin-fields">
              <Field label="Kicker"><input className="input" value={content.testimonials.card?.kicker ?? ''} onChange={(event) => setPath('testimonials.card.kicker', event.target.value)} maxLength={60} /></Field>
              <Field label="Big score"><input className="input" value={content.testimonials.card?.score ?? ''} onChange={(event) => setPath('testimonials.card.score', event.target.value)} maxLength={8} /></Field>
              <Field label="Score caption" full><input className="input" value={content.testimonials.card?.scoreLabel ?? ''} onChange={(event) => setPath('testimonials.card.scoreLabel', event.target.value)} maxLength={80} /></Field>
            </div>
            <div className="landing-admin-modules" style={{ marginTop: 14 }}>
              {(content.testimonials.card?.stats || []).map((stat, index) => <div className="landing-admin-module" key={`card-stat-${index}`}>
                <div className="landing-admin-module-head"><strong>Stat {index + 1}</strong>
                  <button type="button" className="btn icon-action danger" aria-label={`Remove stat ${index + 1}`} onClick={() => removeCardListItem('testimonials', 'stats', index)} disabled={(content.testimonials.card?.stats || []).length <= 1}><IcTrash /></button>
                </div>
                <div className="landing-admin-inline" style={{ gridTemplateColumns: '2.4fr .7fr .8fr' }}>
                  <Field label="Claim"><input className="input" value={stat.label ?? ''} onChange={(event) => updateCardListItem('testimonials', 'stats', index, 'label', event.target.value)} maxLength={80} /></Field>
                  <Field label="Fill %"><input className="input" type="number" min={0} max={100} value={stat.pct ?? 0} onChange={(event) => updateCardListItem('testimonials', 'stats', index, 'pct', event.target.value === '' ? 0 : Math.max(0, Math.min(100, Number(event.target.value) || 0)))} /></Field>
                  <Field label="Bar tone"><select className="input" value={stat.tone || 'amber'} onChange={(event) => updateCardListItem('testimonials', 'stats', index, 'tone', event.target.value)}>{TONE_OPTIONS.map(([value, optionLabel]) => <option key={value} value={value}>{optionLabel}</option>)}</select></Field>
                </div>
              </div>)}
            </div>
            <div className="landing-admin-fields" style={{ marginTop: 14 }}>
              <Field label="Footer line" full><input className="input" value={content.testimonials.card?.foot ?? ''} onChange={(event) => setPath('testimonials.card.foot', event.target.value)} maxLength={120} /></Field>
            </div>
            <button type="button" className="btn sm mt14" onClick={() => addCardListItem('testimonials', 'stats', { label: 'New claim', pct: 90, tone: 'green' })} disabled={(content.testimonials.card?.stats || []).length >= 6}><IcPlus /> Add proof stat</button>
          </Section>

          <Section number="10" title="Pricing" description="Plans, amounts and billing-period labels. Yearly prices render next to the monthly / yearly switch on the page.">
            <div className="landing-admin-fields">
              <Field label="Eyebrow"><input className="input" value={content.pricing.eyebrow} onChange={(event) => setPath('pricing.eyebrow', event.target.value)} maxLength={100} /></Field>
              <Field label="Most popular badge"><input className="input" value={content.pricing.mostPopular} onChange={(event) => setPath('pricing.mostPopular', event.target.value)} maxLength={30} /></Field>
              <Field label="Headline — first line"><input className="input" value={content.pricing.title} onChange={(event) => setPath('pricing.title', event.target.value)} maxLength={150} /></Field>
              <Field label="Headline — highlighted line"><input className="input" value={content.pricing.highlight} onChange={(event) => setPath('pricing.highlight', event.target.value)} maxLength={100} /></Field>
              <Field label="Introduction" full><textarea className="input" value={content.pricing.description} onChange={(event) => setPath('pricing.description', event.target.value)} maxLength={300} /></Field>
              <Field label="Monthly toggle label"><input className="input" value={content.pricing.monthlyLabel} onChange={(event) => setPath('pricing.monthlyLabel', event.target.value)} maxLength={20} /></Field>
              <Field label="Yearly toggle label"><input className="input" value={content.pricing.yearlyLabel} onChange={(event) => setPath('pricing.yearlyLabel', event.target.value)} maxLength={20} /></Field>
              <Field label="Yearly savings badge"><input className="input" value={content.pricing.saveBadge} onChange={(event) => setPath('pricing.saveBadge', event.target.value)} maxLength={30} /></Field>
            </div>
            <div className="landing-admin-modules" style={{ marginTop: 14 }}>
              {content.pricing.plans.map((plan, planIndex) => <div className="landing-admin-plan" key={`plan-${planIndex}`}>
                <div className="landing-admin-plan-head">
                  <strong>{plan.name || `Plan ${planIndex + 1}`}</strong>
                  <span style={{ display: 'flex', gap: 10 }}>
                    <label><input type="checkbox" checked={!!plan.featured} onChange={(event) => updatePlan(planIndex, 'featured', event.target.checked)} /> Featured</label>
                    <button type="button" className="btn icon-action danger" aria-label={`Remove plan ${planIndex + 1}`} onClick={() => removeListItem('pricing', 'plans', planIndex)} disabled={content.pricing.plans.length <= 1}><IcTrash /></button>
                  </span>
                </div>
                <div className="landing-admin-fields">
                  <Field label="Plan name"><input className="input" value={plan.name} onChange={(event) => updatePlan(planIndex, 'name', event.target.value)} maxLength={40} /></Field>
                  <Field label="Button label"><input className="input" value={plan.cta} onChange={(event) => updatePlan(planIndex, 'cta', event.target.value)} maxLength={40} /></Field>
                  <Field label="Monthly price"><input className="input" value={plan.monthlyAmount} onChange={(event) => updatePlan(planIndex, 'monthlyAmount', event.target.value)} maxLength={20} /></Field>
                  <Field label="Monthly suffix"><input className="input" value={plan.monthlyPer} onChange={(event) => updatePlan(planIndex, 'monthlyPer', event.target.value)} maxLength={40} /></Field>
                  <Field label="Yearly price"><input className="input" value={plan.yearlyAmount} onChange={(event) => updatePlan(planIndex, 'yearlyAmount', event.target.value)} maxLength={20} /></Field>
                  <Field label="Yearly suffix"><input className="input" value={plan.yearlyPer} onChange={(event) => updatePlan(planIndex, 'yearlyPer', event.target.value)} maxLength={40} /></Field>
                  <Field label="Short description" full><input className="input" value={plan.desc} onChange={(event) => updatePlan(planIndex, 'desc', event.target.value)} maxLength={160} /></Field>
                </div>
                <div className="landing-admin-list" style={{ marginTop: 10 }}>
                  {plan.features.map((feature, featureIndex) => <div className="landing-admin-list-row" key={`feature-${planIndex}-${featureIndex}`}>
                    <input className="input" aria-label={`Feature ${featureIndex + 1} of ${plan.name}`} value={feature} onChange={(event) => updatePlanFeature(planIndex, featureIndex, event.target.value)} maxLength={120} />
                    <button type="button" className="btn icon-action danger" aria-label="Remove feature" onClick={() => removePlanFeature(planIndex, featureIndex)} disabled={plan.features.length <= 1}><IcTrash /></button>
                  </div>)}
                </div>
                <button type="button" className="btn sm mt14" onClick={() => addPlanFeature(planIndex)} disabled={plan.features.length >= 10}><IcPlus /> Add feature</button>
              </div>)}
            </div>
            <button type="button" className="btn sm mt14" onClick={() => addListItem('pricing', 'plans', { name: 'New plan', desc: 'Describe who this plan is for.', monthlyAmount: '₹0', monthlyPer: 'per user / month', yearlyAmount: '₹0', yearlyPer: 'per user / year', cta: 'Start free trial', featured: false, features: ['First feature'] })} disabled={content.pricing.plans.length >= 4}><IcPlus /> Add plan</button>
          </Section>

          <Section number="11" title="Closing CTA & footer" description="The final panel, footer tagline, link columns and copyright line. Internal links (starting with /) open the app; ‘#’ anchors jump to page sections.">
            <div className="landing-admin-fields">
              <Field label="Eyebrow"><input className="input" value={content.cta.eyebrow} onChange={(event) => setPath('cta.eyebrow', event.target.value)} maxLength={100} /></Field>
              <Field label="Button label"><input className="input" value={content.cta.buttonLabel} onChange={(event) => setPath('cta.buttonLabel', event.target.value)} maxLength={60} /></Field>
              <Field label="Call to action title"><input className="input" value={content.cta.title} onChange={(event) => setPath('cta.title', event.target.value)} maxLength={150} /></Field>
              <Field label="Secondary link label"><input className="input" value={content.cta.linkLabel} onChange={(event) => setPath('cta.linkLabel', event.target.value)} maxLength={60} /></Field>
              <Field label="Description" full><textarea className="input" value={content.cta.description} onChange={(event) => setPath('cta.description', event.target.value)} maxLength={500} /></Field>
              <Field label="Footer tagline"><input className="input" value={content.footer.tagline} onChange={(event) => setPath('footer.tagline', event.target.value)} maxLength={140} /></Field>
              <Field label="Back-to-top link label"><input className="input" value={content.footer.topLink} onChange={(event) => setPath('footer.topLink', event.target.value)} maxLength={50} /></Field>
              <Field label="Copyright line" full><input className="input" value={content.footer.copyright} onChange={(event) => setPath('footer.copyright', event.target.value)} maxLength={180} /></Field>
            </div>
            <div className="divider" />
            <div className="landing-admin-subhead"><h3>Footer link columns</h3><p>Up to five columns. Links whose target section is hidden are filtered out automatically on the public page.</p></div>
            {content.footer.columns.map((column, columnIndex) => <div className="landing-admin-plan" key={`col-${columnIndex}`}>
              <div className="landing-admin-col-head">
                <input className="input" style={{ maxWidth: 220 }} aria-label={`Column ${columnIndex + 1} heading`} value={column.heading} onChange={(event) => updateColumnHeading(columnIndex, event.target.value)} maxLength={40} />
                <span style={{ flex: 1 }} />
                <button type="button" className="btn icon-action danger" aria-label={`Remove column ${column.heading}`} onClick={() => removeColumn(columnIndex)} disabled={content.footer.columns.length <= 1}><IcTrash /></button>
              </div>
              {column.links.map((link, linkIndex) => <div className="landing-admin-link-row" key={`link-${columnIndex}-${linkIndex}`}>
                <input className="input" aria-label="Link label" placeholder="Label" value={link.label} onChange={(event) => updateLink(columnIndex, linkIndex, 'label', event.target.value)} maxLength={40} />
                <input className="input link-href" aria-label="Link target" placeholder="/login or #pricing or https://…" value={link.href} onChange={(event) => updateLink(columnIndex, linkIndex, 'href', event.target.value)} maxLength={200} />
                <button type="button" className="btn icon-action danger" aria-label="Remove link" onClick={() => removeLink(columnIndex, linkIndex)} disabled={column.links.length <= 1}><IcTrash /></button>
              </div>)}
              <button type="button" className="btn sm mt14" onClick={() => addLink(columnIndex)} disabled={column.links.length >= 8}><IcPlus /> Add link</button>
            </div>)}
            <button type="button" className="btn sm mt14" onClick={addColumn} disabled={content.footer.columns.length >= 5}><IcPlus /> Add column</button>
          </Section>

          <Section number="12" title="SEO & social sharing" description="Controls what search engines and link previews show. Empty fields fall back to the brand and hero copy automatically.">
            <div className="landing-admin-fields">
              <Field label="Meta title" full hint="Up to 120 characters. Leave empty to auto-generate from brand + product (recommended format: Brand — Product | value prop)."><input className="input" value={content.seo.title} onChange={(event) => setPath('seo.title', event.target.value)} maxLength={120} placeholder="Visioner One — Construction Project CRM | From first plan to final payment" /></Field>
              <Field label="Meta description" full hint="Up to 300 characters. Leave empty to use the hero introduction."><textarea className="input" value={content.seo.description} onChange={(event) => setPath('seo.description', event.target.value)} maxLength={300} placeholder="Plan projects, coordinate drawings, manage purchase, track inspections and trace bills in one connected construction CRM." /></Field>
              <Field label="Keywords (comma separated)" full><input className="input" value={content.seo.keywords} onChange={(event) => setPath('seo.keywords', event.target.value)} maxLength={300} placeholder="construction CRM, BOQ, RA bill approval" /></Field>
              <Field label="Social share image (Open Graph)" hint="1200×630 recommended. Defaults to the product clip poster."><input className="input" value={content.seo.ogImage} onChange={(event) => setPath('seo.ogImage', event.target.value)} maxLength={300} /></Field>
              <Field label="Canonical URL" hint="Leave empty to use the site’s base URL."><input className="input" value={content.seo.canonical} onChange={(event) => setPath('seo.canonical', event.target.value)} maxLength={300} placeholder="https://www.visionerone.in/" /></Field>
            </div>
            <div className="landing-admin-note" style={{ marginTop: 16 }}><span>↻</span><span><strong>Live preview of search results.</strong> Title: {(content.seo.title || `${content.brandName} — ${content.productName} | From first plan to final payment`).slice(0, 60)}{(content.seo.title || `${content.brandName} — ${content.productName} | From first plan to final payment`).length > 60 ? '…' : ''}<br />Description: {(content.seo.description || content.hero.description || '').slice(0, 158)}{(content.seo.description || content.hero.description || '').length > 158 ? '…' : ''}</span></div>
          </Section>

          <div className="landing-admin-savebar">
            <span>{dirty ? 'You have unsaved changes.' : 'All changes are saved.'}</span>
            <button type="submit" className="btn primary" disabled={!!busy || !dirty}>
              {busy === 'save' ? <span className="spinner" /> : 'Save landing page'}
            </button>
          </div>
        </form>
      )}
    </div>
  );

  return <AppShell title="Settings" crumbs={<><b>Home</b> • Settings • <b>Landing Page</b></>}>{body}</AppShell>;
}
