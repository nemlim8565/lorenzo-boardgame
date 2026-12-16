export type ResourceType =
  | 'wood'
  | 'stone'
  | 'servant'
  | 'coin'
  | 'vp'
  | 'military'
  | 'faith';

export type CardColor = 'territory' | 'character' | 'building' | 'venture'; // 綠、藍、黃、紫
export type ColoredDie = 'black' | 'white' | 'orange';
export type DieColor = ColoredDie | 'neutral';
export type PlayerColor = 'red' | 'blue' | 'green' | 'yellow';
export type Period = 1 | 2 | 3;
export type RoundNumber = 1 | 2 | 3 | 4 | 5 | 6;
export type FloorNumber = 1 | 2 | 3 | 4;

export type BotDifficulty = 'easy' | 'standard' | 'hard';

export type BotArchetype =
  | 'balanced'
  | 'territory'
  | 'building'
  | 'character_venture'
  | 'faith';

export interface BotConfig {
  difficulty: BotDifficulty;
  archetype: BotArchetype;
  thinkDelayMs?: number; // 預設 800ms，快速模式 250ms
}

export type GamePhase =
  | 'LOBBY'
  | 'SETUP_DRAFT'     // 進階模式：個人獎勵板塊挑選 ＋ 領袖卡輪抽
  | 'ROUND_START'     // 翻開新卡、擲三顆骰子、回收工人
  | 'ACTION'          // 玩家輪流放置工人與執行領袖行動
  | 'VATICAN_REPORT'  // 第 2、4、6 輪結束：檢查信仰門檻
  | 'ROUND_END'       // 清塔、依議會宮殿重排下輪順位
  | 'GAME_OVER';      // 終局計分與結算

export type ResourceBundle = Partial<Record<ResourceType, number>>;

export interface RoomSettings {
  useAdvancedRules: boolean;          // 開啟進階獎勵板塊與領袖卡輪抽
  timerMode: 'NONE' | 'TURN_BANK';    // 無計時（純累計提示）或 回合制＋時間銀行
  baseTurnSeconds: number;            // 預設 90 秒
  initialTimeBankSeconds: number;     // 預設 600 秒（10 分鐘）
  periodTimeBankBonusSeconds: number; // 每進入新時期補充 180 秒
  extendSeconds: number;              // 延長按鈕單次增加 60 秒
  maxExtendsPerTurn: number | null;   // 預設 2 次，null 代表無上限
  showLiveEstimatedScore: boolean;    // 建房可選：是否顯示即時預估終局分數
  passcode?: string;                  // 私密房間密碼
}

export interface PlacedWorker {
  playerId: string;
  workerColor: DieColor;
  actionValue: number;
}

export interface TowerFloor {
  floor: FloorNumber;
  requiredValue: 1 | 3 | 5 | 7;
  cardId: string | null;
  worker: PlacedWorker | null;
  extraWorkers?: PlacedWorker[]; // 領袖「阿里奧斯托」進入已佔格時保留同格所有棋子
  floorBonus?: ResourceBundle;
}

export interface BoardSpaces {
  harvestSingle: PlacedWorker | null;
  harvestSingleExtra?: PlacedWorker[];
  harvestMulti: PlacedWorker[];          // 2人局停用，套用 -3 點數懲罰
  productionSingle: PlacedWorker | null;
  productionSingleExtra?: PlacedWorker[];
  productionMulti: PlacedWorker[];       // 2人局停用，套用 -3 點數懲罰
  councilPalace: PlacedWorker[];         // 依放置先後排序，決定下輪順位
  market: (PlacedWorker | null)[];       // 長度 4；2～3 人局僅開放索引 0, 1
  marketExtra?: PlacedWorker[][];
}

export interface LeaderInstance {
  leaderId: string;
  status: 'in_hand' | 'played' | 'discarded';
  usedThisRound: boolean;
  copiedLeaderId?: string;
  boostedDieColor?: ColoredDie; // 費德里科·達·蒙特費爾特羅本輪將指定有色成員點數設為 6
}

export type LeaderRequirement =
  | { kind: 'resources'; resources: ResourceBundle }
  | { kind: 'card_count'; color: CardColor; count: number }
  | { kind: 'any_color_card_count'; count: number }
  | { kind: 'all_colors_card_count'; countPerColor: number }
  | { kind: 'combined'; items: LeaderRequirement[] };

