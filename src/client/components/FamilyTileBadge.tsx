import React, { useState } from 'react';
import { getFamilyTileById } from '../../engine/familyTiles';
import type { PlayerState } from '../../engine/types';
import type { TrayDensity } from '../hooks/useStageScale';
import { ColoredRuleText } from './ColoredRuleText';
import { FamilyCrestIcon } from './icons/GameIcons';

interface FamilyTileBadgeProps {
  player: PlayerState;
  density: TrayDensity;
  isMyTurn: boolean;
  onUseEsteExchange?: () => void;
}

export const FamilyTileBadge: React.FC<FamilyTileBadgeProps> = ({
  player,
  density,
  isMyTurn,
  onUseEsteExchange,
}) => {
  const [open, setOpen] = useState(false);
  const family = getFamilyTileById(player.familyTileId);
  if (!family) return null;

  const heightCls =
    density === 'ultra'
      ? 'h-[24px] px-2 text-[11px]'
      : density === 'compact'
      ? 'h-[26px] px-2.5 text-[11px]'
      : 'h-[30px] px-3 text-xs';

  const bankTotal =
    (player.montefeltroBank?.wood ?? 0) + (player.montefeltroBank?.stone ?? 0);
  const badgeNote =
    family.id === 'da_montefeltro' && bankTotal > 0
      ? `${player.montefeltroBank?.wood ?? 0}木${player.montefeltroBank?.stone ?? 0}石`
      : family.id === 'orsini'
      ? `${player.orsiniSetsClaimed ?? 0}/4`
      : null;

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={`${heightCls} rounded-t-lg border border-b-0 border-[#b58d52] bg-gradient-to-b from-[#f6e8c8] to-[#e6cfa0] text-[#2b170a] font-black flex items-center gap-1.5 shadow-sm hover:brightness-105 transition`}
        title={`${family.name}：${family.description}`}
      >
        <FamilyCrestIcon
          accentColor={family.accentColor}
          secondaryColor={family.secondaryColor}
          size={density === 'ultra' ? 14 : 16}
        />
        {density !== 'ultra' && <span>{family.name}</span>}
        {badgeNote && (
          <span className="px-1 rounded bg-[#2b170a] text-[#fde68a] text-[10px] leading-tight">
            {badgeNote}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 z-50 w-[270px] wood-tray rounded-xl p-1 shadow-2xl">
          <div className="parchment-scroll rounded-lg p-2.5 text-left space-y-2">
            <div className="flex items-center justify-between gap-2 border-b border-[#c9a86e] pb-1.5">
              <div className="flex items-center gap-1.5">
                <FamilyCrestIcon
                  accentColor={family.accentColor}
                  secondaryColor={family.secondaryColor}
                  size={20}
                />
                <span className="text-sm font-black text-[#2b170a]">
                  {family.name}家族
                </span>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="text-xs font-bold text-[#6e4b22] hover:text-[#2b170a]"
              >
                ✕
              </button>
            </div>
            <p className="text-xs leading-relaxed text-[#3d2511]">
              <ColoredRuleText text={family.description} />
            </p>
            {family.id === 'orsini' && (
              <div className="space-y-1 bg-[#f5e7c9] border border-[#c5a162] rounded-lg p-2 text-[11px]">
                <div className="font-black text-[#5c3010]">四色成套階段大獎：</div>
                {[
                  { tier: 1, label: '第 1 組：抽 2 張領袖卡' },
                  { tier: 2, label: '第 2 組：無視條件打出 1 張領袖卡' },
                  { tier: 3, label: '第 3 組：+10 點勝利點數' },
                  { tier: 4, label: '第 4 組：+15 點勝利點數' },
                ].map((item) => {
                  const done = (player.orsiniSetsClaimed ?? 0) >= item.tier;
                  return (
                    <div
                      key={item.tier}
                      className={`flex items-center justify-between ${
                        done ? 'text-emerald-800 font-black line-through opacity-75' : 'text-[#3d2511] font-bold'
                      }`}
                    >
                      <span>{item.label}</span>
                      {done && <span className="text-[10px] no-underline">✓</span>}
                    </div>
                  );
                })}
              </div>
            )}
            {family.id === 'della_rovere' && (
              <div className="space-y-0.5 bg-[#eef2ff] border border-indigo-300 rounded-lg p-2 text-[11px] text-[#1e1b4b] font-bold">
                <div className="font-black text-indigo-900">信仰軌獎勵板塊：</div>
                <div>• 第 5 格：1木 1石 1金 1僕 1軍 + 抽 2 張領袖卡</div>
                <div>• 第 10 格：1木 1石 2金 1僕 1軍 + 免費打 1 領袖</div>
                <div>• 第 15 格：+10 點勝利點數</div>
              </div>
            )}
            {family.id === 'da_montefeltro' && (
              <div className="text-xs font-bold text-amber-900 bg-amber-100/80 border border-amber-400 rounded px-2 py-1">
                板塊累積：{player.montefeltroBank?.wood ?? 0} 木頭、
                {player.montefeltroBank?.stone ?? 0} 石頭
              </div>
            )}
            {family.id === 'este' && onUseEsteExchange && (
              <button
                type="button"
                disabled={!isMyTurn || player.resources.military < 1}
                onClick={() => onUseEsteExchange()}
                className="w-full py-1.5 rounded-lg bg-blue-700 hover:bg-blue-600 disabled:opacity-40 text-white text-xs font-black transition"
              >
                埃斯特兌換：1 軍事點數 → 2 金錢
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
