import React, { useState } from 'react';
import { motion } from 'framer-motion';
import {
  BookOpen,
  Bot,
  Check,
  Copy,
  Crown,
  Eye,
  Gauge,
  Link2,
  LogOut,
  Play,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  UserCheck,
  UserMinus,
  Users,
} from 'lucide-react';
import {
  BOT_ARCHETYPE_LABELS,
  BOT_DIFFICULTY_LABELS,
} from '../../ai/weights';
import { getHostPlayerId } from '../../engine/reducers';
import type {
  BotArchetype,
  BotDifficulty,
  GameState,
} from '../../engine/types';
import { WoodenTrackDisc } from './ScoreTracks';

interface WaitingLobbyOverlayProps {
  G: GameState;
  matchID: string;
  myPlayerID: string;
  isSpectator?: boolean;
  spectatorCount?: number;
  matchData?: { id: number; name?: string; isConnected?: boolean }[];
  botBusy?: boolean;
  botError?: string;
  botThinkDelayMs?: number;
  onToggleAdvancedRules: (useAdvanced: boolean) => void;
  onSetPazziOptions?: (options: {
    usePazziConspiracy?: boolean;
    useKickstarterCards?: boolean;
  }) => void;
  onStartMatch: () => void;
  onKickPlayer: (targetPlayerId: string) => void;
  onOpenRulebook: () => void;
  onLeave: () => void;
  onAddBot?: (seatId: string) => void;
  onFillBots?: () => void;
  onUpdateBot?: (
    playerID: string,
    patch: {
      difficulty?: BotDifficulty;
      archetype?: BotArchetype | 'random';
      thinkDelayMs?: number;
    }
  ) => void;
  onRemoveBot?: (playerID: string) => void;
  onChangeBotSpeed?: (thinkDelayMs: number) => void;
}

const DIFFICULTIES: BotDifficulty[] = ['easy', 'standard', 'hard'];
const ARCHETYPE_OPTIONS: { value: BotArchetype | 'random'; label: string }[] = [
  { value: 'balanced', label: '虔誠均衡（均衡）' },
  { value: 'territory', label: '領地收成' },
  { value: 'building', label: '工坊生產' },
  { value: 'character_venture', label: '名士投資' },
  { value: 'faith', label: '虔誠修道' },
  { value: 'random', label: '隨機重抽流派' },
];

