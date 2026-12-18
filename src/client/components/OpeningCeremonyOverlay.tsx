import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Church, Crown, Dices, FastForward, Sparkles } from 'lucide-react';
import { getExcommunicationById } from '../../engine/excommunications';
import {
  HOR_INITIAL_COINS_BY_ORDER,
  INITIAL_COINS_BY_ORDER,
} from '../../engine/reducers';
import type { ColoredDie, GameState } from '../../engine/types';
import { Die3D, ResourceIcon } from './icons/GameIcons';
import { WoodenTrackDisc } from './ScoreTracks';

export type CeremonyStep = 'TURN_ORDER' | 'EXCOMMUNICATION' | 'DICE_ROLL';

interface OpeningCeremonyOverlayProps {
  G: GameState;
  myPlayerID: string;
  queue: CeremonyStep[];
  onAdvanceStep: () => void;
  onSkipAll: () => void;
}

export const OpeningCeremonyOverlay: React.FC<OpeningCeremonyOverlayProps> = ({
  G,
  myPlayerID,
  queue,
  onAdvanceStep,
  onSkipAll,
}) => {
  const step = queue[0] ?? null;

  // 動畫內部階段計數（抽籤滾動 → 依序定格揭曉）
  const [revealedCount, setRevealedCount] = useState<number>(0);
  const [rollingDice, setRollingDice] = useState<{
    black: number;
    white: number;
    orange: number;
  }>({ black: 1, white: 2, orange: 3 });
  const [diceSettled, setDiceSettled] = useState<boolean>(false);
  const [countdownSec, setCountdownSec] = useState<number | null>(null);
  const onAdvanceStepRef = useRef(onAdvanceStep);
  onAdvanceStepRef.current = onAdvanceStep;

  useEffect(() => {
    if (!step) return;
    setRevealedCount(0);
    setDiceSettled(false);
    setCountdownSec(null);

    let countdownInterval: number | undefined;

    const startHoldCountdown = (holdSeconds: number) => {
      let remaining = holdSeconds;
      setCountdownSec(remaining);
      countdownInterval = window.setInterval(() => {
        remaining -= 1;
        if (remaining <= 0) {
          if (countdownInterval) clearInterval(countdownInterval);
          setCountdownSec(0);
          onAdvanceStepRef.current();
        } else {
          setCountdownSec(remaining);
        }
      }, 1000);
    };

    if (step === 'TURN_ORDER') {
      const total = G.turnOrder.length;
      const timers: number[] = [];
      for (let i = 1; i <= total; i++) {
        timers.push(
          window.setTimeout(() => setRevealedCount(i), 600 + i * 750)
        );
      }
      const revealDoneAt = 600 + total * 750 + 250;
      timers.push(window.setTimeout(() => startHoldCountdown(15), revealDoneAt));
      return () => {
        timers.forEach(clearTimeout);
        if (countdownInterval) clearInterval(countdownInterval);
      };
    }

    if (step === 'EXCOMMUNICATION') {
      const timers: number[] = [];
      for (let i = 1; i <= 3; i++) {
        timers.push(
          window.setTimeout(() => setRevealedCount(i), 600 + i * 950)
        );
      }
      const revealDoneAt = 600 + 3 * 950 + 250;
      timers.push(window.setTimeout(() => startHoldCountdown(45), revealDoneAt));
      return () => {
        timers.forEach(clearTimeout);
        if (countdownInterval) clearInterval(countdownInterval);
      };
    }

    if (step === 'DICE_ROLL') {
      let ticks = 0;
      const rollInterval = window.setInterval(() => {
        ticks += 1;
        setRollingDice({
          black: ((ticks * 3 + 1) % 6) + 1,
          white: ((ticks * 5 + 2) % 6) + 1,
          orange: ((ticks * 2 + 4) % 6) + 1,
        });
      }, 125);

      const settleTimer = window.setTimeout(() => {
        clearInterval(rollInterval);
        setRollingDice({ ...G.dice });
        setDiceSettled(true);
        startHoldCountdown(10);
      }, 1500);

      return () => {
        clearInterval(rollInterval);
        clearTimeout(settleTimer);
        if (countdownInterval) clearInterval(countdownInterval);
      };
    }
  }, [
    step,
    G.turnOrder.length,
    G.dice.black,
    G.dice.white,
    G.dice.orange,
  ]);

  return (
    <AnimatePresence>
      {step && (
        <motion.div
          key={`ceremony-${step}`}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-40 bg-[#20140c] flex items-center justify-center p-3 overflow-y-auto"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: -8 }}
            transition={{ duration: 0.2 }}
            className="wood-tray rounded-2xl p-2 max-w-2xl w-full shadow-2xl my-auto"
          >
            <div className="parchment-scroll rounded-xl overflow-y-auto max-h-[92dvh]">
              {/* 步驟 1：抽初始行動順位 */}
              {step === 'TURN_ORDER' && (
                <>
                  <div className="bg-gradient-to-r from-[#3b2414] via-[#5a351c] to-[#3b2414] text-[#fff4d4] px-5 py-3.5 border-b-2 border-[#241308] flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Crown className="w-5 h-5 text-[#facc15]" />
                      <h2 className="text-base font-black tracking-wide">
                        開局儀式 · 隨機抽籤行動順位
                      </h2>
                    </div>
                    <span className="text-xs font-bold text-[#fde68a]">
                      {G.settings.useHousesOfRenaissance
                        ? `依順位配發 0～${G.turnOrder.length - 1} 初始金錢`
                        : `依順位配發 5～${4 + G.turnOrder.length} 初始金錢`}
                    </span>
                  </div>

                  <div className="p-5 space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {G.turnOrder.map((pid, idx) => {
                        const player = G.players[pid];
                        const revealed = idx < revealedCount;
                        const isMe = pid === myPlayerID;
                        const coins = G.settings.useHousesOfRenaissance
                          ? (HOR_INITIAL_COINS_BY_ORDER[idx] ?? 0)
                          : INITIAL_COINS_BY_ORDER[idx];

                        return (
                          <motion.div
                            key={pid}
                            initial={{ opacity: 0.35, scale: 0.94 }}
                            animate={
                              revealed
                                ? { opacity: 1, scale: 1 }
                                : { opacity: 0.45, scale: 0.95 }
                            }
                            transition={{ type: 'spring', stiffness: 320, damping: 22 }}
                            className={`rounded-xl border-2 px-4 py-3 flex items-center justify-between gap-2 ${
                              revealed
                                ? isMe
                                  ? 'bg-[#e6f3e8] border-[#15803d] shadow-md'
                                  : 'bg-[#faf1dc] border-[#9e7c4c] shadow-sm'
                                : 'bg-[#efe0bd]/70 border-dashed border-[#a68352]'
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span className="w-7 h-7 rounded-full bg-[#3b2414] text-[#fde68a] font-black text-xs flex items-center justify-center shrink-0">
                                #{idx + 1}
                              </span>
                              {revealed ? (
                                <>
                                  <WoodenTrackDisc
                                    player={player}
                                    isMe={isMe}
                                    size="md"
                                  />
                                  <span className="font-black text-sm text-[#2b170a] truncate">
                                    {player.name}
                                  </span>
                                </>
                              ) : (
                                <span className="text-xs font-bold text-[#8a6532] animate-pulse">
                                  抽籤中…
                                </span>
                              )}
                            </div>

                            {revealed && (
                              <ResourceIcon type="coin" value={coins} size={30} />
                            )}
                          </motion.div>
                        );
                      })}
                    </div>
                  </div>
                </>
              )}

              {/* 步驟 2：抽 3 時期教廷絕罰板塊 */}
              {step === 'EXCOMMUNICATION' && (
                <>
                  <div className="bg-gradient-to-r from-[#5e1212] via-[#8c1d18] to-[#5e1212] text-[#fff4d4] px-5 py-3.5 border-b-2 border-[#d4a442] flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Church className="w-5 h-5 text-[#fde68a]" />
                      <h2 className="text-base font-black tracking-wide">
                        開局儀式 · 隨機抽取教廷絕罰板塊
                      </h2>
                    </div>
                    <span className="text-xs font-bold text-[#fde68a]">
                      第 1 / 2 / 3 時期
                    </span>
                  </div>

                  <div className="p-5 space-y-3.5">
                    {/* 保留前面抽順位結果摘要，一路對照 */}
                    <div className="rounded-xl bg-[#f4e5c3] border border-[#b08f59] px-3 py-2 flex flex-wrap items-center gap-2 text-xs font-bold text-[#3a2210]">
                      <span className="font-black text-[#6b451c]">
                        本局順位：
                      </span>
                      {G.turnOrder.map((pid, idx) => {
                        const p = G.players[pid];
                        return (
                          <span
                            key={pid}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#faf1dc] border border-[#bfa06e]"
                          >
                            <span className="font-black text-[#7c2d12]">
                              #{idx + 1}
                            </span>
                            <WoodenTrackDisc
                              player={p}
                              isMe={pid === myPlayerID}
                              size="xs"
                            />
                            <span className="font-black">{p.name}</span>
                            <span className="text-[11px] font-extrabold text-[#8c4b0f]">
                              {G.settings.useHousesOfRenaissance ? idx : 5 + idx}金
                            </span>
                          </span>
                        );
                      })}
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      {G.excommunicationTiles.map((tileId, idx) => {
                        const tile = getExcommunicationById(tileId);
                        const revealed = idx < revealedCount;
                        const period = idx + 1;
                        const requiredFaith = period + 2;

                        return (
                          <motion.div
                            key={tileId}
                            initial={{ rotateY: 90, opacity: 0.4 }}
                            animate={
                              revealed
                                ? { rotateY: 0, opacity: 1 }
                                : { rotateY: 0, opacity: 0.5 }
                            }
                            transition={{ duration: 0.45 }}
                            className={`rounded-xl border-2 overflow-hidden flex flex-col min-h-[154px] ${
                              revealed
                                ? 'border-[#8c1d18] bg-[#fdf3ee] shadow-md'
                                : 'border-dashed border-[#a68352] bg-[#efe0bd]/70'
                            }`}
                          >
                            <div className="bg-gradient-to-r from-[#5e1212] to-[#8c1d18] text-[#fff4d4] px-3 py-1.5 flex items-center justify-between">
                              <span className="text-xs font-black">
                                時期 {period}
                              </span>
                              <ResourceIcon
                                type="faith"
                                value={requiredFaith}
                                size={24}
                              />
                            </div>

                            <div className="p-3 flex-1 flex flex-col justify-center gap-1.5">
                              {revealed && tile ? (
                                <>
                                  <div className="font-black text-sm text-[#7f1d1d]">
                                    {tile.name}
                                  </div>
                                  <p className="text-[11.5px] font-semibold text-[#3a2210] leading-relaxed">
                                    {tile.description}
                                  </p>
                                </>
                              ) : (
                                <div className="text-center text-xs font-bold text-[#8a6532] animate-pulse">
                                  抽取絕罰板塊中…
                                </div>
                              )}
                            </div>
                          </motion.div>
                        );
                      })}
                    </div>
                  </div>
                </>
              )}

              {/* 步驟 3：擲三顆公用骰子 */}
              {step === 'DICE_ROLL' && (
                <>
                  <div className="bg-gradient-to-r from-[#2e2461] via-[#3f3185] to-[#2e2461] text-[#fff4d4] px-5 py-3.5 border-b-2 border-[#241308] flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Dices className="w-5 h-5 text-[#fde047]" />
                      <h2 className="text-base font-black tracking-wide">
                        第 {G.round} 輪 · 擲公用骰子
                      </h2>
                    </div>
                    <span className="text-xs font-bold text-[#e0d8ff]">
                      時期 {G.period}
                    </span>
                  </div>

                  <div className="p-6 flex flex-col items-center gap-4">
                    <div className="flex items-center justify-center gap-6 py-2">
                      {(['black', 'white', 'orange'] as ColoredDie[]).map(
                        (color, idx) => (
                          <motion.div
                            key={color}
                            animate={
                              diceSettled
                                ? { rotate: 0, y: 0, scale: 1.08 }
                                : {
                                    rotate: [0, -18, 22, -14, 0],
                                    y: [0, -14, 2, -10, 0],
                                    scale: 1,
                                  }
                            }
                            transition={
                              diceSettled
                                ? { type: 'spring', stiffness: 360, damping: 18 }
                                : {
                                    repeat: Infinity,
                                    duration: 0.38,
                                    delay: idx * 0.06,
                                  }
                            }
                            className="flex flex-col items-center gap-2"
                          >
                            <Die3D
                              color={color}
                              value={rollingDice[color]}
                              size={62}
                            />
                            <span className="text-xs font-black text-[#3a2210]">
                              {color === 'black'
                                ? '黑骰'
                                : color === 'white'
                                ? '白骰'
                                : '橘骰'}{' '}
                              {diceSettled ? rollingDice[color] : '…'}
                            </span>
                          </motion.div>
                        )
                      )}
                    </div>

                    <div className="inline-flex items-center gap-1.5 text-xs font-black text-[#5c3917]">
                      <Sparkles className="w-4 h-4 text-[#b45309]" />
                      <span>
                        {diceSettled
                          ? `第 ${G.round} 輪點數已定，遊戲正式開始！`
                          : '正在擲出本輪三顆公用骰子…'}
                      </span>
                    </div>
                  </div>
                </>
              )}

              {/* 底部操作列：可加速下一步或略過全部動畫 */}
              <div className="px-5 py-2.5 bg-[#efe0bd] border-t border-[#bfa06e] flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-[#6d4c2a]">
                  {countdownSec !== null
                    ? `${countdownSec} 秒後自動進入下一階段，或點擊右側立即繼續`
                    : '正在進行開局抽取動畫…'}
                </span>
                <div className="flex items-center gap-2">
                  {queue.length > 1 && (
                    <button
                      type="button"
                      onClick={onSkipAll}
                      className="px-3 py-1 rounded-lg bg-[#e2cca0] hover:bg-[#d5b880] border border-[#8f6c3d] text-xs font-black text-[#3a2210] transition"
                    >
                      略過全部
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onAdvanceStep}
                    className="px-3.5 py-1 rounded-lg bg-[#3b2414] hover:bg-[#54321a] border border-[#d6b272] text-[#fde68a] text-xs font-black inline-flex items-center gap-1 transition"
                  >
                    <span>繼續</span>
                    <FastForward className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
