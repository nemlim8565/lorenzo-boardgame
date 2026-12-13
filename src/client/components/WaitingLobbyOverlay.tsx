import React, { useState } from 'react';
import { motion } from 'framer-motion';
import {
  Check,
  Copy,
  Crown,
  Play,
  Sparkles,
  UserCheck,
  Users,
} from 'lucide-react';
import type { GameState } from '../../engine/types';
import { WoodenTrackDisc } from './ScoreTracks';

interface WaitingLobbyOverlayProps {
  G: GameState;
  matchID: string;
  myPlayerID: string;
  onToggleAdvancedRules: (useAdvanced: boolean) => void;
  onStartMatch: () => void;
}

export const WaitingLobbyOverlay: React.FC<WaitingLobbyOverlayProps> = ({
  G,
  matchID,
  myPlayerID,
  onToggleAdvancedRules,
  onStartMatch,
}) => {
  const [copied, setCopied] = useState(false);

  if (G.phase !== 'LOBBY') return null;

  const joined = G.joinedPlayerIds ?? [];
  const totalSeats = G.turnOrder.length;
  const joinedCount = G.turnOrder.filter((id) => joined.includes(id)).length;
  const allJoined = joinedCount === totalSeats;
  const isHost = myPlayerID === '0';

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(matchID);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="fixed top-[50px] inset-x-0 bottom-0 z-30 bg-[#1a0e06]/82 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        className="wood-tray rounded-2xl p-2 max-w-2xl w-full shadow-2xl my-auto"
      >
        <div className="parchment-scroll rounded-xl overflow-hidden">
          {/* 頂部深木橫幅 */}
          <div className="bg-gradient-to-r from-[#3b2414] via-[#5a351c] to-[#3b2414] text-[#fff4d4] px-5 py-4 border-b-2 border-[#241308] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-xl bg-[#241308] border-2 border-[#d6b272] flex items-center justify-center text-[#facc15] shadow">
                <Crown className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-lg font-black tracking-wide">
                  等待大廳 · 召集家族領袖
                </h2>
                <p className="text-xs text-[#e5cfa6] font-semibold">
                  等待全部 {totalSeats} 位玩家入座後，由房主開啟對局
                </p>
              </div>
            </div>

            <span className="px-3 py-1 rounded-full bg-[#241308] border border-[#d6b272] text-xs font-black text-[#fde68a]">
              已入座 {joinedCount} / {totalSeats} 人
            </span>
          </div>

          <div className="p-5 space-y-5">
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

              <button
                type="button"
                onClick={handleCopy}
                className={`px-4 py-2.5 rounded-xl border-2 text-xs font-black inline-flex items-center gap-1.5 transition shadow ${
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
            </div>

            {/* 玩家席位清單 */}
            <div className="space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-black text-[#3a2210]">
                <Users className="w-4 h-4 text-[#8c4b0f]" />
                <span>家族席位</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {G.turnOrder.map((pid, idx) => {
                  const p = G.players[pid];
                  const isJoined = joined.includes(pid);
                  const isMe = pid === myPlayerID;
                  const seatIsHost = pid === '0';

                  return (
                    <div
                      key={pid}
                      className={`rounded-xl border-2 px-3.5 py-2.5 flex items-center justify-between gap-2 transition ${
                        isJoined
                          ? isMe
                            ? 'bg-[#e6f3e8] border-[#15803d] shadow-sm'
                            : 'bg-[#faf1dc] border-[#9e7c4c] shadow-sm'
                          : 'bg-[#efe0bd]/60 border-dashed border-[#a68352]'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <WoodenTrackDisc player={p} isMe={isMe} size="md" />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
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
                          </div>
                          <div className="text-[10px] font-bold text-[#6d4c2a]">
                            開局隨機抽籤決定順位
                          </div>
                        </div>
                      </div>

                      {isJoined ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#166534] text-[#dcfce7] text-[10px] font-black shrink-0">
                          <UserCheck className="w-3 h-3" />
                          已入座
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#8a6532] shrink-0">
                          <span className="w-2 h-2 rounded-full bg-[#b47412] animate-pulse" />
                          等待加入…
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* 遊戲規則模式（房主可開局前切換） */}
            <div className="rounded-xl bg-[#efe0bd] border border-[#b08f59] p-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-black text-[#3a2210]">
                <Sparkles className="w-4 h-4 text-[#a46b14]" />
                <span>對局規則</span>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={!isHost}
                  onClick={() => onToggleAdvancedRules(false)}
                  className={`px-3 py-1 rounded-lg border-2 text-xs font-black transition ${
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
                  className={`px-3 py-1 rounded-lg border-2 text-xs font-black transition ${
                    G.settings.useAdvancedRules
                      ? 'bg-[#7c2d12] border-[#3b1506] text-[#fde68a]'
                      : 'bg-[#faf1dc] border-[#9e7c4c] text-[#5c3917] disabled:opacity-65'
                  }`}
                >
                  進階版
                </button>
              </div>
            </div>

            {/* 底部開始行動區 */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-1">
              <span className="text-xs font-bold text-[#6d4c2a]">
                等待期間可直接點擊右上角「說明書」瀏覽圖示字典。
              </span>

              {isHost ? (
                <button
                  type="button"
                  disabled={!allJoined}
                  onClick={onStartMatch}
                  className={`px-6 py-2.5 rounded-xl border-2 text-sm font-black inline-flex items-center gap-2 transition shadow-lg ${
                    allJoined
                      ? 'bg-[#15803d] hover:bg-[#166534] border-[#fde047] text-white'
                      : 'bg-[#c9b793] border-[#8c724c] text-[#6e5635] cursor-not-allowed'
                  }`}
                >
                  <Play className="w-4 h-4" />
                  {allJoined
                    ? '全員到齊 · 開始遊戲'
                    : `等待玩家加入 (${joinedCount}/${totalSeats})`}
                </button>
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
