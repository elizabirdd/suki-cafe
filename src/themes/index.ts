import type { Theme } from '../lib/theme';
import { kissaten, rainyNight } from './cafe';

/** The 3D café. Its drawings are only a fallback, so the theme stays complete. */
export const sunlit: Theme = { ...kissaten, scene: '3d', id: 'sunlit', name: 'Sunlit café', blurb: 'A 3D shopfront with vines and morning light. Your dog waits on the counter.' };
export const THEMES: Theme[] = [sunlit, kissaten, rainyNight];
export const themeById = (id: string) => THEMES.find((t) => t.id === id) ?? sunlit;
