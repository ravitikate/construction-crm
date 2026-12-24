'use client';

import { useEffect, useState } from 'react';
import {
  applyAppearancePreferences,
  DEFAULT_APPEARANCE,
  readAppearancePreferences,
} from '@/lib/appearance';

export default function AppearanceMenu() {
  const [theme, setTheme] = useState(DEFAULT_APPEARANCE.theme);

  useEffect(() => {
    setTheme(readAppearancePreferences().theme);
    const syncTheme = (event) => setTheme(event.detail.theme);
    window.addEventListener('buildbill:appearance-change', syncTheme);
    return () => window.removeEventListener('buildbill:appearance-change', syncTheme);
  }, []);

  const toggleTheme = () => {
    const preferences = readAppearancePreferences();
    const updated = applyAppearancePreferences(preferences, {
      theme: preferences.theme === 'dark' ? 'light' : 'dark',
    });
    setTheme(updated.theme);
  };

  const nextTheme = theme === 'dark' ? 'light' : 'dark';

  return (
    <button
      type="button"
      className="btn sm theme-toggle"
      aria-label={`Switch to ${nextTheme} mode`}
      aria-pressed={theme === 'dark'}
      title={`Switch to ${nextTheme} mode`}
      onClick={toggleTheme}
    >
      <span className={theme === 'light' ? 'theme-toggle-label active' : 'theme-toggle-label'}>Light</span>
      <span className="theme-toggle-switch" aria-hidden="true"><i /></span>
      <span className={theme === 'dark' ? 'theme-toggle-label active' : 'theme-toggle-label'}>Dark</span>
    </button>
  );
}
