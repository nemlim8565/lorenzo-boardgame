import { ALL_CARDS, CARD_BY_ID, getCardById, getCardsByColor, getCardsByColorAndPeriod } from './cards';
import {
  EXCOMMUNICATION_BY_ID,
  EXCOMMUNICATION_TILES,
  getExcommunicationById,
  getExcommunicationsByPeriod,
} from './excommunications';
import type {
  CardColor,
  CouncilPrivilegeOptionId,
  PersonalBonusTile,
  ResourceBundle,
  ResourceType,
} from './types';

export const RESOURCE_LABELS: Record<ResourceType, string> = {
  wood: '木頭',
  stone: '石頭',
  servant: '僕人',
  coin: '金錢',
  vp: '勝利點數',
  military: '軍事點數',
  faith: '信仰點數',
};

export const CARD_COLOR_LABELS: Record<CardColor, string> = {
  territory: '領地（綠）',
  character: '角色（藍）',
  building: '建築（黃）',
  venture: '投資（紫）',
};

export const COUNCIL_PRIVILEGE_OPTIONS: Record<
  CouncilPrivilegeOptionId,
  { id: CouncilPrivilegeOptionId; label: string; reward: ResourceBundle }
> = {
  wood_stone: {
    id: 'wood_stone',
    label: '1 木頭 ＋ 1 石頭',
    reward: { wood: 1, stone: 1 },
  },
  servants: {
    id: 'servants',
    label: '2 僕人',
    reward: { servant: 2 },
  },
  coins: {
    id: 'coins',
    label: '2 金錢',
    reward: { coin: 2 },
  },
  military: {
    id: 'military',
    label: '2 軍事點數',
    reward: { military: 2 },
  },
  faith: {
    id: 'faith',
    label: '1 信仰點數',
    reward: { faith: 1 },
  },
  special_token: {
    id: 'special_token',
    label: '1 個特殊代幣',
    reward: {},
  },
};

export const DEFAULT_PERSONAL_BONUS_TILE: PersonalBonusTile = {
  id: 'basic_tile',
  name: '基礎個人獎勵板塊',
  harvestGain: { wood: 1, stone: 1, servant: 1 },
  productionGain: { coin: 2, military: 1 },
};

// 向後相容匯出：已升級為完整 96 張基礎版發展卡與 21 片教會懲罰板塊
export {
  ALL_CARDS,
  ALL_CARDS as MOCK_CARDS,
  CARD_BY_ID,
  getCardById,
  getCardsByColor,
  getCardsByColorAndPeriod,
  EXCOMMUNICATION_TILES,
  EXCOMMUNICATION_BY_ID,
  getExcommunicationById,
  getExcommunicationsByPeriod,
};
