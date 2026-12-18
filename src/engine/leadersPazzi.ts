import type { LeaderDefinition } from './types';

// 《輝煌的羅倫佐：帕齊陰謀》4 張新歷史領袖卡（對齊規則書第 24 頁與 pazzi_conspiracy_values.md §三）
export const PAZZI_LEADERS: LeaderDefinition[] = [
  {
    id: 'ldr_pz_raffaello_sanzio',
    name: '拉斐爾·桑齊奧',
    timing: 'once_per_round',
    isPazzi: true,
    requirement: {
      kind: 'combined',
      items: [
        { kind: 'card_count', color: 'character', count: 3 },
        { kind: 'resources', resources: { wood: 6, servant: 4 } },
      ],
    },
    effect: { kind: 'once_raffaello_exchange' },
    description: '條件：3 張角色卡、6 木頭、4 僕人 ｜ 每輪一次：1 勝利點數換 3 金錢，或 1 金錢換 3 勝利點數',
  },
  {
    id: 'ldr_pz_carlo_viii',
    name: '查理八世',
    timing: 'permanent',
    isPazzi: true,
    requirement: {
      kind: 'resources',
      resources: { servant: 6, military: 5, faith: 5 },
    },
    effect: { kind: 'perm_servant_value_double' },
    description: '條件：6 僕人、5 軍事點數、5 信仰點數 ｜ 永久：每花費 1 名僕人，行動點數 +2（取代 +1）',
  },
  {
    id: 'ldr_pz_niccolo_macchiavelli',
    name: '尼可洛·馬基維利',
    timing: 'permanent',
    isPazzi: true,
    requirement: {
      kind: 'combined',
      items: [
        { kind: 'card_count', color: 'territory', count: 3 },
        { kind: 'resources', resources: { vp: 20 } },
        { kind: 'played_leader_count', count: 1 },
      ],
    },
    effect: { kind: 'perm_bonus_vp_on_any_gain', delta: 1 },
    description: '條件：3 張領地卡、20 勝利點數、1 張已打出領袖卡 ｜ 永久：任何來源獲得勝利點數時額外 +1 勝利點數',
  },
  {
    id: 'ldr_pz_jacopo_salviati',
    name: '雅各布·薩爾維亞蒂',
    timing: 'permanent',
    isPazzi: true,
    requirement: {
      kind: 'combined',
      items: [
        { kind: 'card_count', color: 'building', count: 3 },
        { kind: 'resources', resources: { military: 8 } },
      ],
    },
    effect: { kind: 'perm_extra_council_privilege', extraCount: 1 },
    description: '條件：3 張建築卡、8 軍事點數 ｜ 永久：每當獲得議會特權時，額外獲得 1 個不同種類的議會特權',
  },
];
