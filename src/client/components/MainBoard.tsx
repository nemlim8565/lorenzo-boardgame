import React from 'react';
import { useDroppable } from '@dnd-kit/core';
import { motion } from 'framer-motion';
import { Church, Crown, Lock, Store } from 'lucide-react';
import { getCardById } from '../../engine/cards';
import { getExcommunicationById } from '../../engine/excommunications';
import { calculateActionValue } from '../../engine/modifiers';
import { CARD_COLORS, FAITH_TRACK_VP } from '../../engine/reducers';
import type {
  ActionDraft,
  ActionTarget,
  BoardHighlightMap,
  CardColor,
  CardDefinition,
  ExcommunicationTile,
  GameState,
  Period,
  PlacedWorker,
  SpaceHighlight,
} from '../../engine/types';
import {
  ChurchBackdrop,
  ChurchBasilicaCrown,
  CouncilBackdrop,
  HarvestBackdrop,
  MarketAwningStrip,
  MarketBackdrop,
  ProductionBackdrop,
} from './BoardZoneBackdrops';
import { CardVisual } from './CardVisual';
import { targetToDropId } from './dndTypes';
import {
  DifferentPrivilegesIcon,
  FamilyPawn,
  HarvestIcon,
  ImmediateLightningIcon,
  LeaderCardMiniIcon,
  PrivilegeIcon,
  ProductionIcon,
  ResourceBundleIcons,
  ResourceIcon,
  SpecialTokenIcon,
  TowerMiniIcon,
} from './icons/GameIcons';
import type { PreMoveIntent } from '../preMove';
import { StackedTrackTokens, WoodenTrackDisc } from './ScoreTracks';

interface MainBoardProps {
  G: GameState;
  myPlayerID: string;
  highlights: BoardHighlightMap | null;
  activeDraft: ActionDraft | null;
  preMove?: PreMoveIntent | null;
  recentBotTarget?: ActionTarget | null;
  isDraggingPawn: boolean;
  onSelectTarget: (target: ActionTarget, suggestedServants?: number) => void;
  onHoverCard: (card: CardDefinition | null) => void;
  onHoverExcomm: (tile: ExcommunicationTile | null) => void;
}

function isSameTarget(a: ActionTarget | null, b: ActionTarget): boolean {
  if (!a || a.type !== b.type) return false;
  if (a.type === 'tower' && b.type === 'tower') {
    return a.color === b.color && a.floor === b.floor;
  }
  if (
    (a.type === 'harvest' && b.type === 'harvest') ||
    (a.type === 'production' && b.type === 'production')
  ) {
    return a.isMulti === b.isMulti;
  }
  if (a.type === 'market' && b.type === 'market') {
    return a.slotIndex === b.slotIndex;
  }
  return true;
}

const DroppableActionZone: React.FC<{
  target: ActionTarget;
  highlight?: SpaceHighlight;
  selected: boolean;
  preMoved?: boolean;
  recentBotHighlight?: boolean;
  isDraggingPawn: boolean;
  onClick: () => void;
  className?: string;
  children: (isOver: boolean) => React.ReactNode;
}> = ({
  target,
  highlight,
  selected,
  preMoved = false,
  recentBotHighlight = false,
  isDraggingPawn,
  onClick,
  className = '',
  children,
}) => {
  const dropId = targetToDropId(target);
  const { setNodeRef, isOver } = useDroppable({ id: dropId });

  let highlightClass = '';
  if (isOver && highlight?.status === 'gray') {
    highlightClass = 'ring-2 ring-rose-500 brightness-90';
  } else if (isOver) {
    highlightClass =
      'ring-4 ring-emerald-300 scale-[1.02] shadow-[0_0_24px_rgba(74,222,128,0.65)] z-10';
  } else if (selected) {
    highlightClass = 'ring-3 ring-cyan-300 shadow-[0_0_16px_rgba(103,232,249,0.55)]';
  } else if (preMoved) {
    highlightClass =
      'ring-4 ring-violet-400 shadow-[0_0_20px_rgba(167,139,250,0.8)] z-10';
  } else if (recentBotHighlight) {
    highlightClass =
      'ring-4 ring-[#facc15] shadow-[0_0_24px_rgba(250,204,21,0.85)] z-10';
  } else if (highlight?.status === 'green') {
    highlightClass = isDraggingPawn
      ? 'ring-3 ring-emerald-300 shadow-[0_0_16px_rgba(74,222,128,0.55)]'
      : 'ring-2 ring-emerald-400/90';
  } else if (highlight?.status === 'yellow') {
    highlightClass = isDraggingPawn
      ? 'ring-3 ring-amber-300 shadow-[0_0_16px_rgba(251,191,36,0.55)]'
      : 'ring-2 ring-amber-400/90';
  } else if (highlight?.status === 'gray') {
    highlightClass = 'opacity-65 saturate-50 hover:opacity-90';
  }

  return (
    <div
      ref={setNodeRef}
      role="button"
      tabIndex={0}
      onClick={onClick}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onClick();
        }
      }}
      title={
        highlight?.status === 'gray' && highlight.reasons.length > 0
          ? `不可放置原因：${highlight.reasons.join('；')}`
          : undefined
      }
      className={`transition-all cursor-pointer select-none ${highlightClass} ${className}`}
    >
      {children(isOver)}
    </div>
  );
};

const HighlightBadge: React.FC<{ highlight?: SpaceHighlight }> = ({
  highlight,
}) => {
  if (!highlight) return null;
  if (highlight.status === 'green') {
    return (
      <span className="px-1.5 py-0.5 rounded bg-emerald-600 border border-[#173d24] text-white text-[9px] font-extrabold leading-none shadow-sm">
        可放
      </span>
    );
  }
  if (highlight.status === 'yellow' && highlight.minServantsNeeded !== null) {
    return (
      <span className="px-1.5 py-0.5 rounded bg-amber-400 border border-[#5c3605] text-[#2b170a] text-[9px] font-extrabold leading-none shadow-sm">
        +{highlight.minServantsNeeded}僕
      </span>
    );
  }
  if (highlight.status === 'gray') {
    return <Lock className="w-3 h-3 text-[#6e553b]" />;
  }
  return null;
};

const PlacedPawnAnimated: React.FC<{
  worker: PlacedWorker;
  G: GameState;
}> = ({ worker, G }) => {
  const owner = G.players[worker.playerId];
  return (
    <motion.div
      initial={{ scale: 1.35, y: -12, opacity: 0.75 }}
      animate={{ scale: 1, y: 0, opacity: 1 }}
      transition={{ type: 'spring', stiffness: 420, damping: 22 }}
      className="inline-flex flex-col items-center"
    >
      <FamilyPawn
        playerColor={owner.color}
        workerColor={worker.workerColor}
        value={worker.actionValue}
        size="sm"
        label={`${owner.name}（點數 ${worker.actionValue}）`}
      />
    </motion.div>
  );
};

