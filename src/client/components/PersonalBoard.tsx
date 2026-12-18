import React, { useEffect, useRef, useState } from 'react';
import { useDndContext, useDraggable } from '@dnd-kit/core';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Crown,
  Eye,
  EyeOff,
  LayoutGrid,
  Play,
  Radio,
  RotateCcw,
  Rows3,
  SkipForward,
  X,
  Zap,
} from 'lucide-react';
import type { TrayDensity } from '../hooks/useStageScale';
import type { PreMoveIntent } from '../preMove';
import { getCardById } from '../../engine/cards';
import {
  getEffectiveBaseDieValue,
  hasPlayableOrActivatableLeader,
} from '../../engine/modifiers';
import { getEffectivePersonalBonusTile } from '../../engine/personalBonusTiles';
import {
  CHARACTER_ENDGAME_VP,
  TERRITORY_ENDGAME_VP,
} from '../../engine/reducers';
import type {
  CardColor,
  CardDefinition,
  DieColor,
  GameState,
  ResourceType,
} from '../../engine/types';
import {
  canEnterCouncilPalace,
  TERRITORY_MILITARY_REQUIREMENTS,
} from '../../engine/validators';
import { HarvestBackdrop, ProductionBackdrop } from './BoardZoneBackdrops';
import { CardVisual } from './CardVisual';
import { pawnToDragId } from './dndTypes';
import {
  FamilyPawn,
  HarvestIcon,
  ProductionIcon,
  ResourceIcon,
  ResourcePileGraphic,
  SpecialTokenIcon,
  TowerMiniIcon,
} from './icons/GameIcons';
import { FamilyTileBadge } from './FamilyTileBadge';
import { DIE_LABELS, RESOURCE_LABELS } from './uiHelpers';
import { WoodenTrackDisc } from './ScoreTracks';

interface PersonalBoardProps {
  G: GameState;
  myPlayerID: string;
  density?: TrayDensity;
  stageWidthPx?: number;
  selectedWorker: DieColor | null;
  isDraggingPawn?: boolean;
  leaderOpen?: boolean;
  readOnly?: boolean;
  errorReasons?: string[];
  onClearError?: () => void;
  notice?: { text: string; tone: 'info' | 'warning' } | null;
  onClearNotice?: () => void;
  canPreMove?: boolean;
  preMove?: PreMoveIntent | null;
  preMovePausedForLeader?: boolean;
  preMoveAutoEndTurn?: boolean;
  onTogglePreMoveAutoEndTurn?: () => void;
  onExecutePreMoveNow?: () => void;
  onCancelPreMove?: () => void;
  activePlayerId?: string | null;
  autoFollowActive?: boolean;
  onSelectViewedPlayer?: (playerId: string) => void;
  onToggleAutoFollow?: () => void;
  onToggleLeaderTray?: () => void;
  onOpenSpecialTokens?: () => void;
  onUseEsteExchange?: () => void;
  onEndTurnAfterMain?: () => void;
  endTurnReminder?: boolean;
  canUndoMainAction?: boolean;
  onUndoMainAction?: () => void;
  onSelectWorker: (color: DieColor) => void;
  onPassTurn: () => void;
  onHoverCard: (card: CardDefinition | null) => void;
}

const PRIMARY_PILES: ResourceType[] = ['wood', 'stone', 'servant', 'coin'];
const TRACK_RESOURCES: ResourceType[] = ['vp', 'military', 'faith'];
const ALL_RESOURCE_KEYS: ResourceType[] = [...PRIMARY_PILES, ...TRACK_RESOURCES];

const DraggablePawnSlot: React.FC<{
  playerColor: GameState['players'][string]['color'];
  workerColor: DieColor;
  value: number;
  selected: boolean;
  canDrag: boolean;
  readOnly?: boolean;
  density: TrayDensity;
  onClick: () => void;
}> = ({
  playerColor,
  workerColor,
  value,
  selected,
  canDrag,
  readOnly = false,
  density,
  onClick,
}) => {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: pawnToDragId(workerColor),
    disabled: !canDrag || readOnly,
  });

  return (
    <div
      ref={setNodeRef}
      {...(readOnly ? {} : listeners)}
      {...(readOnly ? {} : attributes)}
      onClick={readOnly ? undefined : onClick}
      className={`flex flex-col items-center justify-center px-0.5 py-0 rounded-lg transition select-none ${
        readOnly
          ? 'cursor-default'
          : canDrag
          ? 'cursor-grab active:cursor-grabbing hover:-translate-y-1'
          : 'cursor-pointer hover:-translate-y-1'
      } ${isDragging ? 'opacity-20' : ''}`}
      title={
        readOnly
          ? `${DIE_LABELS[workerColor]}成員（基礎點數 ${value} · 觀戰檢視）`
          : canDrag
          ? `按住拖曳或點擊「${DIE_LABELS[workerColor]}成員」（基礎點數 ${value}）`
          : `${DIE_LABELS[workerColor]}成員（目前等待他家行動）`
      }
    >
      <div className={density === 'ultra' ? 'scale-90 -my-1' : ''}>
        <FamilyPawn
          playerColor={playerColor}
          workerColor={workerColor}
          value={value}
          size={density === 'comfortable' ? 'md' : 'sm'}
          selected={selected}
        />
      </div>
    </div>
  );
};

