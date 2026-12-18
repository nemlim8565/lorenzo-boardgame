import React, { useState } from 'react';
import { useDroppable } from '@dnd-kit/core';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  Crown,
  Play,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  checkLeaderRequirement,
  getEffectiveLeaderDefinition,
  getLeaderById,
} from '../../engine/leaders';
import type { ColoredDie, GameState, PlacedWorker } from '../../engine/types';
import { ColoredRuleText } from './ColoredRuleText';
import { targetToDropId } from './dndTypes';
import { Die3D, FamilyPawn, PrivilegeIcon } from './icons/GameIcons';
import { LeaderRequirementVisual } from './SetupDraftOverlay';

const LeaderActionSpaceSlot: React.FC<{
  G: GameState;
  leaderId: string;
  minValue: number;
  placedWorker: PlacedWorker | null;
  canPlace: boolean;
  isDraggingPawn: boolean;
  onSelect: () => void;
}> = ({
  G,
  leaderId,
  minValue,
  placedWorker,
  canPlace,
  isDraggingPawn,
  onSelect,
}) => {
  const { setNodeRef, isOver } = useDroppable({
    id: targetToDropId({ type: 'leader_space', leaderId }),
    disabled: !canPlace,
  });
  const owner = placedWorker ? G.players[placedWorker.playerId] : null;

  return (
    <button
      ref={setNodeRef}
      type="button"
      disabled={!canPlace}
      onClick={() => canPlace && onSelect()}
      className={`w-full rounded-lg border-2 px-2 py-1.5 flex items-center justify-between gap-2 transition ${
        isOver
          ? 'bg-emerald-100 border-emerald-600 ring-2 ring-emerald-400 shadow-md scale-[1.02]'
          : isDraggingPawn && canPlace
          ? 'bg-amber-50 border-amber-500 ring-1 ring-amber-400 animate-pulse'
          : placedWorker
          ? 'bg-[#dfd0b0] border-[#8b6840] opacity-85 cursor-default'
          : canPlace
          ? 'bg-[#f6ebd0] hover:bg-[#ecdcba] border-[#a67c3d] cursor-pointer'
          : 'bg-[#e9dcc0] border-[#bfa06e] opacity-60 cursor-not-allowed'
      }`}
      title={
        placedWorker
          ? '本輪已放置家族成員於此專屬行動格'
          : `拖曳家族成員至此，或點擊進入專屬行動格（最低點數 ${minValue}）`
      }
    >
      <div className="flex items-center gap-1.5">
        <span className="w-7 h-7 rounded-full border-2 border-[#4d341c] bg-[#e5d8bc] flex items-center justify-center text-xs font-black text-[#2b170a] shadow-inner shrink-0">
          {minValue}+
        </span>
        <span className="text-[11px] font-black text-[#3a2210] text-left leading-tight">
          {placedWorker
            ? '本輪已佔用'
            : isOver
            ? '放開即可派棋'
            : '專屬行動格'}
        </span>
      </div>
      {placedWorker && owner && (
        <FamilyPawn
          playerColor={owner.color}
          workerColor={placedWorker.workerColor}
          value={placedWorker.actionValue}
          size="sm"
        />
      )}
    </button>
  );
};

interface LeaderTrayProps {
  G: GameState;
  myPlayerID: string;
  open: boolean;
  readOnly?: boolean;
  isDraggingPawn?: boolean;
  onClose: () => void;
  onPlayLeader: (leaderId: string, options?: { copiedLeaderId?: string }) => void;
  onActivateLeader: (leaderId: string, options?: { dieColor?: ColoredDie }) => void;
  onDiscardLeader: (leaderId: string) => void;
  onSelectLeaderSpace?: (leaderId: string) => void;
  onEndTurnAfterMain?: () => void;
}

