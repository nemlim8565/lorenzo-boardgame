import type { SpecialTokenDefinition } from './types';

// 《文藝復興家族》官方完整 30 個特殊代幣（100% 對齊 houses_of_renaissance_values.md §五）
export const SPECIAL_TOKENS: SpecialTokenDefinition[] = [
  // 勝利點數（2 個）
  { id: 'st_01', effect: { kind: 'gain_resources', resources: { vp: 2 } }, description: '獲得 2 勝利點數' },
  { id: 'st_02', effect: { kind: 'gain_resources', resources: { vp: 3 } }, description: '獲得 3 勝利點數' },

  // 信仰與混合（6 個）
  { id: 'st_03', effect: { kind: 'gain_resources', resources: { faith: 1 } }, description: '獲得 1 信仰點數' },
  { id: 'st_04', effect: { kind: 'gain_resources', resources: { faith: 1 } }, description: '獲得 1 信仰點數' },
  { id: 'st_05', effect: { kind: 'gain_resources', resources: { faith: 1, stone: 1 } }, description: '獲得 1 信仰點數與 1 石頭' },
  { id: 'st_06', effect: { kind: 'gain_resources', resources: { faith: 1, wood: 1 } }, description: '獲得 1 信仰點數與 1 木頭' },
  { id: 'st_07', effect: { kind: 'gain_resources', resources: { faith: 1, vp: 1 } }, description: '獲得 1 信仰點數與 1 勝利點數' },
  { id: 'st_08', effect: { kind: 'gain_resources', resources: { vp: 1, military: 1 } }, description: '獲得 1 勝利點數與 1 軍事點數' },

  // 二選一斜線標記（4 個）
  { id: 'st_09', effect: { kind: 'choice_resources', options: [{ wood: 1 }, { stone: 1 }] }, description: '獲得 1 木頭或 1 石頭' },
  { id: 'st_10', effect: { kind: 'choice_resources', options: [{ wood: 1 }, { stone: 1 }] }, description: '獲得 1 木頭或 1 石頭' },
  { id: 'st_11', effect: { kind: 'choice_resources', options: [{ coin: 1 }, { servant: 1 }] }, description: '獲得 1 金錢或 1 僕人' },
  { id: 'st_12', effect: { kind: 'choice_resources', options: [{ military: 1 }, { servant: 1 }] }, description: '獲得 1 軍事點數或 1 僕人' },

  // 3 點收成／生產行動標記（4 個）
  { id: 'st_13', effect: { kind: 'bonus_harvest', baseValue: 3 }, description: '執行 3 點收成行動' },
  { id: 'st_14', effect: { kind: 'bonus_harvest', baseValue: 3 }, description: '執行 3 點收成行動' },
  { id: 'st_15', effect: { kind: 'bonus_production', baseValue: 3 }, description: '執行 3 點生產行動' },
  { id: 'st_16', effect: { kind: 'bonus_production', baseValue: 3 }, description: '執行 3 點生產行動' },

  // 軍事、建材、金錢、僕人（10 個）
  { id: 'st_17', effect: { kind: 'gain_resources', resources: { military: 3 } }, description: '獲得 3 軍事點數' },
  { id: 'st_18', effect: { kind: 'gain_resources', resources: { military: 2 } }, description: '獲得 2 軍事點數' },
  { id: 'st_19', effect: { kind: 'gain_resources', resources: { wood: 2 } }, description: '獲得 2 木頭' },
  { id: 'st_20', effect: { kind: 'gain_resources', resources: { stone: 2 } }, description: '獲得 2 石頭' },
  { id: 'st_21', effect: { kind: 'gain_resources', resources: { coin: 2 } }, description: '獲得 2 金錢' },
  { id: 'st_22', effect: { kind: 'gain_resources', resources: { coin: 2 } }, description: '獲得 2 金錢' },
  { id: 'st_23', effect: { kind: 'gain_resources', resources: { coin: 3 } }, description: '獲得 3 金錢' },
  { id: 'st_24', effect: { kind: 'gain_resources', resources: { servant: 2 } }, description: '獲得 2 僕人' },
  { id: 'st_25', effect: { kind: 'gain_resources', resources: { servant: 2 } }, description: '獲得 2 僕人' },
  { id: 'st_26', effect: { kind: 'gain_resources', resources: { servant: 3 } }, description: '獲得 3 僕人' },

  // 免費 0 點高塔行動標記（4 色各 1 個）
  { id: 'st_27', effect: { kind: 'bonus_tower_action', color: 'territory', baseValue: 0 }, description: '免費執行 1 次領地高塔 0 點行動' },
  { id: 'st_28', effect: { kind: 'bonus_tower_action', color: 'character', baseValue: 0 }, description: '免費執行 1 次角色高塔 0 點行動' },
  { id: 'st_29', effect: { kind: 'bonus_tower_action', color: 'building', baseValue: 0 }, description: '免費執行 1 次建築高塔 0 點行動' },
  { id: 'st_30', effect: { kind: 'bonus_tower_action', color: 'venture', baseValue: 0 }, description: '免費執行 1 次投資高塔 0 點行動' },
];

export const SPECIAL_TOKEN_BY_ID: Record<string, SpecialTokenDefinition> =
  Object.fromEntries(SPECIAL_TOKENS.map((t) => [t.id, t]));

export function getSpecialTokenById(id: string): SpecialTokenDefinition | undefined {
  return SPECIAL_TOKEN_BY_ID[id];
}