// 單人行動格專用堆疊顯示：當領袖「阿里奧斯托」進入已被佔據的單人格時，完整並排錯位呈現所有同格棋子而不覆蓋
const PlacedPawnCluster: React.FC<{
  primary: PlacedWorker | null;
  extras?: PlacedWorker[];
  ghost?: React.ReactNode;
  G: GameState;
  emptyFallback: React.ReactNode;
}> = ({ primary, extras = [], ghost, G, emptyFallback }) => {
  const workers = primary ? [primary, ...extras] : [...extras];
  if (workers.length === 0) {
    return <>{ghost ?? emptyFallback}</>;
  }
  const totalCount = workers.length + (ghost ? 1 : 0);
  if (totalCount === 1) {
    return <PlacedPawnAnimated worker={workers[0]} G={G} />;
  }
  const scaleClass = totalCount === 2 ? 'scale-[0.82]' : 'scale-[0.72]';
  const overlapClass = totalCount === 2 ? '-space-x-5' : '-space-x-6';
  const summaryTitle = workers
    .map((w) => `${G.players[w.playerId]?.name ?? w.playerId}（點數 ${w.actionValue}）`)
    .join(' / ');

  return (
    <div
      className={`inline-flex items-center justify-center ${overlapClass} ${scaleClass} origin-center`}
      title={summaryTitle}
    >
      {workers.map((w, idx) => (
        <div
          key={`${w.playerId}-${w.workerColor}-${idx}`}
          style={{ zIndex: idx + 1 }}
          className={idx % 2 === 1 ? 'translate-y-1' : '-translate-y-0.5'}
        >
          <PlacedPawnAnimated worker={w} G={G} />
        </div>
      ))}
      {ghost && (
        <div style={{ zIndex: workers.length + 1 }} className="translate-y-1">
          {ghost}
        </div>
      )}
    </div>
  );
};

// 還原範例圖 A 四座石砌城堡高塔（城垛頂冠 ＋ 絲質色旗 ＋ 磚石左右柱）
const TOWER_PALETTE: Record<
  CardColor,
  { title: string; velvet: string; banner: string; crest: string }
> = {
  territory: { title: '領地高塔', velvet: '#1f643a', banner: '#29804b', crest: '#174f2d' },
  character: { title: '角色高塔', velvet: '#1d4d82', banner: '#2563a6', crest: '#153a63' },
  building: { title: '建築高塔', velvet: '#a46b14', banner: '#c9881b', crest: '#7d4f0c' },
  venture: { title: '投資高塔', velvet: '#552478', banner: '#6e3299', crest: '#3e1859' },
};

