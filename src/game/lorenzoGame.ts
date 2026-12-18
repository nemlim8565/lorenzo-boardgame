import type { Game } from 'boardgame.io';
import { ActivePlayers, INVALID_MOVE } from 'boardgame.io/core';
import {
  activateLeader,
  chooseCouncilPrivilege,
  claimBotControl,
  createInitialState,
  declinePendingAction,
  discardLeader,
  endTurnAfterMainAction,
  kickLobbyPlayer,
  leaveLobbySeat,
  passUnplayableTurn,
  pickDraftLeader,
  placeAuctionBid,
  placeWorker,
  playLeader,
  redeemSpecialToken,
  registerBotProfile,
  releaseBotControl,
  resolveBonusHarvest,
  resolveBonusProduction,
  resolveBonusTowerAction,
  resolveFreePlayLeader,
  resolveGonzagaRoundEndTake,
  resolveHorPendingAction,
  resolveOpponentResponse,
  resolveVaticanDecision,
  selectPersonalBonusTile,
  setLobbyAdvancedRules,
  setLobbyHousesOfRenaissance,
  setLobbyPazziOptions,
  slotSpecialTokenToCard,
  startMatchFromLobby,
  undoMainAction,
  unregisterBotSeat,
  updatePlayerName,
  useDellaScalaExchange,
  useEsteExchange,
} from '../engine/reducers';
import type {
  ActionDraft,
  BotConfig,
  CardColor,
  ColoredDie,
  CouncilPrivilegeOptionId,
  FloorNumber,
  GameState,
  LeaderDeckMode,
  OpponentResponseChoice,
  PazziDeckSetupMode,
  Period,
} from '../engine/types';
import type { BonusTowerSelection } from '../engine/validators';

export const LORENZO_GAME_NAME = 'lorenzo';

