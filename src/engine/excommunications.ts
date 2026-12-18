import type { ExcommunicationTile, Period } from './types';

// 基礎版完整 21 片教會懲罰板塊（第 1、2、3 時期各 7 片）
export const EXCOMMUNICATION_TILES: ExcommunicationTile[] = [
  // ================= 第 1 時期（資源減產與基礎行動扣點） =================
  {
    id: 'ex_1_1',
    period: 1,
    name: '軍備裁減',
    description: '每當你從行動格或卡片效果獲得軍事點數時，少獲得 1 點軍事點數',
    effect: { kind: 'resource_gain_penalty', resources: ['military'], delta: -1 },
  },
  {
    id: 'ex_1_2',
    period: 1,
    name: '教會什一稅',
    description: '每當你從行動格或卡片效果獲得金錢時，少獲得 1 金錢',
    effect: { kind: 'resource_gain_penalty', resources: ['coin'], delta: -1 },
  },
  {
    id: 'ex_1_3',
    period: 1,
    name: '僕役流失',
    description: '每當你從行動格或卡片效果獲得僕人時，少獲得 1 名僕人',
    effect: { kind: 'resource_gain_penalty', resources: ['servant'], delta: -1 },
  },
  {
    id: 'ex_1_4',
    period: 1,
    name: '建材短缺',
    description: '每當你從行動格或卡片效果獲得木頭或石頭時，各少獲得 1 個',
    effect: {
      kind: 'resource_gain_penalty',
      resources: ['wood', 'stone'],
      delta: -1,
    },
  },
  {
    id: 'ex_1_5',
    period: 1,
    name: '農事歉收',
    description: '執行收成行動時，行動點數 -3',
    effect: { kind: 'action_value_penalty', scope: 'harvest', delta: -3 },
  },
  {
    id: 'ex_1_6',
    period: 1,
    name: '工坊怠工',
    description: '執行生產行動時，行動點數 -3',
    effect: { kind: 'action_value_penalty', scope: 'production', delta: -3 },
  },
  {
    id: 'ex_1_7',
    period: 1,
    name: '神恩消退',
    description: '你所有有色家族成員的基礎行動點數皆 -1',
    effect: { kind: 'colored_dice_penalty', delta: -1 },
  },

  // ================= 第 2 時期（高塔扣點、市集禁令與行動阻礙） =================
  {
    id: 'ex_2_1',
    period: 2,
    name: '領地禁令',
    description: '拿取領地卡時，行動點數 -4',
    effect: { kind: 'action_value_penalty', scope: 'territory', delta: -4 },
  },
  {
    id: 'ex_2_2',
    period: 2,
    name: '營建限制',
    description: '拿取建築卡時，行動點數 -4',
    effect: { kind: 'action_value_penalty', scope: 'building', delta: -4 },
  },
  {
    id: 'ex_2_3',
    period: 2,
    name: '名士疏遠',
    description: '拿取角色卡時，行動點數 -4',
    effect: { kind: 'action_value_penalty', scope: 'character', delta: -4 },
  },
  {
    id: 'ex_2_4',
    period: 2,
    name: '商業封鎖',
    description: '拿取投資卡時，行動點數 -4',
    effect: { kind: 'action_value_penalty', scope: 'venture', delta: -4 },
  },
  {
    id: 'ex_2_5',
    period: 2,
    name: '逐出市集',
    description: '你無法派遣家族成員進入市集',
    effect: { kind: 'forbid_market' },
  },
  {
    id: 'ex_2_6',
    period: 2,
    name: '僕役加價',
    description: '每提升 1 點行動點數須花費 2 名僕人',
    effect: { kind: 'servant_cost_multiplier', multiplier: 2 },
  },
  {
    id: 'ex_2_7',
    period: 2,
    name: '遲緩受罰',
    description: '每輪跳過你的第 1 次行動，改在該輪所有其他玩家行動結束後補行',
    effect: { kind: 'skip_first_turn' },
  },

  // ================= 第 3 時期（遊戲結束計分懲罰） =================
  {
    id: 'ex_3_1',
    period: 3,
    name: '抹除名望',
    description: '遊戲結束時，你的角色卡不給予任何勝利點數',
    effect: { kind: 'no_endgame_vp_for_color', color: 'character' },
  },
  {
    id: 'ex_3_2',
    period: 3,
    name: '沒收投資',
    description: '遊戲結束時，你的投資卡不給予任何勝利點數',
    effect: { kind: 'no_endgame_vp_for_color', color: 'venture' },
  },
  {
    id: 'ex_3_3',
    period: 3,
    name: '收回封地',
    description: '遊戲結束時，你的領地卡不給予任何勝利點數',
    effect: { kind: 'no_endgame_vp_for_color', color: 'territory' },
  },
  {
    id: 'ex_3_4',
    period: 3,
    name: '榮耀課稅',
    description: '遊戲結束時，依你原有的勝利點數每 5 點扣除 1 點勝利點數',
    effect: { kind: 'endgame_vp_loss_per_vp', step: 5 },
  },
  {
    id: 'ex_3_5',
    period: 3,
    name: '反戰譴責',
    description: '遊戲結束時，你每擁有 1 點軍事點數即扣除 1 點勝利點數',
    effect: { kind: 'endgame_vp_loss_per_military', step: 1 },
  },
  {
    id: 'ex_3_6',
    period: 3,
    name: '奢華建築罰金',
    description: '遊戲結束時，你所有建築卡費用中的每 1 木頭與 1 石頭各扣除 1 點勝利點數',
    effect: { kind: 'endgame_vp_loss_per_building_wood_stone' },
  },
  {
    id: 'ex_3_7',
    period: 3,
    name: '財富沒收',
    description: '遊戲結束時，你每擁有 1 個剩餘木頭、石頭、僕人或金錢即扣除 1 點勝利點數',
    effect: { kind: 'endgame_vp_loss_per_resource' },
  },
];

