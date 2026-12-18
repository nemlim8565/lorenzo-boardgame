import type {
  FamilyTileId,
  SpecialFaithTileState,
  ViscontiTokenState,
} from './types';

export interface FamilyTileDefinition {
  id: FamilyTileId;
  name: string;
  originalName: string;
  accentColor: string;
  secondaryColor: string;
  summary: string;
  description: string;
  isPazzi?: boolean;
}

// 《文藝復興家族》10 片家族板塊（對應規則書第 20 頁）
export const FAMILY_TILES: FamilyTileDefinition[] = [
  {
    id: 'da_montefeltro',
    name: '蒙特費爾特羅',
    originalName: 'Da Montefeltro',
    accentColor: '#1D4ED8',
    secondaryColor: '#EAB308',
    summary: '建築木石存入板塊，議會特權可改領全堆',
    description:
      '每當你花費木頭或石頭興建建築卡時，將花費的木石置於此家族板塊上，每當你獲得議會特權時，可改為領取此板塊上的全部資源以取代該議會特權',
  },
  {
    id: 'aragonesi',
    name: '亞拉岡',
    originalName: 'Aragonesi',
    accentColor: '#B91C1C',
    secondaryColor: '#FACC15',
    summary: '拿領地卡立刻觸發（啟動點數 -1）收成',
    description:
      '每當你拿取 1 張領地卡時，立刻執行 1 次收成行動，其行動點數等於該領地卡啟動點數減 1，不可花僕人或套用角色卡加值',
  },
  {
    id: 'malatesta',
    name: '馬拉泰斯塔',
    originalName: 'Malatesta',
    accentColor: '#1F2937',
    secondaryColor: '#D4AF37',
    summary: '拿投資卡只檢核軍事門檻、不消耗軍事點數',
    description:
      '每當你拿取消耗軍事點數的投資卡時，只需滿足軍事點數需求，無須消耗該軍事點數',
  },
  {
    id: 'este',
    name: '埃斯特',
    originalName: 'Este',
    accentColor: '#1E40AF',
    secondaryColor: '#F59E0B',
    summary: '回合中隨時可用 1 軍事點數換 2 金錢',
    description:
      '你的回合中隨時可花費 1 軍事點數換取 2 金錢，次數不限',
  },
  {
    id: 'medici',
    name: '梅迪奇',
    originalName: 'Medici',
    accentColor: '#CA8A04',
    secondaryColor: '#DC2626',
    summary: '拿角色卡 +1 特殊代幣，角色上限 8 張（28/36 分）',
    description:
      '每當你拿取角色卡時，額外獲得 1 個特殊代幣，此外你的角色卡上限提升至 8 張，遊戲結束持有 7／8 張角色卡時分別獲得 28／36 勝利點數',
  },
  {
    id: 'sforza',
    name: '斯福爾扎',
    originalName: 'Sforza',
    accentColor: '#2563EB',
    secondaryColor: '#FDE047',
    summary: '開局公開 2 張領袖，標得後立刻免費打出 1 張',
    description:
      '家族拍賣開始前先抽 2 張領袖卡正面朝上置於此板塊旁，標得此板塊的玩家獲得這 2 張領袖卡，立刻無視條件打出其中 1 張，另 1 張加入手牌',
  },
  {
    id: 'gonzaga',
    name: '貢扎加',
    originalName: 'Gonzaga',
    accentColor: '#991B1B',
    secondaryColor: '#F3F4F6',
    summary: '輪末可花 7 僕免費拿 1 張基礎高塔剩餘卡',
    description:
      '每輪行動階段結束時，你可花費 7 僕人免費拿取圖板上任 1 張剩餘發展卡，不含第 5 特殊高塔，免付卡牌費用，若是領地卡也無須滿足軍事門檻',
  },
  {
    id: 'orsini',
    name: '奧爾西尼',
    originalName: 'Orsini',
    accentColor: '#DC2626',
    secondaryColor: '#F5F5F4',
    summary: '湊四色套卡領大獎：1組抽2領袖／2組免費打領袖／3組+10分／4組+15分',
    description:
      '每當你湊齊一組 4 種不同類型發展卡各 1 張時依組數領取獎勵：第 1 組抽 2 張領袖卡，第 2 組無視條件打出 1 張領袖卡，第 3 組得 10 勝利點數，第 4 組得 15 勝利點數',
  },
  {
    id: 'colonna',
    name: '科隆納',
    originalName: 'Colonna',
    accentColor: '#991B1B',
    secondaryColor: '#D6D3D1',
    summary: '開局獲得固定點數 3 的獨立棕色家族成員',
    description:
      '開局獲得點數固定為 3 的棕色家族成員，可視為你的家族成員使用，在所有放置規則中既不屬於你的顏色也不屬於無色中立成員',
  },
  {
    id: 'della_rovere',
    name: '德拉羅維雷',
    originalName: 'Della Rovere',
    accentColor: '#1E3A8A',
    secondaryColor: '#FACC15',
    summary: '信仰軌 5/10/15 格設獎勵板塊，受絕罰扣 5 分',
    description:
      '開局將 3 片特殊信仰板塊置於信仰軌 5／10／15 格，當你的信仰標記抵達該格時取走並獲得獎勵，但每當你被教會絕罰時額外扣除 5 勝利點數',
  },
];

