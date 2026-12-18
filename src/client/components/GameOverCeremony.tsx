import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Ban,
  ChevronDown,
  ChevronsUp,
  Crown,
  FastForward,
  Pause,
  Play,
  RotateCcw,
  SkipForward,
  Sparkles,
  Table2,
  Trophy,
} from 'lucide-react';
import type { PlayerScoreBreakdown, PlayerState } from '../../engine/types';
import { ResourceIcon, TowerMiniIcon } from './icons/GameIcons';
import { WoodenTrackDisc } from './ScoreTracks';

export type CeremonyPlayerMeta = Pick<PlayerState, 'id' | 'name' | 'color'>;

export interface GameOverCeremonyProps {
  finalScores: PlayerScoreBreakdown[];
  players: Record<string, CeremonyPlayerMeta>;
  myPlayerID: string;
  isHost?: boolean;
  isSpectator?: boolean;
  rematchMatchId?: string;
  rematchBusy?: boolean;
  onCreateRematch?: () => void;
  onJoinRematch?: (matchId: string) => void;
  onLeave: () => void;
  /** 開發預覽模式專用頂部劇本切換列 */
  previewBanner?: React.ReactNode;
}

type StageId =
  | 'BASE'
  | 'RESOURCE'
  | 'MILITARY'
  | 'TERRITORY'
  | 'CHARACTER'
  | 'VENTURE'
  | 'FAITH'
  | 'EXCOMM';

interface CeremonyStageDef {
  id: StageId;
  title: string;
  subtitle: string;
  durationMs: number;
  accentColor: string;
  isHighDrama?: boolean;
  isPenalty?: boolean;
  getDelta: (row: PlayerScoreBreakdown) => number;
  getExcommBlockedOriginal?: (row: PlayerScoreBreakdown) => number | undefined;
}

const ALL_STAGES: CeremonyStageDef[] = [
  {
    id: 'BASE',
    title: '場內基礎分數',
    subtitle: '六輪累積之場內勝利點數（不含第 3 時期教廷信仰）',
    durationMs: 5000,
    accentColor: '#991b1b',
    getDelta: (row) => row.baseInGameVp ?? row.inGameVp,
  },
  {
    id: 'RESOURCE',
    title: '剩餘資源換算',
    subtitle: '每 5 個基本資源（木／石／僕／錢）獲得 +1 VP',
    durationMs: 5000,
    accentColor: '#78350f',
    getDelta: (row) => row.resourceVp,
  },
  {
    id: 'MILITARY',
    title: '軍事排名獎勵',
    subtitle: '軍事軌第 1 名 +5 VP · 第 2 名 +2 VP',
    durationMs: 5000,
    accentColor: '#14532d',
    getDelta: (row) => row.militaryVp,
  },
  {
    id: 'TERRITORY',
    title: '領地卡終局計分',
    subtitle: '依持有領地卡張數（3～6 張）獲得 +1 / +4 / +10 / +20 VP',
    durationMs: 5000,
    accentColor: '#166534',
    getDelta: (row) => row.territoryVp,
    getExcommBlockedOriginal: (row) => row.excommunicatedCategories?.territory,
  },
  {
    id: 'CHARACTER',
    title: '角色卡終局計分',
    subtitle: '依持有角色卡張數（1～6 張）獲得 +1 ～ +21 VP',
    durationMs: 5000,
    accentColor: '#1d4ed8',
    getDelta: (row) => row.characterVp,
    getExcommBlockedOriginal: (row) => row.excommunicatedCategories?.character,
  },
  {
    id: 'VENTURE',
    title: '投資卡終局計分',
    subtitle: '結算所有紫色投資卡之隱藏終局勝利點數',
    durationMs: 5000,
    accentColor: '#6b21a8',
    isHighDrama: true,
    getDelta: (row) => row.ventureVp,
    getExcommBlockedOriginal: (row) => row.excommunicatedCategories?.venture,
  },
  {
    id: 'FAITH',
    title: '第 3 時期教廷信仰獎勵',
    subtitle: '支持教會所獲得之信仰軌終局爆發分數（最高 30+ VP）',
    durationMs: 5000,
    accentColor: '#b45309',
    isHighDrama: true,
    getDelta: (row) => row.period3FaithVp ?? 0,
  },
  {
    id: 'EXCOMM',
    title: '第 3 時期絕罰審判',
    subtitle: '教會懲罰板塊終局扣分結算',
    durationMs: 5000,
    accentColor: '#991b1b',
    isHighDrama: true,
    isPenalty: true,
    getDelta: (row) => row.excommunicationPenaltyVp,
  },
];

