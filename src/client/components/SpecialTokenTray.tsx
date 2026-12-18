import React from 'react';
import { X } from 'lucide-react';
import { getSpecialTokenById } from '../../engine/specialTokens';
import {
  BonusTowerActionIcon,
  HarvestIcon,
  PrivilegeIcon,
  ProductionIcon,
  ResourceBundleIcons,
  SpecialTokenIcon,
} from './icons/GameIcons';
import type { SpecialTokenEffect } from '../../engine/types';

export const SpecialTokenEffectVisual: React.FC<{ effect: SpecialTokenEffect }> = ({
  effect,
}) => {
  switch (effect.kind) {
    case 'gain_resources':
      return <ResourceBundleIcons bundle={effect.resources} size={24} compact />;
    case 'choice_resources':
      return (
        <span className="inline-flex items-center gap-1">
          <ResourceBundleIcons bundle={effect.options[0]} size={22} compact />
          <span className="text-xs font-black text-[#7c2d12]">/</span>
          <ResourceBundleIcons bundle={effect.options[1]} size={22} compact />
        </span>
      );
    case 'council_privilege':
      return <PrivilegeIcon size={24} count={effect.count} />;
    case 'bonus_harvest':
      return <HarvestIcon size={26} value={effect.baseValue} />;
    case 'bonus_production':
      return <ProductionIcon size={26} value={effect.baseValue} />;
    case 'bonus_tower_action':
      return (
        <BonusTowerActionIcon
          allowedColors={[effect.color]}
          baseValue={effect.baseValue}
          size={26}
        />
      );
  }
};

interface SpecialTokenTrayProps {
  tokenIds: string[];
  canRedeem: boolean;
  unslottedCards?: { cardId: string; cardName: string }[];
  onSlotToCard?: (cardId: string, tokenIndex: number) => void;
  onRedeem: (tokenIndex: number, choiceIndex?: number) => void;
  onClose: () => void;
}

export const SpecialTokenTray: React.FC<SpecialTokenTrayProps> = ({
  tokenIds,
  canRedeem,
  unslottedCards = [],
  onSlotToCard,
  onRedeem,
  onClose,
}) => {
  return (
    <div
      style={{ bottom: 'calc(var(--tray-h, 74px) + 10px)' }}
      className="fixed inset-x-0 z-40 flex justify-center px-3 pointer-events-none"
    >
      <div className="pointer-events-auto wood-tray rounded-xl p-1.5 shadow-[0_18px_40px_rgba(12,6,2,0.82)] w-[min(560px,95vw)]">
        <div className="parchment-scroll rounded-lg p-3 max-h-[52dvh] overflow-y-auto">
          <div className="flex items-center justify-between border-b border-[#b99558] pb-2 mb-2.5">
            <div className="flex items-center gap-2">
              <SpecialTokenIcon size={22} count={tokenIds.length} />
              <div>
                <h3 className="text-sm font-black text-[#2b170a]">
                  我的特殊代幣（私密）
                </h3>
                <p className="text-[11px] text-[#634121]">
                  輪到自己回合時可隨時棄置兌換獎勵，遊戲結束時標記本身不計分
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-1 rounded-md text-[#5c3c1b] hover:bg-[#e8d5b0]"
              aria-label="關閉特殊代幣面板"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {unslottedCards.length > 0 && tokenIds.length > 0 && (
            <div className="mb-2.5 rounded-lg border border-amber-500/80 bg-amber-100/80 px-2.5 py-1.5 text-[11px] font-bold text-amber-950">
              尚有卡片待置入代幣：
              {unslottedCards.map((c) => `「${c.cardName}」`).join('、')}
              ，可點選下方「鑲嵌」
            </div>
          )}

          {tokenIds.length === 0 ? (
            <div className="text-xs text-center text-[#78552d] py-4">
              目前尚未持有特殊代幣
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {tokenIds.map((tid, idx) => {
                const def = getSpecialTokenById(tid);
                if (!def) return null;
                return (
                  <div
                    key={`${tid}_${idx}`}
                    className="rounded-lg border border-[#c39f63] bg-[#fbf1da] px-2.5 py-2 flex items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <SpecialTokenEffectVisual effect={def.effect} />
                      <span className="text-xs font-bold text-[#2b170a] leading-tight">
                        {def.description}
                      </span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {unslottedCards.length > 0 && onSlotToCard && (
                        <button
                          type="button"
                          disabled={!canRedeem}
                          onClick={() => onSlotToCard(unslottedCards[0].cardId, idx)}
                          title={`將此代幣鑲嵌至「${unslottedCards[0].cardName}」`}
                          className="px-2 py-1 rounded bg-indigo-700 hover:bg-indigo-600 disabled:opacity-40 text-white text-[11px] font-black"
                        >
                          鑲嵌
                        </button>
                      )}
                      {def.effect.kind === 'choice_resources' ? (
                        <>
                          <button
                            type="button"
                            disabled={!canRedeem}
                            onClick={() => onRedeem(idx, 0)}
                            className="px-2 py-1 rounded bg-emerald-700 hover:bg-emerald-600 disabled:opacity-40 text-white text-[11px] font-black"
                          >
                            選左
                          </button>
                          <button
                            type="button"
                            disabled={!canRedeem}
                            onClick={() => onRedeem(idx, 1)}
                            className="px-2 py-1 rounded bg-amber-700 hover:bg-amber-600 disabled:opacity-40 text-white text-[11px] font-black"
                          >
                            選右
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          disabled={!canRedeem}
                          onClick={() => onRedeem(idx, 0)}
                          className="px-2.5 py-1 rounded bg-emerald-700 hover:bg-emerald-600 disabled:opacity-40 text-white text-[11px] font-black"
                        >
                          兌換
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