export const WaitingLobbyOverlay: React.FC<WaitingLobbyOverlayProps> = ({
  G,
  matchID,
  myPlayerID,
  isSpectator = false,
  spectatorCount = 0,
  matchData,
  botBusy = false,
  botError = '',
  botThinkDelayMs = 3000,
  onToggleAdvancedRules,
  onSetPazziOptions,
  onStartMatch,
  onKickPlayer,
  onOpenRulebook,
  onLeave,
  onAddBot,
  onFillBots,
  onUpdateBot,
  onRemoveBot,
  onChangeBotSpeed,
}) => {
  const [copied, setCopied] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  if (G.phase !== 'LOBBY') return null;

  const joined = G.joinedPlayerIds ?? [];
  const totalSeats = G.turnOrder.length;
  const joinedCount = G.turnOrder.filter((id) => joined.includes(id)).length;
  const allJoined = joinedCount === totalSeats;
  const hostPlayerId = getHostPlayerId(G);
  const isHost = !isSpectator && myPlayerID === hostPlayerId;
  const hasAnyBot = G.turnOrder.some((id) => G.players[id]?.isBot);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(matchID);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleCopyInviteLink = async () => {
    try {
      const url = new URL(window.location.href);
      url.search = '';
      url.searchParams.set('join', matchID);
      await navigator.clipboard.writeText(url.toString());
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="fixed inset-0 z-40 bg-[#20140c] flex items-center justify-center p-4 overflow-y-auto">
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        className="wood-tray rounded-2xl p-2 max-w-2xl w-full shadow-2xl my-auto"
      >
        <div className="parchment-scroll rounded-xl overflow-y-auto max-h-[92dvh]">
          {/* 頂部深木橫幅：標題＋說明書＋離開 */}
          <div className="bg-gradient-to-r from-[#3b2414] via-[#5a351c] to-[#3b2414] text-[#fff4d4] px-5 py-3.5 border-b-2 border-[#241308] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[#241308] border-2 border-[#d6b272] flex items-center justify-center text-[#facc15] shadow">
                <Crown className="w-5 h-5" />
              </div>
              <h2 className="text-lg font-black tracking-wide">
                等待大廳 · 召集家族領袖
              </h2>
              {isSpectator && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#5b21b6] border border-[#c4b5fd]/70 text-[#f5f3ff] text-xs font-black shadow">
                  <Eye className="w-3.5 h-3.5 text-[#ddd6fe]" />
                  觀戰模式
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onOpenRulebook}
                className="px-3 py-1.5 rounded-lg bg-[#241308] hover:bg-[#6b4122] border border-[#d6b272] text-xs font-black text-[#fde68a] inline-flex items-center gap-1.5 transition"
              >
                <BookOpen className="w-3.5 h-3.5" />
                說明書
              </button>
              <button
                type="button"
                onClick={onLeave}
                className="px-3 py-1.5 rounded-lg bg-[#4a1814] hover:bg-[#6e211b] border border-[#c98a7c]/60 text-xs font-black text-[#fde2dd] inline-flex items-center gap-1.5 transition"
              >
                <LogOut className="w-3.5 h-3.5" />
                離開
              </button>
            </div>
          </div>

          <div className="p-5 space-y-4">
            {/* 房號分享卡片 */}
            <div className="rounded-xl bg-[#f8eed6] border-2 border-[#9e7c4c] p-3.5 flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-0.5">
                <div className="text-[11px] font-black text-[#6d4c2a]">
                  分享房間代碼給朋友加入
                </div>
                <div className="text-2xl font-mono font-black tracking-widest text-[#2b170a]">
                  {matchID}
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleCopy}
                  className={`px-3.5 py-2.5 rounded-xl border-2 text-xs font-black inline-flex items-center gap-1.5 transition shadow ${
                    copied
                      ? 'bg-[#15803d] border-[#14532d] text-white'
                      : 'bg-[#3b2414] hover:bg-[#52321c] border-[#d6b272] text-[#fde68a]'
                  }`}
                >
                  {copied ? (
                    <>
                      <Check className="w-4 h-4" />
                      已複製房號
                    </>
                  ) : (
                    <>
                      <Copy className="w-4 h-4" />
                      複製房號
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleCopyInviteLink}
                  className={`px-3.5 py-2.5 rounded-xl border-2 text-xs font-black inline-flex items-center gap-1.5 transition shadow ${
                    copiedLink
                      ? 'bg-[#15803d] border-[#14532d] text-white'
                      : 'bg-[#1d4d82] hover:bg-[#173e6a] border-[#93c5fd]/70 text-[#eff6ff]'
                  }`}
                  title="複製邀請連結，朋友點開自動帶入房號"
                >
                  {copiedLink ? (
                    <>
                      <Check className="w-4 h-4" />
                      已複製連結
                    </>
                  ) : (
                    <>
                      <Link2 className="w-4 h-4" />
                      複製邀請連結
                    </>
                  )}
                </button>
              </div>
            </div>

            {botError && (
              <div className="rounded-xl bg-rose-100 border-2 border-rose-700 px-3.5 py-2 text-xs font-bold text-rose-900">
                {botError}
              </div>
            )}

            {/* 玩家席位清單（房主可踢除離線／幽靈席位或管理電腦玩家） */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-black text-[#3a2210]">
                  <span className="inline-flex items-center gap-1.5">
                    <Users className="w-4 h-4 text-[#8c4b0f]" />
                    <span>家族席位</span>
                  </span>
                  {(spectatorCount > 0 || isSpectator) && (
                    <span
                      className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#ede9fe] border border-[#7c3aed]/60 text-[#4c1d95] text-[11px] font-black"
                      title={`目前有 ${spectatorCount} 位觀眾在大廳觀戰`}
                    >
                      <Eye className="w-3.5 h-3.5 text-[#6d28d9]" />
                      目前觀戰 {spectatorCount} 人
                    </span>
                  )}
                </div>

                {isHost && !allJoined && onFillBots && (
                  <button
                    type="button"
                    disabled={botBusy}
                    onClick={onFillBots}
                    className="px-2.5 py-1 rounded-lg bg-[#3b2414] hover:bg-[#52321c] disabled:opacity-50 border border-[#d6b272] text-[#fde68a] text-[11px] font-black inline-flex items-center gap-1 transition shadow-sm"
                  >
                    {botBusy ? (
                      <RefreshCw className="w-3 h-3 animate-spin" />
                    ) : (
                      <Bot className="w-3.5 h-3.5" />
                    )}
                    一鍵補滿電腦
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {G.turnOrder.map((pid, idx) => {
                  const p = G.players[pid];
                  const isJoined = joined.includes(pid);
                  const isMe = !isSpectator && pid === myPlayerID;
                  const seatIsHost = pid === hostPlayerId;
                  const isBot = Boolean(p.isBot);
                  const seatConn = matchData?.find((m) => String(m.id) === pid);
                  const isOfflineHuman =
                    isJoined &&
                    !isBot &&
                    seatConn !== undefined &&
                    seatConn.isConnected === false;
                  const botDiff = p.botConfig?.difficulty ?? 'standard';
                  const botArch = p.botConfig?.archetype ?? 'balanced';

                  return (
                    <div
                      key={pid}
                      className={`rounded-xl border-2 px-3 py-2.5 space-y-2 transition ${
                        isJoined
                          ? isMe
                            ? 'bg-[#e6f3e8] border-[#15803d] shadow-sm'
                            : isBot
                            ? 'bg-[#f4e8ce] border-[#8f5e24] shadow-sm'
                            : 'bg-[#faf1dc] border-[#9e7c4c] shadow-sm'
                          : 'bg-[#efe0bd]/60 border-dashed border-[#a68352]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <WoodenTrackDisc player={p} isMe={isMe} size="md" />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1">
                              {isBot && (
                                <Bot className="w-3.5 h-3.5 text-[#7c2d12] shrink-0" />
                              )}
                              <span className="text-sm font-black text-[#2b170a] truncate">
                                {isJoined ? p.name : `席位 ${idx + 1}`}
                              </span>
                              {seatIsHost && (
                                <span className="px-1.5 py-0.5 rounded bg-[#7c2d12] text-[#fde68a] text-[9px] font-black shrink-0">
                                  房主
                                </span>
                              )}
                              {isMe && (
                                <span className="px-1.5 py-0.5 rounded bg-[#3b2414] text-[#fde68a] text-[9px] font-black shrink-0">
                                  你
                                </span>
                              )}
                              {isBot && (
                                <span className="px-1.5 py-0.5 rounded bg-[#4a2e19] text-[#fde68a] text-[9px] font-black shrink-0">
                                  AI
                                </span>
                              )}
                            </div>
                            {isBot && (
                              <div className="text-[10px] font-bold text-[#6d4c2a]">
                                {BOT_DIFFICULTY_LABELS[botDiff]} · {BOT_ARCHETYPE_LABELS[botArch]}
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {isJoined ? (
                            isBot && isHost && onRemoveBot ? (
                              <button
                                type="button"
                                disabled={botBusy}
                                onClick={() => onRemoveBot(pid)}
                                title="移除此電腦並釋放席位給真人"
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#fbe4dc] hover:bg-rose-200 disabled:opacity-50 border border-[#991b1b] text-[#7f1d1d] text-[10px] font-black shrink-0 transition"
                              >
                                <Trash2 className="w-3 h-3" />
                                移除
                              </button>
                            ) : (
                              <>
                                <span
                                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black shrink-0 ${
                                    isOfflineHuman
                                      ? 'bg-amber-700 text-amber-100'
                                      : 'bg-[#166534] text-[#dcfce7]'
                                  }`}
                                >
                                  <UserCheck className="w-3 h-3" />
                                  {isOfflineHuman ? '離線中' : '已入座'}
                                </span>
                                {isHost && !seatIsHost && !isBot && (
                                  <button
                                    type="button"
                                    onClick={() => onKickPlayer(pid)}
                                    title="踢除並釋放此席位（若玩家誤關網頁可按此讓其重新加入）"
                                    className="p-1.5 rounded-lg bg-[#fbe4dc] hover:bg-[#f4c7b8] border border-[#b91c1c]/60 text-[#991b1b] transition"
                                  >
                                    <UserMinus className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </>
                            )
                          ) : isHost && onAddBot ? (
                            <button
                              type="button"
                              disabled={botBusy}
                              onClick={() => onAddBot(pid)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#c9881b] hover:bg-[#b57813] disabled:opacity-50 border-2 border-[#4a2b06] text-white text-[10.5px] font-black shrink-0 transition shadow-sm"
                            >
                              <Plus className="w-3 h-3" />
                              加入電腦
                            </button>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#8a6532] shrink-0">
                              <span className="w-2 h-2 rounded-full bg-[#b47412] animate-pulse" />
                              等待加入…
                            </span>
                          )}
                        </div>
                      </div>

                      {/* 電腦難度與流派性格切換（僅房主可調整） */}
                      {isJoined && isBot && isHost && onUpdateBot && (
                        <div className="pt-1.5 border-t border-[#cfb280] flex flex-wrap items-center justify-between gap-1.5">
                          <div className="inline-flex rounded-lg overflow-hidden border border-[#8f6c3d] bg-[#efe0bd]">
                            {DIFFICULTIES.map((diff) => (
                              <button
                                key={diff}
                                type="button"
                                disabled={botBusy}
                                onClick={() =>
                                  onUpdateBot(pid, { difficulty: diff })
                                }
                                className={`px-2 py-0.5 text-[10px] font-black transition ${
                                  botDiff === diff
                                    ? 'bg-[#7c2d12] text-[#fde68a]'
                                    : 'text-[#4a2e19] hover:bg-[#e5d0a1]'
                                }`}
                              >
                                {BOT_DIFFICULTY_LABELS[diff]}
                              </button>
                            ))}
                          </div>

                          <select
                            aria-label={`${p.name} 流派性格`}
                            disabled={botBusy}
                            value={botArch}
                            onChange={(e) =>
                              onUpdateBot(pid, {
                                archetype: e.target.value as
                                  | BotArchetype
                                  | 'random',
                              })
                            }
                            className="rounded-lg bg-[#fbf3df] border border-[#8f6c3d] px-1.5 py-0.5 text-[10px] font-extrabold text-[#2b170a] focus:outline-none focus:border-[#4a2e19]"
                          >
                            {ARCHETYPE_OPTIONS.map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* 對局規則 ＋ 電腦行動速度設定 */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="rounded-xl bg-[#efe0bd] border border-[#b08f59] p-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-black text-[#3a2210]">
                  <Sparkles className="w-4 h-4 text-[#a46b14]" />
                  <span>對局規則</span>
                </div>

                {G.settings.useHousesOfRenaissance ? (
                  <span className="px-2.5 py-1 rounded-lg border-2 border-[#3b1506] bg-[#581c87] text-[#fef08a] text-xs font-black shadow-sm">
                    文藝復興家族擴充（固定含進階規則）
                  </span>
                ) : (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={!isHost}
                      onClick={() => onToggleAdvancedRules(false)}
                      className={`px-2.5 py-1 rounded-lg border-2 text-xs font-black transition ${
                        !G.settings.useAdvancedRules
                          ? 'bg-[#c9881b] border-[#4a2b06] text-white'
                          : 'bg-[#faf1dc] border-[#9e7c4c] text-[#5c3917] disabled:opacity-65'
                      }`}
                    >
                      基礎版
                    </button>
                    <button
                      type="button"
                      disabled={!isHost}
                      onClick={() => onToggleAdvancedRules(true)}
                      className={`px-2.5 py-1 rounded-lg border-2 text-xs font-black transition ${
                        G.settings.useAdvancedRules
                          ? 'bg-[#7c2d12] border-[#3b1506] text-[#fde68a]'
                          : 'bg-[#faf1dc] border-[#9e7c4c] text-[#5c3917] disabled:opacity-65'
                      }`}
                    >
                      進階版
                    </button>
                  </div>
                )}
              </div>

              <div className="rounded-xl bg-[#efe0bd] border border-[#b08f59] p-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-black text-[#3a2210]">
                  <Gauge className="w-4 h-4 text-[#7c2d12]" />
                  <span>電腦速度</span>
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={!isHost || botBusy || !onChangeBotSpeed}
                    onClick={() => onChangeBotSpeed?.(10000)}
                    className={`px-2 py-1 rounded-lg border-2 text-xs font-black transition ${
                      botThinkDelayMs >= 6000
                        ? 'bg-[#3b2414] border-[#241308] text-[#fde68a]'
                        : 'bg-[#faf1dc] border-[#9e7c4c] text-[#5c3917] disabled:opacity-65'
                    }`}
                    title="每次行動約 10 秒"
                  >
                    10秒
                  </button>
                  <button
                    type="button"
                    disabled={!isHost || botBusy || !onChangeBotSpeed}
                    onClick={() => onChangeBotSpeed?.(3000)}
                    className={`px-2 py-1 rounded-lg border-2 text-xs font-black transition ${
                      botThinkDelayMs >= 1500 && botThinkDelayMs < 6000
                        ? 'bg-[#c9881b] border-[#4a2b06] text-white'
                        : 'bg-[#faf1dc] border-[#9e7c4c] text-[#5c3917] disabled:opacity-65'
                    }`}
                    title="每次行動約 3 秒"
                  >
                    3秒
                  </button>
                  <button
                    type="button"
                    disabled={!isHost || botBusy || !onChangeBotSpeed}
                    onClick={() => onChangeBotSpeed?.(1000)}
                    className={`px-2 py-1 rounded-lg border-2 text-xs font-black transition ${
                      botThinkDelayMs < 1500
                        ? 'bg-[#15803d] border-[#14532d] text-white'
                        : 'bg-[#faf1dc] border-[#9e7c4c] text-[#5c3917] disabled:opacity-65'
                    }`}
                    title="每次行動約 1 秒"
                  >
                    1秒
                  </button>
                </div>
              </div>
            </div>

            {/* 擴充模組：《帕齊陰謀》與 Kickstarter 促銷卡 */}
            {onSetPazziOptions && (
              <div className="rounded-xl bg-[#efe0bd] border border-[#b08f59] p-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-black text-[#3a2210]">
                  <Sparkles className="w-4 h-4 text-[#8c1d18]" />
                  <span>額外擴充卡包</span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    disabled={!isHost}
                    onClick={() =>
                      onSetPazziOptions({
                        usePazziConspiracy: !G.settings.usePazziConspiracy,
                      })
                    }
                    className={`px-2.5 py-1 rounded-lg border-2 text-xs font-black transition ${
                      G.settings.usePazziConspiracy
                        ? 'bg-[#8c1d18] border-[#450a0a] text-[#fde68a]'
                        : 'bg-[#faf1dc] border-[#9e7c4c] text-[#5c3917] disabled:opacity-65'
                    }`}
                  >
                    {G.settings.usePazziConspiracy ? '✓ ' : ''}帕齊陰謀（24卡+4領袖+2家族）
                  </button>
                  <button
                    type="button"
                    disabled={!isHost}
                    onClick={() =>
                      onSetPazziOptions({
                        useKickstarterCards: !G.settings.useKickstarterCards,
                      })
                    }
                    className={`px-2.5 py-1 rounded-lg border-2 text-xs font-black transition ${
                      G.settings.useKickstarterCards
                        ? 'bg-[#92400e] border-[#451a03] text-[#fde68a]'
                        : 'bg-[#faf1dc] border-[#9e7c4c] text-[#5c3917] disabled:opacity-65'
                    }`}
                  >
                    {G.settings.useKickstarterCards ? '✓ ' : ''}Kickstarter 促銷卡（24卡）
                  </button>
                </div>
              </div>
            )}

            {/* 底部開始行動區 */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-1">
              <span className="text-xs font-bold text-[#6d4c2a]">
                {hasAnyBot
                  ? '朋友臨時趕到時，可先點「移除」釋放電腦席位。'
                  : '等待期間可直接點擊右上角「說明書」瀏覽圖示字典。'}
              </span>
              {isHost ? (
                <button
                  type="button"
                  disabled={!allJoined || botBusy}
                  onClick={onStartMatch}
                  className={`px-6 py-2.5 rounded-xl border-2 text-sm font-black inline-flex items-center gap-2 transition shadow-lg ${
                    allJoined && !botBusy
                      ? 'bg-[#15803d] hover:bg-[#166534] border-[#fde047] text-white'
                      : 'bg-[#c9b793] border-[#8c724c] text-[#6e5635] cursor-not-allowed'
                  }`}
                >
                  <Play className="w-4 h-4" />
                  {allJoined
                    ? '全員到齊 · 開始遊戲'
                    : `等待玩家加入 (${joinedCount}/${totalSeats})`}
                </button>
              ) : isSpectator ? (
                <div className="px-4 py-2 rounded-xl bg-[#ede9fe] border-2 border-[#7c3aed]/70 text-xs font-black text-[#4c1d95] inline-flex items-center gap-1.5">
                  <Eye className="w-4 h-4 text-[#6d28d9] shrink-0" />
                  <span>
                    {allJoined
                      ? '觀戰中 · 全員已到齊，等待房主點擊開始遊戲…'
                      : `觀戰中 · 等待玩家加入 (${joinedCount}/${totalSeats})…`}
                  </span>
                </div>
              ) : (
                <div className="px-4 py-2 rounded-xl bg-[#e6d3ab] border-2 border-[#8f6c3d] text-xs font-black text-[#3a2210]">
                  {allJoined
                    ? '全員已到齊，等待房主點擊開始遊戲…'
                    : `等待其他玩家加入 (${joinedCount}/${totalSeats})…`}
                </div>
              )}
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
};
