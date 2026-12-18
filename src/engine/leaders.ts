import { HOR_LEADERS } from './leadersHor';
import { PAZZI_LEADERS } from './leadersPazzi';
import type {
  CardColor,
  LeaderDeckMode,
  LeaderDefinition,
  LeaderEffect,
  LeaderInstance,
  LeaderRequirement,
  PlayerState,
  ResourceType,
} from './types';

// 《輝煌的羅倫佐》基礎版完整 20 張歷史領袖卡（100% 資料驅動，零單卡硬編碼）
export const ALL_LEADERS: LeaderDefinition[] = [
  {
    id: 'ldr_francesco_sforza',
    name: '佛朗西斯科·斯福爾扎',
    timing: 'once_per_round',
    requirement: { kind: 'card_count', color: 'venture', count: 5 },
    effect: { kind: 'once_bonus_harvest', baseValue: 1 },
    description: '條件：持有 5 張投資卡 ｜ 每輪一次：免費執行 1 次點數 1 的收成行動',
  },
  {
    id: 'ldr_ludovico_ariosto',
    name: '路德維科·阿里奧斯托',
    timing: 'permanent',
    requirement: { kind: 'card_count', color: 'character', count: 5 },
    effect: { kind: 'perm_allow_occupied_space' },
    description: '條件：持有 5 張角色卡 ｜ 永久：可將家族成員放入已被佔據的行動格',
  },
  {
    id: 'ldr_filippo_brunelleschi',
    name: '菲利波·布魯內萊斯基',
    timing: 'permanent',
    requirement: { kind: 'card_count', color: 'building', count: 5 },
    effect: { kind: 'perm_no_tower_tax' },
    description: '條件：持有 5 張建築卡 ｜ 永久：進入已有家族成員的高塔時免付 3 金錢塔稅',
  },
  {
    id: 'ldr_sigismondo_malatesta',
    name: '西吉斯蒙多·馬拉泰斯塔',
    timing: 'permanent',
    requirement: { kind: 'resources', resources: { military: 7, faith: 3 } },
    effect: { kind: 'perm_neutral_worker_bonus', delta: 3 },
    description: '條件：7 點軍事點數、3 點信仰點數 ｜ 永久：無色中立家族成員基礎點數 +3',
  },
  {
    id: 'ldr_girolamo_savonarola',
    name: '吉羅拉莫·薩佛納羅拉',
    timing: 'once_per_round',
    requirement: { kind: 'resources', resources: { coin: 18 } },
    effect: { kind: 'once_gain_resources', resources: { faith: 1 } },
    description: '條件：18 金錢 ｜ 每輪一次：獲得 1 點信仰點數',
  },
  {
    id: 'ldr_michelangelo_buonarroti',
    name: '米開朗基羅·博納羅蒂',
    timing: 'once_per_round',
    requirement: { kind: 'resources', resources: { stone: 10 } },
    effect: { kind: 'once_gain_resources', resources: { coin: 3 } },
    description: '條件：10 石頭 ｜ 每輪一次：獲得 3 金錢',
  },
  {
    id: 'ldr_giovanni_bande_nere',
    name: '黑條喬凡尼',
    timing: 'once_per_round',
    requirement: { kind: 'resources', resources: { military: 12 } },
    effect: { kind: 'once_gain_resources', resources: { wood: 1, stone: 1, coin: 1 } },
    description: '條件：12 點軍事點數 ｜ 每輪一次：獲得 1 木頭、1 石頭、1 金錢',
  },
  {
    id: 'ldr_leonardo_da_vinci',
    name: '李奧納多·達文西',
    timing: 'once_per_round',
    requirement: {
      kind: 'combined',
      items: [
        { kind: 'card_count', color: 'character', count: 4 },
        { kind: 'card_count', color: 'territory', count: 2 },
      ],
    },
    effect: { kind: 'once_bonus_production', baseValue: 0 },
    description: '條件：4 張角色卡、2 張領地卡 ｜ 每輪一次：免費執行 1 次點數 0 的生產行動',
  },
  {
    id: 'ldr_sandro_botticelli',
    name: '桑德羅·波提切利',
    timing: 'once_per_round',
    requirement: { kind: 'resources', resources: { wood: 10 } },
    effect: { kind: 'once_gain_resources', resources: { military: 2, vp: 1 } },
    description: '條件：10 木頭 ｜ 每輪一次：獲得 2 點軍事點數與 1 點勝利點數',
  },
  {
    id: 'ldr_ludovico_il_moro',
    name: '路德維科·伊爾·莫羅',
    timing: 'permanent',
    requirement: { kind: 'all_colors_card_count', countPerColor: 2 },
    effect: { kind: 'perm_colored_dice_fixed', value: 5 },
    description: '條件：四種發展卡各至少 2 張 ｜ 永久：所有有色家族成員基礎點數固定為 5',
  },
  {
    id: 'ldr_lucrezia_borgia',
    name: '盧克雷齊亞·波吉亞',
    timing: 'permanent',
    requirement: { kind: 'any_color_card_count', count: 6 },
    effect: { kind: 'perm_colored_dice_bonus', delta: 2 },
    description: '條件：任一單色發展卡達 6 張 ｜ 永久：所有有色家族成員基礎點數 +2',
  },
  {
    id: 'ldr_federico_montefeltro',
    name: '費德里科·達·蒙特費爾特羅',
    timing: 'once_per_round',
    requirement: { kind: 'card_count', color: 'territory', count: 5 },
    effect: { kind: 'once_set_colored_die_to_six' },
    description: '條件：持有 5 張領地卡 ｜ 每輪一次：選定 1 枚有色家族成員，本輪基礎點數視為 6',
  },
  {
    id: 'ldr_lorenzo_de_medici',
    name: '羅倫佐·德·梅迪奇',
    timing: 'permanent',
    requirement: { kind: 'resources', resources: { vp: 35 } },
    effect: { kind: 'perm_copy_played_leader' },
    description: '條件：35 點勝利點數 ｜ 永久：打出時複製場上任一其他已打出領袖之能力',
  },
  {
    id: 'ldr_sisto_iv',
    name: '教宗西斯篤四世',
    timing: 'permanent',
    requirement: {
      kind: 'resources',
      resources: { wood: 6, stone: 6, coin: 6, servant: 6 },
    },
    effect: { kind: 'perm_vatican_support_bonus_vp', vp: 5 },
    description: '條件：6 木頭、6 石頭、6 金錢、6 僕人 ｜ 永久：教廷開示支持教會時額外獲得 5 點勝利點數',
  },
  {
    id: 'ldr_cesare_borgia',
    name: '切薩雷·波吉亞',
    timing: 'permanent',
    requirement: {
      kind: 'combined',
      items: [
        { kind: 'card_count', color: 'building', count: 3 },
        { kind: 'resources', resources: { coin: 12, faith: 2 } },
      ],
    },
    effect: { kind: 'perm_ignore_territory_military' },
    description: '條件：3 張建築卡、12 金錢、2 點信仰點數 ｜ 永久：拿取領地卡時免檢核軍事點數門檻',
  },
  {
    id: 'ldr_santa_rita',
    name: '聖麗塔',
    timing: 'permanent',
    requirement: { kind: 'resources', resources: { faith: 8 } },
    effect: { kind: 'perm_double_card_immediate_resources' },
    description: '條件：8 點信仰點數 ｜ 永久：發展卡立即效果獲得木頭、石頭、金錢或僕人時數量翻倍',
  },
  {
    id: 'ldr_cosimo_de_medici',
    name: '科西莫·德·梅迪奇',
    timing: 'once_per_round',
    requirement: {
      kind: 'combined',
      items: [
        { kind: 'card_count', color: 'character', count: 2 },
        { kind: 'card_count', color: 'building', count: 4 },
      ],
    },
    effect: { kind: 'once_gain_resources', resources: { servant: 3, vp: 1 } },
    description: '條件：2 張角色卡、4 張建築卡 ｜ 每輪一次：獲得 3 名僕人與 1 點勝利點數',
  },
  {
    id: 'ldr_bartolomeo_colleoni',
    name: '巴托洛梅奧·科萊奧尼',
    timing: 'once_per_round',
    requirement: {
      kind: 'combined',
      items: [
        { kind: 'card_count', color: 'venture', count: 2 },
        { kind: 'card_count', color: 'territory', count: 4 },
      ],
    },
    effect: { kind: 'once_gain_resources', resources: { vp: 4 } },
    description: '條件：2 張投資卡、4 張領地卡 ｜ 每輪一次：獲得 4 點勝利點數',
  },
  {
    id: 'ldr_ludovico_iii_gonzaga',
    name: '路德維科三世·貢扎加',
    timing: 'once_per_round',
    requirement: { kind: 'resources', resources: { servant: 15 } },
    effect: { kind: 'once_council_privilege', count: 1, mustBeDifferent: true },
    description: '條件：15 名僕人 ｜ 每輪一次：獲得 1 個議會特權',
  },
  {
    id: 'ldr_pico_della_mirandola',
    name: '皮科·德拉·米蘭多拉',
    timing: 'permanent',
    requirement: {
      kind: 'combined',
      items: [
        { kind: 'card_count', color: 'venture', count: 4 },
        { kind: 'card_count', color: 'building', count: 2 },
      ],
    },
    effect: { kind: 'perm_card_coin_discount', amount: 3 },
    description: '條件：4 張投資卡、2 張建築卡 ｜ 永久：拿取發展卡時金錢費用折抵 3 金錢',
  },
];

