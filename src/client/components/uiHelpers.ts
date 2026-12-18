import {
  CARD_COLOR_LABELS,
  RESOURCE_LABELS,
} from '../../engine/mockCards';
import type {
  CardColor,
  DieColor,
  PlayerColor,
  ResourceBundle,
  ResourceType,
} from '../../engine/types';

export const DIE_LABELS: Record<DieColor, string> = {
  black: '黑',
  white: '白',
  orange: '橘',
  neutral: '中立',
  brown: '棕',
};

export const DIE_STYLES: Record<DieColor, string> = {
  black: 'bg-zinc-900 text-zinc-100 border-zinc-500',
  white: 'bg-stone-100 text-stone-900 border-stone-400',
  orange: 'bg-orange-500 text-white border-orange-300',
  neutral: 'bg-stone-600 text-stone-100 border-stone-400 border-dashed',
  brown: 'bg-amber-900 text-amber-100 border-amber-500',
};

export const PLAYER_COLOR_BADGE: Record<PlayerColor, string> = {
  red: 'bg-red-600 text-white border-red-400',
  blue: 'bg-blue-600 text-white border-blue-400',
  green: 'bg-emerald-600 text-white border-emerald-400',
  yellow: 'bg-amber-500 text-stone-950 border-amber-300',
  pink: 'bg-pink-600 text-white border-pink-400',
};

export const TOWER_THEME: Record<
  CardColor,
  { header: string; border: string; badge: string; cardBg: string }
> = {
  territory: {
    header: 'bg-emerald-900/80 text-emerald-200 border-emerald-600/60',
    border: 'border-emerald-700/60',
    badge: 'bg-emerald-700 text-emerald-50',
    cardBg: 'bg-emerald-950/60 hover:bg-emerald-900/50',
  },
  character: {
    header: 'bg-sky-900/80 text-sky-200 border-sky-600/60',
    border: 'border-sky-700/60',
    badge: 'bg-sky-700 text-sky-50',
    cardBg: 'bg-sky-950/60 hover:bg-sky-900/50',
  },
  building: {
    header: 'bg-amber-900/80 text-amber-200 border-amber-600/60',
    border: 'border-amber-700/60',
    badge: 'bg-amber-700 text-amber-50',
    cardBg: 'bg-amber-950/60 hover:bg-amber-900/50',
  },
  venture: {
    header: 'bg-purple-900/80 text-purple-200 border-purple-600/60',
    border: 'border-purple-700/60',
    badge: 'bg-purple-700 text-purple-50',
    cardBg: 'bg-purple-950/60 hover:bg-purple-900/50',
  },
};

export function formatResourceBundle(bundle?: ResourceBundle): string {
  if (!bundle) return '免費';
  const entries = Object.entries(bundle).filter(
    ([, value]) => typeof value === 'number' && value !== 0
  );
  if (entries.length === 0) return '免費';
  return entries
    .map(([key, value]) => `${value} ${RESOURCE_LABELS[key as ResourceType]}`)
    .join('、');
}

export { CARD_COLOR_LABELS, RESOURCE_LABELS };
