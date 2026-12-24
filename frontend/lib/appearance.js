export const APPEARANCE_KEY = 'buildbill.appearance';
export const DEFAULT_APPEARANCE = {
  theme: 'dark',
  accent: 'gold',
  lightAccent: 'gold',
  darkAccent: 'gold',
  lightBackground: '#f3f5f9',
  darkBackground: '#111116',
  font: 'system',
  fontSize: 'standard',
};
export const THEMES = [['dark', 'Dark luxury'], ['light', 'Light mode']];
export const ACCENTS = [
  ['gold', 'Gold'], ['emerald', 'Emerald'], ['sapphire', 'Sapphire'], ['violet', 'Violet'], ['rose', 'Rose'],
  ['copper', 'Copper'], ['ocean', 'Ocean'], ['jade', 'Jade'], ['plum', 'Plum'], ['slate', 'Slate'],
  ['amber', 'Amber'], ['coral', 'Coral'], ['teal', 'Teal'], ['indigo', 'Indigo'], ['orchid', 'Orchid'],
  ['bronze', 'Bronze'], ['mint', 'Mint'], ['azure', 'Azure'], ['berry', 'Berry'], ['graphite', 'Graphite'],
  ['obsidian', 'Obsidian', 'dark'], ['midnight', 'Midnight', 'dark'], ['forest', 'Deep Forest', 'dark'], ['merlot', 'Merlot', 'dark'], ['espresso', 'Espresso', 'dark'], ['ink', 'Violet Ink', 'dark'],
  ['onyx-gold', 'Onyx Gold', 'two'], ['navy-teal', 'Navy Teal', 'two'], ['plum-rose', 'Plum Rose', 'two'], ['charcoal-copper', 'Charcoal Copper', 'two'], ['pine-sage', 'Pine Sage', 'two'],
  ['mono-silver', 'Silver', 'one'], ['mono-jade', 'Jade', 'one'], ['mono-blue', 'Blue', 'one'], ['mono-purple', 'Purple', 'one'], ['mono-ruby', 'Ruby', 'one'],
];
export const FONTS = [
  ['system', 'System sans'], ['humanist', 'Humanist sans'], ['serif', 'Classic serif'], ['mono', 'Monospace'],
  ['neo-grotesk', 'Helvetica / Arial'], ['compact-sans', 'Tahoma'], ['soft-sans', 'Trebuchet'],
  ['editorial', 'Times New Roman'], ['book', 'Palatino'], ['typewriter', 'Courier New'],
  ['cormorant', 'Cormorant Garamond'],
];
export const FONT_SIZES = [['compact', 'Compact'], ['standard', 'Standard'], ['large', 'Large'], ['extra-large', 'Extra large']];

const choices = { theme: THEMES, accent: ACCENTS, font: FONTS, fontSize: FONT_SIZES };

export function readAppearancePreferences() {
  const root = document.documentElement;
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(APPEARANCE_KEY) || '{}') || {}; } catch {}
  const valid = (options, value) => options.some(([id]) => id === value);
  const validColor = (value) => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value);
  const theme = valid(THEMES, saved.theme) ? saved.theme : (valid(THEMES, root.dataset.theme) ? root.dataset.theme : DEFAULT_APPEARANCE.theme);
  const legacyAccent = valid(ACCENTS, saved.accent) ? saved.accent : (valid(ACCENTS, root.dataset.accent) ? root.dataset.accent : DEFAULT_APPEARANCE.accent);
  const lightAccent = valid(ACCENTS, saved.lightAccent) ? saved.lightAccent : legacyAccent;
  const darkAccent = valid(ACCENTS, saved.darkAccent) ? saved.darkAccent : legacyAccent;

  return {
    ...DEFAULT_APPEARANCE,
    ...saved,
    theme,
    accent: theme === 'light' ? lightAccent : darkAccent,
    lightAccent,
    darkAccent,
    lightBackground: validColor(saved.lightBackground) ? saved.lightBackground : DEFAULT_APPEARANCE.lightBackground,
    darkBackground: validColor(saved.darkBackground) ? saved.darkBackground : DEFAULT_APPEARANCE.darkBackground,
    font: valid(FONTS, saved.font) ? saved.font : (valid(FONTS, root.dataset.font) ? root.dataset.font : DEFAULT_APPEARANCE.font),
    fontSize: valid(FONT_SIZES, saved.fontSize) ? saved.fontSize : (valid(FONT_SIZES, root.dataset.fontSize) ? root.dataset.fontSize : DEFAULT_APPEARANCE.fontSize),
  };
}

export function applyAppearancePreferences(preferences, changes = {}) {
  const theme = changes.theme || preferences.theme;
  const lightAccent = changes.lightAccent || preferences.lightAccent || preferences.accent;
  const darkAccent = changes.darkAccent || preferences.darkAccent || preferences.accent;
  const updated = {
    ...preferences,
    ...changes,
    theme,
    lightAccent,
    darkAccent,
    lightBackground: changes.lightBackground || preferences.lightBackground || DEFAULT_APPEARANCE.lightBackground,
    darkBackground: changes.darkBackground || preferences.darkBackground || DEFAULT_APPEARANCE.darkBackground,
    accent: theme === 'light' ? lightAccent : darkAccent,
  };

  Object.assign(document.documentElement.dataset, {
    theme: updated.theme,
    accent: updated.accent,
    font: updated.font,
    fontSize: updated.fontSize,
  });
  document.documentElement.style.setProperty('--appearance-light-bg', updated.lightBackground);
  document.documentElement.style.setProperty('--appearance-dark-bg', updated.darkBackground);
  try { localStorage.setItem(APPEARANCE_KEY, JSON.stringify(updated)); } catch {}
  window.dispatchEvent(new CustomEvent('buildbill:appearance-change', { detail: updated }));

  return updated;
}

// Apply validated preferences before paint; older saved choices keep the typography defaults.
export const initializeAppearance = `(() => {
  try {
    const saved = JSON.parse(localStorage.getItem(${JSON.stringify(APPEARANCE_KEY)}));
    const choices = ${JSON.stringify(choices)};
    const defaults = ${JSON.stringify(DEFAULT_APPEARANCE)};
    const valid = (key, value) => choices[key].some(([choice]) => choice === value);
    const validColor = (value) => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value);
    const theme = valid('theme', saved?.theme) ? saved.theme : defaults.theme;
    const accent = valid('accent', saved?.accent) ? saved.accent : defaults.accent;
    const lightAccent = valid('accent', saved?.lightAccent) ? saved.lightAccent : accent;
    const darkAccent = valid('accent', saved?.darkAccent) ? saved.darkAccent : accent;
    const lightBackground = validColor(saved?.lightBackground) ? saved.lightBackground : defaults.lightBackground;
    const darkBackground = validColor(saved?.darkBackground) ? saved.darkBackground : defaults.darkBackground;
    document.documentElement.dataset.theme = theme;
    document.documentElement.dataset.accent = theme === 'light' ? lightAccent : darkAccent;
    document.documentElement.dataset.font = valid('font', saved?.font) ? saved.font : defaults.font;
    document.documentElement.dataset.fontSize = valid('fontSize', saved?.fontSize) ? saved.fontSize : defaults.fontSize;
    document.documentElement.style.setProperty('--appearance-light-bg', lightBackground);
    document.documentElement.style.setProperty('--appearance-dark-bg', darkBackground);
  } catch {}
})();`;