export const PersonalBoard: React.FC<PersonalBoardProps> = ({
  G,
  myPlayerID,
  density = 'compact',
  stageWidthPx,
  selectedWorker,
  isDraggingPawn = false,
  leaderOpen = false,
  readOnly = false,
  errorReasons = [],
  onClearError,
  notice = null,
  onClearNotice,
  canPreMove = false,
  preMove = null,
  preMovePausedForLeader = false,
  preMoveAutoEndTurn = true,
  onTogglePreMoveAutoEndTurn,
  onExecutePreMoveNow,
  onCancelPreMove,
  activePlayerId = null,
  autoFollowActive = false,
  onSelectViewedPlayer,
  onToggleAutoFollow,
  onToggleLeaderTray,
  onOpenSpecialTokens,
  onUseEsteExchange,
  onEndTurnAfterMain,
  endTurnReminder = false,
  canUndoMainAction = false,
  onUndoMainAction,
  onSelectWorker,
  onPassTurn,
  onHoverCard,
}) => {
  const me = G.players[myPlayerID];
  const [expanded, setExpanded] = useState(false);
  // 預設開啟整板均勻半透明，清楚看見後方主圖板，點擊左側眼睛圖示可切換不透明
  const [translucent, setTranslucent] = useState(false);
  const [layoutMode, setLayoutMode] = useState<'wide' | 'quad'>(() => {
    try {
      const saved = window.localStorage.getItem('lorenzo:personalBoardLayout');
      return saved === 'quad' ? 'quad' : 'wide';
    } catch {
      return 'wide';
    }
  });
  const handleToggleLayoutMode = () => {
    setLayoutMode((prev) => {
      const next = prev === 'wide' ? 'quad' : 'wide';
      try {
        window.localStorage.setItem('lorenzo:personalBoardLayout', next);
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const cardOrderStorageKey = `lorenzo:cardOrder:${G.matchId ?? 'local'}:${myPlayerID}`;
  const [cardOrders, setCardOrders] = useState<Partial<Record<CardColor, string[]>>>(() => {
    try {
      const raw = window.localStorage.getItem(cardOrderStorageKey);
      return raw ? (JSON.parse(raw) as Partial<Record<CardColor, string[]>>) : {};
    } catch {
      return {};
    }
  });
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(cardOrderStorageKey);
      setCardOrders(raw ? (JSON.parse(raw) as Partial<Record<CardColor, string[]>>) : {});
    } catch {
      setCardOrders({});
    }
  }, [cardOrderStorageKey]);

  const [dragCard, setDragCard] = useState<{ color: CardColor; cardId: string } | null>(null);
  const [dragOverCardId, setDragOverCardId] = useState<string | null>(null);

  const getOrderedCards = (color: CardColor, actualIds: string[]): string[] => {
    const saved = cardOrders[color];
    if (!saved || saved.length === 0) return actualIds;
    const actualSet = new Set(actualIds);
    const kept = saved.filter((id) => actualSet.has(id));
    const keptSet = new Set(kept);
    const added = actualIds.filter((id) => !keptSet.has(id));
    return [...kept, ...added];
  };

  const handleSwapCards = (color: CardColor, fromId: string, toId: string, actualIds: string[]) => {
    if (readOnly || fromId === toId) return;
    const current = getOrderedCards(color, actualIds);
    const fromIdx = current.indexOf(fromId);
    const toIdx = current.indexOf(toId);
    if (fromIdx === -1 || toIdx === -1) return;
    const next = [...current];
    [next[fromIdx], next[toIdx]] = [next[toIdx], next[fromIdx]];
    setCardOrders((prev) => {
      const updated = { ...prev, [color]: next };
      try {
        window.localStorage.setItem(cardOrderStorageKey, JSON.stringify(updated));
      } catch {
        // ignore storage errors
      }
      return updated;
    });
  };

  const prevPlayerIdRef = useRef<string>(myPlayerID);
  const prevResRef = useRef<Record<ResourceType, number> | null>(null);
  const [deltas, setDeltas] = useState<Partial<Record<ResourceType, number>>>(
    {}
  );

  useEffect(() => {
    if (!me) return;
    if (prevPlayerIdRef.current !== myPlayerID) {
      prevPlayerIdRef.current = myPlayerID;
      prevResRef.current = { ...me.resources };
      setDeltas({});
      return;
    }
    const prev = prevResRef.current;
    if (prev) {
      const nextDeltas: Partial<Record<ResourceType, number>> = {};
      let changed = false;
      for (const k of ALL_RESOURCE_KEYS) {
        const diff = me.resources[k] - prev[k];
        if (diff !== 0) {
          nextDeltas[k] = diff;
          changed = true;
        }
      }
      if (changed) {
        setDeltas(nextDeltas);
        const timer = setTimeout(() => setDeltas({}), 1600);
        prevResRef.current = { ...me.resources };
        return () => clearTimeout(timer);
      }
    }
    prevResRef.current = { ...me.resources };
  }, [me, myPlayerID]);

  if (!me) return null;

  const isMyActionTurn =
    !readOnly &&
    G.phase === 'ACTION' &&
    G.pendingActions.length === 0 &&
    G.turnOrder[G.currentPlayerIndex] === myPlayerID;

  const canEnterCouncil = isMyActionTurn
    ? canEnterCouncilPalace(G, myPlayerID)
    : true;

  const ventureEndgameVpTotal = me.cards.venture.reduce(
    (sum, cid) => sum + (getCardById(cid)?.endGameVp ?? 0),
    0
  );

  const characterEndgameVp =
    CHARACTER_ENDGAME_VP[Math.min(6, me.cards.character.length)];

  const myBonusTile = getEffectivePersonalBonusTile(me);
  const harvestEntries = Object.entries(myBonusTile.harvestGain).filter(
    ([, v]) => typeof v === 'number' && v > 0
  ) as [ResourceType, number][];

  const productionEntries = Object.entries(myBonusTile.productionGain).filter(
    ([, v]) => typeof v === 'number' && v > 0
  ) as [ResourceType, number][];

  const hasLeaderPrompt =
    isMyActionTurn && hasPlayableOrActivatableLeader(G, myPlayerID);
  const myPlayedLeaderCount = me.leaders.filter(
    (l) => l.status === 'played'
  ).length;
  const myHandLeaderCount = me.leaders.filter(
    (l) => l.status === 'in_hand'
  ).length;

  const { active: activeDndNode } = useDndContext();
  const isEffectivelyDraggingPawn = isDraggingPawn && activeDndNode !== null;

  // 整板統一透明度（包含所有內部卡片與圖示一起透明，絕無模糊遮擋）
  const targetOpacity = isEffectivelyDraggingPawn ? 0.14 : translucent ? 0.56 : 1;

  return (
    <section
      className={`relative z-20 px-2 pointer-events-none ${
        density === 'comfortable' ? 'pb-1.5 pt-0.5' : 'pb-0.5 pt-0'
      }`}
    >
      <div
        style={{
          maxWidth: stageWidthPx ? `${Math.max(stageWidthPx, 860)}px` : '1240px',
        }}
        className="pointer-events-auto w-full mx-auto relative flex flex-col items-center"
      >
        {/* ================= 展開態：完整置中於拉耳上方（不遮擋底部展開/收合鈕）＋ 整板均勻透明 ================= */}
        <AnimatePresence>
          {expanded && (
            <div
              style={{ bottom: 'calc(var(--tray-h, 96px) + 8px)' }}
              className="fixed inset-x-0 z-30 flex justify-center px-3 pointer-events-none"
            >
              <motion.div
                initial={{ opacity: 0, y: 12, scale: 0.98 }}
                animate={{
                  opacity: targetOpacity,
                  y: 0,
                  scale: 1,
                }}
                exit={{ opacity: 0, y: 12, scale: 0.98 }}
                transition={{ duration: 0.16 }}
                className={`w-[min(1040px,100%)] ${
                  isEffectivelyDraggingPawn
                    ? 'pointer-events-none'
                    : 'pointer-events-auto'
                }`}
              >
                <div className="wood-tray rounded-2xl p-1.5 shadow-[0_14px_34px_rgba(12,6,2,0.7)]">
                  <div
                    style={{
                      maxHeight:
                        'calc(100dvh - var(--topbar-h, 44px) - var(--tray-h, 96px) - 28px)',
                    }}
                    className="parchment-scroll rounded-xl p-1.5 flex items-stretch gap-1.5 overflow-y-auto"
                  >
                    {/* 最左側集中控制條：半透明切換 ＋ 版面模式切換（1×6 / 2×3） ＋ 收合 */}
                    <div className="w-[34px] shrink-0 flex flex-col items-center justify-start gap-1.5 py-0.5">
                      <button
                        type="button"
                        onClick={() => setTranslucent((v) => !v)}
                        className={`w-8 h-8 rounded-lg border-2 flex items-center justify-center transition shadow-sm ${
                          translucent
                            ? 'bg-[#3b2414] border-[#d6b272] text-[#fde68a]'
                            : 'bg-[#e6d3ab] hover:bg-[#dac08c] border-[#5c3917] text-[#2b170a]'
                        }`}
                        title={
                          translucent
                            ? '目前為半透明（點擊切換不透明）'
                            : '目前為不透明（點擊切換半透明）'
                        }
                      >
                        {translucent ? (
                          <Eye className="w-4 h-4" />
                        ) : (
                          <EyeOff className="w-4 h-4" />
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={handleToggleLayoutMode}
                        className={`w-8 h-8 rounded-lg border-2 flex items-center justify-center transition shadow-sm ${
                          layoutMode === 'quad'
                            ? 'bg-[#3b2414] border-[#d6b272] text-[#fde68a]'
                            : 'bg-[#e6d3ab] hover:bg-[#dac08c] border-[#5c3917] text-[#2b170a]'
                        }`}
                        title={
                          layoutMode === 'quad'
                            ? '目前為四象限 2×3 模式（點擊切換 1×6 寬排模式）'
                            : '目前為 1×6 寬排模式（點擊切換四象限 2×3 模式）'
                        }
                      >
                        {layoutMode === 'quad' ? (
                          <Rows3 className="w-4 h-4" />
                        ) : (
                          <LayoutGrid className="w-4 h-4" />
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => setExpanded(false)}
                        className="w-8 h-8 rounded-lg bg-[#3b2414] hover:bg-[#52321c] border-2 border-[#241308] text-[#f7e7bf] flex items-center justify-center transition shadow-sm"
                        title="收合個人板"
                      >
                        <ChevronDown className="w-4 h-4" />
                      </button>
                    </div>

                    {(() => {
                      const orderedTerritory = getOrderedCards('territory', me.cards.territory);
                      const orderedBuilding = getOrderedCards('building', me.cards.building);
                      const orderedCharacter = getOrderedCards('character', me.cards.character);
                      const orderedVenture = getOrderedCards('venture', me.cards.venture);

                      const renderDraggableCard = (
                        color: CardColor,
                        card: CardDefinition,
                        actualIds: string[],
                        key: string,
                        withSlottedToken = true
                      ) => {
                        const isDraggingThis =
                          dragCard?.color === color && dragCard.cardId === card.id;
                        const isDropTarget =
                          dragCard?.color === color &&
                          dragCard.cardId !== card.id &&
                          dragOverCardId === card.id;
                        return (
                          <div
                            key={key}
                            draggable={!readOnly}
                            onDragStart={(e) => {
                              if (readOnly) return;
                              e.stopPropagation();
                              e.dataTransfer.effectAllowed = 'move';
                              e.dataTransfer.setData('text/plain', `${color}:${card.id}`);
                              setDragCard({ color, cardId: card.id });
                            }}
                            onDragOver={(e) => {
                              if (readOnly || !dragCard || dragCard.color !== color) return;
                              e.preventDefault();
                              e.stopPropagation();
                              if (dragOverCardId !== card.id) setDragOverCardId(card.id);
                            }}
                            onDragLeave={() => {
                              if (dragOverCardId === card.id) setDragOverCardId(null);
                            }}
                            onDrop={(e) => {
                              if (readOnly || !dragCard || dragCard.color !== color) return;
                              e.preventDefault();
                              e.stopPropagation();
                              handleSwapCards(color, dragCard.cardId, card.id, actualIds);
                              setDragCard(null);
                              setDragOverCardId(null);
                            }}
                            onDragEnd={() => {
                              setDragCard(null);
                              setDragOverCardId(null);
                            }}
                            className={`rounded-md transition ${
                              !readOnly ? 'cursor-grab active:cursor-grabbing' : ''
                            } ${isDraggingThis ? 'opacity-45 scale-95' : ''} ${
                              isDropTarget ? 'ring-2 ring-[#facc15] scale-[1.03]' : ''
                            }`}
                            title={!readOnly ? '拖曳可與同色卡片交換順序' : undefined}
                          >
                            <CardVisual
                              card={card}
                              variant="mini"
                              slottedTokenId={
                                withSlottedToken ? me.slottedSpecialTokens?.[card.id] : undefined
                              }
                              onHover={onHoverCard}
                            />
                          </div>
                        );
                      };

                      const harvestTileBox = (
                        <div className="w-[52px] shrink-0 rounded-xl border-2 border-[#23633a] bg-gradient-to-b from-[#e9f2e4] to-[#dcead4] py-1.5 px-0.5 flex flex-col items-center justify-center gap-1 shadow-inner">
                          <HarvestIcon size={28} />
                          <div className="w-6 h-[1px] bg-[#23633a]/35" />
                          <div className="flex flex-col items-center gap-0.5">
                            {harvestEntries.map(([res, val]) => (
                              <span
                                key={res}
                                title={`個人收成獎勵：${val} ${RESOURCE_LABELS[res]}`}
                              >
                                <ResourceIcon type={res} value={val} size={23} />
                              </span>
                            ))}
                          </div>
                        </div>
                      );

                      const productionTileBox = (
                        <div className="w-[52px] shrink-0 rounded-xl border-2 border-[#945e14] bg-gradient-to-b from-[#f8ecd1] to-[#eedbb2] py-1.5 px-0.5 flex flex-col items-center justify-center gap-1 shadow-inner">
                          <ProductionIcon size={28} />
                          <div className="w-6 h-[1px] bg-[#945e14]/35" />
                          <div className="flex flex-col items-center gap-0.5">
                            {productionEntries.map(([res, val]) => (
                              <span
                                key={res}
                                title={`個人生產獎勵：${val} ${RESOURCE_LABELS[res]}`}
                              >
                                <ResourceIcon type={res} value={val} size={23} />
                              </span>
                            ))}
                          </div>
                        </div>
                      );

                      const territoryPanel = (
                        <div className="relative overflow-hidden rounded-xl border-2 border-[#23633a] bg-[#e5efe0] p-1.5 flex-1 flex flex-col justify-between gap-1">
                          <HarvestBackdrop />
                          <div className="relative z-10 flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5">
                              <TowerMiniIcon
                                color="territory"
                                size={18}
                                label={`${me.cards.territory.length}`}
                              />
                              <span className="text-xs font-black text-[#174a29]">
                                領地
                              </span>
                            </div>

                            {layoutMode === 'quad' && (
                              <div className="flex items-center gap-0.5">
                                {[3, 4, 5, 6].map((cnt) => {
                                  const reached = me.cards.territory.length === cnt;
                                  return (
                                    <span
                                      key={cnt}
                                      title={`持有 ${cnt} 張領地卡，遊戲結束時獲得 ${TERRITORY_ENDGAME_VP[cnt]} 點勝利點數`}
                                      className={
                                        reached
                                          ? 'scale-110 transition-transform'
                                          : 'opacity-45'
                                      }
                                    >
                                      <ResourceIcon
                                        type="vp"
                                        value={TERRITORY_ENDGAME_VP[cnt]}
                                        size={reached ? 23 : 19}
                                        isEndgame={reached}
                                      />
                                    </span>
                                  );
                                })}
                              </div>
                            )}
                          </div>

                          <div
                            className={`relative z-10 grid gap-1.5 ${
                              layoutMode === 'quad' ? 'grid-cols-3' : 'grid-cols-3 sm:grid-cols-6'
                            }`}
                          >
                            {[0, 1, 2, 3, 4, 5].map((slotIdx) => {
                              const cid = orderedTerritory[slotIdx];
                              const card = cid ? getCardById(cid) : undefined;
                              const milReq = TERRITORY_MILITARY_REQUIREMENTS[slotIdx];
                              const ladderVp = TERRITORY_ENDGAME_VP[slotIdx + 1];
                              const milMet = me.resources.military >= milReq;

                              const slotBody = card ? (
                                renderDraggableCard(
                                  'territory',
                                  card,
                                  me.cards.territory,
                                  `terr-${slotIdx}-${card.id}`,
                                  true
                                )
                              ) : (
                                <div
                                  className="h-[60px] rounded-md border-2 border-dashed border-[#5c8c64]/65 bg-[#eef5e9]/75 flex flex-col items-center justify-center"
                                  title={
                                    milReq > 0
                                      ? `需達 ${milReq} 點軍事點數才可放置第 ${slotIdx + 1} 張領地卡`
                                      : undefined
                                  }
                                >
                                  {milReq > 0 ? (
                                    <ResourceIcon
                                      type="military"
                                      value={milReq}
                                      size={26}
                                      className={milMet ? 'opacity-85' : 'opacity-45'}
                                    />
                                  ) : (
                                    <TowerMiniIcon
                                      color="territory"
                                      size={21}
                                      className="opacity-35"
                                    />
                                  )}
                                </div>
                              );

                              if (layoutMode === 'quad') {
                                return <React.Fragment key={slotIdx}>{slotBody}</React.Fragment>;
                              }

                              return (
                                <div key={slotIdx} className="flex flex-col gap-0.5">
                                  <div className="h-[22px] flex items-center justify-between px-0.5">
                                    <div className="flex items-center">
                                      {milReq > 0 && (
                                        <span
                                          className={milMet ? '' : 'opacity-65'}
                                          title={`需達 ${milReq} 點軍事點數才可放置第 ${slotIdx + 1} 張領地卡`}
                                        >
                                          <ResourceIcon
                                            type="military"
                                            value={milReq}
                                            size={21}
                                          />
                                        </span>
                                      )}
                                    </div>
                                    <div className="flex items-center">
                                      {ladderVp > 0 && (
                                        <span
                                          className={
                                            me.cards.territory.length >= slotIdx + 1
                                              ? ''
                                              : 'opacity-55'
                                          }
                                          title={`持有 ${slotIdx + 1} 張領地卡，遊戲結束時獲得 ${ladderVp} 點勝利點數`}
                                        >
                                          <ResourceIcon
                                            type="vp"
                                            value={ladderVp}
                                            size={22}
                                            isEndgame
                                          />
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                  {slotBody}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );

                      const buildingPanel = (
                        <div className="relative overflow-hidden rounded-xl border-2 border-[#945e14] bg-[#f4e5c8] p-1.5 flex-1 flex flex-col gap-1">
                          <ProductionBackdrop />
                          <div className="relative z-10 flex items-center justify-between">
                            <div className="flex items-center gap-1.5">
                              <TowerMiniIcon
                                color="building"
                                size={18}
                                label={`${me.cards.building.length}`}
                              />
                              <span className="text-xs font-black text-[#6b3f08]">
                                建築
                              </span>
                            </div>
                            <span className="text-[11px] font-black text-[#7c4a12]">
                              {me.cards.building.length} / 6
                            </span>
                          </div>

                          <div
                            className={`relative z-10 grid gap-1.5 flex-1 items-stretch ${
                              layoutMode === 'quad' ? 'grid-cols-3' : 'grid-cols-3 sm:grid-cols-6'
                            }`}
                          >
                            {[0, 1, 2, 3, 4, 5].map((slotIdx) => {
                              const cid = orderedBuilding[slotIdx];
                              const card = cid ? getCardById(cid) : undefined;
                              return card ? (
                                renderDraggableCard(
                                  'building',
                                  card,
                                  me.cards.building,
                                  `bld-${slotIdx}-${card.id}`,
                                  false
                                )
                              ) : (
                                <div
                                  key={slotIdx}
                                  className={`rounded-md border-2 border-dashed border-[#a67c44]/65 bg-[#fbf2dd]/75 flex items-center justify-center ${
                                    layoutMode === 'quad' ? 'h-[60px]' : 'h-[74px]'
                                  }`}
                                >
                                  <TowerMiniIcon
                                    color="building"
                                    size={21}
                                    className="opacity-35"
                                  />
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );

                      const characterPanel = (
                        <div className="rounded-xl border-2 border-[#1f508a] bg-[#e3ecf7] p-1.5 flex-1 flex flex-col gap-1">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5">
                              <TowerMiniIcon
                                color="character"
                                size={18}
                                label={`${me.cards.character.length}`}
                              />
                              <span className="text-xs font-black text-[#173c69]">
                                角色
                              </span>
                            </div>

                            <div className="flex items-center gap-0.5">
                              {[1, 2, 3, 4, 5, 6].map((cnt) => {
                                const reached = me.cards.character.length === cnt;
                                return (
                                  <span
                                    key={cnt}
                                    title={`持有 ${cnt} 張角色卡，遊戲結束時獲得 ${CHARACTER_ENDGAME_VP[cnt]} 點勝利點數`}
                                    className={
                                      reached
                                        ? 'scale-110 transition-transform'
                                        : 'opacity-45'
                                    }
                                  >
                                    <ResourceIcon
                                      type="vp"
                                      value={CHARACTER_ENDGAME_VP[cnt]}
                                      size={reached ? 23 : 19}
                                      isEndgame={reached}
                                    />
                                  </span>
                                );
                              })}
                            </div>
                          </div>

                          {orderedCharacter.length > 0 ? (
                            <div className="grid grid-cols-3 gap-1.5">
                              {orderedCharacter.map((cid, idx) => {
                                const card = getCardById(cid);
                                return card
                                  ? renderDraggableCard(
                                      'character',
                                      card,
                                      me.cards.character,
                                      `char-${idx}-${card.id}`,
                                      true
                                    )
                                  : null;
                              })}
                            </div>
                          ) : (
                            <div
                              className={`rounded-md border-2 border-dashed border-[#7096c4]/60 bg-[#eef4fb]/75 flex items-center justify-center ${
                                layoutMode === 'quad' ? 'flex-1 min-h-[126px]' : 'h-[44px]'
                              }`}
                              title={`目前角色卡遊戲結束獎勵：${characterEndgameVp} 點勝利點數`}
                            >
                              <TowerMiniIcon
                                color="character"
                                size={layoutMode === 'quad' ? 28 : 20}
                                className="opacity-35"
                              />
                            </div>
                          )}
                        </div>
                      );

                      const venturePanel = (
                        <div className="rounded-xl border-2 border-[#5d2685] bg-[#ede3f7] p-1.5 flex-1 flex flex-col gap-1">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5">
                              <TowerMiniIcon
                                color="venture"
                                size={18}
                                label={`${me.cards.venture.length}`}
                              />
                              <span className="text-xs font-black text-[#441963]">
                                投資
                              </span>
                            </div>
                            <div title="持有投資卡遊戲結束時累計獲得的勝利點數">
                              <ResourceIcon
                                type="vp"
                                value={ventureEndgameVpTotal}
                                size={24}
                                isEndgame
                              />
                            </div>
                          </div>

                          {orderedVenture.length > 0 ? (
                            <div className="grid grid-cols-3 gap-1.5">
                              {orderedVenture.map((cid, idx) => {
                                const card = getCardById(cid);
                                return card
                                  ? renderDraggableCard(
                                      'venture',
                                      card,
                                      me.cards.venture,
                                      `vent-${idx}-${card.id}`,
                                      true
                                    )
                                  : null;
                              })}
                            </div>
                          ) : (
                            <div
                              className={`rounded-md border-2 border-dashed border-[#9670b5]/60 bg-[#f4eefb]/75 flex items-center justify-center ${
                                layoutMode === 'quad' ? 'flex-1 min-h-[126px]' : 'h-[44px]'
                              }`}
                            >
                              <TowerMiniIcon
                                color="venture"
                                size={layoutMode === 'quad' ? 28 : 20}
                                className="opacity-35"
                              />
                            </div>
                          )}
                        </div>
                      );

                      if (layoutMode === 'quad') {
                        return (
                          <div className="flex-1 min-w-0 grid grid-cols-[52px_1fr] lg:grid-cols-[52px_1fr_1fr] gap-1.5">
                            {harvestTileBox}
                            {territoryPanel}
                            {characterPanel}
                            {productionTileBox}
                            {buildingPanel}
                            {venturePanel}
                          </div>
                        );
                      }

                      return (
                        <div className="flex-1 min-w-0 flex flex-col gap-1.5">
                          {/* 上半區：收成獎勵↔領地、生產獎勵↔建築邊框完全切齊 */}
                          <div className="grid grid-cols-[52px_1fr] gap-1.5">
                            {harvestTileBox}
                            {territoryPanel}
                            {productionTileBox}
                            {buildingPanel}
                          </div>
                          {/* 下半區：角色與投資雙欄橫跨全寬 */}
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-1.5">
                            {characterPanel}
                            {venturePanel}
                          </div>
                        </div>
                      );
                    })()}
                  </div>
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>

        {/* ================= 頂部中央羊皮紙拉耳（純圖示：四色持卡數 ＋ 展開/收合箭頭；觀戰模式附帶玩家視角切換） ================= */}
        <div className="flex flex-wrap items-end justify-center gap-1.5 -mb-0.5 z-10">
          {readOnly && onSelectViewedPlayer && (
            <div className="inline-flex flex-wrap items-center gap-1 rounded-t-xl bg-[#2a170c]/95 border-2 border-b-0 border-[#c4b5fd]/55 px-2 py-1 shadow">
              <span className="inline-flex items-center gap-1 text-[10px] font-black text-[#ddd6fe] pr-1">
                <Eye className="w-3 h-3 text-[#c4b5fd]" />
                視角
              </span>
              {G.turnOrder.map((pid) => {
                const p = G.players[pid];
                const isViewed = pid === myPlayerID;
                const isActive = pid === activePlayerId && G.phase !== 'GAME_OVER';
                return (
                  <button
                    key={pid}
                    type="button"
                    onClick={() => onSelectViewedPlayer(pid)}
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border text-[11px] font-black transition ${
                      isViewed
                        ? 'bg-[#5b21b6] border-[#fde047] text-white shadow-sm'
                        : 'bg-[#3b2414] hover:bg-[#52321c] border-[#8f6738] text-[#f7e7bf]'
                    }`}
                    title={`切換檢視 ${p.name} 的個人圖板與資源`}
                  >
                    <WoodenTrackDisc player={p} isMe={false} size="xs" />
                    <span className="max-w-[76px] truncate">{p.name}</span>
                    {isActive && (
                      <span
                        className="w-1.5 h-1.5 rounded-full bg-[#fde047] animate-pulse shrink-0"
                        title="目前行動中"
                      />
                    )}
                  </button>
                );
              })}
              {onToggleAutoFollow && (
                <button
                  type="button"
                  onClick={onToggleAutoFollow}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border text-[10px] font-black transition ml-0.5 ${
                    autoFollowActive
                      ? 'bg-[#166534] border-[#86efac] text-[#dcfce7]'
                      : 'bg-[#3b2414] hover:bg-[#52321c] border-[#8f6738] text-[#d6bfa0]'
                  }`}
                  title={
                    autoFollowActive
                      ? '已開啟自動跟隨當前行動玩家（點擊關閉）'
                      : '已鎖定單一玩家視角（點擊開啟自動跟隨）'
                  }
                >
                  <Radio className="w-3 h-3" />
                  自動跟隨
                </button>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              if (!expanded && leaderOpen) onToggleLeaderTray?.();
              setExpanded((v) => !v);
            }}
            title={
              expanded
                ? `收合${readOnly ? ` ${me.name} 的` : ''}個人板`
                : `展開${readOnly ? ` ${me.name} 的` : ''}個人板`
            }
            style={{ height: density === 'comfortable' ? '30px' : density === 'ultra' ? '24px' : '26px' }}
            className={`parchment-scroll rounded-t-xl border-b-0 text-[#2b170a] flex items-center hover:brightness-105 transition shadow ${
              density === 'comfortable'
                ? 'px-3.5 gap-2'
                : density === 'ultra'
                ? 'px-2.5 gap-1'
                : 'px-3 gap-1.5'
            }`}
          >
            <span className="inline-flex items-center gap-1.5">
              {(
                ['territory', 'character', 'building', 'venture'] as const
              ).map((c) => (
                <TowerMiniIcon
                  key={c}
                  color={c}
                  size={density === 'comfortable' ? 20 : density === 'ultra' ? 15 : 17}
                  label={`${me.cards[c].length}`}
                />
              ))}
            </span>
            {expanded ? (
              <ChevronDown className="w-4 h-4 text-[#5c3917]" />
            ) : (
              <ChevronUp className="w-4 h-4 text-[#5c3917]" />
            )}
          </button>

          {/* 家族板塊紋章拉耳（《文藝復興家族》擴充） */}
          {me.familyTileId && (
            <FamilyTileBadge
              player={me}
              density={density}
              isMyTurn={isMyActionTurn}
              onUseEsteExchange={!readOnly ? onUseEsteExchange : undefined}
            />
          )}

          {/* 領袖卡抽屜按鈕（進階模式持有或打出領袖時顯示） */}
          {me.leaders.length > 0 && onToggleLeaderTray && (
            <button
              type="button"
              onClick={() => {
                if (expanded) setExpanded(false);
                onToggleLeaderTray();
              }}
              style={{ height: density === 'comfortable' ? '30px' : density === 'ultra' ? '24px' : '26px' }}
              className={`rounded-t-xl border-2 border-b-0 px-3 text-xs font-black flex items-center gap-1.5 transition shadow ${
                leaderOpen
                  ? 'bg-[#3b2414] border-[#d6b272] text-[#fde68a]'
                  : hasLeaderPrompt
                  ? 'bg-gradient-to-r from-[#b45309] to-[#d97706] border-[#fde047] text-white animate-pulse'
                  : 'parchment-scroll text-[#3a2210] hover:brightness-105'
              }`}
              title="展開／收合領袖卡"
            >
              <Crown
                className={`w-3.5 h-3.5 ${
                  leaderOpen ? 'text-[#fde047]' : 'text-[#8c4b0f]'
                }`}
              />
              <span>
                領袖 {myPlayedLeaderCount}/{myPlayedLeaderCount + myHandLeaderCount}
              </span>
            </button>
          )}

          {/* 統一結束回合按鈕（10 秒未點加強提醒），期間支援反悔重放 */}
          {isMyActionTurn && G.turnMainActionDone && onEndTurnAfterMain && (
            <div className="relative flex items-end gap-1">
              {endTurnReminder && (
                <div className="absolute -top-8 left-1/2 -translate-x-1/2 whitespace-nowrap px-2.5 py-0.5 rounded-full bg-[#fef08a] border-2 border-[#b45309] text-[#78350f] text-[10.5px] font-black shadow-lg animate-bounce pointer-events-none">
                  別忘了點結束回合！
                </div>
              )}
              {canUndoMainAction && onUndoMainAction && (
                <button
                  type="button"
                  onClick={onUndoMainAction}
                  style={{ height: density === 'comfortable' ? '30px' : density === 'ultra' ? '24px' : '26px' }}
                  className="flex items-center gap-1 px-2.5 rounded-t-xl bg-[#7f1d1d] hover:bg-[#991b1b] border-2 border-b-0 border-[#fca5a5] text-[#fef2f2] font-black text-xs shadow-lg transition"
                  title="反悔並復原剛才的放置家族成員行動"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  反悔
                </button>
              )}
              <button
                type="button"
                onClick={onEndTurnAfterMain}
                style={{ height: density === 'comfortable' ? '30px' : density === 'ultra' ? '24px' : '26px' }}
                className={`flex items-center gap-1 px-3.5 rounded-t-xl bg-[#15803d] hover:bg-[#166534] border-2 border-b-0 border-[#fde047] text-white font-black text-xs shadow-lg transition ${
                  endTurnReminder ? 'ring-2 ring-[#fde047] animate-pulse' : ''
                }`}
              >
                <CheckCircle2 className="w-3.5 h-3.5 text-[#fde047]" />
                結束回合
              </button>
            </div>
          )}

          {isMyActionTurn && !G.turnMainActionDone && !canEnterCouncil && (
            <button
              type="button"
              onClick={onPassTurn}
              title="所有可用家族成員皆無法進入議會宮殿，可棄置 1 枚成員跳過本回合"
              style={{ height: density === 'comfortable' ? '30px' : density === 'ultra' ? '24px' : '26px' }}
              className="flex items-center gap-1 px-3 rounded-t-xl bg-amber-400 hover:bg-amber-300 border-2 border-b-0 border-[#3b2414] text-[#2b170a] font-extrabold text-xs shadow-lg ring-2 ring-amber-300/80 animate-pulse"
            >
              <SkipForward className="w-3.5 h-3.5" />
              無法進議會・跳過回合
            </button>
          )}

          {/* 行動預約（Pre-move）狀態提示與一鍵取消／立即執行 */}
          {!readOnly && preMove && (
            <div
              style={{ height: density === 'comfortable' ? '30px' : density === 'ultra' ? '24px' : '26px' }}
              className="flex items-center gap-1.5 px-3 rounded-t-xl bg-[#4c1d95] border-2 border-b-0 border-[#ddd6fe] text-[#f5f3ff] text-xs font-extrabold shadow-lg"
            >
              <Clock className="w-3.5 h-3.5 text-[#c4b5fd] shrink-0" />
              <span className="truncate max-w-[220px]">
                已預約：{preMove.targetLabel}
              </span>
              {onTogglePreMoveAutoEndTurn && (
                <button
                  type="button"
                  onClick={onTogglePreMoveAutoEndTurn}
                  className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded border text-[10px] font-black transition ${
                    preMoveAutoEndTurn
                      ? 'bg-[#ca8a04] hover:bg-[#a16207] border-[#fef08a] text-[#fffbeb]'
                      : 'bg-[#3b0764] hover:bg-[#581c87] border-[#a78bfa]/60 text-[#d8b4fe]'
                  }`}
                  title={
                    preMoveAutoEndTurn
                      ? '自動結束已開啟：預約執行且無連鎖時直接結束回合（點擊關閉）'
                      : '自動結束已關閉：預約執行後保留回合讓你手動按結束（點擊開啟）'
                  }
                >
                  <Zap className="w-2.5 h-2.5" />
                  自動結束
                </button>
              )}
              {preMovePausedForLeader && onExecutePreMoveNow && (
                <button
                  type="button"
                  onClick={onExecutePreMoveNow}
                  className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded bg-[#15803d] hover:bg-[#166534] border border-[#bbf7d0] text-white text-[10.5px] font-black transition"
                >
                  <Play className="w-2.5 h-2.5" />
                  立即執行
                </button>
              )}
              {onCancelPreMove && (
                <button
                  type="button"
                  onClick={onCancelPreMove}
                  className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-[#7f1d1d] hover:bg-[#991b1b] text-[#fee2e2] text-[10.5px] font-black transition"
                  title="取消行動預約"
                >
                  <X className="w-3 h-3" />
                  取消
                </button>
              )}
            </div>
          )}
        </div>

        {/* ================= 底部雕刻橡木實體托盤（資源堆 ＋ 一體化大圖示指標 ＋ 4 枚立體大棋子） ================= */}
        <div
          className={`wood-tray w-full rounded-xl flex flex-wrap md:flex-nowrap items-center justify-between transition-shadow ${
            density === 'comfortable'
              ? 'px-3 py-1.5 gap-2'
              : density === 'ultra'
              ? 'px-2 py-0.5 gap-1'
              : 'px-2.5 py-0.5 gap-1.5'
          } ${
            isMyActionTurn
              ? 'ring-2 ring-[#fde047]/80 shadow-[0_0_24px_rgba(250,204,21,0.3)]'
              : ''
          }`}
        >
          {/* 左段：4 格實體資源凹槽 ＋（擴充）金幣右側等寬特殊代幣凹槽 */}
          <div className="flex flex-wrap md:flex-nowrap items-center gap-1.5 shrink-0">
            {PRIMARY_PILES.map((res) => {
              const delta = deltas[res];
              return (
                <div
                  key={res}
                  title={`${RESOURCE_LABELS[res]}：${me.resources[res]}`}
                  className={`wood-well relative rounded-lg flex items-center justify-between ${
                    density === 'comfortable'
                      ? 'px-2.5 py-1 gap-2 min-w-[88px]'
                      : density === 'ultra'
                      ? 'px-1.5 py-0 gap-1 min-w-[64px] xl:min-w-[74px]'
                      : 'px-2 py-0.5 gap-1.5 min-w-[72px] xl:min-w-[82px]'
                  }`}
                >
                  <div
                    className={
                      density === 'comfortable'
                        ? ''
                        : density === 'ultra'
                        ? 'scale-[0.8] origin-left -my-1 -mr-1.5'
                        : 'scale-90 origin-left -my-0.5'
                    }
                  >
                    <ResourcePileGraphic type={res} />
                  </div>
                  <motion.span
                    key={`${res}-${me.resources[res]}`}
                    initial={delta ? { scale: 1.4 } : false}
                    animate={{ scale: 1 }}
                    className={`${
                      density === 'comfortable'
                        ? 'text-lg'
                        : density === 'ultra'
                        ? 'text-sm'
                        : 'text-base'
                    } font-black text-[#fff3d6] tabular-nums drop-shadow-[0_2px_2px_rgba(0,0,0,0.9)]`}
                  >
                    {me.resources[res]}
                  </motion.span>

                  <AnimatePresence>
                    {delta !== undefined && delta !== 0 && (
                      <motion.span
                        initial={{ opacity: 0, y: 4 }}
                        animate={{ opacity: 1, y: -18 }}
                        exit={{ opacity: 0, y: -26 }}
                        transition={{ duration: 0.9 }}
                        className={`absolute -top-2 right-1.5 text-xs font-black pointer-events-none drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)] ${
                          delta > 0 ? 'text-emerald-300' : 'text-rose-300'
                        }`}
                      >
                        {delta > 0 ? `+${delta}` : delta}
                      </motion.span>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
            {G.settings.useHousesOfRenaissance && (
              <button
                type="button"
                onClick={() => !readOnly && onOpenSpecialTokens?.()}
                title="檢視與兌換我的特殊代幣"
                className={`wood-well relative rounded-lg flex items-center justify-between transition ${
                  !readOnly ? 'hover:ring-1 hover:ring-amber-300 cursor-pointer' : 'cursor-default'
                } ${
                  density === 'comfortable'
                    ? 'px-2.5 py-1 gap-2 min-w-[88px] h-[42px]'
                    : density === 'ultra'
                    ? 'px-1.5 py-0 gap-1 min-w-[64px] xl:min-w-[74px] h-[28px]'
                    : 'px-2 py-0.5 gap-1.5 min-w-[72px] xl:min-w-[82px] h-[34px]'
                }`}
              >
                <div className="flex items-center justify-center w-[36px] shrink-0">
                  <SpecialTokenIcon size={density === 'comfortable' ? 28 : density === 'ultra' ? 20 : 24} />
                </div>
                <span
                  className={`${
                    density === 'comfortable'
                      ? 'text-lg'
                      : density === 'ultra'
                      ? 'text-sm'
                      : 'text-base'
                  } font-black text-[#fff3d6] tabular-nums drop-shadow-[0_2px_2px_rgba(0,0,0,0.9)]`}
                >
                  {me.specialTokens?.length ?? 0}
                </span>
              </button>
            )}

            {/* 中左：三大軌跡數值（一體化大號無框實體圖示） */}
            <div
              className={`wood-well rounded-lg flex items-center ${
                density === 'comfortable'
                  ? 'px-2.5 py-1 gap-2.5'
                  : density === 'ultra'
                  ? 'px-1.5 py-0 gap-1.5'
                  : 'px-2 py-0.5 gap-2'
              }`}
            >
              {TRACK_RESOURCES.map((res) => {
                const delta = deltas[res];
                return (
                  <div
                    key={res}
                    title={`${RESOURCE_LABELS[res]}：${me.resources[res]}`}
                    className="relative flex items-center justify-center"
                  >
                    <motion.div
                      key={`${res}-${me.resources[res]}`}
                      initial={delta ? { scale: 1.3 } : false}
                      animate={{ scale: 1 }}
                    >
                      <ResourceIcon
                        type={res}
                        value={me.resources[res]}
                        size={density === 'comfortable' ? 36 : density === 'ultra' ? 26 : 30}
                      />
                    </motion.div>
                    <AnimatePresence>
                      {delta !== undefined && delta !== 0 && (
                        <motion.span
                          initial={{ opacity: 0, y: 4 }}
                          animate={{ opacity: 1, y: -18 }}
                          exit={{ opacity: 0, y: -26 }}
                          transition={{ duration: 0.9 }}
                          className={`absolute -top-3 right-0 text-xs font-black pointer-events-none drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)] ${
                            delta > 0 ? 'text-emerald-300' : 'text-rose-300'
                          }`}
                        >
                          {delta > 0 ? `+${delta}` : delta}
                        </motion.span>
                      )}
                    </AnimatePresence>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 中央空白處：遊戲內回饋訊息（錯誤與系統提示統一顯示於下方托盤，不遮擋主圖板、鎖高不撐開托盤） */}
          <div className="flex-1 min-w-0 flex items-center justify-center px-1">
            <AnimatePresence mode="wait">
              {errorReasons.length > 0 ? (
                <motion.div
                  key="error-banner"
                  initial={{ opacity: 0, y: 4, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 4, scale: 0.98 }}
                  transition={{ duration: 0.16 }}
                  title={errorReasons.join('；')}
                  className="w-full max-w-[560px] max-h-[54px] rounded-lg bg-[#fbe4dc] border-2 border-[#8c1d18] px-2.5 py-1.5 flex items-center justify-between gap-2 shadow-lg text-[#4a0e0b]"
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <AlertCircle className="w-4 h-4 text-[#991b1b] shrink-0" />
                    <span className="text-[11px] font-extrabold leading-snug line-clamp-2">
                      {errorReasons.join('；')}
                    </span>
                  </div>
                  {onClearError && (
                    <button
                      type="button"
                      onClick={onClearError}
                      className="p-0.5 rounded hover:bg-rose-200 text-[#8c1d18] shrink-0"
                      title="關閉提示"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </motion.div>
              ) : notice ? (
                <motion.div
                  key={`notice-${notice.tone}`}
                  initial={{ opacity: 0, y: 4, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 4, scale: 0.98 }}
                  transition={{ duration: 0.16 }}
                  title={notice.text}
                  className={`w-full max-w-[560px] max-h-[54px] rounded-lg border-2 px-2.5 py-1.5 flex items-center justify-between gap-2 shadow-lg ${
                    notice.tone === 'warning'
                      ? 'bg-[#fef3c7] border-[#b45309] text-[#78350f]'
                      : 'bg-[#ede9fe] border-[#6d28d9] text-[#3b0764]'
                  }`}
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <AlertCircle
                      className={`w-4 h-4 shrink-0 ${
                        notice.tone === 'warning' ? 'text-[#b45309]' : 'text-[#6d28d9]'
                      }`}
                    />
                    <span className="text-[11px] font-extrabold leading-snug line-clamp-2">
                      {notice.text}
                    </span>
                  </div>
                  {onClearNotice && (
                    <button
                      type="button"
                      onClick={onClearNotice}
                      className="p-0.5 rounded hover:bg-black/10 shrink-0"
                      title="關閉提示"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </motion.div>
              ) : null}
            </AnimatePresence>
          </div>

          {/* 右段：4 枚放大版立體圓柱木質家族成員棋子凹槽 */}
          <div
            className={`wood-well rounded-lg flex items-center shrink-0 ${
              density === 'comfortable'
                ? 'px-2.5 py-0.5 gap-1.5 min-h-[58px]'
                : density === 'ultra'
                ? 'px-1.5 py-0 gap-0.5 min-h-[38px]'
                : 'px-2 py-0 gap-1 min-h-[44px]'
            } ${
              isMyActionTurn ? 'ring-1 ring-[#fde047]/65' : ''
            }`}
          >
            {me.availableWorkers.length === 0 ? (
              <span className="text-xs font-bold text-[#e5cfa6]/70 px-3">
                本輪成員已全數落子
              </span>
            ) : (
              me.availableWorkers.map((color) => (
                <DraggablePawnSlot
                  key={color}
                  playerColor={me.color}
                  workerColor={color}
                  value={getEffectiveBaseDieValue(G, myPlayerID, color)}
                  selected={!readOnly && selectedWorker === color}
                  canDrag={
                    !readOnly &&
                    ((isMyActionTurn && !G.turnMainActionDone) || canPreMove)
                  }
                  readOnly={readOnly}
                  density={density}
                  onClick={() => onSelectWorker(color)}
                />
              ))
            )}
          </div>
        </div>
      </div>
    </section>
  );
};