// 《文藝復興家族》擴充新增 3 片教會絕罰板塊（第 1、2、3 時期各 1 片，規則書第 20 頁）
export const HOR_EXCOMMUNICATION_TILES: ExcommunicationTile[] = [
  {
    id: 'ex_hor_1',
    period: 1,
    name: '徽記沒收',
    description: '每當你獲得特殊代幣時，少獲得 1 個特殊代幣',
    effect: { kind: 'special_token_gain_penalty', delta: -1 },
  },
  {
    id: 'ex_hor_2',
    period: 2,
    name: '封鎖秘塔',
    description: '你無法從第 5 座特殊高塔拿取特殊發展卡',
    effect: { kind: 'forbid_special_tower' },
  },
  {
    id: 'ex_hor_3',
    period: 3,
    name: '過度擴張罰金',
    description: '遊戲結束時，每種顏色發展卡超過第 4 張的部分，每張扣除 5 點勝利點數',
    effect: { kind: 'endgame_vp_loss_per_card_over_four', penaltyPerCard: 5 },
  },
];

export const ALL_EXCOMMUNICATION_TILES: ExcommunicationTile[] = [
  ...EXCOMMUNICATION_TILES,
  ...HOR_EXCOMMUNICATION_TILES,
];

export const EXCOMMUNICATION_BY_ID: Record<string, ExcommunicationTile> =
  Object.fromEntries(ALL_EXCOMMUNICATION_TILES.map((tile) => [tile.id, tile]));

export function getExcommunicationById(
  tileId: string
): ExcommunicationTile | undefined {
  return EXCOMMUNICATION_BY_ID[tileId];
}

export function getExcommunicationsByPeriod(
  period: Period,
  includeHor = false
): ExcommunicationTile[] {
  const pool = includeHor ? ALL_EXCOMMUNICATION_TILES : EXCOMMUNICATION_TILES;
  return pool.filter((tile) => tile.period === period);
}
