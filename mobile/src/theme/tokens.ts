export interface AstroXBrandConfig {
  primary: string;
  primaryDark: string;
  primarySoft: string;
  accent: string;
  accentSoft: string;
}

export const defaultAstroXBrand: AstroXBrandConfig = {
  primary: '#18181B', // Dominant AstroX Black
  primaryDark: '#09090B',
  primarySoft: 'rgba(24, 24, 27, 0.12)',
  accent: '#C40000', // Minimal AstroX Red Accent
  accentSoft: 'rgba(196, 0, 0, 0.12)',
};

export interface ThemePalette {
  mode: 'light' | 'dark';
  brand: AstroXBrandConfig;
  background: string;
  surface: string;
  surfaceElevated: string;
  surfaceMuted: string;
  border: string;
  borderSubtle: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  textOnBrand: string;
  success: string;
  successSoft: string;
  warning: string;
  warningSoft: string;
  danger: string;
  dangerSoft: string;
  info: string;
  infoSoft: string;
  tabBarBg: string;
  skeletonBase: string;
  skeletonHighlight: string;
  chartGrid: string;
}

export function createThemePalette(
  mode: 'light' | 'dark',
  brand: AstroXBrandConfig = defaultAstroXBrand
): ThemePalette {
  if (mode === 'dark') {
    return {
      mode: 'dark',
      brand,
      background: '#0A0A0A',
      surface: '#121212',
      surfaceElevated: '#1A1A1A',
      surfaceMuted: '#1E1E22',
      border: '#27272A',
      borderSubtle: 'rgba(255, 255, 255, 0.08)',
      textPrimary: '#FAFAFA',
      textSecondary: '#D4D4D8',
      textMuted: '#A1A1AA',
      textOnBrand: '#FFFFFF',
      success: '#16C784',
      successSoft: 'rgba(22, 199, 132, 0.15)',
      warning: '#F5A623',
      warningSoft: 'rgba(245, 166, 35, 0.15)',
      danger: '#EF4444',
      dangerSoft: 'rgba(239, 68, 68, 0.15)',
      info: '#38BDF8',
      infoSoft: 'rgba(56, 189, 248, 0.15)',
      tabBarBg: 'rgba(12, 12, 14, 0.96)',
      skeletonBase: '#1C1C20',
      skeletonHighlight: '#2A2A30',
      chartGrid: 'rgba(255, 255, 255, 0.08)',
    };
  }

  return {
    mode: 'light',
    brand,
    background: '#F7F7F8',
    surface: '#FFFFFF',
    surfaceElevated: '#FFFFFF',
    surfaceMuted: '#F1F1F3',
    border: '#E4E4E7',
    borderSubtle: 'rgba(10, 10, 10, 0.06)',
    textPrimary: '#0A0A0A',
    textSecondary: '#3F3F46',
    textMuted: '#71717A',
    textOnBrand: '#FFFFFF',
    success: '#0EA56B',
    successSoft: 'rgba(14, 165, 107, 0.12)',
    warning: '#D97706',
    warningSoft: 'rgba(217, 119, 6, 0.12)',
    danger: '#C40000',
    dangerSoft: 'rgba(196, 0, 0, 0.12)',
    info: '#18181B',
    infoSoft: 'rgba(24, 24, 27, 0.10)',
    tabBarBg: 'rgba(255, 255, 255, 0.96)',
    skeletonBase: '#E4E4E7',
    skeletonHighlight: '#F4F4F5',
    chartGrid: 'rgba(10, 10, 10, 0.08)',
  };
}

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
} as const;

export const radii = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 22,
  full: 9999,
} as const;

export const typography = {
  display: { fontSize: 28, lineHeight: 34, fontWeight: '700' as const, letterSpacing: -0.5 },
  h1: { fontSize: 22, lineHeight: 28, fontWeight: '700' as const, letterSpacing: -0.3 },
  h2: { fontSize: 18, lineHeight: 24, fontWeight: '700' as const, letterSpacing: -0.2 },
  h3: { fontSize: 16, lineHeight: 22, fontWeight: '600' as const },
  body: { fontSize: 14, lineHeight: 20, fontWeight: '400' as const },
  bodyMedium: { fontSize: 14, lineHeight: 20, fontWeight: '500' as const },
  caption: { fontSize: 12, lineHeight: 16, fontWeight: '500' as const },
  micro: { fontSize: 11, lineHeight: 14, fontWeight: '600' as const, letterSpacing: 0.4 },
} as const;
