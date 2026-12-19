import type {
  BotArchetype,
  BotDifficulty,
  Period,
  ResourceType,
} from '../engine/types';
import type { ArchetypeWeights, DifficultyParams } from './types';

export const BOT_NAMES: readonly string[] = [
  '自動機·美第奇',
  '自動機·斯特羅齊',
  '自動機·帕奇',
  '自動機·魯切萊',
  '自動機·阿爾比齊',
  '自動機·索德里尼',
];

export const BOT_DIFFICULTY_LABELS: Record<BotDifficulty, string> = {
  easy: '見習',
  standard: '執政',
  hard: '大師',
  grandmaster: '宗師',
};

export const BOT_ARCHETYPE_LABELS: Record<BotArchetype, string> = {
  balanced: '均衡執政',
  territory: '領地收成',
  building: '工坊生產',
  character_venture: '名士投資',
  faith: '虔誠修道',
};

export const ALL_BOT_ARCHETYPES: readonly BotArchetype[] = [
  'balanced',
  'territory',
  'building',
  'character_venture',
  'faith',
];

export const ARCHETYPE_WEIGHTS: Record<BotArchetype, ArchetypeWeights> = {
  balanced: {
    territory: 1.0,
    building: 1.0,
    character: 1.0,
    venture: 1.0,
    harvest: 1.0,
    production: 1.0,
    military: 1.0,
    faith: 1.0,
    excommAvoid: 1.0,
    woodStone: 1.0,
    coin: 1.0,
    councilTempo: 1.0,
  },
  territory: {
    territory: 1.25,
    building: 0.92,
    character: 0.98,
    venture: 0.95,
    harvest: 1.2,
    production: 0.92,
    military: 1.2,
    faith: 1.0,
    excommAvoid: 1.0,
    woodStone: 1.0,
    coin: 0.98,
    councilTempo: 1.0,
  },
  building: {
    territory: 0.92,
    building: 1.25,
    character: 0.98,
    venture: 0.98,
    harvest: 0.92,
    production: 1.25,
    military: 0.95,
    faith: 1.0,
    excommAvoid: 1.0,
    woodStone: 1.15,
    coin: 1.05,
    councilTempo: 1.0,
  },
  character_venture: {
    territory: 0.92,
    building: 0.92,
    character: 1.2,
    venture: 1.25,
    harvest: 0.95,
    production: 0.95,
    military: 1.0,
    faith: 1.0,
    excommAvoid: 1.0,
    woodStone: 0.95,
    coin: 1.15,
    councilTempo: 1.15,
  },
  faith: {
    territory: 1.0,
    building: 1.0,
    character: 1.0,
    venture: 1.0,
    harvest: 1.02,
    production: 1.02,
    military: 0.95,
    faith: 1.35,
    excommAvoid: 1.3,
    woodStone: 1.0,
    coin: 1.0,
    councilTempo: 1.0,
  },
};

export const DIFFICULTY_PARAMS: Record<BotDifficulty, DifficultyParams> = {
  easy: {
    temperature: 4.5,
    maxServants: 2,
    useDryRun: false,
    useKnapsack: false,
    useLookahead: false,
    useDenial: false,
    useSmartDiscard: false,
  },
  standard: {
    temperature: 2.6,
    maxServants: 3,
    useDryRun: false,
    useKnapsack: false,
    useLookahead: false,
    useDenial: false,
    useSmartDiscard: false,
  },
  hard: {
    temperature: 0.2,
    maxServants: Number.POSITIVE_INFINITY,
    useDryRun: true,
    useKnapsack: true,
    useLookahead: true,
    useDenial: true,
    useSmartDiscard: true,
  },
  grandmaster: {
    temperature: 0.0,
    maxServants: Number.POSITIVE_INFINITY,
    useDryRun: true,
    useKnapsack: true,
    useLookahead: true,
    useDenial: true,
    useSmartDiscard: true,
  },
};

// 時期動態基礎資源價值（eVP），信仰由教廷絕罰模型動態計算
export const PERIOD_RESOURCE_BASE_VALUES: Record<
  Period,
  Record<ResourceType, number>
> = {
  1: {
    vp: 1.0,
    wood: 0.95,
    stone: 0.95,
    coin: 0.85,
    servant: 1.05,
    military: 0.8,
    faith: 1.2,
  },
  2: {
    vp: 1.0,
    wood: 0.75,
    stone: 0.75,
    coin: 0.65,
    servant: 0.9,
    military: 0.75,
    faith: 1.2,
  },
  3: {
    vp: 1.0,
    wood: 0.25,
    stone: 0.25,
    coin: 0.25,
    servant: 0.55,
    military: 0.55,
    faith: 1.2,
  },
};

export const COUNCIL_PRIVILEGE_ORDER = [
  'wood_stone',
  'servants',
  'coins',
  'military',
  'faith',
] as const;