export const ALL_LEADERS_COMBINED: LeaderDefinition[] = [
  ...ALL_LEADERS,
  ...HOR_LEADERS,
];

export const ALL_LEADERS_WITH_PAZZI: LeaderDefinition[] = [
  ...ALL_LEADERS,
  ...HOR_LEADERS,
  ...PAZZI_LEADERS,
];

export const LEADER_BY_ID: Record<string, LeaderDefinition> = Object.fromEntries(
  ALL_LEADERS_WITH_PAZZI.map((l) => [l.id, l])
);

export function getLeaderPool(
  mode: LeaderDeckMode = 'base',
  includePazzi = false
): LeaderDefinition[] {
  const base =
    mode === 'hor'
      ? HOR_LEADERS
      : mode === 'mixed'
        ? ALL_LEADERS_COMBINED
        : ALL_LEADERS;
  return includePazzi ? [...base, ...PAZZI_LEADERS] : base;
}

export function getLeaderById(leaderId: string): LeaderDefinition | undefined {
  return LEADER_BY_ID[leaderId];
}

/**
 * 取得某張已打出領袖實例的實際生效定義（支援羅倫佐·德·梅迪奇複製他家領袖）
 */
export function getEffectiveLeaderDefinition(
  inst: LeaderInstance
): LeaderDefinition | undefined {
  const base = getLeaderById(inst.leaderId);
  if (!base) return undefined;
  if (base.effect.kind === 'perm_copy_played_leader' && inst.copiedLeaderId) {
    return getLeaderById(inst.copiedLeaderId) ?? base;
  }
  return base;
}

