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
  onUseDellaScalaExchange?: () => void;
}

export const FamilyTileBadge: React.FC<FamilyTileBadgeProps> = ({
  player,
  density,
  isMyTurn,
  onUseEsteExchange,
  onUseDellaScalaExchange,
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
  const viscontiActivated =
    player.viscontiTokens?.filter((t) => t.activated).length ?? 0;
  const badgeNote =
    family.id === 'da_montefeltro' && bankTotal > 0
      ? `${player.montefeltroBank?.wood ?? 0}木${player.montefeltroBank?.stone ?? 0}石`
      : family.id === 'orsini'
      ? `${player.orsiniSetsClaimed ?? 0}/4`
      : family.id === 'visconti'
      ? `${viscontiActivated}/5`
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
            {family.id === 'della_scala' && onUseDellaScalaExchange && (
              <button
                type="button"
                disabled={!isMyTurn || player.resources.faith < 1}
                onClick={() => onUseDellaScalaExchange()}
                className="w-full py-1.5 rounded-lg bg-red-800 hover:bg-red-700 disabled:opacity-40 text-amber-100 text-xs font-black transition"
              >
                德拉·斯卡拉兌換：1 信仰 → 1 金 1 僕 1 軍
              </button>
            )}
            {family.id === 'visconti' && player.viscontiTokens && (
              <div className="space-y-1 bg-sky-50 border border-sky-300 rounded-lg p-2 text-[11px]">
                <div className="font-black text-sky-900">
                  維斯孔蒂代幣（已啟動 {viscontiActivated}/5）：
                </div>
                <div className="grid grid-cols-1 gap-1">
                  {player.viscontiTokens.map((tok) => {
                    const labelMap: Record<string, string> = {
                      visconti_coins: '2 金錢',
                      visconti_wood_vp: '1 木頭 ＋ 1 勝利點數',
                      visconti_stone_vp: '1 石頭 ＋ 1 勝利點數',
                      visconti_faith: '1 信仰點數',
                      visconti_mil_serv: '1 軍事點數 ＋ 1 僕人',
                    };
                    return (
                      <div
                        key={tok.id}
                        className={`flex items-center justify-between px-1.5 py-0.5 rounded font-bold ${
                          tok.activated
                            ? 'bg-sky-600 text-white'
                            : 'bg-white/80 text-sky-900 border border-sky-200'
                        }`}
                      >
                        <span>{labelMap[tok.id] ?? tok.id}</span>
                        <span>{tok.activated ? '✓ 已啟動' : '未啟動'}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