const StageHeaderIcon: React.FC<{ stageId: StageId }> = ({ stageId }) => {
  switch (stageId) {
    case 'BASE':
      return <ResourceIcon type="vp" size={38} />;
    case 'RESOURCE':
      return (
        <div className="inline-flex items-center -space-x-1.5">
          <ResourceIcon type="wood" size={26} />
          <ResourceIcon type="stone" size={26} />
          <ResourceIcon type="coin" size={26} />
          <ResourceIcon type="servant" size={26} />
        </div>
      );
    case 'MILITARY':
      return <ResourceIcon type="military" size={38} />;
    case 'TERRITORY':
      return <TowerMiniIcon color="territory" size={34} />;
    case 'CHARACTER':
      return <TowerMiniIcon color="character" size={34} />;
    case 'VENTURE':
      return <ResourceIcon type="vp" size={40} isEndgame />;
    case 'FAITH':
      return <ResourceIcon type="faith" size={38} />;
    case 'EXCOMM':
      return (
        <div className="w-10 h-10 rounded-full bg-[#450a0a] border-2 border-[#ef4444] flex items-center justify-center shadow-md">
          <Ban className="w-6 h-6 text-[#fca5a5]" />
        </div>
      );
  }
};

/** 數字平順滾動元件 */
const AnimatedNumber: React.FC<{ value: number; durationMs?: number }> = ({
  value,
  durationMs = 520,
}) => {
  const [display, setDisplay] = useState(value);
  const prevRef = useRef(value);

  useEffect(() => {
    const startVal = prevRef.current;
    const endVal = value;
    prevRef.current = endVal;

    if (startVal === endVal) {
      setDisplay(endVal);
      return;
    }

    let rafId = 0;
    const startTime = performance.now();

    const tick = (now: number) => {
      const t = Math.min(1, (now - startTime) / durationMs);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplay(Math.round(startVal + (endVal - startVal) * eased));
      if (t < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        setDisplay(endVal);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [value, durationMs]);

  return <span className="tabular-nums">{display}</span>;
};

const PLAYER_BAR_COLORS: Record<
  PlayerState['color'],
  { fill: string; border: string }
> = {
  red: {
    fill: 'linear-gradient(90deg, #b91c1c 0%, #ef4444 100%)',
    border: '#7f1d1d',
  },
  blue: {
    fill: 'linear-gradient(90deg, #1d4ed8 0%, #3b82f6 100%)',
    border: '#1e3a8a',
  },
  green: {
    fill: 'linear-gradient(90deg, #15803d 0%, #22c55e 100%)',
    border: '#14532d',
  },
  yellow: {
    fill: 'linear-gradient(90deg, #b45309 0%, #f59e0b 100%)',
    border: '#78350f',
  },
  pink: {
    fill: 'linear-gradient(90deg, #9d174d 0%, #ec4899 100%)',
    border: '#831843',
  },
};

export const GameOverCeremony: React.FC<GameOverCeremonyProps> = ({
  finalScores,
  players,
  myPlayerID,
  isHost = false,
  isSpectator = false,
  rematchMatchId,
  rematchBusy = false,
  onCreateRematch,
  onJoinRematch,
  onLeave,
  previewBanner,
}) => {
  // 過濾出實際有分數變動（或有絕罰歸零）的階段；BASE 永遠保留
  const activeStages = useMemo(() => {
    return ALL_STAGES.filter((stage) => {
      if (stage.id === 'BASE') return true;
      return finalScores.some((row) => {
        const delta = stage.getDelta(row);
        const blocked = stage.getExcommBlockedOriginal?.(row);
        return delta !== 0 || (blocked !== undefined && blocked > 0);
      });
    });
  }, [finalScores]);

  // stepIndex: 0 .. activeStages.length - 1 為逐項計分階段；>= activeStages.length 為懸念/加冕
  const [stepIndex, setStepIndex] = useState<number>(0);
  const [beat, setBeat] = useState<'tally' | 'rank'>('tally');
  const [isSuspense, setIsSuspense] = useState<boolean>(false);
  const [isCrowned, setIsCrowned] = useState<boolean>(false);
  const [isPaused, setIsPaused] = useState<boolean>(false);
  const [viewMode, setViewMode] = useState<'ceremony' | 'table'>('ceremony');
  const [replayNonce, setReplayNonce] = useState<number>(0);

  // 若傳入的新 finalScores（例如預覽切換劇本）改變，自動重播
  const scoresSignature = useMemo(
    () =>
      finalScores
        .map((r) => `${r.playerId}:${r.totalVp}:${r.period3FaithVp ?? 0}`)
        .join('|'),
    [finalScores]
  );

  useEffect(() => {
    setStepIndex(0);
    setBeat('tally');
    setIsSuspense(false);
    setIsCrowned(false);
    setIsPaused(false);
    setViewMode('ceremony');
  }, [scoresSignature, replayNonce]);

  const currentStage: CeremonyStageDef | null =
    stepIndex < activeStages.length ? activeStages[stepIndex] : null;

  // 計算每個階段結束後的累計分數（與上一階段分數）
  const { prevScoresById, currScoresById, maxBarScale } = useMemo(() => {
    const prevMap: Record<string, number> = {};
    const currMap: Record<string, number> = {};

    const clampedEnd = Math.min(stepIndex, activeStages.length - 1);

    for (const row of finalScores) {
      let prevSum = 0;
      let currSum = 0;
      for (let i = 0; i <= clampedEnd; i++) {
        const d = activeStages[i].getDelta(row);
        if (i < stepIndex) {
          prevSum += d;
        }
        currSum += d;
      }
      prevMap[row.playerId] = prevSum;
      currMap[row.playerId] = isCrowned ? row.totalVp : currSum;
    }

    const peakInFinal = Math.max(
      10,
      ...finalScores.map((r) => r.totalVp),
      ...Object.values(currMap)
    );
    return {
      prevScoresById: prevMap,
      currScoresById: currMap,
      maxBarScale: peakInFinal,
    };
  }, [finalScores, activeStages, stepIndex, isCrowned]);

  // 計算上一階段名次 vs 本階段名次（用以判斷超車與下移）
  const { prevRankById, currRankById, displayedRows } = useMemo(() => {
    const sortByScoreMap = (scoreMap: Record<string, number>) => {
      return [...finalScores].sort((a, b) => {
        const diff = (scoreMap[b.playerId] ?? 0) - (scoreMap[a.playerId] ?? 0);
        if (diff !== 0) return diff;
        return a.turnOrderIndex - b.turnOrderIndex;
      });
    };

    const prevSorted =
      stepIndex === 0
        ? [...finalScores].sort((a, b) => a.turnOrderIndex - b.turnOrderIndex)
        : sortByScoreMap(prevScoresById);

    const currSorted = sortByScoreMap(currScoresById);

    const prevRanks: Record<string, number> = {};
    prevSorted.forEach((r, idx) => {
      prevRanks[r.playerId] = idx + 1;
    });

    const currRanks: Record<string, number> = {};
    currSorted.forEach((r, idx) => {
      currRanks[r.playerId] = idx + 1;
    });

    // 在第 1 拍 (tally) 保留上一階段排序（BASE 除外），第 2 拍 (rank) 或加冕後才重排觸發 layout 超車滑動
    const rowsToShow =
      isCrowned || beat === 'rank' || stepIndex === 0 ? currSorted : prevSorted;

    return {
      prevRankById: prevRanks,
      currRankById: currRanks,
      displayedRows: rowsToShow,
    };
  }, [finalScores, prevScoresById, currScoresById, stepIndex, beat, isCrowned]);

  // 兩拍動畫推進計時器
  useEffect(() => {
    if (isCrowned || isPaused) return;

    if (isSuspense) {
      const t = window.setTimeout(() => {
        setIsSuspense(false);
        setIsCrowned(true);
      }, 800);
      return () => window.clearTimeout(t);
    }

    if (!currentStage) {
      setIsSuspense(true);
      return;
    }

    if (beat === 'tally') {
      const tallyMs = stepIndex === 0 ? 450 : 650;
      const t = window.setTimeout(() => {
        setBeat('rank');
      }, tallyMs);
      return () => window.clearTimeout(t);
    }

    const remainMs = Math.max(850, currentStage.durationMs - 650);
    const t = window.setTimeout(() => {
      if (stepIndex + 1 < activeStages.length) {
        setStepIndex((s) => s + 1);
        setBeat('tally');
      } else {
        setIsSuspense(true);
      }
    }, remainMs);

    return () => window.clearTimeout(t);
  }, [
    isCrowned,
    isPaused,
    isSuspense,
    currentStage,
    beat,
    stepIndex,
    activeStages.length,
  ]);

  const handleNextStep = () => {
    if (isCrowned) return;
    if (isSuspense) {
      setIsSuspense(false);
      setIsCrowned(true);
      return;
    }
    if (beat === 'tally' && stepIndex > 0) {
      setBeat('rank');
      return;
    }
    if (stepIndex + 1 < activeStages.length) {
      setStepIndex((s) => s + 1);
      setBeat('tally');
    } else {
      setIsSuspense(false);
      setIsCrowned(true);
    }
  };

  const handleSkipToTable = () => {
    setStepIndex(activeStages.length - 1);
    setBeat('rank');
    setIsSuspense(false);
    setIsCrowned(true);
    setIsPaused(false);
    setViewMode('table');
  };

  const handleReplay = () => {
    setReplayNonce((n) => n + 1);
  };

  const winner = finalScores[0];

  return (
    <div className="fixed inset-0 z-50 bg-[#1a0e06]/88 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
      <div className="wood-tray rounded-2xl p-2 max-w-4xl w-full shadow-2xl my-auto">
        <div className="parchment-scroll rounded-xl overflow-y-auto max-h-[92dvh]">
          {previewBanner}

          {/* 頂部階段舞台 Header */}
          <div
            className={`relative px-6 py-4 border-b-2 border-[#d4a442] text-center transition-colors duration-500 ${
              isCrowned
                ? 'bg-gradient-to-r from-[#5e1212] via-[#922019] to-[#5e1212] text-[#fff6df]'
                : 'bg-gradient-to-r from-[#2c190c] via-[#4a2914] to-[#2c190c] text-[#fff6df]'
            }`}
          >
            {/* 步驟進度點 */}
            <div className="flex items-center justify-center gap-1.5 mb-2.5">
              {activeStages.map((st, idx) => {
                const done = isCrowned || isSuspense || idx < stepIndex;
                const active = !isCrowned && !isSuspense && idx === stepIndex;
                return (
                  <span
                    key={st.id}
                    title={st.title}
                    className={`h-2 rounded-full transition-all duration-300 ${
                      active
                        ? 'w-7 bg-[#fde047] shadow-[0_0_8px_rgba(253,224,71,0.85)]'
                        : done
                          ? 'w-2.5 bg-[#d4a442]'
                          : 'w-2 bg-[#7c5c3e]/60'
                    }`}
                  />
                );
              })}
            </div>

            <AnimatePresence mode="wait">
              {isCrowned ? (
                <motion.div
                  key="header-crowned"
                  initial={{ opacity: 0, scale: 0.88, y: -8 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  transition={{ type: 'spring', stiffness: 280, damping: 20 }}
                  className="space-y-1"
                >
                  <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-[#3b150e] border-2 border-[#facc15] text-[#fde047] shadow-[0_0_20px_rgba(250,204,21,0.55)]">
                    <Trophy className="w-6 h-6" />
                  </div>
                  <h2 className="text-2xl font-black tracking-wide">
                    遊戲結束 · 榮耀加冕
                  </h2>
                  {winner && (
                    <p className="text-sm font-bold text-[#fde68a]">
                      最終獲勝者：{winner.playerName} · 總計 {winner.totalVp} 點勝利點數
                    </p>
                  )}
                </motion.div>
              ) : isSuspense ? (
                <motion.div
                  key="header-suspense"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="py-2 space-y-1"
                >
                  <div className="inline-flex items-center justify-center w-11 h-11 rounded-full bg-[#3b210e] border-2 border-[#d4a442] text-[#fde047] animate-pulse">
                    <Sparkles className="w-5 h-5" />
                  </div>
                  <h2 className="text-xl font-black tracking-widest text-[#fde68a]">
                    最終名次揭曉中…
                  </h2>
                </motion.div>
              ) : currentStage ? (
                <motion.div
                  key={`header-${currentStage.id}`}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ duration: 0.25 }}
                  className="flex flex-col items-center gap-1"
                >
                  <div className="inline-flex items-center gap-3">
                    <StageHeaderIcon stageId={currentStage.id} />
                    <div className="text-left">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-[#f3d189]">
                        第 {stepIndex + 1} / {activeStages.length} 項結算
                      </div>
                      <h2 className="text-xl sm:text-2xl font-black tracking-wide">
                        {currentStage.title}
                      </h2>
                    </div>
                  </div>
                  <p className="text-xs text-[#f6e3ba]/90 font-medium">
                    {currentStage.subtitle}
                  </p>
                </motion.div>
              ) : null}
            </AnimatePresence>
          </div>

          {/* 主體內容區：儀式動態排行 vs 完整明細總表 */}
          <div className="p-4 sm:p-5 space-y-4">
            {isCrowned && (
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="inline-flex rounded-xl bg-[#e6d3ad] border border-[#b99862] p-1 gap-1">
                  <button
                    type="button"
                    onClick={() => setViewMode('ceremony')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-black transition ${
                      viewMode === 'ceremony'
                        ? 'bg-[#5e1212] text-[#fde68a] shadow'
                        : 'text-[#5c3917] hover:bg-[#f4e7c8]'
                    }`}
                  >
                    <Trophy className="w-3.5 h-3.5" />
                    最終排行
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('table')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-black transition ${
                      viewMode === 'table'
                        ? 'bg-[#5e1212] text-[#fde68a] shadow'
                        : 'text-[#5c3917] hover:bg-[#f4e7c8]'
                    }`}
                  >
                    <Table2 className="w-3.5 h-3.5" />
                    完整計分明細總表
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleReplay}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#f4e7c8] hover:bg-[#ebd7ab] border border-[#b99862] text-[#5c3917] text-xs font-black transition"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  重播結算動畫
                </button>
              </div>
            )}

            {viewMode === 'ceremony' ? (
              <div className="space-y-2.5">
                {displayedRows.map((row, displayIdx) => {
                  const p = players[row.playerId];
                  const barTheme = p
                    ? PLAYER_BAR_COLORS[p.color]
                    : PLAYER_BAR_COLORS.yellow;
                  const displayRank = displayIdx + 1;
                  const currScore = currScoresById[row.playerId] ?? 0;
                  const delta =
                    !isCrowned && !isSuspense && currentStage
                      ? currentStage.getDelta(row)
                      : 0;
                  const blockedOriginal =
                    !isCrowned && !isSuspense && currentStage
                      ? currentStage.getExcommBlockedOriginal?.(row)
                      : undefined;

                  const prevRank = prevRankById[row.playerId] ?? displayRank;
                  const currRank = currRankById[row.playerId] ?? displayRank;
                  const rankChange =
                    !isCrowned && beat === 'rank' && stepIndex > 0
                      ? prevRank - currRank
                      : 0;
                  const didOvertake = rankChange > 0;
                  const didDrop = rankChange < 0;
                  const tookFirstPlace = didOvertake && currRank === 1 && prevRank > 1;
                  const isBigGain = !isCrowned && !isSuspense && stepIndex > 0 && delta >= 15;
                  const isPenaltyHit = !isCrowned && !isSuspense && delta < 0;
                  const isWinnerRow = isCrowned && row.rank === 1;

                  const barPct = Math.max(
                    4,
                    Math.min(100, Math.round((Math.max(0, currScore) / maxBarScale) * 100))
                  );

                  return (
                    <motion.div
                      key={row.playerId}
                      layout
                      transition={{
                        layout: { type: 'spring', stiffness: 250, damping: 24 },
                      }}
                      animate={
                        isBigGain
                          ? { x: [0, -3, 3, -2, 2, 0] }
                          : isPenaltyHit
                            ? { x: [0, -4, 4, -3, 3, 0] }
                            : { x: 0 }
                      }
                      className={`relative overflow-hidden rounded-xl border-2 px-3.5 py-2.5 transition-colors duration-300 ${
                        isWinnerRow
                          ? 'bg-gradient-to-r from-[#fef3c7] via-[#fde68a]/85 to-[#fef3c7] border-[#d97706] shadow-[0_0_24px_rgba(245,158,11,0.45)]'
                          : tookFirstPlace
                            ? 'bg-[#fef9e7] border-[#eab308] shadow-[0_0_18px_rgba(234,179,8,0.5)]'
                            : isPenaltyHit
                              ? 'bg-[#fef2f2]/90 border-[#dc2626]'
                              : didOvertake
                                ? 'bg-[#fffbeb] border-[#d4a442]'
                                : 'bg-[#fbf3df]/90 border-[#c9b080]'
                      }`}
                    >
                      {/* 超車時整列金色流光掃過（純光效，無中文字） */}
                      <AnimatePresence>
                        {didOvertake && (
                          <motion.div
                            key={`shimmer-${stepIndex}-${row.playerId}`}
                            initial={{ x: '-110%', opacity: 0.85 }}
                            animate={{ x: '120%', opacity: 0 }}
                            exit={{ opacity: 0 }}
                            transition={{ duration: 0.75, ease: 'easeOut' }}
                            className="pointer-events-none absolute inset-y-0 w-1/2 bg-gradient-to-r from-transparent via-[#fde047]/60 to-transparent skew-x-[-18deg]"
                          />
                        )}
                      </AnimatePresence>

                      <div className="relative flex items-center gap-3">
                        {/* 名次 + 皇冠 / 純 Icon 超車指示器 */}
                        <div className="w-16 shrink-0 flex items-center gap-1.5">
                          <span
                            className={`text-base font-black tabular-nums ${
                              isWinnerRow
                                ? 'text-[#92400e]'
                                : displayRank === 1
                                  ? 'text-[#b45309]'
                                  : 'text-[#6d4c2a]'
                            }`}
                          >
                            #{displayRank}
                          </span>

                          <AnimatePresence mode="popLayout">
                            {isWinnerRow ? (
                              <motion.span
                                key="crown"
                                initial={{ y: -18, scale: 1.6, opacity: 0, rotate: -15 }}
                                animate={{ y: 0, scale: 1, opacity: 1, rotate: 0 }}
                                transition={{ type: 'spring', stiffness: 300, damping: 16 }}
                                className="inline-flex items-center justify-center text-[#ca8a04] drop-shadow-[0_0_6px_rgba(250,204,21,0.8)]"
                              >
                                <Crown className="w-5 h-5 fill-[#fde047]" />
                              </motion.span>
                            ) : didOvertake ? (
                              <motion.span
                                key={`up-${stepIndex}`}
                                initial={{ y: 8, scale: 0.5, opacity: 0 }}
                                animate={{
                                  y: [0, -3, 0],
                                  scale: tookFirstPlace ? [1, 1.25, 1.05] : 1,
                                  opacity: 1,
                                }}
                                exit={{ opacity: 0, scale: 0.6 }}
                                transition={{ duration: 0.55 }}
                                aria-label="rank-up"
                                className={`inline-flex items-center justify-center rounded-full p-0.5 ${
                                  tookFirstPlace
                                    ? 'bg-[#fef08a] text-[#b45309] shadow-[0_0_12px_rgba(250,204,21,0.95)]'
                                    : 'text-[#d97706] drop-shadow-[0_0_8px_rgba(250,204,21,0.85)]'
                                }`}
                              >
                                <ChevronsUp className="w-5 h-5 stroke-[2.75]" />
                              </motion.span>
                            ) : didDrop ? (
                              <motion.span
                                key={`down-${stepIndex}`}
                                initial={{ y: -6, opacity: 0 }}
                                animate={{ y: 0, opacity: 0.7 }}
                                exit={{ opacity: 0 }}
                                transition={{ duration: 0.35 }}
                                aria-label="rank-down"
                                className="inline-flex items-center justify-center text-[#991b1b]/70"
                              >
                                <ChevronDown className="w-4 h-4 stroke-[2.5]" />
                              </motion.span>
                            ) : null}
                          </AnimatePresence>
                        </div>

                        {/* 家族圓片 + 名稱 + 動態進度條 */}
                        <div className="flex-1 min-w-0 space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 min-w-0">
                              {p && (
                                <WoodenTrackDisc
                                  player={p as PlayerState}
                                  isMe={row.playerId === myPlayerID}
                                  size="sm"
                                />
                              )}
                              <span className="font-black text-sm text-[#2b170a] truncate">
                                {row.playerName}
                              </span>
                              {row.playerId === myPlayerID && (
                                <span className="text-[10px] px-1.5 py-0.2 rounded bg-[#3b2414] text-[#fde68a] font-black shrink-0">
                                  你
                                </span>
                              )}
                            </div>

                            {/* 本階段增減分徽章 / 絕罰歸零劃線 */}
                            <div className="min-w-[84px] flex justify-end">
                              <AnimatePresence mode="wait">
                                {!isCrowned && !isSuspense && currentStage && (
                                  <motion.div
                                    key={`delta-${currentStage.id}-${row.playerId}`}
                                    initial={{ scale: 0.5, opacity: 0, y: 6 }}
                                    animate={{
                                      scale: isBigGain ? [0.6, 1.25, 1] : 1,
                                      opacity: 1,
                                      y: 0,
                                    }}
                                    exit={{ opacity: 0, scale: 0.8 }}
                                    transition={{ duration: 0.35 }}
                                    className="inline-flex items-center gap-1"
                                  >
                                    {blockedOriginal !== undefined && blockedOriginal > 0 ? (
                                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#fee2e2] border border-[#dc2626] text-[#991b1b] text-xs font-black">
                                        <Ban className="w-3.5 h-3.5" />
                                        <span className="line-through opacity-75">
                                          +{blockedOriginal}
                                        </span>
                                        <span>0</span>
                                      </span>
                                    ) : delta > 0 ? (
                                      <span
                                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-black tabular-nums ${
                                          isBigGain
                                            ? 'bg-gradient-to-r from-[#f59e0b] to-[#eab308] text-[#3b150e] border border-[#fef08a] shadow-[0_0_12px_rgba(245,158,11,0.75)]'
                                            : 'bg-[#dcfce7] text-[#166534] border border-[#86efac]'
                                        }`}
                                      >
                                        {isBigGain && <Sparkles className="w-3 h-3" />}
                                        +{delta}
                                      </span>
                                    ) : delta < 0 ? (
                                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#991b1b] text-[#fee2e2] border border-[#f87171] text-xs font-black tabular-nums shadow">
                                        {delta}
                                      </span>
                                    ) : (
                                      <span className="text-xs font-bold text-[#8c7250] tabular-nums">
                                        +0
                                      </span>
                                    )}
                                  </motion.div>
                                )}
                              </AnimatePresence>
                            </div>
                          </div>

                          {/* 進度條軌道 */}
                          <div className="h-3 rounded-full bg-[#e6d5b2] border border-[#bfa370] overflow-hidden shadow-inner">
                            <motion.div
                              className="h-full rounded-full"
                              style={{
                                background: barTheme.fill,
                                boxShadow: isBigGain
                                  ? '0 0 12px rgba(250,204,21,0.85)'
                                  : undefined,
                              }}
                              initial={{ width: '4%' }}
                              animate={{ width: `${barPct}%` }}
                              transition={{ duration: 0.55, ease: 'easeOut' }}
                            />
                          </div>
                        </div>

                        {/* 即時總分紅金勝利盾 */}
                        <div className="w-16 shrink-0 flex items-center justify-end gap-1">
                          <span
                            className={`text-lg font-black tabular-nums ${
                              isWinnerRow ? 'text-[#8c1d18]' : 'text-[#2b170a]'
                            }`}
                          >
                            <AnimatedNumber value={currScore} />
                          </span>
                          <ResourceIcon type="vp" size={24} />
                        </div>
                      </div>
                    </motion.div>
                  );
                })}
              </div>
            ) : (
              /* 完整計分明細總表（9 欄，含獨立的第 3 時期信仰欄位） */
              <div className="overflow-x-auto">
                <table className="w-full text-sm border-collapse text-[#2b170a]">
                  <thead>
                    <tr className="border-b-2 border-[#9e7c4c] text-[#5c3917] text-xs font-black">
                      <th className="py-2 px-2 text-left">名次</th>
                      <th className="py-2 px-2 text-left">家族</th>
                      <th className="py-2 px-2 text-right">基礎場內</th>
                      <th className="py-2 px-2 text-right">資源</th>
                      <th className="py-2 px-2 text-right">軍事</th>
                      <th className="py-2 px-2 text-right">領地</th>
                      <th className="py-2 px-2 text-right">角色</th>
                      <th className="py-2 px-2 text-right">投資</th>
                      <th className="py-2 px-2 text-right text-[#b45309]">
                        時期3信仰
                      </th>
                      <th className="py-2 px-2 text-right text-[#991b1b]">
                        絕罰扣分
                      </th>
                      <th className="py-2 px-2 text-right text-[#8c1d18]">
                        總分
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {finalScores.map((row) => {
                      const p = players[row.playerId];
                      const baseVp = row.baseInGameVp ?? row.inGameVp;
                      const faithVp = row.period3FaithVp ?? 0;
                      const exCat = row.excommunicatedCategories;
                      return (
                        <tr
                          key={row.playerId}
                          className={`border-b border-[#c9b080] ${
                            row.rank === 1 ? 'bg-[#fae8b6]/75' : ''
                          }`}
                        >
                          <td className="py-2.5 px-2 font-black text-[#8c4b0f]">
                            <span className="inline-flex items-center gap-1">
                              {row.rank === 1 && (
                                <Crown className="w-4 h-4 text-[#ca8a04] fill-[#fde047]" />
                              )}
                              #{row.rank}
                            </span>
                          </td>
                          <td className="py-2.5 px-2 font-black">
                            <span className="inline-flex items-center gap-1.5">
                              {p && (
                                <WoodenTrackDisc
                                  player={p as PlayerState}
                                  isMe={row.playerId === myPlayerID}
                                  size="sm"
                                />
                              )}
                              <span>{row.playerName}</span>
                              {row.playerId === myPlayerID && (
                                <span className="text-[10px] px-1 rounded bg-[#3b2414] text-[#fde68a]">
                                  你
                                </span>
                              )}
                            </span>
                          </td>
                          <td className="py-2.5 px-2 text-right font-bold tabular-nums">
                            {baseVp}
                          </td>
                          <td className="py-2.5 px-2 text-right font-bold text-[#6d4c2a] tabular-nums">
                            +{row.resourceVp}
                          </td>
                          <td className="py-2.5 px-2 text-right font-bold text-[#14532d] tabular-nums">
                            +{row.militaryVp}
                          </td>
                          <td className="py-2.5 px-2 text-right font-bold text-[#166534] tabular-nums">
                            {exCat?.territory ? (
                              <span
                                className="inline-flex items-center gap-0.5 text-[#991b1b]"
                                title={`因第 3 時期絕罰歸零（原 +${exCat.territory}）`}
                              >
                                <Ban className="w-3 h-3" />0
                              </span>
                            ) : (
                              `+${row.territoryVp}`
                            )}
                          </td>
                          <td className="py-2.5 px-2 text-right font-bold text-[#1d4ed8] tabular-nums">
                            {exCat?.character ? (
                              <span
                                className="inline-flex items-center gap-0.5 text-[#991b1b]"
                                title={`因第 3 時期絕罰歸零（原 +${exCat.character}）`}
                              >
                                <Ban className="w-3 h-3" />0
                              </span>
                            ) : (
                              `+${row.characterVp}`
                            )}
                          </td>
                          <td className="py-2.5 px-2 text-right font-bold text-[#6b21a8] tabular-nums">
                            {exCat?.venture ? (
                              <span
                                className="inline-flex items-center gap-0.5 text-[#991b1b]"
                                title={`因第 3 時期絕罰歸零（原 +${exCat.venture}）`}
                              >
                                <Ban className="w-3 h-3" />0
                              </span>
                            ) : (
                              `+${row.ventureVp}`
                            )}
                          </td>
                          <td className="py-2.5 px-2 text-right font-black text-[#b45309] tabular-nums">
                            +{faithVp}
                          </td>
                          <td className="py-2.5 px-2 text-right font-black text-[#991b1b] tabular-nums">
                            {row.excommunicationPenaltyVp < 0
                              ? row.excommunicationPenaltyVp
                              : 0}
                          </td>
                          <td className="py-2.5 px-2 text-right">
                            <span className="inline-flex justify-end">
                              <ResourceIcon
                                type="vp"
                                value={row.totalVp}
                                size={34}
                              />
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {/* 底部控制列 */}
            <div className="flex items-center justify-between flex-wrap gap-2 pt-2 border-t border-[#d6be91]">
              <div className="flex items-center gap-2">
                {!isCrowned && (
                  <>
                    <button
                      type="button"
                      onClick={() => setIsPaused((p) => !p)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#f4e7c8] hover:bg-[#ebd7ab] border border-[#b99862] text-[#5c3917] font-black text-xs transition"
                    >
                      {isPaused ? (
                        <>
                          <Play className="w-3.5 h-3.5" />
                          繼續
                        </>
                      ) : (
                        <>
                          <Pause className="w-3.5 h-3.5" />
                          暫停
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={handleNextStep}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#f4e7c8] hover:bg-[#ebd7ab] border border-[#b99862] text-[#5c3917] font-black text-xs transition"
                    >
                      <SkipForward className="w-3.5 h-3.5" />
                      下一項
                    </button>
                  </>
                )}
              </div>

              <div className="flex items-center gap-2">
                {!isCrowned && (
                  <button
                    type="button"
                    onClick={handleSkipToTable}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#efe1be] hover:bg-[#e5d2a4] border border-[#b99862] text-[#5c3917] font-black text-xs transition"
                  >
                    <FastForward className="w-3.5 h-3.5" />
                    跳過動畫
                  </button>
                )}
                {!isSpectator &&
                  rematchMatchId &&
                  onJoinRematch && (
                    <button
                      type="button"
                      disabled={rematchBusy}
                      onClick={() => onJoinRematch(rematchMatchId)}
                      className="px-5 py-2 rounded-xl bg-[#15803d] hover:bg-[#166534] disabled:opacity-50 border-2 border-[#fde047] text-white font-black text-sm transition shadow-md inline-flex items-center gap-1.5"
                    >
                      <RotateCcw className="w-4 h-4 text-[#fde047]" />
                      {rematchBusy ? '加入新局中…' : '跟隨進入新局'}
                    </button>
                  )}
                {!isSpectator &&
                  isHost &&
                  !rematchMatchId &&
                  onCreateRematch && (
                    <button
                      type="button"
                      disabled={rematchBusy}
                      onClick={onCreateRematch}
                      className="px-5 py-2 rounded-xl bg-[#15803d] hover:bg-[#166534] disabled:opacity-50 border-2 border-[#fde047] text-white font-black text-sm transition shadow-md inline-flex items-center gap-1.5"
                    >
                      <RotateCcw className="w-4 h-4 text-[#fde047]" />
                      {rematchBusy ? '建立新局中…' : '原班人馬再戰一局'}
                    </button>
                  )}
                <button
                  type="button"
                  onClick={onLeave}
                  className="px-5 py-2 rounded-xl bg-[#3b2414] hover:bg-[#52321c] border-2 border-[#d6b272] text-[#fde68a] font-black text-sm transition shadow"
                >
                  返回大廳
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