export const LeaderTray: React.FC<LeaderTrayProps> = ({
  G,
  myPlayerID,
  open,
  readOnly = false,
  isDraggingPawn = false,
  onClose,
  onPlayLeader,
  onActivateLeader,
  onDiscardLeader,
  onSelectLeaderSpace,
  onEndTurnAfterMain,
}) => {
  const me = G.players[myPlayerID];
  const [pickingCopyFor, setPickingCopyFor] = useState<string | null>(null);
  const [pickingDieFor, setPickingDieFor] = useState<string | null>(null);
  const [confirmDiscardId, setConfirmDiscardId] = useState<string | null>(null);

  if (!me) return null;

  const confirmDiscardLeader = confirmDiscardId
    ? getLeaderById(confirmDiscardId)
    : undefined;

  const canActLeader =
    !readOnly &&
    G.phase === 'ACTION' &&
    G.pendingActions.length === 0 &&
    G.turnOrder[G.currentPlayerIndex] === myPlayerID;

  const playedLeaders = me.leaders.filter((l) => l.status === 'played');
  const handLeaders = me.leaders.filter((l) => l.status === 'in_hand');

  // 場上可被羅倫佐·德·梅迪奇複製的「其他玩家」已打出領袖
  const copyableLeaders = Object.values(G.players)
    .filter((p) => p.id !== myPlayerID)
    .flatMap((p) =>
      p.leaders
        .filter(
          (l) => l.status === 'played' && l.leaderId !== 'ldr_lorenzo_de_medici'
        )
        .map((l) => ({
          ownerName: p.name,
          leaderId: l.leaderId,
          def: getLeaderById(l.leaderId),
        }))
        .filter((x) => x.def !== undefined)
    );

  const availableColoredDice = (['black', 'white', 'orange'] as ColoredDie[]).filter(
    (d) => me.availableWorkers.includes(d)
  );

  return (
    <AnimatePresence>
      {open && (
        <div
          key="leader-tray-panel"
          style={{ bottom: 'calc(var(--tray-h, 96px) + 8px)' }}
          className="fixed inset-x-0 z-30 flex justify-center px-3 pointer-events-none"
        >
          <motion.div
            initial={{ opacity: 0, y: 12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.98 }}
            transition={{ duration: 0.16 }}
            className="pointer-events-auto w-[min(980px,100%)]"
          >
            <div className="wood-tray rounded-2xl p-1.5 shadow-[0_16px_38px_rgba(12,6,2,0.8)]">
              <div
                style={{
                  maxHeight:
                    'calc(100dvh - var(--topbar-h, 44px) - var(--tray-h, 96px) - 28px)',
                }}
                className="parchment-scroll rounded-xl overflow-hidden flex flex-col"
              >
                {/* 頂部深木標題列 */}
                <div className="bg-gradient-to-r from-[#3b2414] via-[#54321a] to-[#3b2414] text-[#fff4d4] px-3 py-2 border-b-2 border-[#241308] flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Crown className="w-4 h-4 text-[#facc15]" />
                    <span className="text-xs font-black tracking-wide">
                      {readOnly
                        ? `${me.name} 的領袖卡 · 已打出 ${playedLeaders.length} 張 · 未公開手牌 ${handLeaders.length} 張`
                        : `領袖卡 · 已打出 ${playedLeaders.length} 張 · 手牌 ${handLeaders.length} 張`}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    {canActLeader && G.turnMainActionDone && onEndTurnAfterMain && (
                      <button
                        type="button"
                        onClick={onEndTurnAfterMain}
                        className="px-3 py-1 rounded-lg bg-[#15803d] hover:bg-[#166534] border border-[#fde047] text-white text-xs font-black inline-flex items-center gap-1 shadow transition"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#fde047]" />
                        結束回合
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={onClose}
                      className="p-1 rounded bg-[#2b170a]/70 hover:bg-[#6b4122] text-[#fde68a]"
                      title="收合領袖面板"
                    >
                      <ChevronDown className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="p-3 space-y-3 overflow-y-auto">
                  {/* 已打出領袖 */}
                  {playedLeaders.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="text-[11px] font-black text-[#166534] flex items-center gap-1">
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>已打出領袖</span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                        {playedLeaders.map((inst) => {
                          const baseDef = getLeaderById(inst.leaderId);
                          const effDef = getEffectiveLeaderDefinition(inst);
                          if (!baseDef || !effDef) return null;
                          const isOnce = effDef.timing === 'once_per_round';
                          const isActionSpace = effDef.timing === 'action_space';
                          const isDieSixLeader =
                            effDef.effect.kind === 'once_set_colored_die_to_six';
                          const spaceKey = `${myPlayerID}:${inst.leaderId}`;
                          const placedOnSpace = G.leaderActionSpaces?.[spaceKey] ?? null;
                          const spaceMinValue =
                            effDef.effect.kind === 'action_space_gain' ||
                            effDef.effect.kind === 'action_space_harvest_or_production'
                              ? effDef.effect.minValue
                              : 1;
                          const canPlaceOnSpace =
                            !readOnly &&
                            isActionSpace &&
                            G.phase === 'ACTION' &&
                            G.pendingActions.length === 0 &&
                            G.turnOrder[G.currentPlayerIndex] === myPlayerID &&
                            !G.turnMainActionDone &&
                            me.availableWorkers.length > 0 &&
                            placedOnSpace === null;
                          const canActivate =
                            canActLeader &&
                            isOnce &&
                            !inst.usedThisRound &&
                            (!isDieSixLeader || availableColoredDice.length > 0);
                          const effectLine =
                            effDef.description.split(/\s*｜\s*/)[1] ??
                            effDef.description;

                          return (
                            <div
                              key={inst.leaderId}
                              className={`parchment-card rounded-xl p-2.5 flex flex-col justify-between gap-2 ${
                                inst.usedThisRound ? 'opacity-65' : ''
                              }`}
                            >
                              <div className="space-y-1">
                                <div className="flex items-center justify-between gap-1">
                                  <span className="font-black text-xs text-[#2b170a] truncate">
                                    {baseDef.name}
                                  </span>
                                  <span
                                    className={`px-1.5 py-0.5 rounded text-[9px] font-black shrink-0 ${
                                      isOnce
                                        ? 'bg-[#1e6038] text-[#d9f99d]'
                                        : isActionSpace
                                        ? 'bg-[#1d4ed8] text-[#dbeafe]'
                                        : 'bg-[#7c2d12] text-[#fde68a]'
                                    }`}
                                  >
                                    {isOnce ? '每輪一次' : isActionSpace ? '行動格' : '永久'}
                                  </span>
                                </div>
                                {inst.copiedLeaderId && (
                                  <div className="text-[10px] font-extrabold text-[#6d28d9]">
                                    複製：{effDef.name}
                                  </div>
                                )}
                                <p className="text-[11px] font-semibold text-[#3a2210] leading-snug">
                                  <ColoredRuleText text={effectLine} />
                                </p>
                              </div>

                              {isActionSpace ? (
                                <LeaderActionSpaceSlot
                                  G={G}
                                  leaderId={inst.leaderId}
                                  minValue={spaceMinValue}
                                  placedWorker={placedOnSpace}
                                  canPlace={canPlaceOnSpace}
                                  isDraggingPawn={isDraggingPawn}
                                  onSelect={() => onSelectLeaderSpace?.(inst.leaderId)}
                                />
                              ) : isOnce ? (
                                inst.usedThisRound ? (
                                  <div className="text-center py-1 rounded bg-[#dfd0b0] text-[#6d4c2a] text-[10px] font-black">
                                    本輪已啟動
                                  </div>
                                ) : readOnly ? (
                                  <div className="text-center py-1 rounded bg-[#e2f2e6] text-[#166534] text-[10px] font-black">
                                    本輪尚可啟動
                                  </div>
                                ) : pickingDieFor === inst.leaderId ? (
                                  <div className="space-y-1 bg-[#f8eed6] p-1.5 rounded border border-[#b08f59]">
                                    <div className="text-[10px] font-black text-[#3a2210] text-center">
                                      選擇設為 6 點的成員：
                                    </div>
                                      <div className="flex items-center justify-center gap-2">
                                        {availableColoredDice.map((die) => (
                                          <button
                                            key={die}
                                            type="button"
                                            onClick={() => {
                                              onActivateLeader(inst.leaderId, {
                                                dieColor: die,
                                              });
                                              setPickingDieFor(null);
                                            }}
                                            className="hover:scale-110 transition"
                                          >
                                            <Die3D
                                              color={die}
                                              value={G.dice[die]}
                                              size={28}
                                            />
                                          </button>
                                        ))}
                                      </div>
                                      <button
                                        type="button"
                                        onClick={() => setPickingDieFor(null)}
                                        className="w-full py-0.5 rounded bg-[#e6d3ab] hover:bg-[#d8be89] text-[10px] font-black text-[#3a2210]"
                                      >
                                        取消
                                      </button>
                                    </div>
                                  ) : (
                                    <button
                                      type="button"
                                      disabled={!canActivate}
                                      title={
                                        isDieSixLeader &&
                                        availableColoredDice.length === 0
                                          ? '本輪已無可指定的有色家族成員'
                                          : undefined
                                      }
                                      onClick={() => {
                                        if (isDieSixLeader) {
                                          setPickingDieFor(inst.leaderId);
                                        } else {
                                          onActivateLeader(inst.leaderId);
                                        }
                                      }}
                                      className="w-full py-1.5 rounded-lg bg-[#15803d] hover:bg-[#166534] disabled:opacity-45 text-white text-xs font-black flex items-center justify-center gap-1 transition"
                                    >
                                      <Play className="w-3.5 h-3.5" />
                                      {isDieSixLeader &&
                                      availableColoredDice.length === 0
                                        ? '本輪無可用有色成員'
                                        : '啟動能力'}
                                    </button>
                                )
                              ) : (
                                <div className="text-center py-1 rounded bg-[#e8d5ac] text-[#5c3917] text-[10px] font-black flex items-center justify-center gap-1">
                                  <Check className="w-3 h-3" />
                                  永久生效中
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* 手牌領袖 */}
                  <div className="space-y-1.5">
                    {handLeaders.length === 0 ? (
                      <div className="rounded-lg bg-[#efe0bd] border border-dashed border-[#a68352] py-4 text-center text-xs font-bold text-[#7c5c39]">
                        目前沒有剩餘領袖手牌
                      </div>
                    ) : readOnly ||
                      handLeaders.every((l) => l.leaderId === '__hidden__') ? (
                      <div className="rounded-lg bg-[#efe0bd] border border-dashed border-[#a68352] py-4 px-3 text-center text-xs font-bold text-[#6d4c2a]">
                        未公開領袖手牌 × {handLeaders.length} 張（為維持對局公平，於該玩家正式打出前保持隱藏）
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                        {handLeaders.map((inst) => {
                          const def = getLeaderById(inst.leaderId);
                          if (!def) return null;
                          const reqMet = checkLeaderRequirement(me, def.requirement);
                          const isLorenzo =
                            def.effect.kind === 'perm_copy_played_leader';
                          const canPlayNow =
                            canActLeader &&
                            reqMet &&
                            (!isLorenzo || copyableLeaders.length > 0);
                          const effectLine =
                            def.description.split(/\s*｜\s*/)[1] ??
                            def.description;

                          return (
                            <div
                              key={inst.leaderId}
                              className={`parchment-card rounded-xl p-2.5 flex flex-col justify-between gap-2 ${
                                canPlayNow ? 'ring-2 ring-[#facc15]' : ''
                              }`}
                            >
                              <div className="space-y-1.5">
                                <div className="flex items-center justify-between gap-1">
                                  <span className="font-black text-xs text-[#2b170a] truncate">
                                    {def.name}
                                  </span>
                                  <span
                                    className={`px-1.5 py-0.5 rounded text-[9px] font-black shrink-0 ${
                                      def.timing === 'permanent'
                                        ? 'bg-[#7c2d12] text-[#fde68a]'
                                        : 'bg-[#1e6038] text-[#d9f99d]'
                                    }`}
                                  >
                                    {def.timing === 'permanent'
                                      ? '永久'
                                      : '每輪一次'}
                                  </span>
                                </div>

                                <div className="rounded bg-[#efe0bd] border border-[#c5a673] px-2 py-1 flex items-center justify-between gap-1">
                                  <span
                                    className={`text-[10px] font-black ${
                                      reqMet
                                        ? 'text-[#15803d]'
                                        : 'text-[#8c1d18]'
                                    }`}
                                  >
                                    {reqMet ? '✓ 條件達成' : '條件未達'}
                                  </span>
                                  <LeaderRequirementVisual
                                    req={def.requirement}
                                  />
                                </div>

                                <p className="text-[11px] font-semibold text-[#3a2210] leading-snug">
                                  <ColoredRuleText text={effectLine} />
                                </p>
                              </div>

                              {pickingCopyFor === inst.leaderId ? (
                                <div className="space-y-1 bg-[#f8eed6] p-1.5 rounded border border-[#b08f59]">
                                  <div className="text-[10px] font-black text-[#3a2210]">
                                    選擇要複製的場上領袖：
                                  </div>
                                  <div className="space-y-1 max-h-24 overflow-y-auto">
                                    {copyableLeaders.map((item) => (
                                      <button
                                        key={item.leaderId}
                                        type="button"
                                        onClick={() => {
                                          onPlayLeader(inst.leaderId, {
                                            copiedLeaderId: item.leaderId,
                                          });
                                          setPickingCopyFor(null);
                                        }}
                                        className="w-full text-left px-2 py-1 rounded bg-[#e6d3ab] hover:bg-[#fde68a] text-[10px] font-black text-[#2b170a]"
                                      >
                                        {item.def!.name}（{item.ownerName}）
                                      </button>
                                    ))}
                                  </div>
                                </div>
                              ) : (
                                <div className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    disabled={!canPlayNow}
                                    onClick={() => {
                                      if (isLorenzo) {
                                        setPickingCopyFor(inst.leaderId);
                                      } else {
                                        onPlayLeader(inst.leaderId);
                                      }
                                    }}
                                    className="flex-1 py-1.5 rounded-lg bg-[#b45309] hover:bg-[#92400e] disabled:opacity-40 text-white text-xs font-black transition"
                                  >
                                    打出領袖
                                  </button>
                                  <button
                                    type="button"
                                    disabled={!canActLeader}
                                    onClick={() =>
                                      setConfirmDiscardId(inst.leaderId)
                                    }
                                    title="棄置此領袖卡，立即獲得 1 個議會特權"
                                    className="px-2 py-1 rounded-lg bg-[#e6d3ab] hover:bg-rose-200 disabled:opacity-40 border border-[#7c5a34] text-[#3a2210] inline-flex items-center gap-0.5 transition"
                                  >
                                    <Trash2 className="w-3.5 h-3.5 text-[#991b1b]" />
                                    <PrivilegeIcon size={18} />
                                  </button>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      )}

      {/* 棄置領袖卡再確認視窗（避免誤觸賣掉關鍵領袖） */}
      {confirmDiscardId && confirmDiscardLeader && (
        <div
          key="discard-leader-confirm"
          className="fixed inset-0 z-50 bg-[#1a0e06]/78 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.94 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.94 }}
            transition={{ duration: 0.14 }}
            className="wood-tray rounded-2xl p-2 max-w-md w-full shadow-2xl"
          >
            <div className="parchment-scroll rounded-xl overflow-hidden">
              <div className="bg-gradient-to-r from-[#6b1414] via-[#8c1d18] to-[#6b1414] text-[#fff4d4] px-4 py-3 border-b-2 border-[#3b0b08] flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 text-[#fde047] shrink-0" />
                <h3 className="text-sm font-black tracking-wide">
                  確認棄置領袖卡
                </h3>
              </div>

              <div className="p-4 space-y-3.5">
                <div className="parchment-card rounded-xl p-3 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-black text-sm text-[#2b170a]">
                      <Crown className="w-4 h-4 text-[#b45309]" />
                      {confirmDiscardLeader.name}
                    </span>
                    <span
                      className={`px-1.5 py-0.5 rounded text-[10px] font-black ${
                        confirmDiscardLeader.timing === 'permanent'
                          ? 'bg-[#7c2d12] text-[#fde68a]'
                          : 'bg-[#1e6038] text-[#d9f99d]'
                      }`}
                    >
                      {confirmDiscardLeader.timing === 'permanent'
                        ? '永久'
                        : '每輪一次'}
                    </span>
                  </div>
                  <p className="text-xs font-bold text-[#3a2210] leading-relaxed">
                    {confirmDiscardLeader.description.split(/\s*｜\s*/)[1] ??
                      confirmDiscardLeader.description}
                  </p>
                </div>

                <div className="rounded-xl bg-[#f8eed6] border-2 border-[#b08f59] px-3.5 py-2.5 flex items-center gap-2.5 text-xs font-bold text-[#3a2210]">
                  <PrivilegeIcon size={28} />
                  <span>
                    棄置後此領袖卡將永久移出對局無法復原，並立即獲得 1 個議會特權。
                  </span>
                </div>

                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setConfirmDiscardId(null)}
                    className="px-4 py-2 rounded-xl bg-[#e6d3ab] hover:bg-[#d8be89] border-2 border-[#8f6c3d] text-xs font-black text-[#3a2210] transition"
                  >
                    取消
                  </button>
                  <button
                    type="button"
                    disabled={!canActLeader}
                    onClick={() => {
                      const targetId = confirmDiscardId;
                      setConfirmDiscardId(null);
                      onDiscardLeader(targetId);
                    }}
                    className="px-4 py-2 rounded-xl bg-[#991b1b] hover:bg-[#7f1d1d] disabled:opacity-40 border-2 border-[#450a0a] text-xs font-black text-white inline-flex items-center gap-1.5 transition shadow"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    確認棄置
                  </button>
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
