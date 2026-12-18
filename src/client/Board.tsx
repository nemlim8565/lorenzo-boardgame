import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  pointerWithin,
  rectIntersection,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import type { BoardProps } from 'boardgame.io/react';
import { LobbyClient } from 'boardgame.io/client';
import { AnimatePresence, motion } from 'framer-motion';
import { CheckCircle2, Church, Crown, RotateCcw, ScrollText, SkipForward, X } from 'lucide-react';
import { LORENZO_GAME_NAME } from '../game/lorenzoGame';
import { playSoftWoodTap } from './sound';
import { getCardById } from '../engine/cards';
import {
  getEffectiveBaseDieValue,
  hasPlayableOrActivatableLeader,
} from '../engine/modifiers';
import { getHostPlayerId } from '../engine/reducers';
import { scanBoardHighlights } from '../engine/simulator';
import type {
  ActionDraft,
  ActionTarget,
  BotArchetype,
  BotDifficulty,
  CardDefinition,
  ColoredDie,
  CouncilPrivilegeOptionId,
  DieColor,
  ExcommunicationTile,
  GamePhase,
  GameState,
  SpaceHighlight,
} from '../engine/types';
import {
  type BonusTowerSelection,
  canEnterCouncilPalace,
  validateAction,
} from '../engine/validators';
import { AdaptationRevealModal } from './components/AdaptationRevealModal';
import { CardVisual } from './components/CardVisual';
import { ActionLogMessage } from './components/ActionLogMessage';
import { dragIdToPawn, dropIdToTarget } from './components/dndTypes';
import { DraftPanel } from './components/DraftPanel';
import {
  FamilyPawn,
} from './components/icons/GameIcons';
import { FamilyAuctionOverlay } from './components/FamilyAuctionOverlay';
import { LeaderTray } from './components/LeaderTray';
import { MainBoard } from './components/MainBoard';
import { Modals } from './components/Modals';
import {
  OpeningCeremonyOverlay,
  type CeremonyStep,
} from './components/OpeningCeremonyOverlay';
import { OpponentPanel } from './components/OpponentPanel';
import { PersonalBoard } from './components/PersonalBoard';
import { RulebookDrawer } from './components/RulebookDrawer';
import {
  LeftHudColumn,
  MilitaryTrack,
} from './components/ScoreTracks';
import {
  useLayoutChromeHeights,
  useStageScale,
  useTrayDensity,
} from './hooks/useStageScale';
import { SetupDraftOverlay } from './components/SetupDraftOverlay';
import { SpecialTokenTray } from './components/SpecialTokenTray';
import { TopBar } from './components/TopBar';
import { WaitingLobbyOverlay } from './components/WaitingLobbyOverlay';
import {
  buildPreMoveIntent,
  evaluatePreMoveOnMyTurn,
  makeHypotheticalMyTurnState,
  type PreMoveIntent,
} from './preMove';

export interface LorenzoBoardProps extends BoardProps<GameState> {
  playerDisplayName: string;
  isSpectator?: boolean;
  serverUrl?: string;
  hostCredentials?: string;
  onSwitchSession?: (next: {
    matchID: string;
    playerID: string;
    credentials: string;
    playerName: string;
  }) => void;
  onLeave: (phase?: GamePhase) => void;
}

function getHighlightForTarget(
  highlights: ReturnType<typeof scanBoardHighlights>,
  target: ActionTarget
): SpaceHighlight | undefined {
  if (!highlights) return undefined;
  switch (target.type) {
    case 'tower':
      return target.color === 'special'
        ? highlights.specialTower?.[target.floor - 1]
        : highlights.towers[target.color][target.floor - 1];
    case 'harvest':
      return target.isMulti ? highlights.harvestMulti : highlights.harvestSingle;
    case 'production':
      return target.isMulti
        ? highlights.productionMulti
        : highlights.productionSingle;
    case 'market':
      return highlights.market[target.slotIndex];
    case 'council':
      return highlights.council;
    case 'leader_space':
      return highlights.leaderSpaces?.[target.leaderId];
  }
}

