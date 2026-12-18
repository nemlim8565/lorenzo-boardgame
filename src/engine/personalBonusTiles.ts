import type { PersonalBonusTile } from './types';

export const BASIC_PERSONAL_BONUS_TILE: PersonalBonusTile = {
  id: 'basic_tile',
  name: '基礎獎勵板塊',
  isAdvanced: false,
  harvestGain: { wood: 1, stone: 1, servant: 1 },
  productionGain: { coin: 2, military: 1 },
};

// 進階模式 4 組官方非對稱個人獎勵板塊（對齊 Cranio Creations / CMON 官方規則書第 12 頁，開局依反向初始順位輪流挑選）
export const ADVANCED_PERSONAL_BONUS_TILES: PersonalBonusTile[] = [
  {
    id: 'adv_tile_1',
    name: '商貿工坊板塊',
    isAdvanced: true,
    harvestGain: { wood: 1, stone: 1, military: 1 },
    productionGain: { servant: 1, coin: 2 },
  },
  {
    id: 'adv_tile_2',
    name: '軍備領主板塊',
    isAdvanced: true,
    harvestGain: { wood: 1, stone: 1, coin: 1 },
    productionGain: { servant: 1, military: 2 },
  },
  {
    id: 'adv_tile_3',
    name: '僕役工坊板塊',
    isAdvanced: true,
    harvestGain: { wood: 1, stone: 1, military: 1 },
    productionGain: { servant: 2, coin: 1 },
  },
  {
    id: 'adv_tile_4',
    name: '城邦總督板塊',
    isAdvanced: true,
    harvestGain: { wood: 1, stone: 1, servant: 1 },
    productionGain: { military: 2, coin: 1 },
  },
];

// 《文藝復興家族》第 5 位玩家進階個人獎勵板塊（對齊 houses_of_renaissance_values.md §一.2：收穫 1木1石1金／生產 2僕1軍）
export const HOR_EXTRA_PERSONAL_BONUS_TILE: PersonalBonusTile = {
  id: 'adv_tile_5',
  name: '總督侍從板塊',
  isAdvanced: true,
  harvestGain: { wood: 1, stone: 1, coin: 1 },
  productionGain: { servant: 2, military: 1 },
};

export const HOR_ADVANCED_PERSONAL_BONUS_TILES: PersonalBonusTile[] = [
  ...ADVANCED_PERSONAL_BONUS_TILES,
  HOR_EXTRA_PERSONAL_BONUS_TILE,
];

export const ALL_PERSONAL_BONUS_TILES: PersonalBonusTile[] = [
  BASIC_PERSONAL_BONUS_TILE,
  ...HOR_ADVANCED_PERSONAL_BONUS_TILES,
];

export const PERSONAL_BONUS_TILE_BY_ID: Record<string, PersonalBonusTile> =
  Object.fromEntries(ALL_PERSONAL_BONUS_TILES.map((t) => [t.id, t]));

export function getPersonalBonusTileById(tileId: string): PersonalBonusTile {
  return PERSONAL_BONUS_TILE_BY_ID[tileId] ?? BASIC_PERSONAL_BONUS_TILE;
}

export function getEffectivePersonalBonusTile(player: {
  personalBonusTileId: string;
  personalBonusTileSide?: 'advanced' | 'basic';
}): PersonalBonusTile {
  if (player.personalBonusTileSide === 'basic') {
    return BASIC_PERSONAL_BONUS_TILE;
  }
  return getPersonalBonusTileById(player.personalBonusTileId);
}
