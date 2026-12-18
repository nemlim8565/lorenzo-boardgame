import type { AdaptationTileState, CardColor, GameState } from './types';

// 《文藝復興家族》調整板塊（對齊 houses_of_renaissance_values.md §二.2）
// 2–4 人局：[5, 6, 7, 8]；5 人局：[1, 2, 4, 6]；覆蓋之高塔 1～4 樓沒有立即獎勵
export const ADAPTATION_VALUES_2_4: [number, number, number, number] = [5, 6, 7, 8];
export const ADAPTATION_VALUES_5: [number, number, number, number] = [1, 2, 4, 6];

export const ADAPTATION_TOWER_ROTATION: CardColor[] = [
  'territory',
  'character',
  'building',
  'venture',
];

export function createAdaptationTile(
  playerCount: number,
  initialTower: CardColor,
  initialCardId?: string
): AdaptationTileState {
  const isFivePlayers = playerCount >= 5;
  return {
    mode: isFivePlayers ? '5_players' : '2_4_players',
    currentTower: initialTower,
    floorValues: isFivePlayers ? [...ADAPTATION_VALUES_5] : [...ADAPTATION_VALUES_2_4],
    initialCardId,
  };
}

/** 判斷某座基礎高塔目前是否被調整板塊覆蓋（覆蓋時 1～4 樓無立即獎勵） */
export function isTowerCoveredByAdaptation(
  state: GameState,
  color: CardColor | 'special'
): boolean {
  return Boolean(
    color !== 'special' &&
      state.adaptationTile &&
      state.adaptationTile.currentTower === color
  );
}

/** 每輪末將適應板塊向右移動 1 座基礎高塔（綠 → 藍 → 黃 → 紫 → 綠），永不移至第 5 特殊高塔 */
export function advanceAdaptationTile(tile: AdaptationTileState): AdaptationTileState {
  const idx = ADAPTATION_TOWER_ROTATION.indexOf(tile.currentTower);
  const nextTower = ADAPTATION_TOWER_ROTATION[(idx + 1) % ADAPTATION_TOWER_ROTATION.length];
  return {
    ...tile,
    currentTower: nextTower,
  };
}