const TowerBattlementCrown: React.FC<{
  color: CardColor;
  hasTax: boolean;
  adaptationTile?: GameState['adaptationTile'] | null;
}> = ({ color, hasTax, adaptationTile }) => {
  const pal = TOWER_PALETTE[color];
  return (
    <div className="relative">
      {/* 城垛石磚頂冠 */}
      <div className="flex items-end justify-between px-1">
        <div className="flex gap-1">
          <div className="w-4 h-3 bg-[#d9cbb0] border-2 border-b-0 border-[#3b2818]" />
          <div className="w-4 h-2.5 bg-[#cfc0a2] border-2 border-b-0 border-[#3b2818]" />
        </div>
        <div className="flex gap-1">
          <div className="w-4 h-2.5 bg-[#cfc0a2] border-2 border-b-0 border-[#3b2818]" />
          <div className="w-4 h-3 bg-[#d9cbb0] border-2 border-b-0 border-[#3b2818]" />
        </div>
      </div>

      {/* 橫樑與中央族徽盾牌 */}
      <div className="bg-gradient-to-b from-[#e4d8be] to-[#c2b191] border-2 border-[#3b2818] px-2.5 py-1.5 flex items-center justify-between gap-1 shadow-md">
        <div className="flex items-center gap-1.5 min-w-0">
          <div
            style={{ backgroundColor: pal.crest }}
            className="w-6 h-6 rounded-sm border-2 border-[#f3dfa8] flex items-center justify-center shadow shrink-0"
          >
            <TowerMiniIcon color={color} size={15} />
          </div>
          <span className="font-extrabold text-xs text-[#2b170a] tracking-wide shrink-0">
            {pal.title}
          </span>
          {adaptationTile && (
            <span
              title={`適應板塊（${
                adaptationTile.mode === '5_players' ? '5 人 1/2/4/6' : '2–4 人 5/6/7/8'
              }）：覆蓋本塔各樓層最低點數，且本輪 3F/4F 樓層獎勵失效；每輪末向右輪換至下一座基礎高塔`}
              className={`inline-flex items-center px-1.5 py-0.5 rounded text-[9.5px] font-black border shadow-sm shrink-0 leading-none ${
                adaptationTile.mode === '5_players'
                  ? 'bg-emerald-700 border-emerald-200 text-emerald-50'
                  : 'bg-slate-800 border-amber-300 text-amber-200'
              }`}
            >
              適應 {adaptationTile.floorValues.join('/')}
            </span>
          )}
        </div>

        {hasTax ? (
          <span
            title="此高塔已有家族成員，再進入需額外支付 3 金錢"
            className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-[#991b1b] border border-[#f5d380] text-[#fff3c4] text-[10px] font-extrabold shadow shrink-0"
          >
            <span>塔稅 3</span>
            <ResourceIcon type="coin" size={12} />
          </span>
        ) : null}
      </div>
    </div>
  );
};

export const MainBoard: React.FC<MainBoardProps> = ({
  G,
  myPlayerID,
  highlights,
  activeDraft,
  preMove = null,
  recentBotTarget = null,
  isDraggingPawn,
  onSelectTarget,
  onHoverCard,
  onHoverExcomm,
}) => {
  const playerCount = G.turnOrder.length;
  const me = G.players[myPlayerID];
  const lastMoveTarget = recentBotTarget ?? G.lastPlacement?.target ?? null;

  const renderGhostPawn = (target: ActionTarget) => {
    if (!me) return null;
    if (activeDraft && isSameTarget(activeDraft.target, target)) {
      const effectiveVal = calculateActionValue(G, myPlayerID, activeDraft).finalValue;
      return (
        <FamilyPawn
          playerColor={me.color}
          workerColor={activeDraft.workerColor}
          value={effectiveVal}
          size="sm"
          ghost
          label={`預演落子位置（最終點數 ${effectiveVal}）`}
        />
      );
    }
    if (preMove && isSameTarget(preMove.target, target)) {
      const effectiveVal = calculateActionValue(G, myPlayerID, {
        workerColor: preMove.workerColor,
        target: preMove.target,
        servantsSpent: preMove.servantsSpent,
      }).finalValue;
      return (
        <div className="inline-flex flex-col items-center gap-0.5">
          <FamilyPawn
            playerColor={me.color}
            workerColor={preMove.workerColor}
            value={effectiveVal}
            size="sm"
            ghost
            label={`已預約落子位置（點數 ${effectiveVal}）`}
          />
          <span className="px-1.5 py-0.2 rounded bg-violet-700 border border-violet-200 text-white text-[8.5px] font-black shadow">
            已預約
          </span>
        </div>
      );
    }
    return null;
  };

  return (
    <div className="h-full flex flex-col justify-between gap-2.5">
      {/* ================= 1. 獨立石砌文藝復興高塔（4 塔，或《文藝復興家族》5 塔並排） ================= */}
      <section
        className={`grid gap-2 items-stretch ${
          G.specialTower ? 'grid-cols-5' : 'grid-cols-4'
        }`}
      >
        {CARD_COLORS.map((color) => {
          const pal = TOWER_PALETTE[color];
          const floors = [...G.towers[color]].reverse(); // 4F 在上，1F 在下
          const hasAnyWorker = G.towers[color].some((f) => f.worker !== null);
          const isAdaptedHere = G.adaptationTile?.currentTower === color;
          const adaptedValues = isAdaptedHere ? G.adaptationTile!.floorValues : null;

          return (
            <div key={color} className="flex flex-col drop-shadow-[0_10px_14px_rgba(22,11,4,0.65)]">
              <div className="relative">
                <TowerBattlementCrown
                  color={color}
                  hasTax={hasAnyWorker}
                  adaptationTile={isAdaptedHere ? G.adaptationTile : null}
                />
              </div>

              {/* 塔身：左右石磚柱 ＋ 中央絲質色底 */}
              <div className="flex items-stretch">
                {/* 左側雕刻石磚柱 */}
                <div className="w-2 shrink-0 stone-pillar-left border-l-2 border-r-2" />

                {/* 中央高塔絨布內腔與 4 層羊皮紙卡位 */}
                <div
                  style={{ backgroundColor: pal.velvet }}
                  className="flex-1 min-w-0 p-1 space-y-1 relative"
                >
                  {/* 兩側細長絲質旗幟邊條 */}
                  <div
                    style={{ backgroundColor: pal.banner }}
                    className="absolute inset-y-0 left-0 w-1 opacity-75"
                  />
                  <div
                    style={{ backgroundColor: pal.banner }}
                    className="absolute inset-y-0 right-0 w-1 opacity-75"
                  />

                  {floors.map((floorObj) => {
                    const card = floorObj.cardId
                      ? getCardById(floorObj.cardId)
                      : undefined;
                    const target: ActionTarget = {
                      type: 'tower',
                      color,
                      floor: floorObj.floor,
                    };
                    const hl = highlights?.towers[color][floorObj.floor - 1];
                    const selected = isSameTarget(
                      activeDraft?.target ?? null,
                      target
                    );
                    const suggested =
                      hl?.status === 'yellow' && hl.minServantsNeeded !== null
                        ? hl.minServantsNeeded
                        : 0;

                    return (
                      <DroppableActionZone
                        key={floorObj.floor}
                        target={target}
                        highlight={hl}
                        selected={selected}
                        preMoved={isSameTarget(preMove?.target ?? null, target)}
                        recentBotHighlight={isSameTarget(lastMoveTarget, target)}
                        isDraggingPawn={isDraggingPawn}
                        onClick={() => onSelectTarget(target, suggested)}
                        className="rounded-lg flex items-stretch gap-1 h-[98px] relative"
                      >
                        {() => (
                          <>
                            {/* 左：v4 羊皮紙橫式無字大圖示發展卡（四塔嚴格等高對齊） */}
                            {card ? (
                              <CardVisual
                                card={card}
                                variant="tower"
                                onHover={onHoverCard}
                              />
                            ) : (
                              <div className="flex-1 h-[98px] rounded-md border-2 border-dashed border-[#ead7b0]/40 bg-black/20 flex items-center justify-center text-[11px] text-[#f5e7c7]/55 italic">
                                已被拿取
                              </div>
                            )}

                            {/* 右：石砌樓層落子台（四塔嚴格等高對齊，上方放大 3F/4F 樓層獎勵大圖示 ＋ 下方圓形點數槽） */}
                            <div className="w-[50px] shrink-0 h-[98px] rounded-md bg-gradient-to-b from-[#e5d8bc] to-[#c4b18e] border-2 border-[#3a2313] flex flex-col items-center justify-between py-1 px-0.5 shadow-inner relative">
                              <div className="h-[34px] flex items-center justify-center">
                                {floorObj.floorBonus && !adaptedValues ? (
                                  <span
                                    className="inline-flex items-center justify-center gap-0.5"
                                    title="立即獲得此樓層圖板格獎勵"
                                  >
                                    <ImmediateLightningIcon size={17} />
                                    <ResourceBundleIcons
                                      bundle={floorObj.floorBonus}
                                      size={28}
                                      compact
                                    />
                                  </span>
                                ) : (
                                  <span
                                    className="text-[10px] font-extrabold text-[#6b4f30]/75"
                                    title={
                                      adaptedValues && floorObj.floorBonus
                                        ? '受適應板塊覆蓋，本輪無樓層格獎勵'
                                        : undefined
                                    }
                                  >
                                    {floorObj.floor}F
                                  </span>
                                )}
                              </div>

                              {/* 凹槽圓座（若受適應板塊覆蓋則顯示覆蓋後點數） */}
                              <div
                                className={`w-11 h-11 rounded-full border-2 shadow-inner flex items-center justify-center ${
                                  adaptedValues
                                    ? G.adaptationTile?.mode === '5_players'
                                      ? 'bg-[#d8ecd4] border-emerald-700'
                                      : 'bg-[#cbd5e1] border-slate-800'
                                    : 'bg-[#b5a17d] border-[#4d341c]'
                                }`}
                              >
                                <PlacedPawnCluster
                                  primary={floorObj.worker}
                                  extras={floorObj.extraWorkers}
                                  ghost={renderGhostPawn(target)}
                                  G={G}
                                  emptyFallback={
                                    <span
                                      className={`text-[15px] font-black ${
                                        adaptedValues
                                          ? G.adaptationTile?.mode === '5_players'
                                            ? 'text-emerald-900'
                                            : 'text-rose-900'
                                          : 'text-[#2b170a]'
                                      }`}
                                    >
                                      {adaptedValues
                                        ? adaptedValues[floorObj.floor - 1]
                                        : floorObj.requiredValue}
                                    </span>
                                  }
                                />
                              </div>

                              {/* 浮動狀態徽章，絕不撐高樓層導致四塔歪斜 */}
                              {hl && (
                                <div className="absolute -bottom-1.5 right-0.5 z-10 pointer-events-none">
                                  <HighlightBadge highlight={hl} />
                                </div>
                              )}
                            </div>
                          </>
                        )}
                      </DroppableActionZone>
                    );
                  })}
                </div>

                {/* 右側雕刻石磚柱 */}
                <div className="w-2 shrink-0 stone-pillar-right border-l-2 border-r-2" />
              </div>

              {/* 石砌底座基石 */}
              <div className="h-3 bg-gradient-to-b from-[#d8cab0] to-[#a89574] border-2 border-[#3b2818] rounded-b-sm" />
            </div>
          );
        })}

        {/* 第 5 座特殊高塔（僅《文藝復興家族》擴充顯示） */}
        {G.specialTower && (() => {
          const specialFloors = [...G.specialTower].reverse();
          const hasAnyWorker = G.specialTower.some((f) => f.worker !== null);
          return (
            <div className="flex flex-col h-full drop-shadow-[0_10px_14px_rgba(22,11,4,0.65)]">
              <div className="relative">
                {/* 與前四座高塔完全等高的城垛石磚頂冠（h-3 / h-2.5） */}
                <div className="flex items-end justify-between px-1">
                  <div className="flex gap-1">
                    <div className="w-4 h-3 bg-[#e7dfd1] border-2 border-b-0 border-[#3b2818]" />
                    <div className="w-4 h-2.5 bg-[#d6cbb7] border-2 border-b-0 border-[#3b2818]" />
                  </div>
                  <div className="flex gap-1">
                    <div className="w-4 h-2.5 bg-[#d6cbb7] border-2 border-b-0 border-[#3b2818]" />
                    <div className="w-4 h-3 bg-[#e7dfd1] border-2 border-b-0 border-[#3b2818]" />
                  </div>
                </div>
                {/* 與前四座高塔完全等高的橫樑與紋章框（px-2.5 py-1.5 + w-6 h-6） */}
                <div className="bg-gradient-to-b from-[#f3ede0] to-[#d9ccb4] border-2 border-[#3b2818] px-2.5 py-1.5 flex items-center justify-between gap-1 shadow-md">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <div className="w-6 h-6 rounded-sm border-2 border-[#f3dfa8] bg-[#44403c] flex items-center justify-center shadow shrink-0">
                      <SpecialTokenIcon size={16} />
                    </div>
                    <span className="font-extrabold text-xs text-[#2b170a] tracking-wide truncate">
                      特殊高塔
                    </span>
                  </div>
                  {hasAnyWorker && (
                    <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-[#991b1b] border border-[#f5d380] text-[#fff3c4] text-[10px] font-extrabold shadow shrink-0">
                      <span>塔稅 3</span>
                      <ResourceIcon type="coin" size={12} />
                    </span>
                  )}
                </div>
              </div>

              <div className="flex-1 flex items-stretch">
                <div className="w-2 shrink-0 stone-pillar-left border-l-2 border-r-2" />
                <div className="flex-1 min-w-0 p-1 flex flex-col justify-between gap-1 relative bg-[#57534e]">
                  {specialFloors.map((floorObj) => {
                    const card = floorObj.cardId ? getCardById(floorObj.cardId) : undefined;
                    const target: ActionTarget = {
                      type: 'tower',
                      color: 'special',
                      floor: floorObj.floor,
                    };
                    const hl = highlights?.specialTower?.[floorObj.floor - 1];
                    const selected = isSameTarget(activeDraft?.target ?? null, target);
                    const suggested =
                      hl?.status === 'yellow' && hl.minServantsNeeded !== null
                        ? hl.minServantsNeeded
                        : 0;

                    return (
                      <DroppableActionZone
                        key={floorObj.floor}
                        target={target}
                        highlight={hl}
                        selected={selected}
                        preMoved={isSameTarget(preMove?.target ?? null, target)}
                        recentBotHighlight={isSameTarget(lastMoveTarget, target)}
                        isDraggingPawn={isDraggingPawn}
                        onClick={() => onSelectTarget(target, suggested)}
                        className="rounded-lg flex items-stretch gap-1 h-[98px] relative"
                      >
                        {() => (
                          <>
                            {card ? (
                              <CardVisual
                                card={card}
                                variant="tower"
                                emphasizeColor
                                onHover={onHoverCard}
                              />
                            ) : (
                              <div className="flex-1 h-[98px] rounded-md border-2 border-dashed border-[#ead7b0]/40 bg-black/20 flex items-center justify-center text-[11px] text-[#f5e7c7]/55 italic">
                                已被拿取
                              </div>
                            )}
                            <div className="w-[50px] shrink-0 h-[98px] rounded-md bg-gradient-to-b from-[#f2ece0] to-[#d2c5ae] border-2 border-[#3a2313] flex flex-col items-center justify-between py-1 px-0.5 shadow-inner relative">
                              <div className="h-[34px] flex items-center justify-center">
                                {floorObj.specialTokenBonus ? (
                                  <span
                                    className="inline-flex items-center justify-center gap-0.5"
                                    title={`立即獲得 ${floorObj.specialTokenBonus} 個特殊代幣`}
                                  >
                                    <ImmediateLightningIcon size={15} />
                                    <SpecialTokenIcon
                                      size={24}
                                      count={floorObj.specialTokenBonus}
                                    />
                                  </span>
                                ) : (
                                  <span className="text-[10px] font-extrabold text-[#6b4f30]/75">
                                    {floorObj.floor}F
                                  </span>
                                )}
                              </div>
                              <div className="w-11 h-11 rounded-full bg-[#c9bda6] border-2 border-[#4d341c] shadow-inner flex items-center justify-center">
                                <PlacedPawnCluster
                                  primary={floorObj.worker}
                                  extras={floorObj.extraWorkers}
                                  ghost={renderGhostPawn(target)}
                                  G={G}
                                  emptyFallback={
                                    <span className="text-[15px] font-black text-[#2b170a]">
                                      {floorObj.requiredValue}
                                    </span>
                                  }
                                />
                              </div>
                              {hl && (
                                <div className="absolute -bottom-1.5 right-0.5 z-10 pointer-events-none">
                                  <HighlightBadge highlight={hl} />
                                </div>
                              )}
                            </div>
                          </>
                        )}
                      </DroppableActionZone>
                    );
                  })}
                </div>
                <div className="w-2 shrink-0 stone-pillar-right border-l-2 border-r-2" />
              </div>
              <div className="h-3 bg-gradient-to-b from-[#ebe3d3] to-[#b5a78f] border-2 border-[#3b2818] rounded-b-sm" />
            </div>
          );
        })()}
      </section>

      {/* ================= 2. 羊皮紙實體下半圖板（教廷信仰軌 ＋ 四大行動拱廊） ================= */}
      <section className="parchment-scroll rounded-xl p-2.5 flex-1 flex flex-col gap-2">
        {/* 2A. 信仰軌與教廷開示（紅金哥德拱門簷飾 ＋ 彩繪玻璃大教堂底景 ＋ 階梯式大理石信仰軌） */}
        <div className="relative overflow-hidden rounded-lg border-2 border-[#7f1d1d] bg-[#f3e4d5] shadow-md">
          <ChurchBackdrop />
          <ChurchBasilicaCrown />
          <div className="relative z-10 p-2.5 pt-2 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#a6674c]/55 pb-1">
              <div className="flex items-center gap-1.5 text-xs font-black text-[#6b1414]">
                <Church className="w-4 h-4 text-[#991b1b]" />
                <span>信仰軌與教廷開示</span>
              </div>
            </div>

            {/* 3 時期逐出教會懲罰板塊（教堂尖拱門微透底，讓後方聖光彩窗自然透出） */}
            <div className="grid grid-cols-3 gap-2">
              {([1, 2, 3] as Period[]).map((period) => {
                const tileId = G.excommunicationTiles[period - 1];
                const tile = getExcommunicationById(tileId);
                const affected = G.turnOrder
                  .map((pid) => G.players[pid])
                  .filter((p) => p.excommunicatedPeriods.includes(period));

                return (
                  <div
                    key={period}
                    onMouseEnter={() => onHoverExcomm(tile ?? null)}
                    onMouseLeave={() => onHoverExcomm(null)}
                    className={`rounded-t-xl rounded-b-md border-2 px-2.5 py-1.5 transition backdrop-blur-[1px] ${
                      G.period === period
                        ? 'bg-[#fce9df]/88 border-[#991b1b] shadow-[0_0_12px_rgba(185,28,28,0.28)]'
                        : 'bg-[#f8efe0]/82 border-[#8c5a3c]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5 mb-0.5">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="px-1.5 py-0.5 rounded-sm bg-[#8c1d18] text-[#fff3d6] text-[10px] font-extrabold shrink-0">
                          時期 {period}
                        </span>
                        <ResourceIcon type="faith" value={period + 2} size={22} />
                        <span className="text-xs font-extrabold text-[#2b170a] truncate">
                          {tile?.name ?? tileId}
                        </span>
                      </div>
                      {affected.length > 0 && (
                        <div className="flex items-center gap-1 shrink-0">
                          {affected.map((p) => (
                            <span
                              key={p.id}
                              title={`${p.name} 已受第 ${period} 時期懲罰`}
                              className="inline-flex"
                            >
                              <WoodenTrackDisc
                                player={p}
                                isMe={p.id === myPlayerID}
                                size="sm"
                              />
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                    <p className="text-[11px] text-[#52381f] line-clamp-1 font-medium">
                      {tile?.description}
                    </p>
                  </div>
                );
              })}
            </div>

            {/* 完整 0~15 信仰軌（大理石階梯漸層 ＋ 當前時期紅金目標格） */}
            <div className="pb-0.5">
              <div className="grid grid-cols-[repeat(16,minmax(0,1fr))] min-w-[740px] border-2 border-[#6e1c16] rounded-md bg-[#f8efe0]/88 shadow-inner">
                {FAITH_TRACK_VP.map((vp, faithIdx) => {
                  const isThreshold =
                    faithIdx === 3 || faithIdx === 4 || faithIdx === 5;
                  const isCurrentTarget = faithIdx === G.period + 2;
                  const isMyDellaRovere =
                    G.players[myPlayerID]?.familyTileId === 'della_rovere';
                  const isDellaStep = faithIdx === 5 || faithIdx === 10 || faithIdx === 15;
                  const dellaTileRecord = G.specialFaithTiles?.find(
                    (t) => t.step === faithIdx
                  );
                  const dellaTile =
                    isMyDellaRovere && isDellaStep && !dellaTileRecord?.claimedByPlayerId;
                  const playersHere = G.turnOrder
                    .map((pid) => G.players[pid])
                    .filter((p) =>
                      faithIdx === FAITH_TRACK_VP.length - 1
                        ? p.resources.faith >= faithIdx
                        : p.resources.faith === faithIdx
                    );

                  return (
                    <div
                      key={faithIdx}
                      className={`group relative border-r last:border-r-0 first:rounded-l last:rounded-r border-[#a67c56] p-1 flex flex-col items-center justify-between min-h-[48px] ${
                        isCurrentTarget
                          ? 'bg-gradient-to-b from-[#f3c6b6] to-[#e9a996] border-t-2 border-t-[#991b1b]'
                          : dellaTile
                          ? 'bg-gradient-to-b from-[#e0e7ff]/95 to-[#c7d2fe]/90 border-t-2 border-t-[#4338ca]'
                          : 'bg-gradient-to-b from-[#faf4e8]/90 to-[#efe2c6]/90'
                      }`}
                    >
                      <div className="flex items-center justify-between w-full text-[9px] font-extrabold">
                        <span
                          className={
                            isCurrentTarget
                              ? 'text-[#7f1d1d]'
                              : dellaTile
                              ? 'text-[#312e81]'
                              : 'text-[#5b3d22]'
                          }
                        >
                          {faithIdx}
                          {faithIdx === 15 ? '+' : ''}
                        </span>
                        {isThreshold && (
                          <span
                            className={`text-[8px] px-0.5 rounded ${
                              isCurrentTarget
                                ? 'bg-[#8c1d18] text-[#fde68a]'
                                : 'bg-[#dfd0b8] text-[#6b4c30]'
                            }`}
                          >
                            P{faithIdx - 2}
                          </span>
                        )}
                      </div>

                      {dellaTile && (
                        <>
                          <div className="w-full flex flex-wrap items-center justify-center gap-0.5">
                            {faithIdx === 15 ? (
                              <ResourceIcon type="vp" value={10} size={18} />
                            ) : (
                              <>
                                <ResourceIcon type="wood" value={1} size={13} />
                                <ResourceIcon type="stone" value={1} size={13} />
                                <ResourceIcon
                                  type="coin"
                                  value={faithIdx === 10 ? 2 : 1}
                                  size={13}
                                />
                                <ResourceIcon type="servant" value={1} size={13} />
                                <ResourceIcon type="military" value={1} size={13} />
                                <LeaderCardMiniIcon
                                  size={15}
                                  mode={faithIdx === 5 ? 'draw' : 'free'}
                                  badge={faithIdx === 5 ? '2' : undefined}
                                />
                              </>
                            )}
                          </div>
                          {/* Hover 浮出完整獎勵預覽卡 */}
                          <div
                            className={`hidden group-hover:flex flex-col gap-1 absolute bottom-full mb-1.5 z-50 pointer-events-none w-max max-w-[230px] rounded-xl border-2 border-[#4338ca] bg-[#eef2ff] px-2.5 py-2 shadow-xl text-[#1e1b4b] ${
                              faithIdx === 15
                                ? 'right-0'
                                : 'left-1/2 -translate-x-1/2'
                            }`}
                          >
                            <div className="text-[11px] font-black text-[#312e81]">
                              德拉羅維雷 · 第 {faithIdx} 格獎勵
                            </div>
                            {faithIdx === 15 ? (
                              <div className="flex items-center gap-1.5 text-xs font-bold">
                                <ResourceIcon type="vp" value={10} size={22} />
                                <span>+10 點勝利點數</span>
                              </div>
                            ) : (
                              <>
                                <div className="flex items-center gap-1">
                                  <ResourceIcon type="wood" value={1} size={20} />
                                  <ResourceIcon type="stone" value={1} size={20} />
                                  <ResourceIcon
                                    type="coin"
                                    value={faithIdx === 10 ? 2 : 1}
                                    size={20}
                                  />
                                  <ResourceIcon type="servant" value={1} size={20} />
                                  <ResourceIcon type="military" value={1} size={20} />
                                  <LeaderCardMiniIcon
                                    size={22}
                                    mode={faithIdx === 5 ? 'draw' : 'free'}
                                    badge={faithIdx === 5 ? '2' : undefined}
                                  />
                                </div>
                                <div className="text-[11px] font-black text-[#78350f]">
                                  {faithIdx === 5
                                    ? '（抽 2 張領袖卡）'
                                    : '（免費打出 1 張領袖卡）'}
                                </div>
                              </>
                            )}
                          </div>
                        </>
                      )}

                      <div
                        className="flex items-center justify-center my-0.5 min-h-[22px]"
                        title={
                          playersHere.length > 0
                            ? playersHere
                                .map((p) => `${p.name}：${p.resources.faith} 點信仰`)
                                .join(' / ')
                            : undefined
                        }
                      >
                        <StackedTrackTokens
                          items={playersHere.map((p) => ({
                            player: p,
                            value: p.resources.faith,
                          }))}
                          myPlayerID={myPlayerID}
                          compact
                        />
                      </div>

                      <div className="text-[9px] font-extrabold text-[#991b1b] leading-none">
                        {vp}分
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* 2B. 四大實體行動拱廊（收成 / 生產 / 議會宮殿 / 市場） */}
        <div className="grid grid-cols-12 gap-2.5 pt-0.5">
          {/* 收成拱廊：左小單人格 ＋ 右寬大拱門（托斯卡尼丘陵淡彩背景） */}
          <div className="relative overflow-hidden col-span-3 rounded-lg border-2 border-[#23633a] bg-[#e5efe0] p-2 flex flex-col gap-1.5 shadow-sm">
            <HarvestBackdrop />
            <div className="relative z-10 flex items-center gap-1.5 text-xs font-extrabold text-[#174a29]">
              <HarvestIcon size={24} />
              <span>收成</span>
            </div>
            <div className="relative z-10 grid grid-cols-[84px_1fr] gap-1.5 flex-1">
              {(
                [
                  { isMulti: false, title: '單人', sub: '1+', hl: highlights?.harvestSingle },
                  { isMulti: true, title: '大拱門', sub: '-3', hl: highlights?.harvestMulti },
                ] as const
              ).map((item) => {
                const target: ActionTarget = {
                  type: 'harvest',
                  isMulti: item.isMulti,
                };
                const blocked2p = item.isMulti && playerCount <= 2;
                const selected = isSameTarget(activeDraft?.target ?? null, target);
                const suggested =
                  item.hl?.status === 'yellow' &&
                  item.hl.minServantsNeeded !== null
                    ? item.hl.minServantsNeeded
                    : 0;

                return (
                  <DroppableActionZone
                    key={String(item.isMulti)}
                    target={target}
                    highlight={item.hl}
                    selected={selected}
                    preMoved={isSameTarget(preMove?.target ?? null, target)}
                    recentBotHighlight={isSameTarget(lastMoveTarget, target)}
                    isDraggingPawn={isDraggingPawn}
                    onClick={() => onSelectTarget(target, suggested)}
                    className={`border-2 border-[#3a2313] p-1.5 min-h-[86px] flex flex-col items-center justify-between ${
                      item.isMulti ? 'rounded-t-2xl rounded-b-md' : 'rounded-md'
                    } ${
                      blocked2p ? 'wood-blocker' : 'bg-[#f6efe0]/88'
                    }`}
                  >
                    {() => (
                      <>
                        <div className="w-full flex items-center justify-between text-[10px] font-extrabold">
                          <span className={blocked2p ? 'text-[#f5e6c8]' : 'text-[#1c522f]'}>
                            {item.title}
                          </span>
                          <span
                            className={`px-1 rounded-sm ${
                              item.isMulti
                                ? 'bg-[#991b1b] text-white'
                                : 'bg-[#1c6b3a] text-white'
                            }`}
                          >
                            {item.sub}
                          </span>
                        </div>

                        {blocked2p ? (
                          <span className="text-[10px] font-extrabold text-[#f5e7c7] bg-[#2b170a]/80 px-1.5 py-0.5 rounded">
                            2人封閉板
                          </span>
                        ) : (
                          <div className="flex flex-wrap items-center justify-center gap-1 my-0.5">
                            {!item.isMulti ? (
                              <PlacedPawnCluster
                                primary={G.boardSpaces.harvestSingle}
                                extras={G.boardSpaces.harvestSingleExtra}
                                ghost={renderGhostPawn(target)}
                                G={G}
                                emptyFallback={
                                  <span className="w-10 h-10 rounded-full border-2 border-dashed border-[#6e8c74] flex items-center justify-center text-xs font-black text-[#3f6347]">
                                    1+
                                  </span>
                                }
                              />
                            ) : (
                              <>
                                {G.boardSpaces.harvestMulti.map((w, i) => (
                                  <PlacedPawnAnimated
                                    key={`${w.playerId}-${i}`}
                                    worker={w}
                                    G={G}
                                  />
                                ))}
                                {renderGhostPawn(target)}
                                {G.boardSpaces.harvestMulti.length === 0 &&
                                  !renderGhostPawn(target) && (
                                    <span className="text-[11px] font-bold text-[#4a6b52]">
                                      不限人數
                                    </span>
                                  )}
                              </>
                            )}
                          </div>
                        )}

                        <HighlightBadge highlight={item.hl} />
                      </>
                    )}
                  </DroppableActionZone>
                );
              })}
            </div>
          </div>

          {/* 生產拱廊：左小單人格 ＋ 右寬大拱門（暖琥珀工坊與齒輪暗紋背景） */}
          <div className="relative overflow-hidden col-span-3 rounded-lg border-2 border-[#945e14] bg-[#f4e5c8] p-2 flex flex-col gap-1.5 shadow-sm">
            <ProductionBackdrop />
            <div className="relative z-10 flex items-center gap-1.5 text-xs font-extrabold text-[#6b3f08]">
              <ProductionIcon size={24} />
              <span>生產</span>
            </div>
            <div className="relative z-10 grid grid-cols-[84px_1fr] gap-1.5 flex-1">
              {(
                [
                  { isMulti: false, title: '單人', sub: '1+', hl: highlights?.productionSingle },
                  { isMulti: true, title: '大拱門', sub: '-3', hl: highlights?.productionMulti },
                ] as const
              ).map((item) => {
                const target: ActionTarget = {
                  type: 'production',
                  isMulti: item.isMulti,
                };
                const blocked2p = item.isMulti && playerCount <= 2;
                const selected = isSameTarget(activeDraft?.target ?? null, target);
                const suggested =
                  item.hl?.status === 'yellow' &&
                  item.hl.minServantsNeeded !== null
                    ? item.hl.minServantsNeeded
                    : 0;

                return (
                  <DroppableActionZone
                    key={String(item.isMulti)}
                    target={target}
                    highlight={item.hl}
                    selected={selected}
                    preMoved={isSameTarget(preMove?.target ?? null, target)}
                    recentBotHighlight={isSameTarget(lastMoveTarget, target)}
                    isDraggingPawn={isDraggingPawn}
                    onClick={() => onSelectTarget(target, suggested)}
                    className={`border-2 border-[#3a2313] p-1.5 min-h-[86px] flex flex-col items-center justify-between ${
                      item.isMulti ? 'rounded-t-2xl rounded-b-md' : 'rounded-md'
                    } ${
                      blocked2p ? 'wood-blocker' : 'bg-[#fcf3de]/88'
                    }`}
                  >
                    {() => (
                      <>
                        <div className="w-full flex items-center justify-between text-[10px] font-extrabold">
                          <span className={blocked2p ? 'text-[#f5e6c8]' : 'text-[#6b3f08]'}>
                            {item.title}
                          </span>
                          <span
                            className={`px-1 rounded-sm ${
                              item.isMulti
                                ? 'bg-[#991b1b] text-white'
                                : 'bg-[#a46310] text-white'
                            }`}
                          >
                            {item.sub}
                          </span>
                        </div>

                        {blocked2p ? (
                          <span className="text-[10px] font-extrabold text-[#f5e7c7] bg-[#2b170a]/80 px-1.5 py-0.5 rounded">
                            2人封閉板
                          </span>
                        ) : (
                          <div className="flex flex-wrap items-center justify-center gap-1 my-0.5">
                            {!item.isMulti ? (
                              <PlacedPawnCluster
                                primary={G.boardSpaces.productionSingle}
                                extras={G.boardSpaces.productionSingleExtra}
                                ghost={renderGhostPawn(target)}
                                G={G}
                                emptyFallback={
                                  <span className="w-10 h-10 rounded-full border-2 border-dashed border-[#a68049] flex items-center justify-center text-xs font-black text-[#785320]">
                                    1+
                                  </span>
                                }
                              />
                            ) : (
                              <>
                                {G.boardSpaces.productionMulti.map((w, i) => (
                                  <PlacedPawnAnimated
                                    key={`${w.playerId}-${i}`}
                                    worker={w}
                                    G={G}
                                  />
                                ))}
                                {renderGhostPawn(target)}
                                {G.boardSpaces.productionMulti.length === 0 &&
                                  !renderGhostPawn(target) && (
                                    <span className="text-[11px] font-bold text-[#785320]">
                                      不限人數
                                    </span>
                                  )}
                              </>
                            )}
                          </div>
                        )}

                        <HighlightBadge highlight={item.hl} />
                      </>
                    )}
                  </DroppableActionZone>
                );
              })}
            </div>
          </div>

          {/* 議會宮殿：皇家紫金菱格掛毯與三連拱頂背景 ＋ 卷軸 5 選 1 圖例 */}
          <div className="relative overflow-hidden col-span-3 rounded-lg border-2 border-[#3b337a] bg-[#e9e6f5] p-2 flex flex-col gap-1.5 shadow-sm">
            <CouncilBackdrop />
            <div className="relative z-10 flex items-center justify-between gap-1">
              <div className="flex items-center gap-1 text-xs font-extrabold text-[#2a2161]">
                <Crown className="w-4 h-4 text-[#b47412]" />
                <span>議會宮殿</span>
              </div>
              <div className="inline-flex items-center gap-1.5">
                <ResourceIcon type="coin" value={1} size={26} />
                <PrivilegeIcon size={26} />
              </div>
            </div>

            <DroppableActionZone
              target={{ type: 'council' }}
              highlight={highlights?.council}
              selected={isSameTarget(activeDraft?.target ?? null, {
                type: 'council',
              })}
              preMoved={isSameTarget(preMove?.target ?? null, {
                type: 'council',
              })}
              recentBotHighlight={isSameTarget(lastMoveTarget, {
                type: 'council',
              })}
              isDraggingPawn={isDraggingPawn}
              onClick={() =>
                onSelectTarget(
                  { type: 'council' },
                  highlights?.council.status === 'yellow' &&
                    highlights.council.minServantsNeeded !== null
                    ? highlights.council.minServantsNeeded
                    : 0
                )
              }
              className="relative z-10 rounded-t-xl rounded-b-md border-2 border-[#3a2313] bg-[#f9f6fd]/88 px-2 py-1 h-[70px] shrink-0 flex items-center justify-between gap-1.5"
            >
              {() => (
                <>
                  <div className="flex items-center gap-1.5 flex-1 min-w-0 overflow-x-auto overflow-y-hidden py-0.5">
                    {G.boardSpaces.councilPalace.map((w, idx) => (
                      <div
                        key={`${w.playerId}-${idx}`}
                        className="flex flex-col items-center shrink-0"
                      >
                        <span className="text-[9px] text-[#5e3896] font-extrabold leading-none">
                          #{idx + 1}
                        </span>
                        <PlacedPawnAnimated worker={w} G={G} />
                      </div>
                    ))}
                    {renderGhostPawn({ type: 'council' })}
                    {G.boardSpaces.councilPalace.length === 0 &&
                      !renderGhostPawn({ type: 'council' }) && (
                        <span className="text-[11px] font-semibold text-[#5a4e8c] truncate">
                          拖曳棋子搶先重排下輪順位
                        </span>
                      )}
                  </div>
                  <div className="flex justify-end shrink-0 self-end">
                    <HighlightBadge highlight={highlights?.council} />
                  </div>
                </>
              )}
            </DroppableActionZone>

            {/* 議會特權卷軸可選 5 項獎勵圖示一覽 */}
            <div
              className="relative z-10 rounded-md bg-[#f5ecd4]/95 border border-[#9e87b8] px-1.5 py-1 flex items-center justify-between gap-1"
              title="每個議會特權卷軸可從以下 5 項獎勵中任選 1 項"
            >
              <div className="flex items-center gap-0.5 shrink-0">
                <PrivilegeIcon size={20} />
                <span className="text-[10px] font-black text-[#4c2e78]">➔</span>
              </div>
              <div className="flex-1 flex items-center justify-around gap-0.5">
                <span
                  className="inline-flex items-center"
                  title="1 木頭 ＋ 1 石頭"
                >
                  <ResourceIcon type="wood" value={1} size={21} />
                  <ResourceIcon type="stone" value={1} size={21} />
                </span>
                <div className="w-[1px] h-5 bg-[#c2ab82]" />
                <span title="2 僕人">
                  <ResourceIcon type="servant" value={2} size={22} />
                </span>
                <div className="w-[1px] h-5 bg-[#c2ab82]" />
                <span title="2 金錢">
                  <ResourceIcon type="coin" value={2} size={22} />
                </span>
                <div className="w-[1px] h-5 bg-[#c2ab82]" />
                <span title="2 軍事點數">
                  <ResourceIcon type="military" value={2} size={23} />
                </span>
                <div className="w-[1px] h-5 bg-[#c2ab82]" />
                <span title="1 信仰點數">
                  <ResourceIcon type="faith" value={1} size={22} />
                </span>
                {G.settings.useHousesOfRenaissance && (
                  <>
                    <div className="w-[1px] h-5 bg-[#c2ab82]" />
                    <span title="1 個特殊代幣">
                      <SpecialTokenIcon size={21} count={1} />
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* 佛羅倫斯市集：頂部紅白布篷簷 ＋ 鵝卵石廣場底紋 ＋ 4 格大圖示 */}
          <div className="relative overflow-hidden col-span-3 rounded-lg border-2 border-[#9a4416] bg-[#f4e2d3] flex flex-col shadow-sm">
            <MarketBackdrop />
            <MarketAwningStrip />
            <div className="relative z-10 p-2 pt-1.5 flex flex-col gap-1.5 flex-1">
              <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#752e0c]">
                <Store className="w-4 h-4 text-[#b5470e]" />
                <span>市集</span>
              </div>

              <div className="grid grid-cols-4 gap-1.5 flex-1">
              {([0, 1, 2, 3] as const).map((slotIndex) => {
                const target: ActionTarget = { type: 'market', slotIndex };
                const blocked = playerCount < 4 && slotIndex >= 2;
                const worker = G.boardSpaces.market[slotIndex];
                const hl = highlights?.market[slotIndex];
                const selected = isSameTarget(activeDraft?.target ?? null, target);
                const suggested =
                  hl?.status === 'yellow' && hl.minServantsNeeded !== null
                    ? hl.minServantsNeeded
                    : 0;

                return (
                  <DroppableActionZone
                    key={slotIndex}
                    target={target}
                    highlight={hl}
                    selected={selected}
                    preMoved={isSameTarget(preMove?.target ?? null, target)}
                    recentBotHighlight={isSameTarget(lastMoveTarget, target)}
                    isDraggingPawn={isDraggingPawn}
                    onClick={() => onSelectTarget(target, suggested)}
                    className={`rounded-md border-2 border-[#3a2313] p-1 min-h-[86px] flex flex-col items-center justify-between ${
                      blocked ? 'wood-blocker' : 'bg-[#fcf4e7]/90'
                    }`}
                  >
                    {() => (
                      <>
                        <div className="h-[36px] flex items-center justify-center">
                          {slotIndex === 0 && (
                            <ResourceIcon type="coin" value={5} size={32} />
                          )}
                          {slotIndex === 1 && (
                            <ResourceIcon type="servant" value={5} size={32} />
                          )}
                          {slotIndex === 2 && (
                            <div className="flex items-center justify-center -space-x-1">
                              <ResourceIcon type="military" value={3} size={28} />
                              <ResourceIcon type="coin" value={2} size={27} />
                            </div>
                          )}
                          {slotIndex === 3 && (
                            <DifferentPrivilegesIcon size={25} count={2} />
                          )}
                        </div>

                        {blocked ? (
                          <span className="text-[9px] font-extrabold text-[#f5e7c7] bg-[#2b170a]/80 px-1 py-0.5 rounded">
                            4人開
                          </span>
                        ) : (
                          <PlacedPawnCluster
                            primary={worker}
                            extras={G.boardSpaces.marketExtra?.[slotIndex]}
                            ghost={renderGhostPawn(target)}
                            G={G}
                            emptyFallback={
                              <span className="w-10 h-10 rounded-full border-2 border-dashed border-[#b07b54] flex items-center justify-center text-xs font-black text-[#7d4e2a]">
                                1+
                              </span>
                            }
                          />
                        )}

                        <HighlightBadge highlight={hl} />
                      </>
                    )}
                  </DroppableActionZone>
                );
              })}
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
