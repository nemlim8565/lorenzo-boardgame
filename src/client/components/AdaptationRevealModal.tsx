import React from 'react';
import { motion } from 'framer-motion';
import { ArrowRight, Sparkles } from 'lucide-react';
import { getCardById } from '../../engine/cards';
import type { AdaptationTileState, CardColor } from '../../engine/types';
import { CardVisual } from './CardVisual';
import { TowerMiniIcon } from './icons/GameIcons';

interface AdaptationRevealModalProps {
  adaptationTile: AdaptationTileState;
  onDismiss: () => void;
}

const TOWER_LABEL: Record<CardColor, { name: string; colorCls: string }> = {
  territory: { name: '領地高塔（綠）', colorCls: 'text-[#166534] bg-[#dcfce7] border-[#16a34a]' },
  character: { name: '角色高塔（藍）', colorCls: 'text-[#1e40af] bg-[#dbeafe] border-[#2563eb]' },
  building: { name: '建築高塔（黃）', colorCls: 'text-[#92400e] bg-[#fef3c7] border-[#d97706]' },
  venture: { name: '投資高塔（紫）', colorCls: 'text-[#6b21a8] bg-[#f3e8ff] border-[#9333ea]' },
};

export const AdaptationRevealModal: React.FC<AdaptationRevealModalProps> = ({
  adaptationTile,
  onDismiss,
}) => {
  const drawnCard = adaptationTile.initialCardId
    ? getCardById(adaptationTile.initialCardId)
    : undefined;
  const towerInfo = TOWER_LABEL[adaptationTile.currentTower];
  const isFive = adaptationTile.mode === '5_players';

  return (
    <div className="fixed inset-0 z-50 bg-[#1a0e06]/82 backdrop-blur-sm flex items-center justify-center p-3 overflow-y-auto">
      <motion.div
        initial={{ opacity: 0, scale: 0.9, y: 14 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 280, damping: 24 }}
        className="wood-tray rounded-2xl p-2 max-w-[660px] w-full shadow-[0_24px_60px_rgba(0,0,0,0.85)] my-auto"
      >
        <div className="parchment-scroll rounded-xl overflow-hidden">
          <div className="bg-gradient-to-r from-[#3a2210] via-[#5c361a] to-[#3a2210] text-[#fff6df] px-4 py-3 border-b-2 border-[#d4a442] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-[#fde047]" />
              <h3 className="text-sm sm:text-base font-black tracking-wide">
                文藝復興家族 · 適應板塊開局揭曉
              </h3>
            </div>
            <span
              className={`px-2 py-0.5 rounded text-[11px] font-black border ${
                isFive
                  ? 'bg-emerald-700 border-emerald-300 text-emerald-50'
                  : 'bg-slate-800 border-amber-300 text-amber-200'
              }`}
            >
              {isFive ? '5 人寬鬆面' : '2–4 人提升面'}
            </span>
          </div>

          <div className="p-4 flex flex-col sm:flex-row items-center gap-4">
            {/* 左：翻牌揭曉抽出的剩餘特殊發展卡 */}
            <motion.div
              initial={{ rotateY: 90, opacity: 0 }}
              animate={{ rotateY: 0, opacity: 1 }}
              transition={{ duration: 0.55, delay: 0.15 }}
              className="shrink-0 flex flex-col items-center gap-1.5"
            >
              <span className="text-[11px] font-black text-[#6b451c]">
                抽出的剩餘特殊發展卡
              </span>
              {drawnCard ? (
                <CardVisual
                  card={drawnCard}
                  variant="inspector"
                  compactInspector
                  constrainHeight={false}
                />
              ) : (
                <div className="w-[180px] h-[120px] rounded-xl border-2 border-[#a67c3d] bg-[#f4e7cb] flex items-center justify-center">
                  <TowerMiniIcon color={adaptationTile.currentTower} size={42} />
                </div>
              )}
              <span className="text-[10.5px] font-bold text-[#991b1b]">
                ※ 此卡本局移出遊戲，不會出現在第 5 特殊高塔
              </span>
            </motion.div>

            {/* 右：適應板塊落點、點數、副作用與輪換說明 */}
            <div className="flex-1 min-w-0 space-y-3">
              <div className="rounded-xl bg-[#f7ebd0] border-2 border-[#b99558] p-3 space-y-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-black text-[#5c3010]">起始覆蓋高塔：</span>
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border-2 text-xs font-black ${towerInfo.colorCls}`}
                  >
                    <TowerMiniIcon color={adaptationTile.currentTower} size={18} />
                    <span>{towerInfo.name}</span>
                  </span>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-black text-[#5c3010]">1F～4F 覆蓋點數：</span>
                  <div className="inline-flex items-center gap-1">
                    {adaptationTile.floorValues.map((val, idx) => (
                      <span
                        key={idx}
                        className={`px-2 py-0.5 rounded font-black text-xs border ${
                          isFive
                            ? 'bg-emerald-100 border-emerald-600 text-emerald-950'
                            : 'bg-slate-800 border-slate-600 text-amber-200'
                        }`}
                      >
                        {idx + 1}F: {val}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              <div className="rounded-xl bg-[#fee2e2]/75 border border-[#dc2626]/60 p-2.5 text-xs text-[#7f1d1d] font-bold leading-relaxed">
                <span className="font-black">副作用：</span>
                適應板塊覆蓋之高塔，本輪 3 樓與 4 樓的圖板立即獎勵將同步遮蔽失效。
              </div>

              <div className="rounded-xl bg-[#f3e5c7] border border-[#bfa06e] p-2.5 text-xs text-[#3a2210] font-bold leading-relaxed space-y-1">
                <div className="font-black text-[#5c3010]">每輪輪換機制：</div>
                <div className="flex items-center gap-1 flex-wrap text-[11px]">
                  <span className="px-1.5 py-0.5 rounded bg-[#dcfce7] text-[#166534] font-black">綠塔</span>
                  <ArrowRight className="w-3 h-3" />
                  <span className="px-1.5 py-0.5 rounded bg-[#dbeafe] text-[#1e40af] font-black">藍塔</span>
                  <ArrowRight className="w-3 h-3" />
                  <span className="px-1.5 py-0.5 rounded bg-[#fef3c7] text-[#92400e] font-black">黃塔</span>
                  <ArrowRight className="w-3 h-3" />
                  <span className="px-1.5 py-0.5 rounded bg-[#f3e8ff] text-[#6b21a8] font-black">紫塔</span>
                  <ArrowRight className="w-3 h-3" />
                  <span className="text-[#6b451c]">循環</span>
                </div>
                <div className="text-[11px] text-[#5c3917]">
                  每輪結束自動向右移動 1 座基礎高塔，永不移至第 5 座特殊高塔。
                </div>
              </div>

              <button
                type="button"
                onClick={onDismiss}
                className="w-full py-2.5 rounded-xl bg-gradient-to-b from-[#16a34a] to-[#15803d] hover:from-[#22c55e] hover:to-[#16a34a] border-2 border-[#14532d] text-white text-sm font-black shadow-md transition"
              >
                確認並開始第 1 輪
              </button>
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
};