// 《帕齊陰謀》2 片新家族板塊（對齊規則書第 24 頁與 pazzi_conspiracy_values.md §二）
export const PAZZI_FAMILY_TILES: FamilyTileDefinition[] = [
  {
    id: 'della_scala',
    name: '德拉·斯卡拉',
    originalName: 'Della Scala',
    accentColor: '#B91C1C',
    secondaryColor: '#FBBF24',
    summary: '議會特權禁選信仰但額外 +1 信；隨時 1 信換 1 金 1 僕 1 軍',
    description:
      '每當你獲得議會特權時，可任選信仰點數以外的獎勵並額外獲得 1 點信仰點數，此外你的回合中隨時可將 1 點信仰點數兌換為 1 金錢、1 僕人與 1 點軍事點數，次數不限',
    isPazzi: true,
  },
  {
    id: 'visconti',
    name: '維斯孔蒂',
    originalName: 'Visconti',
    accentColor: '#0284C7',
    secondaryColor: '#E2E8F0',
    summary: '開局公開 2 張領袖＋5 枚代幣，每次打領袖累進觸發所有已啟動代幣',
    description:
      '家族拍賣前先抽 2 張領袖卡正面朝上放於此板塊旁，標得此板塊的玩家獲得這 2 張領袖卡與 5 枚維斯孔蒂代幣，每當你打出 1 張領袖卡時自選啟動 1 枚代幣並領取所有已啟動代幣的獎勵（第 6 張起全數觸發）',
    isPazzi: true,
  },
];

export const ALL_FAMILY_TILES: FamilyTileDefinition[] = [
  ...FAMILY_TILES,
  ...PAZZI_FAMILY_TILES,
];

export function getFamilyTilePool(includePazzi = false): FamilyTileDefinition[] {
  return includePazzi ? ALL_FAMILY_TILES : FAMILY_TILES;
}

export const FAMILY_TILE_BY_ID: Record<FamilyTileId, FamilyTileDefinition> =
  Object.fromEntries(ALL_FAMILY_TILES.map((t) => [t.id, t])) as Record<
    FamilyTileId,
    FamilyTileDefinition
  >;

export function getFamilyTileById(
  id?: FamilyTileId
): FamilyTileDefinition | undefined {
  return id ? FAMILY_TILE_BY_ID[id] : undefined;
}

// 德拉羅維雷 3 片官方特殊信仰板塊（對齊 houses_of_renaissance_values.md §四）
export function createDellaRovereFaithTiles(): SpecialFaithTileState[] {
  return [
    {
      step: 5,
      claimedByPlayerId: null,
      reward: {
        resources: { wood: 1, stone: 1, coin: 1, servant: 1, military: 1 },
        drawLeaders: 2,
      },
    },
    {
      step: 10,
      claimedByPlayerId: null,
      reward: {
        resources: { wood: 1, stone: 1, coin: 2, servant: 1, military: 1 },
        freePlayLeader: true,
      },
    },
    {
      step: 15,
      claimedByPlayerId: null,
      reward: { resources: { vp: 10 } },
    },
  ];
}

// 維斯孔蒂 5 枚官方代幣（對齊規則書第 21 頁與 pazzi_conspiracy_values.md §二）
export function createViscontiTokens(): ViscontiTokenState[] {
  return [
    { id: 'visconti_coins', activated: false, reward: { coin: 2 } },
    { id: 'visconti_wood_vp', activated: false, reward: { wood: 1, vp: 1 } },
    { id: 'visconti_stone_vp', activated: false, reward: { stone: 1, vp: 1 } },
    { id: 'visconti_faith', activated: false, reward: { faith: 1 } },
    {
      id: 'visconti_mil_serv',
      activated: false,
      reward: { military: 1, servant: 1 },
    },
  ];
}
