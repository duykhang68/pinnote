import type { ThemeId } from '../types/notes';

export interface ThemeTokens {
  id: ThemeId;
  name: string;
  subtitle: string;
  isDark: boolean;
  swatchPrimary: string;
  swatchSurface: string;
  swatchCanvas: string;
  vars: Record<string, string>;
}

export const THEMES: Record<ThemeId, ThemeTokens> = {
  'google-flat': {
    id: 'google-flat',
    name: 'Google Flat',
    subtitle: 'Default 4-Color System',
    isDark: false,
    swatchPrimary: '#4285F4',
    swatchSurface: '#FFFFFF',
    swatchCanvas: '#F8F9FA',
    vars: {
      '--ws-canvas': '#F8F9FA',
      '--ws-surface': '#FFFFFF',
      '--ws-ink': '#202124',
      '--ws-muted': '#5F6368',
      '--ws-border': '#DADCE0',
      '--ws-accent': '#4285F4',
      '--ws-accent-tint': 'rgba(66, 133, 244, 0.06)',
    },
  },
  'forest-green': {
    id: 'forest-green',
    name: 'Forest Green',
    subtitle: 'Deep Botanical Contrast',
    isDark: false,
    swatchPrimary: '#34A853',
    swatchSurface: '#FFFFFF',
    swatchCanvas: '#EEF6F0',
    vars: {
      '--ws-canvas': '#EEF6F0',
      '--ws-surface': '#FFFFFF',
      '--ws-ink': '#132A1C',
      '--ws-muted': '#3C5E47',
      '--ws-border': '#B7D4BF',
      '--ws-accent': '#34A853',
      '--ws-accent-tint': 'rgba(52, 168, 83, 0.08)',
    },
  },
  'soft-pink': {
    id: 'soft-pink',
    name: 'Soft Pink',
    subtitle: 'Rose Editorial Accent',
    isDark: false,
    swatchPrimary: '#EA4335',
    swatchSurface: '#FFFFFF',
    swatchCanvas: '#FBF2F6',
    vars: {
      '--ws-canvas': '#FBF2F6',
      '--ws-surface': '#FFFFFF',
      '--ws-ink': '#202124',
      '--ws-muted': '#6B4254',
      '--ws-border': '#E4C2D2',
      '--ws-accent': '#EA4335',
      '--ws-accent-tint': 'rgba(234, 67, 53, 0.06)',
    },
  },
  'high-contrast-dark': {
    id: 'high-contrast-dark',
    name: 'High-Contrast Dark',
    subtitle: 'Obsidian Night Canvas',
    isDark: true,
    swatchPrimary: '#4285F4',
    swatchSurface: '#181A1F',
    swatchCanvas: '#111317',
    vars: {
      '--ws-canvas': '#111317',
      '--ws-surface': '#181A1F',
      '--ws-ink': '#F8F9FA',
      '--ws-muted': '#9AA0A6',
      '--ws-border': '#3C4043',
      '--ws-accent': '#4285F4',
      '--ws-accent-tint': 'rgba(66, 133, 244, 0.14)',
    },
  },
  solar: {
    id: 'solar',
    name: 'Solar',
    subtitle: 'Warm Yellow-Amber Study',
    isDark: false,
    swatchPrimary: '#FBBC05',
    swatchSurface: '#FFFDF5',
    swatchCanvas: '#FDF6E3',
    vars: {
      '--ws-canvas': '#FDF6E3',
      '--ws-surface': '#FFFDF5',
      '--ws-ink': '#202124',
      '--ws-muted': '#5F5A4B',
      '--ws-border': '#D8CCA8',
      '--ws-accent': '#D97706',
      '--ws-accent-tint': 'rgba(251, 188, 5, 0.14)',
    },
  },
  sunset: {
    id: 'sunset',
    name: 'Sunset',
    subtitle: 'Warm Crimson Horizon',
    isDark: false,
    swatchPrimary: '#EA4335',
    swatchSurface: '#FFFFFF',
    swatchCanvas: '#FFF3F0',
    vars: {
      '--ws-canvas': '#FFF3F0',
      '--ws-surface': '#FFFFFF',
      '--ws-ink': '#202124',
      '--ws-muted': '#6E4640',
      '--ws-border': '#E6C2BA',
      '--ws-accent': '#EA4335',
      '--ws-accent-tint': 'rgba(234, 67, 53, 0.08)',
    },
  },
};

export const THEME_LIST: ThemeTokens[] = Object.values(THEMES);