export function getEffectiveLeaderEffect(
  inst: LeaderInstance
): LeaderEffect | undefined {
  return getEffectiveLeaderDefinition(inst)?.effect;
}

const ALL_CARD_COLORS: CardColor[] = [
  'territory',
  'character',
  'building',
  'venture',
];

export function checkLeaderRequirement(
  player: PlayerState,
  req: LeaderRequirement,
  ignoreOneCount = 0
): boolean {
  switch (req.kind) {
    case 'resources': {
      const entries = Object.entries(req.resources).filter(
        ([, need]) => typeof need === 'number' && need > 0
      );
      if (ignoreOneCount <= 0) {
        return entries.every(
          ([k, need]) => player.resources[k as ResourceType] >= (need as number)
        );
      }
      let failed = 0;
      for (const [k, need] of entries) {
        if (player.resources[k as ResourceType] < (need as number)) {
          failed += 1;
        }
      }
      return failed <= ignoreOneCount;
    }
    case 'card_count':
      return ignoreOneCount > 0 || player.cards[req.color].length >= req.count;
    case 'any_color_card_count':
      return (
        ignoreOneCount > 0 ||
        ALL_CARD_COLORS.some((c) => player.cards[c].length >= req.count)
      );
    case 'all_colors_card_count': {
      const failed = ALL_CARD_COLORS.filter(
        (c) => player.cards[c].length < req.countPerColor
      ).length;
      return failed <= ignoreOneCount;
    }
    case 'max_resource': {
      const current =
        req.resource === 'special_token'
          ? (player.specialTokens?.length ?? 0)
          : player.resources[req.resource];
      return ignoreOneCount > 0 || current <= req.max;
    }
    case 'max_combined_resources': {
      const sum = req.resources.reduce((acc, r) => acc + player.resources[r], 0);
      return ignoreOneCount > 0 || sum <= req.max;
    }
    case 'total_cards': {
      let failed = 0;
      const total = ALL_CARD_COLORS.reduce(
        (acc, c) => acc + player.cards[c].length,
        0
      );
      if (total < req.count) failed += 1;
      if (req.maxOfColor && player.cards[req.maxOfColor.color].length > req.maxOfColor.max) {
        failed += 1;
      }
      if (req.maxDistinctColors !== undefined) {
        const distinct = ALL_CARD_COLORS.filter((c) => player.cards[c].length > 0).length;
        if (distinct > req.maxDistinctColors) failed += 1;
      }
      return failed <= ignoreOneCount;
    }
    case 'max_card_count':
      return ignoreOneCount > 0 || player.cards[req.color].length <= req.max;
    case 'special_token_count':
      return ignoreOneCount > 0 || (player.specialTokens?.length ?? 0) >= req.count;
    case 'played_leader_count': {
      const playedCount = player.leaders.filter((l) => l.status === 'played').length;
      return ignoreOneCount > 0 || playedCount >= req.count;
    }
    case 'combined': {
      if (ignoreOneCount <= 0) {
        return req.items.every((item) => checkLeaderRequirement(player, item, 0));
      }
      let failed = 0;
      for (const item of req.items) {
        if (item.kind === 'resources') {
          for (const [k, need] of Object.entries(item.resources)) {
            if (!need || need <= 0) continue;
            if (player.resources[k as ResourceType] < need) failed += 1;
          }
        } else if (!checkLeaderRequirement(player, item, 0)) {
          failed += 1;
        }
      }
      return failed <= ignoreOneCount;
    }
  }
}