export type LeaderEffect =
  // 每輪限用一次
  | { kind: 'once_gain_resources'; resources: ResourceBundle }
  | { kind: 'once_council_privilege'; count: number; mustBeDifferent: boolean }
  | { kind: 'once_bonus_harvest'; baseValue: number }
  | { kind: 'once_bonus_production'; baseValue: number }
  | { kind: 'once_set_colored_die_to_six' }
  // 永久生效
  | { kind: 'perm_no_tower_tax' }
  | { kind: 'perm_ignore_territory_military' }
  | { kind: 'perm_neutral_worker_bonus'; delta: number }
  | { kind: 'perm_colored_dice_fixed'; value: number }
  | { kind: 'perm_colored_dice_bonus'; delta: number }
  | { kind: 'perm_allow_occupied_space' }
  | { kind: 'perm_card_coin_discount'; amount: number }
  | { kind: 'perm_vatican_support_bonus_vp'; vp: number }
  | { kind: 'perm_double_card_immediate_resources' }
  | { kind: 'perm_copy_played_leader' };

export interface LeaderDefinition {
  id: string;
  name: string;
  timing: 'once_per_round' | 'permanent';
  requirement: LeaderRequirement;
  effect: LeaderEffect;
  description: string;
}

export interface SetupDraftState {
  stage: 'BONUS_TILE' | 'LEADERS';
  bonusTileOrder: string[];                // 反向初始順位挑選個人獎勵板塊
  bonusTileTurnIndex: number;
  availableBonusTileIds: string[];
  leaderDraftRound: 1 | 2 | 3;             // 4張選1傳3 → 3張選1傳2 → 2張選1傳1（最後1張自動收下）
  leaderPacks: Record<string, string[]>;   // 各自當前輪抽卡包（playerView 會遮罩他家內容）
  leaderPendingPicks: Record<string, string | null>; // 各自本輪待鎖定選擇（playerView 遮罩他家選卡）
}

export interface PlayerState {
  id: string;
  name: string;
  color: PlayerColor;
  resources: Record<ResourceType, number>;
  availableWorkers: DieColor[];
  cards: Record<CardColor, string[]>; // 存放 cardId，每色上限 6 張
  excommunicatedPeriods: Period[];
  personalBonusTileId: string;
  leaders: LeaderInstance[];          // 進階模式：手牌對他家隱藏
  timeBankRemaining: number;
  skippedFirstTurnThisRound?: boolean; // 第 2 時期懲罰 ex_2_7 追蹤
  period3FaithVp?: number;             // 第 3 時期教廷開示支持教會獲得的信仰勝利點數
  isBot?: boolean;
  botTakenOver?: boolean;              // 真人玩家對局中離線／退出後由 AI 接管（原玩家重連可取回）
  botConfig?: BotConfig;
}

export interface ActionLogEntry {
  id: string;
  round: RoundNumber;
  playerId?: string;
  message: string;
}

export type CouncilPrivilegeOptionId =
  | 'wood_stone'
  | 'servants'
  | 'coins'
  | 'military'
  | 'faith';

export type PendingActionType =
  | 'COUNCIL_PRIVILEGE'   // 選擇 N 個不重複議會特權
  | 'BONUS_TOWER_ACTION'  // 免費拿取指定顏色／任意顏色高塔卡
  | 'BONUS_HARVEST'       // 免費執行指定點數收成
  | 'BONUS_PRODUCTION'    // 免費執行指定點數生產
  | 'PRODUCTION_CHOICE'   // 選擇各建築卡的資源轉換方案
  | 'VATICAN_DECISION';   // 信仰達標時選擇支持教會或承受懲罰

export interface PendingAction {
  id: string;
  playerId: string;
  type: PendingActionType;
  payload: Record<string, unknown>;
}

export type ActionTarget =
  | { type: 'tower'; color: CardColor; floor: FloorNumber }
  | { type: 'harvest'; isMulti: boolean }
  | { type: 'production'; isMulti: boolean }
  | { type: 'market'; slotIndex: 0 | 1 | 2 | 3 }
  | { type: 'council' };

