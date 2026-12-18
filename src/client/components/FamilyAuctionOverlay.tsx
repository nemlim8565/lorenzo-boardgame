import React from 'react';
import { getAuctionTileById } from '../../engine/auctionTiles';
import { getFamilyTileById } from '../../engine/familyTiles';
import { getLeaderById } from '../../engine/leaders';
import type { GameState } from '../../engine/types';
import { FamilyCrestIcon, ResourceBundleIcons } from './icons/GameIcons';
import { WoodenTrackDisc } from './ScoreTracks';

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
  const auction = G.setupDraft?.familyAuction;
  if (!auction) return null;

  const isMyTurn = !isSpectator && auction.activeBidderId === myPlayerID;
  const activeBidder = G.players[auction.activeBidderId];

  return (
    <div
      style={{
        top: 'calc(var(--topbar-h, 44px) + 6px)',
        bottom: '10px',
      }}
      className="fixed inset-x-0 z-30 flex flex-col items-center justify-center px-3 pointer-events-none"
    >
      <div className="pointer-events-auto wood-tray rounded-2xl p-2 shadow-[0_24px_60px_rgba(12,6,2,0.85)] w-[min(1180px,96vw)] max-h-full flex flex-col">
        <div className="parchment-scroll rounded-xl p-3 sm:p-4 flex flex-col gap-3 overflow-y-auto max-h-full">
          {/* 標題列 */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#b99558] pb-2">
            <div>
              <h2 className="text-base font-black text-[#2b170a]">
                文藝復興家族 · 開局拍賣
              </h2>
              <p className="text-xs text-[#634121]">
                依順位輪流選擇家族與起始資源列，已被他家佔據之家族必須出更高格，原玩家將立即重新出價，最高格即鎖定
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
                  {/* 家族卡頭 */}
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
                        <span className="text-sm font-black text-[#2b170a] truncate">
                          {family?.name ?? slot.familyTileId}
                        </span>
                        {isLocked && (
                          <span className="text-[10px] font-black px-1.5 py-0.5 rounded bg-amber-600 text-white shrink-0">
                            鎖定
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] leading-snug text-[#5a3b1b] mt-0.5">
                        {family?.summary}
                      </p>
                    </div>
                  </div>

                  {/* 斯福爾扎公開 2 張領袖卡預覽 */}
                  {slot.sforzaPreviewLeaderIds && (
                    <div className="rounded-lg bg-indigo-950/10 border border-indigo-400/50 px-2 py-1 text-[11px]">
                      <div className="font-black text-indigo-950 mb-0.5">
                        附贈領袖（立刻免費打 1）：
                      </div>
                      {slot.sforzaPreviewLeaderIds.map((lid) => (
                        <div key={lid} className="text-[#2b170a] truncate">
                          • {getLeaderById(lid)?.name ?? lid}
                        </div>
                      ))}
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
      </div>
    </div>
  );
};
