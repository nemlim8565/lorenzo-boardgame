import type {
  ActionDraft,
  BotConfig,
  CardColor,
  ColoredDie,
  CouncilPrivilegeOptionId,
  ExcommunicationTile,
  GameState,
  OpponentResponseChoice,
  Period,
  PlayerState,
  ResourceBundle,
  RoundNumber,
} from '../engine/types';
import type { BonusTowerSelection } from '../engine/validators';

export type BotMoveCommand =
  | { move: 'selectPersonalBonusTile'; args: [string] }
  | { move: 'pickDraftLeader'; args: [string] }
  | { move: 'chooseCouncilPrivilege'; args: [CouncilPrivilegeOptionId[]] }
  | { move: 'resolveBonusTowerAction'; args: [BonusTowerSelection] }
  | { move: 'resolveBonusHarvest'; args: [{ servantsSpent: number }] }
  | {
      move: 'resolveBonusProduction';
      args: [
        {
          servantsSpent: number;
          productionChoices?: Record<string, number | null>;
        }
      ];
    }
  | { move: 'declinePendingAction'; args: [] }
  | { move: 'vaticanDecision'; args: [boolean] }
  | { move: 'playLeader'; args: [string, { copiedLeaderId?: string }?] }
  | { move: 'activateLeader'; args: [string, { dieColor?: ColoredDie }?] }
  | { move: 'discardLeader'; args: [string] }
  | { move: 'placeWorker'; args: [ActionDraft] }
  | { move: 'passTurn'; args: [] }
  | { move: 'endTurnAfterMainAction'; args: [] }
  | { move: 'placeAuctionBid'; args: [number, number] }
  | { move: 'redeemSpecialToken'; args: [number, number?] }
  | { move: 'useEsteExchange'; args: [] }
  | { move: 'useDellaScalaExchange'; args: [] }
  | { move: 'resolveFreePlayLeader'; args: [string, { copiedLeaderId?: string }?] }
  | { move: 'resolveGonzagaRoundEndTake'; args: [{ color: CardColor; floor: import('../engine/types').FloorNumber } | null] }
  | { move: 'resolveHorPendingAction'; args: [Record<string, unknown>] }
  | { move: 'resolveOpponentResponse'; args: [OpponentResponseChoice] };

export interface ArchetypeWeights {
  territory: number;
  building: number;
  character: number;
  venture: number;
  harvest: number;
  production: number;
  military: number;
  faith: number;
  excommAvoid: number;
  woodStone: number;
  coin: number;
  councilTempo: number;
}

export interface DifficultyParams {
  temperature: number;
  maxServants: number;
  useDryRun: boolean;
  useKnapsack: boolean;
  useLookahead: boolean;
  useDenial: boolean;
  useSmartDiscard: boolean;
}

export interface EvaluationContext {
  state: GameState;
  botId: string;
  player: PlayerState;
  config: BotConfig;
  weights: ArchetypeWeights;
  diffParams: DifficultyParams;
  period: Period;
  round: RoundNumber;
  roundsLeft: number; // 6 at R1 -> 1 at R6
  isVaticanRound: boolean;
  ownedExcommTiles: ExcommunicationTile[];
  currentPeriodExcommTile: ExcommunicationTile | undefined;
  nextPeriodExcommTiles: ExcommunicationTile[];
  opponentIds: string[];
  hasNoEndgameVpForColor: Record<CardColor, boolean>;
  hasVpTaxExcomm: boolean;
  vpTaxStep: number;
  hasMilitaryPenaltyExcomm: boolean;
  militaryPenaltyStep: number;
  hasBuildingWoodStonePenalty: boolean;
  hasResourcePenaltyExcomm: boolean;
  hasServantMultiplierExcomm: boolean;
}

export interface ProductionPlan {
  choices: Record<string, number | null>;
  netEvp: number;
  gainBundle: ResourceBundle;
  costBundle: ResourceBundle;
  privilegeCount: number;
}

export interface ScoredCandidate<T> {
  item: T;
  score: number;
}

export interface BotDecisionOptions {
  leaderActionsUsedThisTurn?: number;
}
