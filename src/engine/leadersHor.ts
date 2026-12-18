import type { LeaderDefinition } from './types';

// 《文藝復興家族》20 張新歷史領袖卡（對應規則書第 19 頁）
export const HOR_LEADERS: LeaderDefinition[] = [
  {
    id: 'ldr_hor_alfonso_v',
    name: '阿方索五世·德·亞拉岡',
    timing: 'permanent',
    isHor: true,
    requirement: {
      kind: 'combined',
      items: [
        { kind: 'resources', resources: { military: 6 } },
        { kind: 'max_resource', resource: 'faith', max: 0 },
      ],
    },
    effect: { kind: 'perm_on_take_card_gain', color: 'territory', resources: { faith: 1 } },
    description: '每當你拿取領地卡時，獲得 1 信仰點數',
  },
  {
    id: 'ldr_hor_alfonso_i',
    name: '阿方索一世·德·埃斯特',
    timing: 'permanent',
    isHor: true,
    requirement: {
      kind: 'combined',
      items: [
        { kind: 'resources', resources: { coin: 10 } },
        { kind: 'max_resource', resource: 'servant', max: 1 },
      ],
    },
    effect: { kind: 'perm_on_take_card_gain', color: 'character', resources: { servant: 2 } },
    description: '每當你拿取角色卡時，獲得 2 僕人',
  },
  {
    id: 'ldr_hor_ercole_i',
    name: '埃爾科萊一世·德·埃斯特',
    timing: 'permanent',
    isHor: true,
    requirement: {
      kind: 'combined',
      items: [
        { kind: 'resources', resources: { faith: 4 } },
        { kind: 'max_resource', resource: 'coin', max: 1 },
        { kind: 'max_resource', resource: 'military', max: 1 },
      ],
    },
    effect: { kind: 'perm_on_take_card_gain', color: 'building', resources: { military: 2 } },
    description: '每當你拿取建築卡時，獲得 2 軍事點數',
  },
  {
    id: 'ldr_hor_ferdinando',
    name: '斐迪南·德·亞拉岡',
    timing: 'permanent',
    isHor: true,
    requirement: {
      kind: 'combined',
      items: [
        { kind: 'resources', resources: { coin: 8, servant: 8 } },
        { kind: 'max_combined_resources', resources: ['wood', 'stone'], max: 1 },
      ],
    },
    effect: { kind: 'perm_on_take_card_gain', color: 'venture', resources: { wood: 1, stone: 1 } },
    description: '每當你拿取投資卡時，獲得 1 木頭與 1 石頭',
  },
  {
    id: 'ldr_hor_martin_lutero',
    name: '馬丁·路德',
    timing: 'permanent',
    isHor: true,
    requirement: {
      kind: 'combined',
      items: [
        { kind: 'all_colors_card_count', countPerColor: 1 },
        { kind: 'resources', resources: { military: 7 } },
      ],
    },
    effect: { kind: 'perm_immune_excommunication' },
    description: '你不會被教會絕罰',
  },
  {
    id: 'ldr_hor_torquemada',
    name: '托馬斯·德·托爾克馬達',
    timing: 'once_per_round',
    isHor: true,
    requirement: {
      kind: 'combined',
      items: [
        { kind: 'card_count', color: 'building', count: 3 },
        { kind: 'resources', resources: { wood: 5 } },
      ],
    },
    effect: { kind: 'once_discard_character_gain_faith', faith: 3 },
    description: '棄掉 1 張你的角色卡，獲得 3 信仰點數',
  },
  {
    id: 'ldr_hor_pietro_bembo',
    name: '彼得羅·本博',
    timing: 'action_space',
    isHor: true,
    requirement: {
      kind: 'combined',
      items: [
        { kind: 'card_count', color: 'character', count: 3 },
        { kind: 'resources', resources: { faith: 3 } },
      ],
    },
    effect: { kind: 'action_space_gain', minValue: 3, resources: { coin: 3, servant: 3 } },
    description: '專屬行動格（最低點數 3）：派家族成員至此，獲得 3 金錢與 3 僕人',
  },
  {
    id: 'ldr_hor_paracelso',
    name: '帕拉塞爾蘇斯',
    timing: 'permanent',
    isHor: true,
    requirement: {
      kind: 'combined',
      items: [
        { kind: 'card_count', color: 'territory', count: 3 },
        { kind: 'resources', resources: { stone: 3 } },
      ],
    },
    effect: { kind: 'perm_servants_as_resources' },
    description: '你可用僕人代替木頭、石頭或金錢支付費用',
  },
  {
    id: 'ldr_hor_alberti',
    name: '萊昂·巴蒂斯塔·阿爾伯蒂',
    timing: 'once_per_round',
    isHor: true,
    requirement: {
      kind: 'combined',
      items: [
        { kind: 'card_count', color: 'venture', count: 3 },
        { kind: 'resources', resources: { servant: 10 } },
      ],
    },
    effect: { kind: 'once_bonus_production', baseValue: 3, maxCards: 1 },
    description: '執行 1 次點數 3 的生產行動，本次行動僅能啟動 1 張建築卡',
  },
  {
    id: 'ldr_hor_lucia_da_narni',
    name: '納爾尼的露西亞',
    timing: 'once_per_round',
    isHor: true,
    requirement: {
      kind: 'combined',
      items: [
        { kind: 'total_cards', count: 6, maxOfColor: { color: 'territory', max: 1 } },
        { kind: 'max_resource', resource: 'special_token', max: 2 },
      ],
    },
    effect: { kind: 'once_gain_resources', resources: { faith: 1, vp: 2 } },
    description: '獲得 1 信仰點數與 2 勝利點數',
  },
  {
    id: 'ldr_hor_palla_strozzi',
    name: '帕拉·斯特羅齊',
    timing: 'once_per_round',
    isHor: true,
    requirement: {
      kind: 'combined',
      items: [
        { kind: 'card_count', color: 'territory', count: 4 },
        { kind: 'resources', resources: { faith: 5 } },
      ],
    },
    effect: { kind: 'once_bonus_harvest', baseValue: 3, maxCards: 1 },
    description: '執行 1 次點數 3 的收成行動，本次行動僅能啟動 1 張領地卡',
  },
  {
    id: 'ldr_hor_ladislao_vii',
    name: '瓦迪斯瓦夫七世·雅蓋沃',
    timing: 'immediate',
    isHor: true,
    requirement: {
      kind: 'combined',
      items: [
        { kind: 'resources', resources: { vp: 10 } },
        { kind: 'max_card_count', color: 'building', max: 1 },
      ],
    },
    effect: { kind: 'immediate_free_play_leader' },
    description: '立即無視所有條件打出 1 張領袖卡',
  },
  {
    id: 'ldr_hor_massimiliano_i',
    name: '馬克西米連一世·哈布斯堡',
    timing: 'action_space',
    isHor: true,
    requirement: {
      kind: 'combined',
      items: [
        { kind: 'card_count', color: 'territory', count: 4 },
        { kind: 'card_count', color: 'building', count: 4 },
      ],
    },
    effect: { kind: 'action_space_gain', minValue: 6, specialTokens: 3, resources: { vp: 5 } },
    description: '專屬行動格（最低點數 6）：派家族成員至此，獲得 3 特殊代幣與 5 勝利點數',
  },
  {
    id: 'ldr_hor_guglielmo_pazzi',
    name: '古列爾莫·德·帕齊',
    timing: 'action_space',
    isHor: true,
    requirement: {
      kind: 'combined',
      items: [
        { kind: 'card_count', color: 'character', count: 4 },
        { kind: 'resources', resources: { coin: 8 } },
      ],
    },
    effect: { kind: 'action_space_gain', minValue: 4, resources: { faith: 3, military: 2 } },
    description: '專屬行動格（最低點數 4）：派家族成員至此，獲得 3 信仰點數與 2 軍事點數',
  },
  {
    id: 'ldr_hor_piero_francesca',
    name: '皮耶羅·德拉·弗朗切斯卡',
    timing: 'action_space',
    isHor: true,
    requirement: {
      kind: 'combined',
      items: [
        { kind: 'special_token_count', count: 4 },
        { kind: 'resources', resources: { vp: 10 } },
      ],
    },
    effect: { kind: 'action_space_gain', minValue: 3, specialTokens: 3 },
    description: '專屬行動格（最低點數 3）：派家族成員至此，獲得 3 特殊代幣',
  },
  {
    id: 'ldr_hor_erasmo',
    name: '鹿特丹的伊拉斯謨',
    timing: 'action_space',
    isHor: true,
    requirement: {
      kind: 'combined',
      items: [
        { kind: 'card_count', color: 'venture', count: 4 },
        { kind: 'card_count', color: 'character', count: 3 },
      ],
    },
    effect: { kind: 'action_space_gain', minValue: 5, resources: { wood: 3, stone: 3, vp: 3 } },
    description: '專屬行動格（最低點數 5）：派家族成員至此，獲得 3 木頭、3 石頭與 3 勝利點數',
  },
  {
    id: 'ldr_hor_marsilio_ficino',
    name: '馬爾西利奧·費奇諾',
    timing: 'once_per_round',
    isHor: true,
    requirement: {
      kind: 'combined',
      items: [
        { kind: 'resources', resources: { faith: 4, stone: 5 } },
        { kind: 'max_card_count', color: 'venture', max: 1 },
      ],
    },
    effect: { kind: 'once_draw_two_tokens_keep_one' },
    description: '抽 2 個特殊代幣，選 1 個保留並棄置另 1 個',
  },
  {
    id: 'ldr_hor_beatrice_deste',
    name: '貝阿特麗切·德·埃斯特',
    timing: 'once_per_round',
    isHor: true,
    requirement: {
      kind: 'combined',
      items: [
        { kind: 'total_cards', count: 5, maxOfColor: { color: 'character', max: 1 } },
        { kind: 'max_resource', resource: 'coin', max: 1 },
      ],
    },
    effect: { kind: 'once_discard_token_choice_coins_or_vp', coins: 5, vp: 5 },
    description: '棄置 1 個特殊代幣，獲得 5 金錢或 5 勝利點數',
  },
  {
    id: 'ldr_hor_giulio_ii',
    name: '教宗儒略二世',
    timing: 'once_per_round',
    isHor: true,
    requirement: {
      kind: 'total_cards',
      count: 9,
      maxDistinctColors: 3,
    },
    effect: {
      kind: 'once_pay_resources_gain_resources',
      cost: { wood: 1, stone: 1, coin: 1 },
      gain: { faith: 3 },
    },
    description: '棄掉 1 木頭、1 石頭、1 金錢，獲得 3 信仰點數',
  },
  {
    id: 'ldr_hor_bramante',
    name: '布拉曼特',
    timing: 'action_space',
    isHor: true,
    requirement: {
      kind: 'combined',
      items: [
        { kind: 'card_count', color: 'venture', count: 4 },
        { kind: 'resources', resources: { servant: 4, wood: 4, coin: 4 } },
      ],
    },
    effect: { kind: 'action_space_harvest_or_production', minValue: 1 },
    description: '專屬行動格（最低點數 1）：派家族成員至此，依該成員點數執行 1 次生產或收成行動',
  },
];
