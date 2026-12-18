export type ResourceType =
  | 'wood'
  | 'stone'
  | 'servant'
  | 'coin'
  | 'vp'
  | 'military'
  | 'faith';

export type CardColor = 'territory' | 'character' | 'building' | 'venture'; // 綠、藍、黃、紫
export type TowerKey = CardColor | 'special'; // 4 座基礎塔 ＋ 第 5 座特殊高塔
export type ColoredDie = 'black' | 'white' | 'orange';
export type DieColor = ColoredDie | 'neutral' | 'brown'; // brown：科隆納家族固定 3 點棕色成員
export type PlayerColor = 'red' | 'blue' | 'green' | 'yellow' | 'pink'; // pink：第 5 玩家
export type Period = 1 | 2 | 3;
export type RoundNumber = 1 | 2 | 3 | 4 | 5 | 6;
export type FloorNumber = 1 | 2 | 3 | 4;
export type LeaderDeckMode = 'base' | 'hor' | 'mixed';
export type PazziDeckSetupMode = 'random' | 'open_preview' | 'custom';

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
  useHousesOfRenaissance?: boolean;   // 開啟《文藝復興家族》擴充（預設 false）
  usePazziConspiracy?: boolean;       // 開啟《帕齊陰謀》擴充（預設 false）
  useKickstarterCards?: boolean;      // 開啟 Kickstarter 24 張促銷發展卡（預設 false）
  pazziDeckSetupMode?: PazziDeckSetupMode; // 帕齊／KS 牌庫組建模式：隨機／公開檢視／自訂
  customSelectedCardIds?: Record<CardColor, Record<Period, string[]>>; // 自訂牌組（每色每時期 8 張）
  leaderDeckMode?: LeaderDeckMode;    // 擴充領袖池：base / hor / mixed（預設 mixed）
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
  requiredValue: number; // 基礎為 1/3/5/7；受適應板塊覆蓋時可變動
  cardId: string | null;
  worker: PlacedWorker | null;
  extraWorkers?: PlacedWorker[]; // 領袖「阿里奧斯托」進入已佔格時保留同格所有棋子
  floorBonus?: ResourceBundle;
  specialTokenBonus?: number; // 第 5 座特殊高塔 3F (+1) / 4F (+2) 特殊代幣獎勵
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
  | { kind: 'max_resource'; resource: ResourceType | 'special_token'; max: number }
  | { kind: 'max_combined_resources'; resources: ResourceType[]; max: number }
  | {
      kind: 'total_cards';
      count: number;
      maxOfColor?: { color: CardColor; max: number };
      maxDistinctColors?: number;
    }
  | { kind: 'max_card_count'; color: CardColor; max: number }
  | { kind: 'special_token_count'; count: number }
  | { kind: 'played_leader_count'; count: number }
  | { kind: 'combined'; items: LeaderRequirement[] };

export type LeaderEffect =
  // 每輪限用一次
  | { kind: 'once_gain_resources'; resources: ResourceBundle }
  | { kind: 'once_council_privilege'; count: number; mustBeDifferent: boolean }
  | { kind: 'once_bonus_harvest'; baseValue: number; maxCards?: number }
  | { kind: 'once_bonus_production'; baseValue: number; maxCards?: number }
  | { kind: 'once_set_colored_die_to_six' }
  | { kind: 'once_discard_character_gain_faith'; faith: number }
  | { kind: 'once_draw_two_tokens_keep_one' }
  | { kind: 'once_discard_token_choice_coins_or_vp'; coins: number; vp: number }
  | { kind: 'once_pay_resources_gain_resources'; cost: ResourceBundle; gain: ResourceBundle }
  | { kind: 'once_raffaello_exchange' } // 拉斐爾：1 勝換 3 金 或 1 金換 3 勝
  // 立即觸發（打出當下）
  | { kind: 'immediate_free_play_leader' }
  // 領袖專屬行動格（打出後僅本人可放棋）
  | {
      kind: 'action_space_gain';
      minValue: number;
      resources?: ResourceBundle;
      specialTokens?: number;
    }
  | { kind: 'action_space_harvest_or_production'; minValue: number }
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
  | { kind: 'perm_copy_played_leader' }
  | { kind: 'perm_on_take_card_gain'; color: CardColor; resources: ResourceBundle }
  | { kind: 'perm_immune_excommunication' }
  | { kind: 'perm_servants_as_resources' } // 帕拉塞爾蘇斯：僕人可代付木/石/金
  // 《帕齊陰謀》新領袖永久能力
  | { kind: 'perm_servant_value_double' } // 查理八世：每花 1 僕人行動點數 +2
  | { kind: 'perm_bonus_vp_on_any_gain'; delta: number } // 馬基維利：任何來源獲得 VP 時額外 +1 VP
  | { kind: 'perm_extra_council_privilege'; extraCount: number }; // 薩爾維亞蒂：獲得議會特權時額外 +1 不同特權

