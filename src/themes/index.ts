import type { Theme } from '../lib/theme';
import { kissaten, rainyNight } from './cafe';

export const THEMES: Theme[] = [kissaten, rainyNight];
export const themeById = (id: string) => THEMES.find((t) => t.id === id) ?? kissaten;