export const LorenzoBoard: React.FC<LorenzoBoardProps> = ({
  G,
  moves,
  playerID,
  matchID,
  credentials,
  matchData,
  isConnected,
  playerDisplayName,
  isSpectator: isSpectatorProp,
  serverUrl,
  hostCredentials,
  onSwitchSession,
  onLeave,
}) => {
  const isSpectator = Boolean(isSpectatorProp) || playerID == null;
  const myPlayerID = isSpectator ? '__spectator__' : playerID;
  const me = isSpectator ? undefined : G.players[myPlayerID];
  const hostPlayerId = getHostPlayerId(G);

  const [selectedWorker, setSelectedWorker] = useState<DieColor | null>(null);
  const [draggingPawn, setDraggingPawn] = useState<DieColor | null>(null);
  const [hoveredDropTarget, setHoveredDropTarget] =
    useState<ActionTarget | null>(null);
  const [activeDraft, setActiveDraft] = useState<ActionDraft | null>(null);
  const [errorReasons, setErrorReasons] = useState<string[]>([]);
  const [hoveredCard, setHoveredCard] = useState<CardDefinition | null>(null);
  const [pinnedLogCard, setPinnedLogCard] = useState<CardDefinition | null>(null);

  useEffect(() => {
    if (errorReasons.length === 0) return;
    const timer = window.setTimeout(() => {
      setErrorReasons([]);
    }, 5000);
    return () => window.clearTimeout(timer);
  }, [errorReasons]);
  const [hoveredExcomm, setHoveredExcomm] =
    useState<ExcommunicationTile | null>(null);
  const [showInfoDrawer, setShowInfoDrawer] = useState<boolean>(false);
  const [showSpecialTokens, setShowSpecialTokens] = useState<boolean>(false);
  const [adaptationRevealDismissed, setAdaptationRevealDismissed] =
    useState<boolean>(() => {
      try {
        return sessionStorage.getItem(`lorenzo_adapt_seen_${matchID}`) === '1';
      } catch {
        return false;
      }
    });
  const [showOpponentPanel, setShowOpponentPanel] = useState<boolean>(() => {
    try {
      return localStorage.getItem('lorenzo_opponent_panel_open_v1') === '1';
    } catch {
      return false;
    }
  });

  const setOpponentPanelOpen = (next: boolean | ((v: boolean) => boolean)) => {
    setShowOpponentPanel((prev) => {
      const resolved = typeof next === 'function' ? next(prev) : next;
      try {
        localStorage.setItem(
          'lorenzo_opponent_panel_open_v1',
          resolved ? '1' : '0'
        );
      } catch {
        // ignore storage errors
      }
      return resolved;
    });
  };

  useEffect(() => {
    if (!showInfoDrawer) setPinnedLogCard(null);
  }, [showInfoDrawer]);

  useEffect(() => {
    if (!pinnedLogCard) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPinnedLogCard(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pinnedLogCard]);
  const [showRulebook, setShowRulebook] = useState<boolean>(false);
  const [showLeaderTray, setShowLeaderTray] = useState<boolean>(false);
  const [spectatorCount, setSpectatorCount] = useState<number>(
    isSpectator ? 1 : 0
  );
  const [autoFollowActive, setAutoFollowActive] = useState<boolean>(true);
  const [viewedPlayerID, setViewedPlayerID] = useState<string>(
    () => G.turnOrder[0] ?? '0'
  );
  const [botBusy, setBotBusy] = useState<boolean>(false);
  const [rematchBusy, setRematchBusy] = useState<boolean>(false);
  const [botError, setBotError] = useState<string>('');

  useEffect(() => {
    if (!botError) return;
    const timer = window.setTimeout(() => {
      setBotError('');
    }, 5000);
    return () => window.clearTimeout(timer);
  }, [botError]);
  const [botThinkDelayMs, setBotThinkDelayMs] = useState<number>(3000);
  const [recentBotTarget, setRecentBotTarget] = useState<ActionTarget | null>(
    null
  );
  const [preMove, setPreMove] = useState<PreMoveIntent | null>(null);
  const [preMoveAutoEndTurn, setPreMoveAutoEndTurn] = useState<boolean>(() => {
    try {
      const saved = window.localStorage.getItem('lorenzo:preMoveAutoEndTurn');
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });
  const handleTogglePreMoveAutoEndTurn = useCallback(() => {
    setPreMoveAutoEndTurn((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('lorenzo:preMoveAutoEndTurn', String(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);
  const [preMovePausedForLeader, setPreMovePausedForLeader] =
    useState<boolean>(false);
  const [preMoveNotice, setPreMoveNotice] = useState<{
    tone: 'info' | 'warning';
    text: string;
  } | null>(null);
  const lastPreMoveTurnKeyRef = useRef<string | null>(null);
  const lastBotLogIdRef = useRef<string | null>(null);
  const syncedNameRef = useRef<boolean>(false);
  const wasJoinedInLobbyRef = useRef<boolean>(false);
  const prevPhaseRef = useRef(G.phase);
  const prevRoundRef = useRef(G.round);
  const [showSkipReminder, setShowSkipReminder] = useState<boolean>(false);
  const [skipReminderDismissed, setSkipReminderDismissed] =
    useState<boolean>(false);
  const [showEndTurnReminder, setShowEndTurnReminder] =
    useState<boolean>(false);

  const canVoluntarySkip =
    !isSpectator &&
    G.phase === 'ACTION' &&
    G.pendingActions.length === 0 &&
    !G.turnMainActionDone &&
    G.turnOrder[G.currentPlayerIndex] === myPlayerID &&
    !canEnterCouncilPalace(G, myPlayerID);

  const hasInHandLeaders = Boolean(
    me?.leaders.some((l) => l.status === 'in_hand')
  );

  // 無法進入議會宮殿時，停留 8 秒未操作則浮出醒目提醒
  useEffect(() => {
    setShowSkipReminder(false);
    setSkipReminderDismissed(false);
    if (!canVoluntarySkip) return;
    const timer = window.setTimeout(() => {
      setShowSkipReminder(true);
    }, 8000);
    return () => window.clearTimeout(timer);
  }, [canVoluntarySkip, G.round, G.currentPlayerIndex]);

  // 已放完棋子但 10 秒未按結束回合時，加強提醒下方結束回合鈕
  const isWaitingEndTurn =
    !isSpectator &&
    G.phase === 'ACTION' &&
    G.turnMainActionDone &&
    G.pendingActions.length === 0 &&
    G.turnOrder[G.currentPlayerIndex] === myPlayerID;

  useEffect(() => {
    setShowEndTurnReminder(false);
    if (!isWaitingEndTurn) return;
    const timer = window.setTimeout(() => {
      setShowEndTurnReminder(true);
    }, 10000);
    return () => window.clearTimeout(timer);
  }, [isWaitingEndTurn, G.round, G.currentPlayerIndex]);

  const [ceremonyQueue, setCeremonyQueue] = useState<CeremonyStep[]>([]);
  const handleAdvanceCeremony = useCallback(
    () => setCeremonyQueue((q) => q.slice(1)),
    []
  );
  const handleSkipCeremony = useCallback(() => setCeremonyQueue([]), []);

  const apiBaseUrl = useMemo(
    () =>
      serverUrl ||
      (import.meta.env.PROD && typeof window !== 'undefined'
        ? window.location.origin
        : `http://${
            typeof window !== 'undefined'
              ? window.location.hostname
              : 'localhost'
          }:8000`),
    [serverUrl]
  );

  // 定期查詢房間目前的即時觀戰人數（大廳與頂部列同步顯示）
  useEffect(() => {
    if (!matchID) return;
    let cancelled = false;

    const fetchSpectatorCount = async () => {
      try {
        const res = await fetch(
          `${apiBaseUrl}/api/matches/${encodeURIComponent(matchID)}/spectators`
        );
        if (!res.ok) return;
        const data = (await res.json()) as { count?: number };
        if (!cancelled && typeof data.count === 'number') {
          setSpectatorCount(
            Math.max(data.count, isSpectator && isConnected ? 1 : 0)
          );
        }
      } catch {
        // 忽略短暫網路波動，維持前次顯示值
      }
    };

    fetchSpectatorCount();
    const initialFollowUp = window.setTimeout(fetchSpectatorCount, 800);
    const interval = window.setInterval(fetchSpectatorCount, 4000);

    return () => {
      cancelled = true;
      window.clearTimeout(initialFollowUp);
      window.clearInterval(interval);
    };
  }, [apiBaseUrl, matchID, isSpectator, isConnected]);

  // 偵測開局儀式與換輪時機，依序播放：抽順位 → 抽絕罰 → (倒序選板塊 → 領袖輪抽) → 擲骰子 → 遊戲開始
  useEffect(() => {
    const prevPhase = prevPhaseRef.current;
    const prevRound = prevRoundRef.current;

    if (prevPhase === 'LOBBY' && G.phase === 'SETUP_DRAFT') {
      setCeremonyQueue(['TURN_ORDER', 'EXCOMMUNICATION']);
    } else if (prevPhase === 'LOBBY' && G.phase === 'ACTION') {
      setCeremonyQueue(['TURN_ORDER', 'EXCOMMUNICATION', 'DICE_ROLL']);
    } else if (prevPhase === 'SETUP_DRAFT' && G.phase === 'ACTION') {
      setCeremonyQueue(['DICE_ROLL']);
    } else if (G.phase === 'ACTION' && G.round > prevRound) {
      setCeremonyQueue(['DICE_ROLL']);
    }

    prevPhaseRef.current = G.phase;
    prevRoundRef.current = G.round;
  }, [G.phase, G.round]);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 6 },
    })
  );

  // 防呆：避免拖曳中斷（失焦、切頁、指標在視窗外放開或階段切換）導致 draggingPawn 卡死
  useEffect(() => {
    if (!draggingPawn) return;

    let releaseTimer: number | null = null;
    const clearDragState = () => {
      setDraggingPawn(null);
      setHoveredDropTarget(null);
    };
    const scheduleClearDragState = () => {
      if (releaseTimer !== null) window.clearTimeout(releaseTimer);
      releaseTimer = window.setTimeout(clearDragState, 0);
    };
    const handleVisibilityChange = () => {
      if (document.hidden) clearDragState();
    };

    window.addEventListener('blur', clearDragState);
    window.addEventListener('pointerup', scheduleClearDragState);
    window.addEventListener('pointercancel', scheduleClearDragState);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      if (releaseTimer !== null) window.clearTimeout(releaseTimer);
      window.removeEventListener('blur', clearDragState);
      window.removeEventListener('pointerup', scheduleClearDragState);
      window.removeEventListener('pointercancel', scheduleClearDragState);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [draggingPawn]);

  useEffect(() => {
    if (!draggingPawn) return;
    const pawnAvailable = me ? me.availableWorkers.includes(draggingPawn) : false;
    if (G.phase !== 'ACTION' || !pawnAvailable) {
      setDraggingPawn(null);
      setHoveredDropTarget(null);
    }
  }, [draggingPawn, G.phase, G.round, me]);

  useEffect(() => {
    if (isSpectator) return;

    const alreadyJoined = G.joinedPlayerIds?.includes(myPlayerID) ?? false;
    if (alreadyJoined) {
      wasJoinedInLobbyRef.current = true;
    }

    // 若非房主在等待大廳中曾入座，但後來被房主踢除，自動離開房間回到大廳（不自動重連搶位）
    if (
      G.phase === 'LOBBY' &&
      myPlayerID !== hostPlayerId &&
      wasJoinedInLobbyRef.current &&
      !alreadyJoined
    ) {
      onLeave('LOBBY');
      return;
    }

    // 若原玩家重連回到原本被 AI 接管的席位，作為安全網立即釋放 AI 控制權
    if (
      me?.botTakenOver &&
      G.phase !== 'GAME_OVER' &&
      typeof moves.releaseBotControl === 'function'
    ) {
      moves.releaseBotControl();
    }

    if (
      me &&
      !syncedNameRef.current &&
      typeof moves.syncPlayerName === 'function'
    ) {
      syncedNameRef.current = true;
      moves.syncPlayerName(playerDisplayName || me.name);
    }
  }, [
    isSpectator,
    playerDisplayName,
    me,
    moves,
    G.joinedPlayerIds,
    G.phase,
    myPlayerID,
    hostPlayerId,
    onLeave,
  ]);

  useEffect(() => {
    if (!me) return;
    if (
      selectedWorker === null ||
      !me.availableWorkers.includes(selectedWorker)
    ) {
      setSelectedWorker(me.availableWorkers[0] ?? null);
    }
  }, [me, selectedWorker]);

  const activePlayerId =
    G.phase === 'ACTION'
      ? G.pendingActions.length > 0
        ? G.pendingActions[0].playerId
        : G.turnOrder[G.currentPlayerIndex]
      : G.phase === 'VATICAN_REPORT'
      ? G.turnOrder.find((id) => !G.vaticanResolvedPlayers.includes(id)) ?? null
      : null;

  const effectiveViewedPlayerID = isSpectator
    ? autoFollowActive && activePlayerId && G.players[activePlayerId]
      ? activePlayerId
      : G.players[viewedPlayerID]
      ? viewedPlayerID
      : G.turnOrder[0] ?? '0'
    : myPlayerID;

  const isMyActionTurn =
    !isSpectator &&
    G.phase === 'ACTION' &&
    G.pendingActions.length === 0 &&
    !G.turnMainActionDone &&
    G.turnOrder[G.currentPlayerIndex] === myPlayerID;

  // 輪到自己需要行動／抉擇時：播放極輕柔木棋提示音 ＋ 切換瀏覽器分頁標題提醒
  const isMyTurnToActNow =
    !isSpectator &&
    ceremonyQueue.length === 0 &&
    (isMyActionTurn ||
      (G.phase === 'ACTION' &&
        G.turnMainActionDone &&
        G.turnOrder[G.currentPlayerIndex] === myPlayerID) ||
      (G.pendingActions.length > 0 &&
        G.pendingActions[0].playerId === myPlayerID) ||
      (G.phase === 'VATICAN_REPORT' &&
        G.pendingActions.some(
          (pa) => pa.type === 'VATICAN_DECISION' && pa.playerId === myPlayerID
        )) ||
      (G.phase === 'SETUP_DRAFT' &&
        Boolean(
          G.setupDraft &&
            ((G.setupDraft.stage === 'BONUS_TILE' &&
              G.setupDraft.bonusTileOrder[G.setupDraft.bonusTileTurnIndex] ===
                myPlayerID) ||
              (G.setupDraft.stage === 'LEADERS' &&
                G.setupDraft.leaderPendingPicks[myPlayerID] === null))
        )));

  const prevMyTurnToActRef = useRef<boolean>(false);
  useEffect(() => {
    if (isMyTurnToActNow && !prevMyTurnToActRef.current) {
      playSoftWoodTap();
    }
    prevMyTurnToActRef.current = isMyTurnToActNow;
  }, [isMyTurnToActNow]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const defaultTitle = '輝煌的羅倫佐 · Lorenzo il Magnifico';
    if (!isMyTurnToActNow) {
      document.title = defaultTitle;
      return;
    }

    const frames = [
      '🔔【輪到你！】輝煌的羅倫佐',
      '⚡【請行動！】輝煌的羅倫佐',
    ];
    let frameIdx = 0;
    document.title = frames[0];
    const timer = window.setInterval(() => {
      frameIdx = (frameIdx + 1) % frames.length;
      document.title = frames[frameIdx];
    }, 850);

    return () => {
      window.clearInterval(timer);
      document.title = defaultTitle;
    };
  }, [isMyTurnToActNow]);

  const canPreMove =
    !isSpectator &&
    G.phase === 'ACTION' &&
    !isMyActionTurn &&
    (me?.availableWorkers.length ?? 0) > 0;

  // 提示條自動淡出
  useEffect(() => {
    if (!preMoveNotice) return;
    const timer = window.setTimeout(() => setPreMoveNotice(null), 5000);
    return () => window.clearTimeout(timer);
  }, [preMoveNotice]);

  // 換輪、離開 ACTION 階段或預約的棋子已不存在時，自動清除預約
  useEffect(() => {
    if (!preMove) return;
    if (
      G.phase !== 'ACTION' ||
      !me ||
      !me.availableWorkers.includes(preMove.workerColor)
    ) {
      setPreMove(null);
      setPreMovePausedForLeader(false);
    }
  }, [G.phase, G.round, me, preMove]);

  useEffect(() => {
    if (!isMyActionTurn && !canPreMove && activeDraft !== null) {
      setActiveDraft(null);
    }
  }, [isMyActionTurn, canPreMove, activeDraft]);

  // 輪到自己行動時，自動驗證並執行預約（若遇漲價／被搶格則自動取消並提示；若有可用領袖則暫停）
  useEffect(() => {
    if (!isMyActionTurn || !preMove || !me) {
      if (!isMyActionTurn) {
        setPreMovePausedForLeader(false);
        lastPreMoveTurnKeyRef.current = null;
      }
      return;
    }

    const turnKey = `${G.round}:${G.currentPlayerIndex}:${G.actionLog.length}:${me.availableWorkers.length}`;
    if (lastPreMoveTurnKeyRef.current === turnKey) {
      return;
    }
    lastPreMoveTurnKeyRef.current = turnKey;

    const evalRes = evaluatePreMoveOnMyTurn(G, myPlayerID, preMove);
    if (evalRes.status === 'execute') {
      const label = preMove.targetLabel;
      setPreMove(null);
      setPreMovePausedForLeader(false);
      setActiveDraft(null);
      moves.placeWorker(evalRes.draft, { autoEndTurn: preMoveAutoEndTurn });
      setPreMoveNotice({
        tone: 'info',
        text: `已自動執行預約行動：${label}`,
      });
    } else if (evalRes.status === 'paused_for_leader') {
      setPreMovePausedForLeader(true);
      setPreMoveNotice({
        tone: 'warning',
        text: evalRes.reason,
      });
    } else {
      setPreMove(null);
      setPreMovePausedForLeader(false);
      setPreMoveNotice({
        tone: 'warning',
        text: `預約已取消：${evalRes.reason}`,
      });
    }
  }, [
    isMyActionTurn,
    preMove,
    preMoveAutoEndTurn,
    me,
    G,
    myPlayerID,
    moves,
  ]);

  const handleExecutePreMoveNow = () => {
    if (!isMyActionTurn || !preMove) return;
    const evalRes = evaluatePreMoveOnMyTurn(G, myPlayerID, preMove, {
      skipLeaderPause: true,
    });
    if (evalRes.status === 'execute') {
      const label = preMove.targetLabel;
      setPreMove(null);
      setPreMovePausedForLeader(false);
      setActiveDraft(null);
      moves.placeWorker(evalRes.draft, { autoEndTurn: preMoveAutoEndTurn });
      setPreMoveNotice({
        tone: 'info',
        text: `已執行預約行動：${label}`,
      });
    } else if (evalRes.status === 'cancelled') {
      setPreMove(null);
      setPreMovePausedForLeader(false);
      setPreMoveNotice({
        tone: 'warning',
        text: `預約已取消：${evalRes.reason}`,
      });
    }
  };

  const handleCancelPreMove = () => {
    setPreMove(null);
    setPreMovePausedForLeader(false);
  };

  // 電腦剛落子時，於主圖板短暫高亮該格子 2.2 秒，讓人類玩家清楚追蹤局勢
  useEffect(() => {
    const lp = G.lastPlacement;
    if (!lp) return;
    if (lp.logId === lastBotLogIdRef.current) return;
    lastBotLogIdRef.current = lp.logId;
    if (!G.players[lp.playerId]?.isBot) {
      setRecentBotTarget(null);
      return;
    }
    setRecentBotTarget(lp.target);
    const timer = window.setTimeout(() => {
      setRecentBotTarget(null);
    }, 2200);
    return () => window.clearTimeout(timer);
  }, [G.lastPlacement, G.players]);

  // 同步場上電腦現有思考速度設定
  useEffect(() => {
    for (const p of Object.values(G.players)) {
      if (p.isBot && typeof p.botConfig?.thinkDelayMs === 'number') {
        setBotThinkDelayMs(p.botConfig.thinkDelayMs);
        break;
      }
    }
  }, [G.players]);

  const resolvedServerUrl = useMemo(() => {
    if (serverUrl) return serverUrl;
    const host =
      typeof window !== 'undefined' ? window.location.hostname : 'localhost';
    return `http://${host}:8000`;
  }, [serverUrl]);

  const callBotApi = async (
    path: string,
    method: 'POST' | 'PATCH' | 'DELETE',
    body?: Record<string, unknown>
  ) => {
    if (!hostCredentials) {
      setBotError('缺少房主認證資訊，請重新進入房間');
      return false;
    }
    setBotBusy(true);
    setBotError('');
    try {
      const res = await fetch(`${resolvedServerUrl}${path}`, {
        method,
        headers: {
          'Content-Type': 'application/json',
          'x-host-credentials': hostCredentials,
        },
        body: body ? JSON.stringify(body) : undefined,
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setBotError(data.error ?? `操作失敗 (HTTP ${res.status})`);
        return false;
      }
      return true;
    } catch (err) {
      setBotError(
        `無法連線至電腦管理服務：${
          err instanceof Error ? err.message : String(err)
        }`
      );
      return false;
    } finally {
      setBotBusy(false);
    }
  };

  const handleAddBot = (seatId: string) => {
    void callBotApi(`/bot-api/matches/${matchID}/bots`, 'POST', {
      seatId,
      difficulty: 'standard',
      archetype: 'random',
      thinkDelayMs: botThinkDelayMs,
    });
  };

  const handleFillBots = () => {
    void callBotApi(`/bot-api/matches/${matchID}/bots/fill`, 'POST', {
      difficulty: 'standard',
      archetype: 'random',
      thinkDelayMs: botThinkDelayMs,
    });
  };

  const handleUpdateBot = (
    targetPlayerID: string,
    patch: {
      difficulty?: BotDifficulty;
      archetype?: BotArchetype | 'random';
      thinkDelayMs?: number;
    }
  ) => {
    void callBotApi(
      `/bot-api/matches/${matchID}/bots/${targetPlayerID}`,
      'PATCH',
      patch
    );
  };

  const handleRemoveBot = (targetPlayerID: string) => {
    void callBotApi(
      `/bot-api/matches/${matchID}/bots/${targetPlayerID}`,
      'DELETE'
    );
  };

  const handleChangeBotSpeed = (nextDelayMs: number) => {
    setBotThinkDelayMs(nextDelayMs);
    const botIds = G.turnOrder.filter((id) => G.players[id]?.isBot);
    if (botIds.length === 0 || !hostCredentials) return;
    void (async () => {
      setBotBusy(true);
      setBotError('');
      try {
        for (const bid of botIds) {
          await fetch(
            `${resolvedServerUrl}/bot-api/matches/${matchID}/bots/${bid}`,
            {
              method: 'PATCH',
              headers: {
                'Content-Type': 'application/json',
                'x-host-credentials': hostCredentials,
              },
              body: JSON.stringify({ thinkDelayMs: nextDelayMs }),
            }
          );
        }
      } catch (err) {
        setBotError(
          `更新電腦速度失敗：${err instanceof Error ? err.message : String(err)}`
        );
      } finally {
        setBotBusy(false);
      }
    })();
  };

  const activeWorkerForScan = draggingPawn ?? selectedWorker;

  const boardHighlights = useMemo(() => {
    if (!activeWorkerForScan) return null;
    if (isMyActionTurn) {
      return scanBoardHighlights(G, myPlayerID, activeWorkerForScan);
    }
    if (canPreMove) {
      return scanBoardHighlights(
        makeHypotheticalMyTurnState(G, myPlayerID),
        myPlayerID,
        activeWorkerForScan
      );
    }
    return null;
  }, [G, isMyActionTurn, canPreMove, myPlayerID, activeWorkerForScan]);

  const openDraftForTarget = (
    workerColor: DieColor,
    target: ActionTarget,
    suggestedServants = 0
  ) => {
    if (!me) return;
    setErrorReasons([]);
    setActiveDraft({
      workerColor,
      target,
      servantsSpent: Math.min(me.resources.servant, suggestedServants),
      ventureCostChoice: 'resource',
    });
  };

  const handleSelectTarget = (target: ActionTarget, suggestedServants = 0) => {
    if (isSpectator || !me) return;
    if (!isMyActionTurn && !canPreMove) {
      setErrorReasons(['目前階段無法放置或預約家族成員']);
      return;
    }
    if (!selectedWorker) {
      setErrorReasons(['你本輪已經沒有可用的家族成員']);
      return;
    }
    openDraftForTarget(selectedWorker, target, suggestedServants);
  };

  const handleDragStart = (event: DragStartEvent) => {
    if (isSpectator) return;
    const pawn = dragIdToPawn(String(event.active.id));
    if (!pawn) return;
    setDraggingPawn(pawn);
    setSelectedWorker(pawn);
    setActiveDraft(null);
    setErrorReasons([]);
  };

  const handleDragOver = (event: DragOverEvent) => {
    if (!event.over) {
      setHoveredDropTarget(null);
      return;
    }
    setHoveredDropTarget(dropIdToTarget(String(event.over.id)));
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const pawn = draggingPawn ?? dragIdToPawn(String(event.active.id));
    setDraggingPawn(null);
    setHoveredDropTarget(null);

    if (!pawn || !event.over || (!isMyActionTurn && !canPreMove)) return;
    const target = dropIdToTarget(String(event.over.id));
    if (!target) return;

    const hl = getHighlightForTarget(boardHighlights, target);
    if (hl?.status === 'gray') {
      setErrorReasons(
        hl.reasons.length > 0 ? hl.reasons : ['此行動格目前無法放置該棋子']
      );
      return;
    }

    if (target.type === 'leader_space') {
      setShowLeaderTray(false);
    }
    const suggested =
      hl?.status === 'yellow' && hl.minServantsNeeded !== null
        ? hl.minServantsNeeded
        : 0;
    openDraftForTarget(pawn, target, suggested);
  };

  // 領袖抽屜展開時，拖曳碰撞偵測強制僅感應抽屜內的專屬行動格，絕不穿透到背後高塔牌
  const customCollisionDetection: CollisionDetection = (args) => {
    if (showLeaderTray) {
      const leaderContainers = args.droppableContainers.filter((c) =>
        String(c.id).startsWith('leader:')
      );
      const hits = pointerWithin({
        ...args,
        droppableContainers: leaderContainers,
      });
      if (hits.length > 0) return hits;
      return rectIntersection({
        ...args,
        droppableContainers: leaderContainers,
      });
    }
    const pointerHits = pointerWithin(args);
    return pointerHits.length > 0 ? pointerHits : rectIntersection(args);
  };

  const handleConfirmDraft = (overrideDraft?: ActionDraft) => {
    const finalDraft = overrideDraft ?? activeDraft;
    if (!finalDraft) return;
    if (!isMyActionTurn && canPreMove) {
      const built = buildPreMoveIntent(G, myPlayerID, finalDraft);
      if (!built.ok) {
        setErrorReasons(built.reasons);
        return;
      }
      setErrorReasons([]);
      setPreMove(built.intent);
      setPreMovePausedForLeader(false);
      setActiveDraft(null);
      setPreMoveNotice({
        tone: 'info',
        text: `已預約行動：${built.intent.targetLabel}（輪到你時將自動驗證並執行）`,
      });
      return;
    }

    const validation = validateAction(G, myPlayerID, finalDraft);
    if (!validation.isValid) {
      setErrorReasons(validation.reasons);
      return;
    }
    setErrorReasons([]);
    setPreMove(null);
    setPreMovePausedForLeader(false);
    moves.placeWorker(finalDraft);
    setActiveDraft(null);
  };

  const handleChoosePrivilege = (choices: CouncilPrivilegeOptionId[]) => {
    setErrorReasons([]);
    moves.chooseCouncilPrivilege(choices);
  };

  const handleResolveBonusTower = (selection: BonusTowerSelection) => {
    setErrorReasons([]);
    moves.resolveBonusTowerAction(selection);
  };

  const handleResolveBonusHarvest = (selection: { servantsSpent: number }) => {
    setErrorReasons([]);
    moves.resolveBonusHarvest(selection);
  };

  const handleResolveBonusProduction = (selection: {
    servantsSpent: number;
    productionChoices?: Record<string, number | null>;
  }) => {
    setErrorReasons([]);
    moves.resolveBonusProduction(selection);
  };

  const handleDeclinePending = () => {
    setErrorReasons([]);
    moves.declinePendingAction();
  };

  const handleUndoMainAction = () => {
    setErrorReasons([]);
    moves.undoMainAction();
  };

  const handleVaticanDecision = (supportChurch: boolean) => {
    setErrorReasons([]);
    moves.vaticanDecision(supportChurch);
  };

  const handlePassTurn = () => {
    setErrorReasons([]);
    setActiveDraft(null);
    moves.passTurn();
  };

  const handleToggleLobbyAdvanced = (useAdvanced: boolean) => {
    setErrorReasons([]);
    moves.setLobbyAdvancedRules(useAdvanced);
  };

  const handleStartMatch = () => {
    setErrorReasons([]);
    moves.startMatch();
  };

  const handleCreateRematch = async () => {
    if (!onSwitchSession || rematchBusy) return;
    setRematchBusy(true);
    try {
      const lobbyClient = new LobbyClient({ server: apiBaseUrl });
      const { matchID: newMatchID } = await lobbyClient.createMatch(
        LORENZO_GAME_NAME,
        {
          numPlayers: G.turnOrder.length,
          setupData: {
            useAdvancedRules: G.settings.useAdvancedRules,
            useHousesOfRenaissance: Boolean(G.settings.useHousesOfRenaissance),
            leaderDeckMode: G.settings.leaderDeckMode,
            startInLobby: true,
          },
        }
      );
      const trimmedName = playerDisplayName.trim() || '房主';
      const { playerCredentials } = await lobbyClient.joinMatch(
        LORENZO_GAME_NAME,
        newMatchID,
        {
          playerID: '0',
          playerName: trimmedName,
        }
      );
      moves.setRematchMatchId(newMatchID);
      onSwitchSession({
        matchID: newMatchID,
        playerID: '0',
        credentials: playerCredentials,
        playerName: trimmedName,
      });
    } catch (err) {
      setErrorReasons([
        `建立新局失敗：${err instanceof Error ? err.message : String(err)}`,
      ]);
    } finally {
      setRematchBusy(false);
    }
  };

  const handleJoinRematch = async (targetMatchId: string) => {
    if (!onSwitchSession || rematchBusy) return;
    setRematchBusy(true);
    try {
      const lobbyClient = new LobbyClient({ server: apiBaseUrl });
      const match = await lobbyClient.getMatch(
        LORENZO_GAME_NAME,
        targetMatchId
      );
      const openSeat = match.players.find((p) => !p.name);
      if (!openSeat) {
        setErrorReasons(['新房間已滿員，請返回大廳加入或觀戰']);
        return;
      }
      const seatId = String(openSeat.id);
      const trimmedName = playerDisplayName.trim() || '訪客玩家';
      const { playerCredentials } = await lobbyClient.joinMatch(
        LORENZO_GAME_NAME,
        targetMatchId,
        {
          playerID: seatId,
          playerName: trimmedName,
        }
      );
      onSwitchSession({
        matchID: targetMatchId,
        playerID: seatId,
        credentials: playerCredentials,
        playerName: trimmedName,
      });
    } catch (err) {
      setErrorReasons([
        `加入新局失敗：${err instanceof Error ? err.message : String(err)}`,
      ]);
    } finally {
      setRematchBusy(false);
    }
  };

  const handleLeaveBoard = () => {
    if (
      !isSpectator &&
      G.phase === 'LOBBY' &&
      typeof moves.leaveLobbySeat === 'function'
    ) {
      moves.leaveLobbySeat();
      window.setTimeout(() => {
        onLeave('LOBBY');
      }, 80);
      return;
    }
    onLeave(G.phase);
  };

  const handleKickLobbyPlayer = async (targetPlayerId: string) => {
    if (isSpectator || myPlayerID !== hostPlayerId) return;
    setErrorReasons([]);
    try {
      await fetch(`${apiBaseUrl}/api/lobby/kick`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          matchID,
          hostPlayerID: myPlayerID,
          hostCredentials: credentials ?? '',
          targetPlayerID: targetPlayerId,
        }),
      });
    } catch {
      // 即使 REST 釋放異常，仍嘗試同步清除遊戲狀態席位
    }
    moves.kickLobbyPlayer(targetPlayerId);
  };

  const handleSelectBonusTile = (
    tileId: string,
    side?: 'advanced' | 'basic'
  ) => {
    setErrorReasons([]);
    moves.selectPersonalBonusTile(tileId, side);
  };

  const handlePickDraftLeader = (leaderId: string) => {
    setErrorReasons([]);
    moves.pickDraftLeader(leaderId);
  };

  const handlePlayLeader = (
    leaderId: string,
    options?: { copiedLeaderId?: string }
  ) => {
    setErrorReasons([]);
    moves.playLeader(leaderId, options);
  };

  const handleActivateLeader = (
    leaderId: string,
    options?: { dieColor?: ColoredDie }
  ) => {
    setErrorReasons([]);
    moves.activateLeader(leaderId, options);
  };

  const handleDiscardLeader = (leaderId: string) => {
    setErrorReasons([]);
    moves.discardLeader(leaderId);
  };

  const handleEndTurnAfterMain = () => {
    setErrorReasons([]);
    setShowLeaderTray(false);
    moves.endTurnAfterMainAction();
  };

  const hoveredHighlight = hoveredDropTarget
    ? getHighlightForTarget(boardHighlights, hoveredDropTarget)
    : undefined;

  // 等待大廳、開局儀式與第 1 輪擲骰完成前隱藏 TopBar，直到遊戲正式開始才顯示
  const isPreGameOverlay =
    G.phase === 'LOBBY' ||
    G.phase === 'SETUP_DRAFT' ||
    (G.round === 1 && ceremonyQueue.length > 0);

  // 主桌面等比例縮放（1620 寬度基準含加寬左側玩家欄 ＋ 自動偵測實際內容高度）＋ 動態量測頂底 HUD 高度
  const STAGE_W = G.settings.useHousesOfRenaissance ? 1930 : 1636;
  const stageViewportRef = useRef<HTMLDivElement | null>(null);
  const stageContentRef = useRef<HTMLDivElement | null>(null);
  const topBarWrapRef = useRef<HTMLDivElement | null>(null);
  const trayWrapRef = useRef<HTMLDivElement | null>(null);
  const trayDensity = useTrayDensity();
  const { scale: stageScale, contentHeight: stageContentHeight } = useStageScale(
    stageViewportRef,
    stageContentRef,
    STAGE_W
  );
  const { topBarHeight, trayHeight } = useLayoutChromeHeights(
    topBarWrapRef,
    trayWrapRef,
    !isPreGameOverlay
  );

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={customCollisionDetection}
      onDragStart={handleDragStart}
      onDragOver={handleDragOver}
      onDragEnd={handleDragEnd}
      onDragCancel={() => {
        setDraggingPawn(null);
        setHoveredDropTarget(null);
      }}
    >
      <div
        className="h-[100dvh] w-screen tabletop-wood flex flex-col relative overflow-hidden"
        style={
          {
            '--topbar-h': `${topBarHeight}px`,
            '--tray-h': `${trayHeight}px`,
          } as React.CSSProperties
        }
      >
        {/* 四角文藝復興金色邊框裝飾（還原範例圖 A 桌面雕花角飾） */}
        <div className="pointer-events-none fixed inset-2 border border-[#d6b272]/25 rounded-sm z-0" />

        {!isPreGameOverlay && (
          <div ref={topBarWrapRef} className="shrink-0 relative z-30">
          <TopBar
            G={G}
            matchID={matchID}
            density={trayDensity}
            stageWidthPx={Math.round(STAGE_W * stageScale)}
            isConnected={isConnected}
            isSpectator={isSpectator}
            spectatorCount={spectatorCount}
            showOpponentPanel={showOpponentPanel}
            showInfoDrawer={showInfoDrawer}
            showRulebook={showRulebook}
            onToggleOpponentPanel={() => setOpponentPanelOpen((v) => !v)}
            onToggleInfoDrawer={() => {
              setShowRulebook(false);
              setShowInfoDrawer((v) => !v);
            }}
            onToggleRulebook={() => {
              setShowInfoDrawer(false);
              setShowRulebook((v) => !v);
            }}
            onLeave={handleLeaveBoard}
          />
          </div>
        )}

        {/* 行動預約提示已統一整合至下方橡木托盤（PersonalBoard notice） */}

        {/* 無法進入議會宮殿且停留 8 秒未操作時，浮出無暗底醒目提醒卡片 */}
        <AnimatePresence>
          {canVoluntarySkip &&
            showSkipReminder &&
            !skipReminderDismissed &&
            !showLeaderTray &&
            ceremonyQueue.length === 0 && (
              <div className="fixed inset-0 z-30 flex items-center justify-center p-4 pointer-events-none">
                <motion.div
                  initial={{ opacity: 0, scale: 0.92, y: 10 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.94, y: 8 }}
                  transition={{ duration: 0.18 }}
                  className="pointer-events-auto wood-tray rounded-2xl p-1.5 shadow-[0_18px_46px_rgba(12,5,2,0.85)] ring-2 ring-amber-300/90 max-w-md w-full max-h-[90dvh] overflow-y-auto"
                >
                  <div className="parchment-scroll rounded-xl px-4 py-3.5 space-y-3 text-center relative">
                    <button
                      type="button"
                      onClick={() => setSkipReminderDismissed(true)}
                      className="absolute top-2.5 right-2.5 p-1 rounded hover:bg-black/10 text-[#5c3c1e]"
                      title="暫時收起提醒"
                    >
                      <X className="w-4 h-4" />
                    </button>
                    <div className="flex items-center justify-center gap-2 text-[#78350f]">
                      <SkipForward className="w-5 h-5 text-[#b45309] shrink-0" />
                      <span className="text-sm font-black tracking-wide">
                        目前無法進入議會宮殿
                      </span>
                    </div>
                    <p className="text-xs font-bold text-[#4a2e19] leading-relaxed">
                      {hasInHandLeaders
                        ? '所有可用家族成員皆無法進入議會宮殿。你可以先棄置領袖卡換取議會特權，或直接棄置 1 枚成員跳過本回合。'
                        : '所有可用家族成員皆無法進入議會宮殿。你可以選擇棄置 1 枚成員跳過本回合，避免被迫消耗資源。'}
                    </p>
                    <div className="flex items-center justify-center gap-2.5 pt-0.5">
                      {hasInHandLeaders && (
                        <button
                          type="button"
                          onClick={() => {
                            setSkipReminderDismissed(true);
                            setShowLeaderTray(true);
                          }}
                          className="px-4 py-2 rounded-xl bg-gradient-to-b from-[#d4a02c] to-[#9a6b14] hover:from-[#e0ae38] hover:to-[#b07b18] border-2 border-[#3b2414] text-[#fff8e1] font-black text-xs inline-flex items-center gap-1.5 shadow-md transition"
                        >
                          <Crown className="w-4 h-4" />
                          開啟領袖卡
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={handlePassTurn}
                        className="px-5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 border-2 border-[#3b2414] text-[#2b170a] font-black text-xs inline-flex items-center gap-1.5 shadow-md transition"
                      >
                        <SkipForward className="w-4 h-4" />
                        跳過回合（棄 1 棋）
                      </button>
                    </div>
                  </div>
                </motion.div>
              </div>
            )}
        </AnimatePresence>

        {/* 已放置家族成員且超過閒置時間未按結束回合時，於畫面正中央顯示無暗底醒目提醒卡片 */}
        <AnimatePresence>
          {isMyActionTurn &&
            G.turnMainActionDone &&
            G.pendingActions.length === 0 &&
            showEndTurnReminder &&
            !showLeaderTray &&
            ceremonyQueue.length === 0 && (() => {
              const hasLeaderAction = hasPlayableOrActivatableLeader(G, myPlayerID);
              return (
                <div className="fixed inset-0 z-30 flex items-center justify-center p-4 pointer-events-none">
                  <motion.div
                    initial={{ opacity: 0, scale: 0.92, y: 10 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.94, y: 8 }}
                    transition={{ duration: 0.18 }}
                    className="pointer-events-auto wood-tray rounded-2xl p-1.5 shadow-[0_18px_46px_rgba(12,5,2,0.85)] ring-2 ring-[#fde047]/85 max-w-md w-full max-h-[90dvh] overflow-y-auto"
                  >
                    <div className="parchment-scroll rounded-xl px-4 py-3.5 space-y-3 text-center">
                      <div className="flex items-center justify-center gap-2 text-[#78350f]">
                        {hasLeaderAction ? (
                          <Crown className="w-5 h-5 text-[#c9881b] shrink-0" />
                        ) : (
                          <CheckCircle2 className="w-5 h-5 text-[#15803d] shrink-0" />
                        )}
                        <span className="text-sm font-black tracking-wide">
                          {hasLeaderAction
                            ? '尚有可發動或打出的領袖卡'
                            : '本回合尚未結束'}
                        </span>
                      </div>
                      <p className="text-xs font-semibold text-[#4b2e16] leading-relaxed">
                        {hasLeaderAction
                          ? '本回合已放置家族成員，你可以開啟領袖面板操作領袖卡，或直接結束回合交給下一位玩家。'
                          : '本回合已放置家族成員，確認無誤後請點擊「結束回合」交給下一位玩家。'}
                      </p>
                      <div className="flex items-center justify-center flex-wrap gap-2.5 pt-0.5">
                        {hasLeaderAction && (
                          <button
                            type="button"
                            onClick={() => setShowLeaderTray(true)}
                            className="px-4 py-2 rounded-xl bg-gradient-to-b from-[#6b3410] to-[#4a2208] hover:from-[#803f14] hover:to-[#5a290a] border-2 border-[#facc15] text-[#fef08a] font-black text-xs inline-flex items-center gap-1.5 shadow transition"
                          >
                            <Crown className="w-4 h-4" />
                            開啟領袖卡
                          </button>
                        )}
                        {G.canUndoMainAction && (
                          <button
                            type="button"
                            onClick={handleUndoMainAction}
                            className="px-4 py-2 rounded-xl bg-[#7f1d1d] hover:bg-[#991b1b] border-2 border-[#fca5a5] text-[#fef2f2] font-black text-xs inline-flex items-center gap-1.5 shadow transition"
                          >
                            <RotateCcw className="w-4 h-4" />
                            反悔重放
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={handleEndTurnAfterMain}
                          className="px-5 py-2 rounded-xl bg-[#15803d] hover:bg-[#166534] border-2 border-[#fde047] text-white font-black text-xs inline-flex items-center gap-1.5 shadow-md transition"
                        >
                          <CheckCircle2 className="w-4 h-4 text-[#fde047]" />
                          結束回合
                        </button>
                      </div>
                    </div>
                  </motion.div>
                </div>
              );
            })()}
        </AnimatePresence>

        {/* 全幅 2D 實體桌遊主桌面：於 1560×840 基準畫布等比例縮放，確保筆電 600~720px 可視高度零捲軸完整顯示 */}
        <main
          ref={stageViewportRef}
          className="relative z-10 flex-1 min-h-0 w-full flex items-center justify-center overflow-hidden px-1 py-0.5"
        >
          <div
            style={{
              width: STAGE_W * stageScale,
              height: stageContentHeight * stageScale,
            }}
            className="relative shrink-0"
          >
            <div
              ref={stageContentRef}
              style={{
                width: STAGE_W,
                transform: `scale(${stageScale})`,
                transformOrigin: 'top left',
              }}
              className="flex items-stretch gap-2"
            >
              <LeftHudColumn
                G={G}
                myPlayerID={myPlayerID}
                showOpponentPanel={showOpponentPanel}
                onToggleOpponentPanel={() => setOpponentPanelOpen((v) => !v)}
              />
              <div className="flex-1 min-w-0">
                <MainBoard
                  G={G}
                  myPlayerID={myPlayerID}
                  highlights={boardHighlights}
                  activeDraft={activeDraft}
                  preMove={preMove}
                  recentBotTarget={recentBotTarget}
                  isDraggingPawn={draggingPawn !== null}
                  onSelectTarget={handleSelectTarget}
                  onHoverCard={setHoveredCard}
                  onHoverExcomm={setHoveredExcomm}
                />
              </div>
              <MilitaryTrack G={G} myPlayerID={myPlayerID} />
            </div>
          </div>
        </main>

        {/* 底部停靠：雕刻橡木實體個人托盤（資源堆 ＋ 4 枚立體圓柱棋子 ＋ 可展開雙層板 ＋ 領袖卡抽屜；觀戰模式可切換任一家族視角） */}
        <div ref={trayWrapRef} className="shrink-0 relative z-20">
        <PersonalBoard
          G={G}
          myPlayerID={effectiveViewedPlayerID}
          density={trayDensity}
          stageWidthPx={Math.round(STAGE_W * stageScale)}
          selectedWorker={selectedWorker}
          isDraggingPawn={draggingPawn !== null}
          leaderOpen={showLeaderTray}
          readOnly={isSpectator}
          errorReasons={errorReasons}
          onClearError={() => setErrorReasons([])}
          notice={preMoveNotice}
          onClearNotice={() => setPreMoveNotice(null)}
          canPreMove={canPreMove}
          preMove={preMove}
          preMovePausedForLeader={preMovePausedForLeader}
          preMoveAutoEndTurn={preMoveAutoEndTurn}
          onTogglePreMoveAutoEndTurn={handleTogglePreMoveAutoEndTurn}
          onExecutePreMoveNow={handleExecutePreMoveNow}
          onCancelPreMove={handleCancelPreMove}
          activePlayerId={activePlayerId}
          autoFollowActive={autoFollowActive}
          onSelectViewedPlayer={(pid) => {
            setAutoFollowActive(false);
            setViewedPlayerID(pid);
          }}
          onToggleAutoFollow={() => setAutoFollowActive((v) => !v)}
          onToggleLeaderTray={() => setShowLeaderTray((v) => !v)}
          onOpenSpecialTokens={() => setShowSpecialTokens((v) => !v)}
          onUseEsteExchange={() => {
            if (!isSpectator) moves.useEsteExchange?.();
          }}
          onEndTurnAfterMain={handleEndTurnAfterMain}
          endTurnReminder={showEndTurnReminder}
          canUndoMainAction={Boolean(G.canUndoMainAction)}
          onUndoMainAction={handleUndoMainAction}
          onSelectWorker={(c) => {
            if (isSpectator) return;
            setSelectedWorker(c);
            setErrorReasons([]);
            if (activeDraft) {
              setActiveDraft({ ...activeDraft, workerColor: c });
            }
          }}
          onPassTurn={handlePassTurn}
          onHoverCard={setHoveredCard}
        />
        </div>

        {/* 領袖卡浮動抽屜（進階模式手牌／已打出領袖互動；觀戰模式為唯讀檢視） */}
        <LeaderTray
          G={G}
          myPlayerID={effectiveViewedPlayerID}
          open={showLeaderTray}
          readOnly={isSpectator}
          isDraggingPawn={draggingPawn !== null}
          onClose={() => setShowLeaderTray(false)}
          onPlayLeader={handlePlayLeader}
          onActivateLeader={handleActivateLeader}
          onDiscardLeader={handleDiscardLeader}
          onSelectLeaderSpace={(leaderId) => {
            setShowLeaderTray(false);
            handleSelectTarget({ type: 'leader_space', leaderId }, 0);
          }}
          onEndTurnAfterMain={handleEndTurnAfterMain}
        />

        {/* 等待大廳：全屏覆蓋，2-4 人全數入座後由房主開啟對局（含說明書、離開、觀戰人數、房主踢人與電腦玩家管理） */}
        <WaitingLobbyOverlay
          G={G}
          matchID={matchID}
          myPlayerID={myPlayerID}
          isSpectator={isSpectator}
          spectatorCount={spectatorCount}
          matchData={matchData}
          botBusy={botBusy}
          botError={botError}
          botThinkDelayMs={botThinkDelayMs}
          onToggleAdvancedRules={handleToggleLobbyAdvanced}
          onStartMatch={handleStartMatch}
          onKickPlayer={handleKickLobbyPlayer}
          onOpenRulebook={() => setShowRulebook(true)}
          onLeave={handleLeaveBoard}
          onAddBot={handleAddBot}
          onFillBots={handleFillBots}
          onUpdateBot={handleUpdateBot}
          onRemoveBot={handleRemoveBot}
          onChangeBotSpeed={handleChangeBotSpeed}
        />

        {/* 開局儀式與換輪擲骰動畫（抽順位 → 抽絕罰 → 進階輪抽 → 擲骰子 → 遊戲開始） */}
        <OpeningCeremonyOverlay
          G={G}
          myPlayerID={myPlayerID}
          queue={ceremonyQueue}
          onAdvanceStep={handleAdvanceCeremony}
          onSkipAll={handleSkipCeremony}
        />

        {/* 《文藝復興家族》開局適應板塊抽卡揭曉動畫（第 1 輪開始前顯示一次） */}
        {ceremonyQueue.length === 0 &&
          G.phase === 'ACTION' &&
          G.round === 1 &&
          G.adaptationTile &&
          !adaptationRevealDismissed && (
            <AdaptationRevealModal
              adaptationTile={G.adaptationTile}
              onDismiss={() => {
                setAdaptationRevealDismissed(true);
                try {
                  sessionStorage.setItem(`lorenzo_adapt_seen_${matchID}`, '1');
                } catch {
                  // ignore storage errors
                }
              }}
            />
          )}

        {/* 特殊代幣私密檢視與兌換浮窗（《文藝復興家族》擴充） */}
        {!isSpectator && showSpecialTokens && me && G.settings.useHousesOfRenaissance && (
          <SpecialTokenTray
            tokenIds={me.specialTokens ?? []}
            canRedeem={
              G.phase === 'ACTION' &&
              G.turnOrder[G.currentPlayerIndex] === myPlayerID
            }
            unslottedCards={[
              ...me.cards.territory,
              ...me.cards.character,
              ...me.cards.building,
              ...me.cards.venture,
            ]
              .filter((cid) => !me.slottedSpecialTokens?.[cid])
              .map((cid) => getCardById(cid))
              .filter(
                (c): c is CardDefinition =>
                  Boolean(
                    c &&
                      c.permanentEffects.some(
                        (e) =>
                          e.kind === 'slot_special_token_on_activate' ||
                          e.kind === 'slot_special_token_on_market'
                      )
                  )
              )
              .map((c) => ({ cardId: c.id, cardName: c.name }))}
            onSlotToCard={(cardId, tokenIndex) =>
              moves.slotSpecialTokenToCard?.(cardId, tokenIndex)
            }
            onRedeem={(tokenIndex, choiceIndex) =>
              moves.redeemSpecialToken?.(tokenIndex, choiceIndex ?? 0)
            }
            onClose={() => setShowSpecialTokens(false)}
          />
        )}

        {/* 進階模式開局準備（反向順位板塊挑選 ＋ 家族拍賣 ＋ 4 輪領袖卡私密輪抽；待抽順位與抽絕罰動畫結束後顯示） */}
        {ceremonyQueue.length === 0 &&
          G.phase === 'SETUP_DRAFT' &&
          G.setupDraft?.stage === 'FAMILY_AUCTION' && (
            <FamilyAuctionOverlay
              G={G}
              myPlayerID={myPlayerID}
              isSpectator={isSpectator}
              onPlaceBid={(slotIdx, rowIdx) =>
                moves.placeAuctionBid?.(slotIdx, rowIdx)
              }
            />
          )}

        {ceremonyQueue.length === 0 &&
          G.setupDraft?.stage !== 'FAMILY_AUCTION' && (
            <SetupDraftOverlay
              G={G}
              matchID={matchID}
              myPlayerID={myPlayerID}
              isSpectator={isSpectator}
              spectatorCount={spectatorCount}
              onSelectBonusTile={handleSelectBonusTile}
              onPickDraftLeader={handlePickDraftLeader}
              onOpenRulebook={() => setShowRulebook(true)}
              onLeave={handleLeaveBoard}
            />
          )}

        {/* 內建文藝復興圖示字典與說明書抽屜（開啟不中斷預演） */}
        <RulebookDrawer
          open={showRulebook}
          onClose={() => setShowRulebook(false)}
          placement={isPreGameOverlay ? 'lobby' : 'in-game'}
        />

        {/* 右下浮動羊皮紙放大鏡（僅在滑鼠懸停卡牌或懲罰板塊時輕巧浮現，平時零遮擋） */}
        <AnimatePresence>
          {(hoveredCard || hoveredExcomm) && !draggingPawn && !showRulebook && (
            <motion.div
              initial={{ opacity: 0, y: 10, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.96 }}
              transition={{ duration: 0.14 }}
              style={{ bottom: 'calc(var(--tray-h, 80px) + 10px)' }}
              className="fixed right-4 xl:right-28 z-[60] pointer-events-none hidden md:block drop-shadow-[0_14px_24px_rgba(0,0,0,0.65)]"
            >
              {hoveredCard ? (
                <CardVisual card={hoveredCard} variant="inspector" />
              ) : hoveredExcomm ? (
                <div className="parchment-card rounded-xl overflow-hidden w-[260px]">
                  <div className="bg-gradient-to-r from-[#7f1d1d] to-[#991b1b] text-[#fff6df] px-3 py-1.5 border-b-2 border-[#2b170a] flex items-center gap-1.5 font-black text-xs">
                    <Church className="w-4 h-4 text-[#fde68a] shrink-0" />
                    <span>
                      時期 {hoveredExcomm.period} 絕罰 · {hoveredExcomm.name}
                    </span>
                  </div>
                  <p className="p-2.5 text-xs text-[#3a2210] leading-relaxed font-semibold">
                    {hoveredExcomm.description}
                  </p>
                </div>
              ) : null}
            </motion.div>
          )}
        </AnimatePresence>

        {/* 行動紀錄點擊後的固定卡片預覽（浮於勢力與紀錄抽屜左側，可點擊 × 或按 Esc 關閉） */}
        <AnimatePresence>
          {pinnedLogCard && showInfoDrawer && (
            <motion.div
              initial={{ opacity: 0, x: 14, scale: 0.96 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={{ opacity: 0, x: 14, scale: 0.96 }}
              transition={{ duration: 0.15 }}
              style={{
                bottom: 'calc(var(--tray-h, 80px) + 10px)',
                right: 'min(372px, max(16px, calc(100vw - 268px)))',
              }}
              className="fixed z-[65] drop-shadow-[0_16px_30px_rgba(0,0,0,0.72)]"
            >
              <div className="relative pt-2.5 pr-2.5">
                <button
                  type="button"
                  onClick={() => setPinnedLogCard(null)}
                  title="關閉卡片預覽（Esc）"
                  className="absolute top-0 right-0 z-20 w-6 h-6 rounded-full bg-[#3b2414] hover:bg-[#5c371d] border-2 border-[#f5d380] text-[#fff6df] flex items-center justify-center shadow-lg transition"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
                <CardVisual card={pinnedLogCard} variant="inspector" />
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* 左側滑出可收合對手資訊面板（7 項資源、四色發展卡明細、已打出領袖卡） */}
        <OpponentPanel
          G={G}
          myPlayerID={myPlayerID}
          isSpectator={isSpectator}
          matchData={matchData}
          open={showOpponentPanel}
          onClose={() => setOpponentPanelOpen(false)}
          onHoverCard={setHoveredCard}
        />

        {/* 側邊滑出雕刻木框羊皮紙卷軸：場上家族勢力總覽 ＋ 行動紀錄 */}
        <AnimatePresence>
          {showInfoDrawer && (
            <motion.aside
              initial={{ x: 380, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              exit={{ x: 380, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 320, damping: 28 }}
              style={{
                top: 'calc(var(--topbar-h, 44px) + 8px)',
                bottom: 'calc(var(--tray-h, 96px) + 8px)',
              }}
              className="wood-tray fixed right-3 z-40 w-[352px] max-w-[92vw] rounded-2xl p-1.5 shadow-2xl flex flex-col overflow-hidden"
            >
              <div className="parchment-scroll rounded-xl overflow-hidden flex-1 flex flex-col min-h-0">
                {/* 深胡桃木捲軸標頭 */}
                <div className="bg-gradient-to-b from-[#4a2e19] to-[#321e0f] text-[#f7e7bf] px-3 py-2 border-b-2 border-[#241308] flex items-center justify-between shrink-0">
                  <div className="flex items-center gap-1.5 font-black text-xs tracking-wide">
                    <ScrollText className="w-4 h-4 text-[#fde68a]" />
                    <span>行動紀錄</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowInfoDrawer(false)}
                    className="p-1 rounded hover:bg-[#613c21] text-[#f7e7bf]"
                    title="關閉"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="p-2.5 flex-1 flex flex-col gap-3 overflow-y-auto min-h-0">
                  {/* 行動紀錄卷軸 */}
                  <div className="space-y-1.5 flex-1 flex flex-col min-h-[140px]">
                    <div className="flex items-center justify-end border-b border-[#bfa06e] pb-1">
                      <span className="text-[10px] font-extrabold text-[#7c5c39]">
                        共 {G.actionLog.length} 筆
                      </span>
                    </div>

                    <div className="space-y-1 overflow-y-auto pr-1 text-[11px] flex-1">
                      {[...G.actionLog]
                        .reverse()
                        .slice(0, 30)
                        .map((entry) => (
                          <div
                            key={entry.id}
                            className="bg-[#faf1dc] border border-[#c7ab7a] rounded-lg px-2 py-1.5 text-[#2c1a0e] font-semibold leading-snug flex items-start gap-1.5"
                          >
                            <span className="px-1.5 py-0.5 rounded bg-[#4a2e19] text-[#fde68a] text-[9px] font-black shrink-0 mt-0.5">
                              R{entry.round}
                            </span>
                            <span className="min-w-0 break-words">
                              <ActionLogMessage
                                message={entry.message}
                                activeCardId={pinnedLogCard?.id ?? null}
                                onSelectCard={(card) =>
                                  setPinnedLogCard((prev) =>
                                    prev?.id === card.id ? null : card
                                  )
                                }
                              />
                            </span>
                          </div>
                        ))}
                    </div>
                  </div>
                </div>
              </div>
            </motion.aside>
          )}
        </AnimatePresence>

        {/* 放下棋子後的浮動羊皮紙確認卷軸 */}
        <AnimatePresence>
          {!isSpectator && activeDraft && (
            <DraftPanel
              G={G}
              myPlayerID={myPlayerID}
              draft={activeDraft}
              isPreMoveMode={!isMyActionTurn && canPreMove}
              onChangeDraft={setActiveDraft}
              onCancel={() => setActiveDraft(null)}
              onConfirm={handleConfirmDraft}
              onHoverCard={setHoveredCard}
            />
          )}
        </AnimatePresence>

        <Modals
          G={G}
          myPlayerID={myPlayerID}
          isSpectator={isSpectator}
          onChoosePrivilege={handleChoosePrivilege}
          onChoosePrivilegeWithOptions={(choices, opts) =>
            moves.chooseCouncilPrivilege?.(choices, opts)
          }
          onResolveBonusTower={handleResolveBonusTower}
          onResolveBonusHarvest={handleResolveBonusHarvest}
          onResolveBonusProduction={handleResolveBonusProduction}
          onResolveFreePlayLeader={(leaderId, opts) =>
            moves.resolveFreePlayLeader?.(leaderId, opts)
          }
          onResolveGonzagaTake={(sel) =>
            moves.resolveGonzagaRoundEndTake?.(sel)
          }
          onResolveHorPending={(payload) =>
            moves.resolveHorPendingAction?.(payload)
          }
          onDeclinePending={handleDeclinePending}
          onUndoMainAction={handleUndoMainAction}
          onVaticanDecision={handleVaticanDecision}
          onHoverCard={setHoveredCard}
          isHost={!isSpectator && getHostPlayerId(G) === myPlayerID}
          rematchBusy={rematchBusy}
          onCreateRematch={handleCreateRematch}
          onJoinRematch={handleJoinRematch}
          onLeave={handleLeaveBoard}
        />

        {/* 2D 拖曳浮層：立體浮起木質棋子 ＋ 即時懸停提示 */}
        <DragOverlay dropAnimation={{ duration: 180, easing: 'ease-out' }}>
          {draggingPawn && me ? (
            <div className="flex flex-col items-center gap-1 pointer-events-none">
              <FamilyPawn
                playerColor={me.color}
                workerColor={draggingPawn}
                value={getEffectiveBaseDieValue(G, myPlayerID, draggingPawn)}
                size="lg"
                dragging
              />
              {hoveredHighlight && (
                <div
                  className={`px-2.5 py-1 rounded-lg border-2 text-[11px] font-extrabold shadow-xl whitespace-nowrap ${
                    hoveredHighlight.status === 'green'
                      ? 'bg-[#dcfce7] border-[#15803d] text-[#14532d]'
                      : hoveredHighlight.status === 'yellow'
                      ? 'bg-[#fef3c7] border-[#b45309] text-[#78350f]'
                      : 'bg-[#fee2e2] border-[#b91c1c] text-[#7f1d1d] max-w-[260px] whitespace-normal text-center'
                  }`}
                >
                  {hoveredHighlight.status === 'green'
                    ? '放開即可預演確認'
                    : hoveredHighlight.status === 'yellow'
                    ? `需補 ${hoveredHighlight.minServantsNeeded} 名僕人（放開調整）`
                    : hoveredHighlight.reasons[0] ?? '不可放置於此格'}
                </div>
              )}
            </div>
          ) : null}
        </DragOverlay>
      </div>
    </DndContext>
  );
};