export interface LeaderDefinition {
  id: string;
  name: string;
  timing: 'once_per_round' | 'permanent' | 'action_space' | 'immediate';
  isHor?: boolean;
  isPazzi?: boolean;
  requirement: LeaderRequirement;
  effect: LeaderEffect;
  description: string;
}

export type FamilyTileId =
  | 'da_montefeltro'
  | 'aragonesi'
  | 'malatesta'
  | 'este'
  | 'medici'
  | 'sforza'
  | 'gonzaga'
  | 'orsini'
  | 'colonna'
  | 'della_rovere'
  | 'della_scala'
  | 'visconti';

export type ViscontiTokenId =
  | 'visconti_coins'
  | 'visconti_wood_vp'
  | 'visconti_stone_vp'
  | 'visconti_faith'
  | 'visconti_mil_serv';

export interface ViscontiTokenState {
  id: ViscontiTokenId;
  activated: boolean;
  reward: ResourceBundle;
}

export interface AuctionRow {
  rowIndex: 0 | 1 | 2 | 3 | 4 | 5;
  resources: ResourceBundle;
  councilPrivileges?: number;
  specialTokens?: number;
}

export interface AuctionTileDefinition {
  id: string;
  name: string;
  rows: [AuctionRow, AuctionRow, AuctionRow, AuctionRow, AuctionRow, AuctionRow];
}

export interface AuctionSlotState {
  auctionTileId: string;
  familyTileId: FamilyTileId;
  sforzaPreviewLeaderIds?: [string, string];
  bidderPlayerId: string | null;
  bidRowIndex: number | null;
}

export interface FamilyAuctionState {
  slots: AuctionSlotState[];
  queueOrder: string[];
  activeBidderId: string;
  isDisplacedBid: boolean;
  lastDisplacedFromSlot?: number;
}

export interface AdaptationTileState {
  mode: '2_4_players' | '5_players';
  currentTower: CardColor;
  floorValues: [number, number, number, number];
  /** 開局從未使用的特殊發展卡中隨機抽出、用來決定起始高塔的卡片 ID（本局不會出現在特殊高塔） */
  initialCardId?: string;
}

export type SpecialTokenEffect =
  | { kind: 'gain_resources'; resources: ResourceBundle }
  | { kind: 'choice_resources'; options: ResourceBundle[] }
  | { kind: 'council_privilege'; count: number }
  | { kind: 'bonus_harvest'; baseValue: number }
  | { kind: 'bonus_production'; baseValue: number }
  | { kind: 'bonus_tower_action'; color: CardColor; baseValue: number };

export interface SpecialTokenDefinition {
  id: string;
  effect: SpecialTokenEffect;
  description: string;
}

export interface SpecialFaithTileState {
  step: 5 | 10 | 15;
  claimedByPlayerId: string | null;
  reward: {
    resources?: ResourceBundle;
    councilPrivileges?: number;
    specialTokens?: number;
    drawLeaders?: number;
    freePlayLeader?: boolean;
  };
}