export const LorenzoGame: Game<GameState> = {
  name: LORENZO_GAME_NAME,
  minPlayers: 2,
  maxPlayers: 5,

  setup: (
    { ctx, random },
    setupData?: {
      matchId?: string;
      playerNames?: Record<string, string>;
      useAdvancedRules?: boolean;
      useHousesOfRenaissance?: boolean;
      usePazziConspiracy?: boolean;
      useKickstarterCards?: boolean;
      pazziDeckSetupMode?: PazziDeckSetupMode;
      leaderDeckMode?: LeaderDeckMode;
      startInLobby?: boolean;
      randomizeTurnOrder?: boolean;
    }
  ) => {
    const playerIds = Array.from({ length: ctx.numPlayers }, (_, idx) =>
      String(idx)
    );
    const rng = () => random.Number();
    return createInitialState({
      matchId: setupData?.matchId ?? 'lorenzo-match',
      playerIds,
      playerNames: setupData?.playerNames,
      settings: {
        useAdvancedRules: Boolean(setupData?.useAdvancedRules),
        useHousesOfRenaissance: Boolean(
          setupData?.useHousesOfRenaissance || ctx.numPlayers === 5
        ),
        usePazziConspiracy: Boolean(setupData?.usePazziConspiracy),
        useKickstarterCards: Boolean(setupData?.useKickstarterCards),
        pazziDeckSetupMode: setupData?.pazziDeckSetupMode,
        leaderDeckMode: setupData?.leaderDeckMode,
      },
      startInLobby: Boolean(setupData?.startInLobby),
      randomizeTurnOrder: Boolean(setupData?.randomizeTurnOrder),
      rng,
    });
  },

  // 嚴格防作弊資訊隔離：對其他玩家遮罩未打出的領袖手牌、輪抽暫存卡包、他家特殊代幣正面內容與供應牌庫順序
  playerView: ({ G, playerID }) => {
    const maskedPlayers: GameState['players'] = {};
    for (const [pid, player] of Object.entries(G.players)) {
      if (pid === playerID) {
        maskedPlayers[pid] = player;
      } else {
        maskedPlayers[pid] = {
          ...player,
          leaders: player.leaders.map((l) =>
            l.status === 'played'
              ? l
              : {
                  ...l,
                  leaderId: '__hidden__',
                }
          ),
          ...(player.specialTokens
            ? { specialTokens: player.specialTokens.map(() => '__hidden__') }
            : {}),
        };
      }
    }

    let maskedDraft = G.setupDraft;
    if (G.setupDraft) {
      const maskedPacks: Record<string, string[]> = {};
      const maskedPicks: Record<string, string | null> = {};
      for (const [pid, pack] of Object.entries(G.setupDraft.leaderPacks)) {
        maskedPacks[pid] =
          pid === playerID ? pack : pack.map(() => '__hidden__');
      }
      for (const [pid, pick] of Object.entries(
        G.setupDraft.leaderPendingPicks
      )) {
        maskedPicks[pid] =
          pid === playerID ? pick : pick ? '__locked__' : null;
      }
      maskedDraft = {
        ...G.setupDraft,
        leaderPacks: maskedPacks,
        leaderPendingPicks: maskedPicks,
      };
    }

    const maskedPendingActions = G.pendingActions.map((pa) => {
      if (
        pa.type === 'COUNCIL_PRIVILEGE' &&
        pa.playerId !== playerID &&
        typeof pa.payload.discardedLeaderId === 'string'
      ) {
        return {
          ...pa,
          payload: {
            ...pa.payload,
            discardedLeaderId: '__hidden__',
          },
        };
      }
      return pa;
    });

    const canUndoMainAction = Boolean(
      G.turnUndoSnapshot &&
        G.turnUndoSnapshot.playerId === playerID &&
        G.pendingActions[0]?.playerId === playerID
    );

    return {
      ...G,
      turnUndoSnapshot: undefined,
      canUndoMainAction,
      players: maskedPlayers,
      setupDraft: maskedDraft,
      pendingActions: maskedPendingActions,
      ...(G.specialTokenDeck
        ? { specialTokenDeck: G.specialTokenDeck.map(() => '__hidden__') }
        : {}),
      ...(G.remainingLeaderDeck
        ? { remainingLeaderDeck: G.remainingLeaderDeck.map(() => '__hidden__') }
        : {}),
    };
  },

  turn: {
    activePlayers: ActivePlayers.ALL,
  },

  moves: {
    placeWorker: {
      client: false,
      move: ({ G, playerID, random }, draft: ActionDraft) => {
        const result = placeWorker(G, playerID, draft, () => random.Number());
        if (!result.ok) {
          return INVALID_MOVE;
        }
        return result.state;
      },
    },

    chooseCouncilPrivilege: {
      client: false,
      move: (
        { G, playerID, random },
        choices: CouncilPrivilegeOptionId[],
        options?: { useMontefeltroBank?: boolean }
      ) => {
        const result = chooseCouncilPrivilege(
          G,
          playerID,
          choices,
          () => random.Number(),
          options
        );
        if (!result.ok) {
          return INVALID_MOVE;
        }
        return result.state;
      },
    },

    resolveBonusTowerAction: {
      client: false,
      move: ({ G, playerID, random }, selection: BonusTowerSelection) => {
        const result = resolveBonusTowerAction(
          G,
          playerID,
          selection,
          () => random.Number()
        );
        if (!result.ok) {
          return INVALID_MOVE;
        }
        return result.state;
      },
    },

    resolveBonusHarvest: {
      client: false,
      move: ({ G, playerID, random }, selection: { servantsSpent: number }) => {
        const result = resolveBonusHarvest(
          G,
          playerID,
          selection,
          () => random.Number()
        );
        if (!result.ok) {
          return INVALID_MOVE;
        }
        return result.state;
      },
    },

    resolveBonusProduction: {
      client: false,
      move: (
        { G, playerID, random },
        selection: {
          servantsSpent: number;
          productionChoices?: Record<string, number | null>;
        }
      ) => {
        const result = resolveBonusProduction(
          G,
          playerID,
          selection,
          () => random.Number()
        );
        if (!result.ok) {
          return INVALID_MOVE;
        }
        return result.state;
      },
    },

    declinePendingAction: {
      client: false,
      move: ({ G, playerID, random }) => {
        const result = declinePendingAction(G, playerID, () => random.Number());
        if (!result.ok) {
          return INVALID_MOVE;
        }
        return result.state;
      },
    },

    undoMainAction: {
      client: false,
      move: ({ G, playerID }) => {
        const result = undoMainAction(G, playerID);
        if (!result.ok) {
          return INVALID_MOVE;
        }
        return result.state;
      },
    },

    vaticanDecision: {
      client: false,
      move: ({ G, playerID, random }, supportChurch: boolean) => {
        const result = resolveVaticanDecision(
          G,
          playerID,
          supportChurch,
          () => random.Number()
        );
        if (!result.ok) {
          return INVALID_MOVE;
        }
        return result.state;
      },
    },

    passTurn: {
      client: false,
      move: ({ G, playerID, random }) => {
        const result = passUnplayableTurn(G, playerID, () => random.Number());
        if (!result.ok) {
          return INVALID_MOVE;
        }
        return result.state;
      },
    },

    setLobbyAdvancedRules: {
      client: false,
      move: ({ G, playerID }, useAdvancedRules: boolean) => {
        const result = setLobbyAdvancedRules(G, playerID, useAdvancedRules);
        if (!result.ok) {
          return INVALID_MOVE;
        }
        return result.state;
      },
    },

    kickLobbyPlayer: {
      client: false,
      ignoreStaleStateID: true,
      move: ({ G, playerID }, targetPlayerId: string) => {
        const result = kickLobbyPlayer(G, playerID, targetPlayerId);
        if (!result.ok) {
          return INVALID_MOVE;
        }
        return result.state;
      },
    },

    startMatch: {
      client: false,
      move: ({ G, playerID, random }) => {
        const result = startMatchFromLobby(G, playerID, () => random.Number());
        if (!result.ok) {
          return INVALID_MOVE;
        }
        return result.state;
      },
    },

    selectPersonalBonusTile: {
      client: false,
      move: (
        { G, playerID },
        tileId: string,
        side?: 'advanced' | 'basic'
      ) => {
        const result = selectPersonalBonusTile(G, playerID, tileId, side);
        if (!result.ok) {
          return INVALID_MOVE;
        }
        return result.state;
      },
    },

    pickDraftLeader: {
      client: false,
      ignoreStaleStateID: true,
      move: ({ G, playerID, random }, leaderId: string) => {
        const result = pickDraftLeader(G, playerID, leaderId, () =>
          random.Number()
        );
        if (!result.ok) {
          return INVALID_MOVE;
        }
        return result.state;
      },
    },

    playLeader: {
      client: false,
      move: (
        { G, playerID },
        leaderId: string,
        options?: { copiedLeaderId?: string }
      ) => {
        const result = playLeader(G, playerID, leaderId, options);
        if (!result.ok) {
          return INVALID_MOVE;
        }
        return result.state;
      },
    },

    activateLeader: {
      client: false,
      move: (
        { G, playerID },
        leaderId: string,
        options?: { dieColor?: ColoredDie }
      ) => {
        const result = activateLeader(G, playerID, leaderId, options);
        if (!result.ok) {
          return INVALID_MOVE;
        }
        return result.state;
      },
    },

    discardLeader: {
      client: false,
      move: ({ G, playerID }, leaderId: string) => {
        const result = discardLeader(G, playerID, leaderId);
        if (!result.ok) {
          return INVALID_MOVE;
        }
        return result.state;
      },
    },

    endTurnAfterMainAction: {
      client: false,
      move: ({ G, playerID, random }) => {
        const result = endTurnAfterMainAction(G, playerID, () =>
          random.Number()
        );
        if (!result.ok) {
          return INVALID_MOVE;
        }
        return result.state;
      },
    },

    syncPlayerName: {
      client: false,
      ignoreStaleStateID: true,
      move: ({ G, playerID }, name: string) => {
        return updatePlayerName(G, playerID, name);
      },
    },

    registerBotProfile: {
      client: false,
      ignoreStaleStateID: true,
      move: ({ G, playerID }, name: string, config: BotConfig) => {
        const result = registerBotProfile(G, playerID, name, config);
        if (!result.ok) {
          return INVALID_MOVE;
        }
        return result.state;
      },
    },

    unregisterBotSeat: {
      client: false,
      ignoreStaleStateID: true,
      move: ({ G, playerID }, targetPlayerId?: string) => {
        const result = unregisterBotSeat(
          G,
          playerID,
          targetPlayerId ?? playerID
        );
        if (!result.ok) {
          return INVALID_MOVE;
        }
        return result.state;
      },
    },

    leaveLobbySeat: {
      client: false,
      ignoreStaleStateID: true,
      move: ({ G, playerID }) => {
        const result = leaveLobbySeat(G, playerID);
        if (!result.ok) {
          return INVALID_MOVE;
        }
        return result.state;
      },
    },

    claimBotControl: {
      client: false,
      ignoreStaleStateID: true,
      move: ({ G, playerID }, config: BotConfig) => {
        const result = claimBotControl(G, playerID, config);
        if (!result.ok) {
          return INVALID_MOVE;
        }
        return result.state;
      },
    },

    releaseBotControl: {
      client: false,
      ignoreStaleStateID: true,
      move: ({ G, playerID }) => {
        const result = releaseBotControl(G, playerID);
        if (!result.ok) {
          return INVALID_MOVE;
        }
        return result.state;
      },
    },

    setRematchMatchId: {
      client: false,
      ignoreStaleStateID: true,
      move: ({ G, playerID }, nextMatchId: string) => {
        const trimmed = String(nextMatchId ?? '').trim();
        if (G.phase !== 'GAME_OVER' || !trimmed) {
          return INVALID_MOVE;
        }
        const hostId = G.hostPlayerId ?? '0';
        if (playerID !== hostId) {
          return INVALID_MOVE;
        }
        return {
          ...G,
          rematchMatchId: trimmed,
        };
      },
    },

    // ================= 《文藝復興家族》擴充 Moves =================
    setLobbyHousesOfRenaissance: {
      client: false,
      move: (
        { G, playerID, random },
        enabled: boolean,
        leaderDeckMode?: LeaderDeckMode
      ) => {
        const result = setLobbyHousesOfRenaissance(
          G,
          playerID,
          enabled,
          leaderDeckMode ?? 'mixed',
          () => random.Number()
        );
        if (!result.ok) return INVALID_MOVE;
        return result.state;
      },
    },

    placeAuctionBid: {
      client: false,
      move: ({ G, playerID, random }, slotIndex: number, rowIndex: number) => {
        const result = placeAuctionBid(
          G,
          playerID,
          slotIndex,
          rowIndex,
          () => random.Number()
        );
        if (!result.ok) return INVALID_MOVE;
        return result.state;
      },
    },

    redeemSpecialToken: {
      client: false,
      move: (
        { G, playerID, random },
        tokenIndex: number,
        choiceIndex = 0
      ) => {
        const result = redeemSpecialToken(
          G,
          playerID,
          tokenIndex,
          choiceIndex,
          () => random.Number()
        );
        if (!result.ok) return INVALID_MOVE;
        return result.state;
      },
    },

    useEsteExchange: {
      client: false,
      move: ({ G, playerID }) => {
        const result = useEsteExchange(G, playerID);
        if (!result.ok) return INVALID_MOVE;
        return result.state;
      },
    },

    resolveFreePlayLeader: {
      client: false,
      move: (
        { G, playerID, random },
        leaderId: string,
        options?: { copiedLeaderId?: string }
      ) => {
        const result = resolveFreePlayLeader(
          G,
          playerID,
          leaderId,
          options,
          () => random.Number()
        );
        if (!result.ok) return INVALID_MOVE;
        return result.state;
      },
    },

    resolveGonzagaRoundEndTake: {
      client: false,
      move: (
        { G, playerID, random },
        selection: { color: CardColor; floor: FloorNumber } | null
      ) => {
        const result = resolveGonzagaRoundEndTake(
          G,
          playerID,
          selection,
          () => random.Number()
        );
        if (!result.ok) return INVALID_MOVE;
        return result.state;
      },
    },

    resolveHorPendingAction: {
      client: false,
      move: (
        { G, playerID, random },
        payload: Record<string, unknown>
      ) => {
        const result = resolveHorPendingAction(
          G,
          playerID,
          payload,
          () => random.Number()
        );
        if (!result.ok) return INVALID_MOVE;
        return result.state;
      },
    },

    slotSpecialTokenToCard: {
      client: false,
      move: ({ G, playerID }, cardId: string, tokenIndex: number) => {
        const result = slotSpecialTokenToCard(G, playerID, cardId, tokenIndex);
        if (!result.ok) return INVALID_MOVE;
        return result.state;
      },
    },

    setLobbyPazziOptions: {
      client: false,
      move: (
        { G, playerID, random },
        options: {
          usePazziConspiracy?: boolean;
          useKickstarterCards?: boolean;
          pazziDeckSetupMode?: PazziDeckSetupMode;
          customSelectedCardIds?: Record<CardColor, Record<Period, string[]>>;
        }
      ) => {
        const result = setLobbyPazziOptions(
          G,
          playerID,
          options,
          () => random.Number()
        );
        if (!result.ok) return INVALID_MOVE;
        return result.state;
      },
    },

    useDellaScalaExchange: {
      client: false,
      move: ({ G, playerID }) => {
        const result = useDellaScalaExchange(G, playerID);
        if (!result.ok) return INVALID_MOVE;
        return result.state;
      },
    },

    resolveOpponentResponse: {
      client: false,
      move: ({ G, playerID, random }, choice: OpponentResponseChoice) => {
        const result = resolveOpponentResponse(
          G,
          playerID,
          choice,
          () => random.Number()
        );
        if (!result.ok) return INVALID_MOVE;
        return result.state;
      },
    },
  },

  endIf: ({ G }) => {
    if (G.phase === 'GAME_OVER') {
      return {
        winner: G.winnerId,
        scores: G.finalScores,
      };
    }
    return undefined;
  },
};
