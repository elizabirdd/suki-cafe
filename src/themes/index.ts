import type { Theme } from '../lib/theme';
import { kissaten, rainyNight } from './cafe';

/** The 3D café. Its drawings are only a fallback, so the theme stays complete. */
export const sunlit: Theme = { ...kissaten, scene: '3d',
  colors: { ...kissaten.colors, paper: '#f5f6f6', paper2: '#e5e8e9', ink: '#1d2326', soft: '#566066', line: '#cbd1d3', accent: '#2f4a57', accentInk: '#ffffff' },
  id: 'sunlit', name: 'Sunlit café', blurb: 'A 3D shopfront with vines and clear morning light. Your dog waits on the counter.' };
export const THEMES: Theme[] = [sunlit, kissaten, rainyNight];
export const themeById = (id: string) => THEMES.find((t) => t.id === id) ?? sunlit;
