'use client';

import { useEffect, useState } from 'react';
import { useAuth, hasPerm } from '@/lib/auth';
import {
  ACCENTS,
  applyAppearancePreferences,
  DEFAULT_APPEARANCE,
  FONTS,
  FONT_SIZES,
  readAppearancePreferences,
} from '@/lib/appearance';

function colorLuminance(hex) {
  const channels = [1, 3, 5].map((offset) => parseInt(hex.slice(offset, offset + 2), 16) / 255);
  const linear = channels.map((channel) => (
    channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
  ));
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}

export default function AppearanceSettings() {
  const { user } = useAuth();
  const canBackground = !!(user?.is_admin || hasPerm(user, 'display_settings', 'background') || hasPerm(user, 'display_settings', 'manage'));
  const canPalette = !!(user?.is_admin || hasPerm(user, 'display_settings', 'palette') || hasPerm(user, 'display_settings', 'manage'));
  const canTypography = !!(user?.is_admin || hasPerm(user, 'display_settings', 'typography') || hasPerm(user, 'display_settings', 'manage'));
  const canReset = !!(user?.is_admin || hasPerm(user, 'display_settings', 'reset') || hasPerm(user, 'display_settings', 'manage'));
  const [preferences, setPreferences] = useState(DEFAULT_APPEARANCE);
  const [paletteGroup, setPaletteGroup] = useState('three');
  const [backgroundError, setBackgroundError] = useState('');

  useEffect(() => {
    setPreferences(readAppearancePreferences());
    const syncPreferences = (event) => setPreferences(event.detail);
    window.addEventListener('buildbill:appearance-change', syncPreferences);
    return () => window.removeEventListener('buildbill:appearance-change', syncPreferences);
  }, []);

  useEffect(() => {
    setPaletteGroup(ACCENTS.find(([id]) => id === preferences[preferences.theme === 'light' ? 'lightAccent' : 'darkAccent'])?.[2] || 'three');
  }, [preferences.theme, preferences.lightAccent, preferences.darkAccent]);

  function apply(next) {
    setPreferences(applyAppearancePreferences(preferences, next));
  }

  const selectedAccent = preferences.theme === 'light' ? preferences.lightAccent : preferences.darkAccent;
  const selectedBackground = preferences.theme === 'light' ? preferences.lightBackground : preferences.darkBackground;

  const changeBackground = (event) => {
    const value = event.target.value.toLowerCase();
    const luminance = colorLuminance(value);
    if (preferences.theme === 'light' && luminance < 0.55) {
      setBackgroundError('Choose a lighter color for Light mode.');
      return;
    }
    if (preferences.theme === 'dark' && luminance > 0.22) {
      setBackgroundError('Choose a darker color for Dark mode.');
      return;
    }

    setBackgroundError('');
    const key = preferences.theme === 'light' ? 'lightBackground' : 'darkBackground';
    apply({ [key]: value });
  };

  return (
    <section className="appearance-panel appearance-settings-panel" aria-label="Appearance preferences">
      <h2>Appearance</h2>
      <p>Use the Light/Dark switch in the top bar to change themes. Customize each theme here.</p>
      {canBackground && (
        <fieldset>
          <legend>{preferences.theme === 'light' ? 'Light mode background' : 'Dark mode background'}</legend>
          <div className="appearance-background-picker">
            <input
              type="color"
              aria-label={`${preferences.theme === 'light' ? 'Light' : 'Dark'} mode background color`}
              value={selectedBackground}
              onChange={changeBackground}
            />
            <code>{selectedBackground}</code>
          </div>
          <p className="hint">{preferences.theme === 'light' ? 'Choose a light background color.' : 'Choose a dark background color.'}</p>
          {backgroundError && <div className="pill red" role="alert">{backgroundError}</div>}
        </fieldset>
      )}
      {canPalette && (
        <fieldset>
          <legend>{preferences.theme === 'light' ? 'Light theme color palette' : 'Dark theme color palette'}</legend>
          <div className="appearance-palette-types" aria-label="Palette types" role="group">
            {[['three', '3 colors'], ['dark', 'Deep dark'], ['two', '2 colors'], ['one', '1 color']].map(([id, label]) => (
              <button key={id} className="btn sm" type="button" aria-pressed={paletteGroup === id} onClick={() => setPaletteGroup(id)}>{label}</button>
            ))}
          </div>
          <div className="appearance-swatches">
            {ACCENTS.filter(([, , group = 'three']) => group === paletteGroup).map(([id, name, group]) => (
              <label key={id} data-swatch={id}>
                <input
                  type="radio"
                  name="buildbill-accent"
                  checked={selectedAccent === id}
                  onChange={() => apply({ [preferences.theme === 'light' ? 'lightAccent' : 'darkAccent']: id })}
                />
                <span className="swatch-dot" aria-hidden="true"><i />{group !== 'one' && <i />}{group !== 'one' && group !== 'two' && <i />}</span>
                <span>{name}</span>
              </label>
            ))}
          </div>
        </fieldset>
      )}
      {canTypography && (
        <fieldset>
          <legend>Typography</legend>
          <div className="appearance-typography">
            <label>Font
              <select aria-label="Font" className="input" value={preferences.font} onChange={(event) => apply({ font: event.target.value })}>
                {FONTS.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
              </select>
            </label>
            <label>Font size
              <select aria-label="Font size" className="input" value={preferences.fontSize} onChange={(event) => apply({ fontSize: event.target.value })}>
                {FONT_SIZES.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
              </select>
            </label>
          </div>
        </fieldset>
      )}
      {canReset && (
        <button className="btn sm appearance-reset" type="button" onClick={() => apply(DEFAULT_APPEARANCE)}>Reset to default</button>
      )}
    </section>
  );
}
