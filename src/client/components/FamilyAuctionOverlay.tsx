import React, { useState } from 'react';
import { Crown, X } from 'lucide-react';
import { getAuctionTileById } from '../../engine/auctionTiles';
import { getFamilyTileById, type FamilyTileDefinition } from '../../engine/familyTiles';
import { getLeaderById } from '../../engine/leaders';
import type { GameState, LeaderDefinition } from '../../engine/types';
import { ColoredRuleText } from './ColoredRuleText';
import { FamilyCrestIcon, ResourceBundleIcons, ResourceIcon } from './icons/GameIcons';
import { WoodenTrackDisc } from './ScoreTracks';
import { LeaderRequirementVisual } from './SetupDraftOverlay';

interface FamilyAuctionOverlayProps {
  G: GameState;
  myPlayerID: string;
  isSpectator?: boolean;
  onPlaceBid: (slotIndex: number, rowIndex: number) => void;
}

export const FamilyAuctionOverlay: React.FC<FamilyAuctionOverlayProps> = ({
  G,
  myPlayerID,
  isSpectator = false,
  onPlaceBid,
}) => {
  const [previewLeader, setPreviewLeader] = useState<LeaderDefinition | null>(null);
  const [previewFamily, setPreviewFamily] = useState<FamilyTileDefinition | null>(null);
  const [previewAnchor, setPreviewAnchor] = useState<{ x: number; y: number } | null>(null);

  const openLeaderPreview = (
    ldr: LeaderDefinition | undefined,
    e: React.MouseEvent
  ) => {
    if (!ldr) return;
    setPreviewFamily(null);
    setPreviewLeader(ldr);
    setPreviewAnchor({ x: e.clientX, y: e.clientY });
  };

  const openFamilyPreview = (
    fam: FamilyTileDefinition | undefined,
    e: React.MouseEvent
  ) => {
    if (!fam) return;
    setPreviewLeader(null);
    setPreviewFamily(fam);
    setPreviewAnchor({ x: e.clientX, y: e.clientY });
  };

  const clearPreview = () => {
    setPreviewLeader(null);
    setPreviewFamily(null);
    setPreviewAnchor(null);
  };

  const auction = G.setupDraft?.familyAuction;
  if (!auction) return null;

  const isWaitingSforza = G.pendingActions[0]?.type === 'FREE_PLAY_LEADER';
  const isMyTurn =
    !isSpectator && !isWaitingSforza && auction.activeBidderId === myPlayerID;
  const activeBidder = G.players[auction.activeBidderId];

  return (
    <div
      style={{
        top: 'calc(var(--topbar-h, 44px) + 6px)',
        bottom: '10px',
      }}
      className="fixed inset-x-0 z-30 flex flex-col items-center justify-center px-3 pointer-events-none"
    >
      <div className="pointer-events-auto wood-tray rounded-2xl p-2 shadow-[0_24px_60px_rgba(12,6,2,0.85)] w-[min(1180px,96vw)] max-h-full flex flex-col relative">
        <div className="parchment-scroll rounded-xl p-3 sm:p-4 flex flex-col gap-3 overflow-y-auto max-h-full">
          {/* 標題列 */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#b99558] pb-2">
            <div>
              <h2 className="text-base font-black text-[#2b170a]">
                文藝復興家族 · 開局拍賣
              </h2>
              <p className="text-xs text-[#634121]">
                依順位輪流選擇家族與起始資源列，已被他家佔據之家族必須出更高格，原玩家將立即重新出價，最高格即鎖定（點擊或懸停家族名稱／斯福爾扎領袖可預覽詳情）
              </p>
            </div>
            <div
              className={`px-3 py-1.5 rounded-lg border text-xs font-black flex items-center gap-2 ${
                isMyTurn
                  ? 'bg-emerald-100 border-emerald-600 text-emerald-950 animate-pulse'
                  : 'bg-[#f4e7cb] border-[#b99558] text-[#4a2e14]'
              }`}
            >
              {activeBidder && (
                <WoodenTrackDisc player={activeBidder} isMe={isMyTurn} size="xs" />
              )}
              <span>
                {isMyTurn
                  ? auction.isDisplacedBid
                    ? '你被加價取代！請立即選擇新的空出價格'
                    : '輪到你出價：請點選任一合法出價列'
                  : `等待 ${activeBidder?.name ?? ''} 出價...`}
              </span>
            </div>
          </div>

          {/* 順位與基礎起始金幣（0/1/2/3/4 金）一覽列 */}
          <div className="flex flex-wrap items-center gap-1.5 bg-[#efe0bd] border border-[#c5a162] rounded-lg px-2.5 py-1.5 text-xs">
            <span className="font-black text-[#5c3010] mr-1 shrink-0">
              本局順位與基礎起始金幣：
            </span>
            {G.turnOrder.map((pid, idx) => {
              const p = G.players[pid];
              const isMe = pid === myPlayerID;
              const isBidding = pid === auction.activeBidderId;
              return (
                <span
                  key={pid}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border ${
                    isBidding
                      ? 'bg-[#fde68a] border-[#b45309] text-[#2b170a] font-black shadow-sm'
                      : isMe
                      ? 'bg-[#e6f3e8] border-[#15803d] text-[#14532d] font-bold'
                      : 'bg-[#fbf1da] border-[#c8ae7d] text-[#4a2e14] font-bold'
                  }`}
                >
                  <span>#{idx + 1}</span>
                  <WoodenTrackDisc player={p} isMe={isMe} size="xs" />
                  <span className="max-w-[78px] truncate">{p.name}</span>
                  <span className="inline-flex items-center gap-0.5 text-[#8c4b0f] font-black">
                    <ResourceIcon type="coin" value={p.resources.coin} size={18} />
                  </span>
                </span>
              );
            })}
          </div>

          {/* 拍賣板塊網格 */}
          <div
            className="grid gap-2.5"
            style={{
              gridTemplateColumns: `repeat(${auction.slots.length}, minmax(0, 1fr))`,
            }}
          >
            {auction.slots.map((slot, slotIdx) => {
              const family = getFamilyTileById(slot.familyTileId);
              const aucTile = getAuctionTileById(slot.auctionTileId);
              const currentBidder = slot.bidderPlayerId
                ? G.players[slot.bidderPlayerId]
                : null;
              const isLocked = slot.bidRowIndex === 5;

              return (
                <div
                  key={`${slot.familyTileId}_${slotIdx}`}
                  className={`rounded-xl border-2 p-2 flex flex-col gap-1.5 transition ${
                    isLocked
                      ? 'border-amber-600 bg-[#fdf3d7]'
                      : 'border-[#a67c3d] bg-[#fbf0d7]'
                  }`}
                >
                  {/* 家族卡頭（支援底線懸停／點擊預覽完整家族板塊詳情） */}
                  <div className="flex items-start gap-2 border-b border-[#d4b680] pb-1.5">
                    {family && (
                      <FamilyCrestIcon
                        accentColor={family.accentColor}
                        secondaryColor={family.secondaryColor}
                        size={26}
                      />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1">
                        <button
                          type="button"
                          onMouseEnter={(e) => openFamilyPreview(family, e)}
                          onMouseLeave={clearPreview}
                          onClick={(e) => openFamilyPreview(family, e)}
                          className="text-sm font-black text-[#2b170a] truncate underline decoration-dotted decoration-[#8f6c3d] underline-offset-2 hover:text-[#92400e] cursor-pointer text-left"
                          title="懸停或點擊檢視家族板塊完整說明"
                        >
                          {family?.name ?? slot.familyTileId}
                        </button>
                        {isLocked && (
                          <span className="text-[10px] font-black px-1.5 py-0.5 rounded bg-amber-600 text-white shrink-0">
                            鎖定
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] leading-snug text-[#5a3b1b] mt-0.5">
                        <ColoredRuleText text={family?.summary ?? ''} />
                      </p>
                    </div>
                  </div>

                  {/* 斯福爾扎公開 2 張領袖卡（比照行動紀錄底線懸停／點擊預覽領袖卡詳情） */}
                  {slot.sforzaPreviewLeaderIds && (
                    <div className="rounded-lg bg-indigo-950/10 border border-indigo-400/50 px-2 py-1 text-[11px]">
                      <div className="font-black text-indigo-950 mb-0.5">
                        附贈領袖（立刻免費打 1）：
                      </div>
                      <div className="flex flex-col gap-0.5">
                        {slot.sforzaPreviewLeaderIds.map((lid) => {
                          const ldr = getLeaderById(lid);
                          return (
                            <button
                              key={lid}
                              type="button"
                              onMouseEnter={(e) => openLeaderPreview(ldr, e)}
                              onMouseLeave={clearPreview}
                              onClick={(e) => openLeaderPreview(ldr, e)}
                              className="text-left text-[#1e1b4b] hover:text-indigo-700 font-extrabold truncate underline decoration-dotted decoration-indigo-600 underline-offset-2 cursor-pointer"
                            >
                              • {ldr?.name ?? lid}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* 6 條出價列（由上而下顯示 5 → 0） */}
                  <div className="flex flex-col gap-1 mt-auto">
                    {[5, 4, 3, 2, 1, 0].map((rowIdx) => {
                      const row = aucTile?.rows[rowIdx];
                      const isOccupiedHere = slot.bidRowIndex === rowIdx;
                      const canBidHere =
                        isMyTurn &&
                        (slot.bidderPlayerId === null ||
                          (slot.bidRowIndex !== null && rowIdx > slot.bidRowIndex));

                      return (
                        <button
                          key={rowIdx}
                          type="button"
                          disabled={!canBidHere}
                          onClick={() => canBidHere && onPlaceBid(slotIdx, rowIdx)}
                          className={`w-full rounded-lg border px-2 py-1.5 flex items-center justify-between gap-1.5 text-left transition ${
                            isOccupiedHere
                              ? 'border-amber-700 bg-amber-200/80 ring-1 ring-amber-600'
                              : canBidHere
                              ? 'border-emerald-600/70 bg-emerald-50/90 hover:bg-emerald-100 hover:border-emerald-700 cursor-pointer'
                              : 'border-[#d6be92] bg-[#f3e5c7]/60 opacity-55 cursor-not-allowed'
                          }`}
                        >
                          <div className="flex items-center gap-1 min-w-0 flex-wrap">
                            <span className="text-[10px] font-black text-[#734f24] w-4 shrink-0">
                              {rowIdx === 5 ? '頂' : `#${rowIdx + 1}`}
                            </span>
                            {row && (
                              <ResourceBundleIcons
                                bundle={row.resources}
                                size={18}
                                compact
                              />
                            )}
                          </div>
                          {isOccupiedHere && currentBidder && (
                            <WoodenTrackDisc
                              player={currentBidder}
                              isMe={currentBidder.id === myPlayerID}
                              size="xs"
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* 斯福爾扎領袖卡詳情浮動預覽（貼近游標，優先顯示於右側，自動左右翻轉與邊界防溢出） */}
        {previewLeader && previewAnchor && (() => {
          const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
          const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
          const previewW = 300;
          const previewH = 220;
          const gap = 20;
          const showOnRight = previewAnchor.x + gap + previewW + 12 <= vw;
          const rawLeft = showOnRight
            ? previewAnchor.x + gap
            : previewAnchor.x - previewW - gap;
          const left = Math.max(12, Math.min(vw - previewW - 12, rawLeft));
          const rawTop = previewAnchor.y - previewH / 2;
          const top = Math.max(52, Math.min(vh - previewH - 16, rawTop));
          return (
          <div
            style={{ left, top }}
            className="fixed z-50 w-[300px] wood-tray rounded-xl p-1.5 shadow-2xl pointer-events-none"
          >
            <div className="parchment-scroll rounded-lg overflow-hidden">
              <div className="bg-gradient-to-r from-[#4a2e19] via-[#6b4122] to-[#4a2e19] text-[#fff6df] px-3 py-2 border-b-2 border-[#2b170a] flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <Crown className="w-4 h-4 text-[#facc15] shrink-0" />
                  <span className="font-black text-sm truncate">{previewLeader.name}</span>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <span className="px-1.5 py-0.5 rounded text-[10px] font-black bg-[#1e6038] text-[#d9f99d]">
                    {previewLeader.timing === 'permanent'
                      ? '永久'
                      : previewLeader.timing === 'action_space'
                      ? '行動格'
                      : '每輪一次'}
                  </span>
                  <button
                    type="button"
                    onClick={clearPreview}
                    className="p-0.5 rounded hover:bg-white/15"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
              <div className="p-2.5 space-y-2">
                <div className="rounded-lg bg-[#efe0bd] border border-[#bfa06e] px-2 py-1.5 flex items-center justify-between gap-2">
                  <span className="text-[11px] font-extrabold text-[#6b451c] shrink-0">
                    打出條件
                  </span>
                  <LeaderRequirementVisual req={previewLeader.requirement} />
                </div>
                <p className="text-xs font-bold text-[#2b170a] leading-relaxed bg-[#f8eed6] border border-[#ccb07e] rounded-lg p-2">
                  <ColoredRuleText
                    text={
                      previewLeader.description.split(/\s*｜\s*/)[1] ??
                      previewLeader.description
                    }
                  />
                </p>
              </div>
            </div>
          </div>
          );
        })()}

        {/* 家族板塊完整詳情浮動預覽（貼近游標，優先顯示於右側，自動左右翻轉與邊界防溢出） */}
        {previewFamily && !previewLeader && previewAnchor && (() => {
          const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
          const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
          const previewW = 310;
          const previewH = 260;
          const gap = 20;
          const showOnRight = previewAnchor.x + gap + previewW + 12 <= vw;
          const rawLeft = showOnRight
            ? previewAnchor.x + gap
            : previewAnchor.x - previewW - gap;
          const left = Math.max(12, Math.min(vw - previewW - 12, rawLeft));
          const rawTop = previewAnchor.y - previewH / 2;
          const top = Math.max(52, Math.min(vh - previewH - 16, rawTop));
          return (
          <div
            style={{ left, top }}
            className="fixed z-50 w-[310px] wood-tray rounded-xl p-1.5 shadow-2xl pointer-events-none"
          >
            <div className="parchment-scroll rounded-lg p-3 space-y-2">
              <div className="flex items-center justify-between gap-2 border-b border-[#c9a86e] pb-1.5">
                <div className="flex items-center gap-2 min-w-0">
                  <FamilyCrestIcon
                    accentColor={previewFamily.accentColor}
                    secondaryColor={previewFamily.secondaryColor}
                    size={24}
                  />
                  <div className="min-w-0">
                    <div className="text-sm font-black text-[#2b170a] truncate">
                      {previewFamily.name}家族
                    </div>
                    <div className="text-[10px] font-bold text-[#78552d]">
                      {previewFamily.originalName}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={clearPreview}
                  className="p-0.5 rounded hover:bg-black/10 text-[#5c3c1b]"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <p className="text-xs font-bold leading-relaxed text-[#3d2511]">
                <ColoredRuleText text={previewFamily.description} />
              </p>
              {previewFamily.id === 'orsini' && (
                <div className="space-y-1 bg-[#f5e7c9] border border-[#c5a162] rounded-lg p-2 text-[11px] font-bold text-[#3d2511]">
                  <div className="font-black text-[#5c3010]">四色成套階段大獎：</div>
                  <div>• 第 1 組：抽 2 張領袖卡</div>
                  <div>• 第 2 組：無視條件打出 1 張領袖卡</div>
                  <div>• 第 3 組：+10 點勝利點數</div>
                  <div>• 第 4 組：+15 點勝利點數</div>
                </div>
              )}
              {previewFamily.id === 'della_rovere' && (
                <div className="space-y-0.5 bg-[#eef2ff] border border-indigo-300 rounded-lg p-2 text-[11px] font-bold text-[#1e1b4b]">
                  <div className="font-black text-indigo-900">信仰軌獎勵板塊：</div>
                  <div>• 第 5 格：1木 1石 1金 1僕 1軍 + 抽 2 張領袖卡</div>
                  <div>• 第 10 格：1木 1石 2金 1僕 1軍 + 免費打 1 領袖</div>
                  <div>• 第 15 格：+10 點勝利點數</div>
                </div>
              )}
            </div>
          </div>
          );
        })()}
      </div>
    </div>
  );
};