export interface ActionDraft {
  workerColor: DieColor;
  target: ActionTarget;
  servantsSpent: number;
  ventureCostChoice?: 'resource' | 'military';
  discountAllocations?: ResourceBundle;
  productionChoices?: Record<string, number | null>;
}

export interface ActionValueBreakdown {
  baseDie: number;
  servants: number;
  servantRatio: number; // 預設 1；受第 2 時期懲罰 ex_2_6 影響時為 2
  modifiers: { source: string; delta: number }[];
  finalValue: number;
  requiredValue: number;
}

export interface SimulationResult {
  isValid: boolean;
  blockingReasons: string[];
  minServantsNeeded: number | null;
  actionValueBreakdown: ActionValueBreakdown;
  resourceDelta: ResourceBundle;
  triggeredCardIds: string[];
  willTriggerPendingActions: string[];
  towerTax: number;
  totalCost: ResourceBundle;
  flexibleDiscountPool?: {
    amount: number;
    eligibleResources: ResourceType[];
    source: string;
  }[];
}

export type SpaceHighlightStatus = 'green' | 'yellow' | 'gray';

export interface SpaceHighlight {
  status: SpaceHighlightStatus;
  minServantsNeeded: number | null;
  reasons: string[];
}

export interface BoardHighlightMap {
  towers: Record<CardColor, SpaceHighlight[]>; // 索引 0 (1F) 至 3 (4F)
  harvestSingle: SpaceHighlight;
  harvestMulti: SpaceHighlight;
  productionSingle: SpaceHighlight;
  productionMulti: SpaceHighlight;
  council: SpaceHighlight;
  market: SpaceHighlight[]; // 長度 4
}

export interface CostDiscount {
  fixed?: ResourceBundle;
  choice?: {
    amount: number;
    options: ResourceType[];
  };
}

export interface ConvertOption {
  label: string;
  cost: ResourceBundle;
  gain: ResourceBundle;
  privilegeCount?: number;
}

export type CardEffect =
  | {
      kind: 'gain_resources';
      resources: ResourceBundle;
    }
  | {
      kind: 'council_privilege';
      count: number;
      mustBeDifferent: boolean;
    }
  | {
      kind: 'convert';
      options: ConvertOption[];
    }
  | {
      kind: 'gain_per_card';
      targetColor: CardColor;
      gain: ResourceBundle;
    }
  | {
      kind: 'gain_per_resource';
      sourceResource: ResourceType;
      step: number; // 例如每 2 點軍事得 1 VP -> step: 2
      gain: ResourceBundle;
    }
  | {
      kind: 'permanent_action_modifier';
      scope: CardColor | 'harvest' | 'production';
      delta: number;
      discount?: CostDiscount;
    }
  | {
      kind: 'no_tower_floor_bonus';
    }
  | {
      kind: 'bonus_tower_action';
      allowedColors: CardColor[]; // 空陣列或全 4 色皆代表任意色
      baseValue: number;
      discount?: CostDiscount;
    }
  | {
      kind: 'bonus_harvest';
      baseValue: number;
    }
  | {
      kind: 'bonus_production';
      baseValue: number;
    };

export interface CardDefinition {
  id: string;
  officialNumber?: number;      // 原版實體桌遊卡號 #1～#96
  name: string;
  color: CardColor;
  period: Period;
  cost?: ResourceBundle;
  militaryRequirement?: number; // 紫卡替代費用：最低軍事門檻
  militaryCost?: number;        // 紫卡替代費用：消耗軍事點數
  immediateEffects: CardEffect[];
  activationValue?: number;     // 領地卡收成 / 建築卡生產啟動點數
  permanentEffects: CardEffect[];
  endGameVp?: number;           // 投資卡終局分數
  description: string;
}

export interface PersonalBonusTile {
  id: string;
  name: string;
  isAdvanced?: boolean;
  harvestGain: ResourceBundle;
  productionGain: ResourceBundle;
}