export interface SetupDraftState {
  stage: 'BONUS_TILE' | 'FAMILY_AUCTION' | 'LEADERS';
  bonusTileOrder: string[];                // 反向初始順位挑選個人獎勵板塊
  bonusTileTurnIndex: number;
  availableBonusTileIds: string[];
  familyAuction?: FamilyAuctionState;      // 《文藝復興家族》開局拍賣狀態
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
  /** 個人獎勵板塊選用面：進階面（正面）或基礎面（反面：收成 1木1石1僕／生產 2金1軍） */
  personalBonusTileSide?: 'advanced' | 'basic';
  leaders: LeaderInstance[];          // 進階模式：手牌對他家隱藏
  timeBankRemaining: number;
  skippedFirstTurnThisRound?: boolean; // 第 2 時期懲罰 ex_2_7 追蹤
  period3FaithVp?: number;             // 第 3 時期教廷開示支持教會獲得的信仰勝利點數
  isBot?: boolean;
  botTakenOver?: boolean;              // 真人玩家對局中離線／退出後由 AI 接管（原玩家重連可取回）
  botConfig?: BotConfig;
  // 《文藝復興家族》擴充欄位
  familyTileId?: FamilyTileId;
  specialTokens?: string[];                       // 手中特殊代幣 ID（playerView 對他家遮罩）
  slottedSpecialTokens?: Record<string, string>;  // 置於特殊卡面之標記（公開可見、不可棄置）
  montefeltroBank?: { wood: number; stone: number };
  orsiniSetsClaimed?: number;
  // 《帕齊陰謀》與 Kickstarter 擴充欄位
  viscontiTokens?: ViscontiTokenState[];          // 維斯孔蒂 5 枚代幣（公開可見）
  ks11CopiedCardIdsThisTurn?: string[];           // KS11 本回合已複製過的對手角色卡 ID
  everExcommunicated?: boolean;                   // KS16 追蹤是否曾被絕罰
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
  | 'faith'
  | 'special_token';

export type PendingActionType =
  | 'COUNCIL_PRIVILEGE'   // 選擇 N 個不重複議會特權
  | 'BONUS_TOWER_ACTION'  // 免費拿取指定顏色／任意顏色高塔卡
  | 'BONUS_HARVEST'       // 免費執行指定點數收成
  | 'BONUS_PRODUCTION'    // 免費執行指定點數生產
  | 'PRODUCTION_CHOICE'   // 選擇各建築卡的資源轉換方案
  | 'VATICAN_DECISION'    // 信仰達標時選擇支持教會或承受懲罰
  // 《文藝復興家族》擴充連鎖
  | 'FREE_PLAY_LEADER'
  | 'REDEEM_SPECIAL_TOKEN_CHOICE'
  | 'MONTEFELTRO_PRIVILEGE_CHOICE'
  | 'GONZAGA_ROUND_END_TAKE'
  | 'PAY_SPECIAL_TOKENS_SELECT'
  | 'SLOT_SPECIAL_TOKEN'
  | 'TAKE_DISCARDED_BASE_CARD'
  | 'ACTIVATE_EXTRA_CARD_FREE'
  | 'TORQUEMADA_DISCARD_CHAR'
  | 'BRAMANTE_MODE_CHOICE'
  | 'BEATRICE_EXCHANGE_CHOICE'
  | 'SLOTTED_TOKEN_CHOICE'
  // 《帕齊陰謀》與 Kickstarter 擴充連鎖
  | 'OPPONENT_INTERACTION_WAIT'
  | 'BORROW_OPPONENT_ACTION'
  | 'DISCARD_OWN_CARD_FOR_VP'
  | 'EMPTY_MARKET_OR_PRIVILEGE'
  | 'COPY_OWN_TERRITORY_HARVEST'
  | 'KS9_FREE_CHARACTER_FROM_BOARD'
  | 'COPY_OPPONENT_CHAR_IMMEDIATE'
  | 'COPY_OWN_VENTURE_IMMEDIATE'
  | 'VISCONTI_ACTIVATE_TOKEN'
  | 'RAFFAELLO_EXCHANGE_CHOICE';

export interface OpponentResponseTask {
  id: string;
  sourcePlayerId: string;
  targetPlayerId: string;
  sourceCardId: string;
  sourceCardName: string;
  kind:
    | 'DISCARD_CARD_CHOICE'
    | 'PAY_RESOURCE_OR_VP'
    | 'GIVE_ANY_RESOURCE_BUNDLE';
  allowedColors?: [CardColor, CardColor];
  resourceOption?: { resource: 'coin' | 'servant'; amount: number };
  vpFallbackAmount?: number;
  tributeAmount?: number;
}

export type OpponentResponseChoice =
  | { kind: 'discard_card'; cardId: string }
  | { kind: 'pay_resource' }
  | { kind: 'pay_vp' }
  | { kind: 'give_resource'; resource: 'wood' | 'stone' | 'coin' | 'servant' };

export interface PendingAction {
  id: string;
  playerId: string;
  type: PendingActionType;
  payload: Record<string, unknown>;
}

export type ActionTarget =
  | { type: 'tower'; color: TowerKey; floor: FloorNumber }
  | { type: 'harvest'; isMulti: boolean }
  | { type: 'production'; isMulti: boolean }
  | { type: 'market'; slotIndex: 0 | 1 | 2 | 3 }
  | { type: 'council' }
  | { type: 'leader_space'; leaderId: string };

export interface ActionDraft {
  workerColor: DieColor;
  target: ActionTarget;
  servantsSpent: number;
  ventureCostChoice?: 'resource' | 'military';
  specialTokenCostChoice?: 'resource' | 'tokens'; // #141 雙費擇一：資源或特殊代幣
  discountAllocations?: ResourceBundle;
  productionChoices?: Record<string, number | null>;
  productionTokenIndices?: Record<string, number[]>; // 生產轉換自選支付代幣索引（#110/#115）
  selectedSpecialTokenIndices?: number[]; // 支付特殊代幣費用時自選代幣索引
  paracelsoSubstitutions?: Partial<Record<'wood' | 'stone' | 'coin', number>>; // 帕拉塞爾蘇斯僕人代付
  alternativeCostIndex?: number; // #168 雙資源費用擇一（0=7木, 1=7石）
  discardCardIdForCost?: string; // KS7/KS9 棄置己方卡片作為拿取費用
  harvestChoices?: Record<string, number>; // #147/#148/#149 收成二選一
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
  specialTower?: SpaceHighlight[];             // 第 5 座特殊高塔（擴充）
  leaderSpaces?: Record<string, SpaceHighlight>; // 領袖專屬行動格（擴充）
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
  specialTokenCost?: number;
  gain: ResourceBundle;
  privilegeCount?: number;
  specialTokenGain?: number;
}

export type CardEffect =
  | {
      kind: 'gain_resources';
      resources: ResourceBundle;
    }
  | {
      kind: 'gain_special_tokens';
      count: number;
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
      kind: 'gain_per_card_capped_by_value';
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
      allowSpecialTower?: boolean;
    }
  | {
      kind: 'bonus_harvest';
      baseValue: number;
    }
  | {
      kind: 'bonus_production';
      baseValue: number;
    }
  // 《文藝復興家族》特殊發展卡新增效果（PDF 第 18 頁 13 種）
  | { kind: 'slot_special_token_on_activate' }
  | { kind: 'draw_leader_card'; count: number }
  | { kind: 'free_play_leader' }
  | { kind: 'gain_per_played_leader'; gain: ResourceBundle }
  | { kind: 'perm_no_special_tower_tax' }
  | { kind: 'perm_on_play_leader_gain_token' }
  | { kind: 'convert_up_to_activation_value'; cost: ResourceBundle; gain: ResourceBundle }
  | { kind: 'gain_token_or_pay_tokens_play_leader'; payTokens: number }
  | { kind: 'jump_to_military_first' }
  | { kind: 'perm_ignore_one_leader_requirement' }
  | { kind: 'slot_special_token_on_market' }
  | { kind: 'activate_another_card_ignore_value'; targetColor: 'building' | 'territory' | 'building_or_territory'; count?: number }
  | { kind: 'take_discarded_base_card_free'; onlyColor?: CardColor }
  // 《帕齊陰謀》與 Kickstarter 促銷發展卡新增效果
  | { kind: 'lose_resources'; resources: ResourceBundle; mandatory?: boolean }
  | { kind: 'lose_all_servants'; gain?: ResourceBundle }
  | { kind: 'choice_gain'; options: { label: string; gain: ResourceBundle }[] }
  | { kind: 'perm_ignore_large_space_penalty'; space: 'harvest' | 'production' }
  | { kind: 'borrow_opponent_action'; mode: 'harvest' | 'production'; baseValue: number }
  | { kind: 'opponents_discard_card'; allowedColors: [CardColor, CardColor] }
  | {
      kind: 'extort_opponents';
      costResource: 'vp' | 'military';
      costPerOpponent: number;
      opponentResourceOption: { resource: 'coin' | 'servant'; amount: number };
      opponentVpFallback: number;
    }
  | { kind: 'discard_own_card_for_vp'; target: 'character' | 'played_leader'; vp: number }
  | { kind: 'empty_market_or_privilege' }
  | { kind: 'tribute_from_opponents'; amount: number }
  | { kind: 'copy_own_territory_harvest' }
  | { kind: 'opponents_lose_resource'; resource: ResourceType; amount: number }
  | { kind: 'ks9_free_character_from_board' }
  | { kind: 'copy_opponent_character_immediate'; oncePerTurnPerCard?: boolean }
  | { kind: 'perm_double_tower_bonuses' }
  | { kind: 'perm_on_excommunicated_gain_vp'; vp: number }
  | { kind: 'perm_opponents_production_penalty'; delta: number }
  | { kind: 'gain_vp_per_four_vp' }
  | { kind: 'copy_own_venture_immediate' }
  | { kind: 'convert_servant_to_leader'; servants: number };

export type DynamicEndGameVpRule =
  | { kind: 'per_special_token'; vpPerUnit: number; maxVp: number }
  | { kind: 'per_wood_stone_pair'; vpPerUnit: number; maxVp: number }
  | { kind: 'per_servant'; vpPerUnit: number; maxVp: number }
  | { kind: 'per_military_step'; step: number; vpPerUnit: number }
  | { kind: 'per_played_leader'; vpPerUnit: number }
  | { kind: 'per_card_color'; color: CardColor; vpPerUnit: number }
  | { kind: 'if_never_excommunicated'; vp: number };

export interface CardDefinition {
  id: string;
  officialNumber?: number;      // 原版實體桌遊卡號 #1～#96（擴充 #97～#168）
  ksCode?: string;              // Kickstarter 促銷卡編號（KS1～KS24）
  source?: 'base' | 'hor' | 'pazzi' | 'ks';
  isSpecialCard?: boolean;      // 是否為第 5 座高塔特殊發展卡
  name: string;
  color: CardColor;
  period: Period;
  cost?: ResourceBundle;
  alternativeResourceCosts?: ResourceBundle[]; // #168（7 木 或 7 石）
  militaryPerOpponent?: number; // #163/#165/#167（每位對手 1/2/3 軍事點數）
  discardOwnedCardColor?: CardColor; // KS7（棄 1 建築卡）/ KS9（棄 1 角色卡）
  specialTokenCost?: number;    // 以特殊代幣支付之費用數量
  specialTokenCostMode?: 'both' | 'either'; // 預設 both；either 表示可改付特殊代幣取代資源費（如 #141）
  militaryRequirement?: number; // 紫卡軍事門檻
  militaryCost?: number;        // 紫卡消耗軍事點數
  ventureCostMode?: 'either' | 'both'; // 預設 either（二選一）；both 表示資源與軍事皆須支付
  immediateEffects: CardEffect[];
  activationValue?: number;     // 領地卡收成 / 建築卡生產啟動點數
  permanentEffects: CardEffect[];
  endGameVp?: number;           // 投資卡終局分數
  endGameVpRule?: DynamicEndGameVpRule; // 特殊投資卡動態終局計分（#133/#134/#135/#137）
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
    }
  // 《文藝復興家族》3 片新絕罰
  | {
      kind: 'special_token_gain_penalty';
      delta: number; // -1
    }
  | {
      kind: 'forbid_special_tower';
    }
  | {
      kind: 'endgame_vp_loss_per_card_over_four';
      penaltyPerCard: number; // 5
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
  // 《文藝復興家族》擴充全域狀態
  specialTower?: TowerFloor[];
  specialDeck?: Record<Period, string[]>;
  discardedBaseCards?: string[];
  adaptationTile?: AdaptationTileState;
  specialTokenDeck?: string[];
  specialTokenDiscard?: string[];
  remainingLeaderDeck?: string[];
  specialFaithTiles?: SpecialFaithTileState[];
  leaderActionSpaces?: Record<string, PlacedWorker | null>;
  leaderActionSpacesExtra?: Record<string, PlacedWorker[]>;
  // 《帕齊陰謀》與 Kickstarter 擴充全域狀態
  activeDeckCardIds?: string[];
  opponentResponseQueue?: OpponentResponseTask[];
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
