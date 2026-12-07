import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { useColorScheme } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import {
  AstroXBrandConfig,
  createThemePalette,
  defaultAstroXBrand,
  ThemePalette,
} from './tokens';

export type ThemePreference = 'system' | 'light' | 'dark';

interface ThemeContextValue {
  theme: ThemePalette;
  preference: ThemePreference;
  setPreference: (pref: ThemePreference) => void;
  setBrandConfig: (brand: Partial<AstroXBrandConfig>) => void;
  reducedMotion: boolean;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

function hexToRgba(hex: string, alpha: number): string | null {
  const clean = hex.trim().replace('#', '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return null;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const systemScheme = useColorScheme();
  const systemReducedMotion = useReducedMotion();
  const [preference, setPreference] = useState<ThemePreference>('dark');
  const [brand, setBrand] = useState<AstroXBrandConfig>(defaultAstroXBrand);

  const effectiveMode: 'light' | 'dark' =
    preference === 'system'
      ? systemScheme === 'light'
        ? 'light'
        : 'dark'
      : preference;

  const setBrandConfig = useCallback((partial: Partial<AstroXBrandConfig>) => {
    setBrand((prev) => {
      const nextPrimary = partial.primary ?? prev.primary;
      const nextAccent = partial.accent ?? prev.accent;
      return {
        ...prev,
        ...partial,
        primary: nextPrimary,
        primaryDark: partial.primaryDark ?? nextPrimary,
        primarySoft: partial.primarySoft ?? hexToRgba(nextPrimary, 0.14) ?? prev.primarySoft,
        accent: nextAccent,
        accentSoft: partial.accentSoft ?? hexToRgba(nextAccent, 0.14) ?? prev.accentSoft,
      };
    });
  }, []);

  const value = useMemo<ThemeContextValue>(() => {
    const theme = createThemePalette(effectiveMode, brand);
    return {
      theme,
      preference,
      setPreference,
      setBrandConfig,
      reducedMotion: Boolean(systemReducedMotion),
    };
  }, [effectiveMode, brand, preference, setBrandConfig, systemReducedMotion]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useAppTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useAppTheme must be used inside ThemeProvider');
  }
  return ctx;
}