export type ExcommunicationEffect =
  | {
      kind: 'resource_gain_penalty';
      resources: ResourceType[];
      delta: number; // 通常為 -1
    }
  | {
      kind: 'action_value_penalty';
      scope: CardColor | 'harvest' | 'production';
      delta: number; // 例如 -3 或 -4
    }
  | {
      kind: 'colored_dice_penalty';
      delta: number; // -1
    }
  | {
      kind: 'forbid_market';
    }
  | {
      kind: 'servant_cost_multiplier';
      multiplier: number; // 2 (每 2 僕人加 1 點)
    }
  | {
      kind: 'skip_first_turn';
    }
  | {
      kind: 'no_endgame_vp_for_color';
      color: CardColor;
    }
  | {
      kind: 'endgame_vp_loss_per_vp';
      step: number; // 每 5 VP 扣 1 VP
    }
  | {
      kind: 'endgame_vp_loss_per_military';
      step: number; // 每 1 MP 扣 1 VP
    }
  | {
      kind: 'endgame_vp_loss_per_building_wood_stone';
    }
  | {
      kind: 'endgame_vp_loss_per_resource';
    };

export interface ExcommunicationTile {
  id: string;
  period: Period;
  name: string;
  description: string;
  effect: ExcommunicationEffect;
}

export interface PlayerScoreBreakdown {
  playerId: string;
  playerName: string;
  rank: number;
  turnOrderIndex: number;
  inGameVp: number;
  baseInGameVp: number;             // inGameVp - period3FaithVp（結算起跑底分）
  period3FaithVp: number;           // 第 3 時期教廷信仰獎勵（0 ~ 35+）
  territoryVp: number;
  characterVp: number;
  ventureVp: number;
  militaryVp: number;
  resourceVp: number;
  excommunicationPenaltyVp: number; // 負數或 0（第 3 時期懲罰扣分）
  excommunicatedCategories?: {
    territory?: number;             // 若因絕罰歸零，記錄原本應得分數
    character?: number;
    venture?: number;
  };
  totalVp: number;
}

export interface GameState {
  matchId: string;
  settings: RoomSettings;
  period: Period;
  round: RoundNumber;
  phase: GamePhase;
  turnOrder: string[];                // 玩家 ID 陣列（同時作為平手判定依據）
  currentPlayerIndex: number;
  dice: Record<ColoredDie, number>;
  towers: Record<CardColor, TowerFloor[]>; // 索引 0 (1樓) 至 3 (4樓)
  boardSpaces: BoardSpaces;
  excommunicationTiles: [string, string, string]; // 時期 1, 2, 3 板塊 ID
  pendingActions: PendingAction[];    // 連鎖獎勵、議會特權、生產確認堆疊（LIFO/頂端優先）
  players: Record<string, PlayerState>;
  actionLog: ActionLogEntry[];
  decks: Record<CardColor, Record<Period, string[]>>; // 各色分時期牌庫（每時期 8 張）
  vaticanResolvedPlayers: string[];   // 本次教會報告已結算的玩家
  joinedPlayerIds?: string[];         // 等待大廳已入座連線的玩家 ID 列表
  hostPlayerId?: string;              // 當前房主席位 ID（預設 '0'，大廳離開時可移交給下一位真人）
  setupDraft?: SetupDraftState;       // 進階模式：開局板塊挑選與領袖卡私密輪抽狀態
  turnMainActionDone?: boolean;       // 方案 A：本回合已放置棋子但尚有可用領袖行動時，等待玩家結束回合
  lastPlacement?: {
    playerId: string;
    target: ActionTarget;
    logId: string;
  };
  /** 本回合放置家族成員前的狀態快照（僅於伺服器端保存，供連鎖階段反悔 Undo 完整回溯） */
  turnUndoSnapshot?: {
    playerId: string;
    snapshot: Omit<GameState, 'turnUndoSnapshot' | 'canUndoMainAction'>;
  } | null;
  /** 由 playerView 計算給本人前端：目前連鎖視窗是否可反悔並復原本次放置行動 */
  canUndoMainAction?: boolean;
  finalScores?: PlayerScoreBreakdown[];
  winnerId?: string;
  /** 結算畫面「一鍵再戰」由房主建立的新房代碼，供同房玩家一鍵跟隨加入 */
  rematchMatchId?: string;
}

export interface ValidationResult {
  isValid: boolean;
  reasons: string[];
  actionValueBreakdown: ActionValueBreakdown;
  towerTax: number;
  totalCost: ResourceBundle;
  flexibleDiscountPool: {
    amount: number;
    eligibleResources: ResourceType[];
    source: string;
  }[];
}

export type RngFn = () => number;
