import { Platform } from 'react-native';

// GainzAlgo chart design tokens (the --calc-* CSS variables on gainzalgo.com/charts).
export const colors = {
  accent: '#53f445',
  accentDim: '#3db332',
  bg: '#050508',
  surface1: '#0a0a0d',
  surface2: '#101014',
  surface3: '#16161c',
  border: '#1e1e28',
  muted: '#6b7280',
  muted2: '#9ca3af',
  text: '#f0f0f2',
  slate300: '#cbd5e1',
  up: '#2ee6a8',
  down: '#ff4d6d',
  onAccent: '#050508',
};

export const alpha = (hex: string, a: number) =>
  hex + Math.round(a * 255).toString(16).padStart(2, '0');

export const font = {
  regular: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semibold: 'Inter_600SemiBold',
  bold: 'Inter_700Bold',
  mono: Platform.select({ ios: 'Menlo', default: 'monospace' }),
};
