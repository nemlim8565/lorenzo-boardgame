import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Bot, ChevronRight, Crown, Users } from 'lucide-react';
import type { GameState, PlayerColor, PlayerState } from '../../engine/types';
import {
  Die3D,
  ResourceIcon,
  SpecialTokenIcon,
  TowerMiniIcon,
} from './icons/GameIcons';

// 3D 木質玩家圓盤配色（純色高對比立體木片，多人堆疊時邊緣清楚可辨）
const DISC_THEME: Record<
  PlayerColor,
  { top: string; rim: string; dot: string }
> = {
  red: {
    top: 'from-[#ef4444] via-[#dc2626] to-[#b91c1c]',
    rim: '#7f1d1d',
    dot: 'bg-[#dc2626] border-[#7f1d1d]',
  },
  blue: {
    top: 'from-[#3b82f6] via-[#2563eb] to-[#1d4ed8]',
    rim: '#1e3a8a',
    dot: 'bg-[#2563eb] border-[#1e3a8a]',
  },
  green: {
    top: 'from-[#22c55e] via-[#16a34a] to-[#15803d]',
    rim: '#14532d',
    dot: 'bg-[#16a34a] border-[#14532d]',
  },
  yellow: {
    top: 'from-[#fde047] via-[#eab308] to-[#ca8a04]',
    rim: '#713f12',
    dot: 'bg-[#eab308] border-[#713f12]',
  },
  pink: {
    top: 'from-[#f472b6] via-[#d9468f] to-[#be185d]',
    rim: '#831843',
    dot: 'bg-[#d9468f] border-[#831843]',
  },
};

export interface TrackTokenItem {
  player: PlayerState;
  value: number;
  lapBadge?: string;
}

/**
 * 單顆立體木質玩家計分圓盤（純色表達，不顯示暱稱首字）
 */
export const WoodenTrackDisc: React.FC<{
  player: PlayerState;
  isMe: boolean;
  size?: 'xs' | 'sm' | 'md';
  lapBadge?: string;
  className?: string;
}> = ({ player, isMe, size = 'sm', lapBadge, className = '' }) => {
  const th = DISC_THEME[player.color];
  const dim =
    size === 'xs'
      ? 'w-[14px] h-[14px]'
      : size === 'md'
      ? 'w-[21px] h-[21px]'
      : 'w-[18px] h-[18px]';

  return (
    <motion.div
      layout
      transition={{ type: 'spring', stiffness: 420, damping: 28 }}
      title={player.name}
      aria-label={player.name}
      style={{
        boxShadow: `inset 0 1px 1px rgba(255,255,255,0.42), 0 1.5px 0 ${th.rim}, 0 2px 3px rgba(20,10,4,0.45)`,
      }}
      className={`relative rounded-full bg-gradient-to-b ${th.top} border border-[#2b170a] select-none shrink-0 ${dim} ${
        isMe ? 'ring-[1.5px] ring-[#fde047]' : ''
      } ${className}`}
    >
      {lapBadge && (
        <span className="absolute -top-2 -right-2 px-1 rounded-full bg-[#143d22] border border-[#facc15] text-[#fde047] text-[7.5px] font-black leading-[11px] shadow">
          {lapBadge}
        </span>
      )}
    </motion.div>
  );
};

/**
 * 多人同格堆疊美術元件：
 * - 1 人：單顆立體大圓盤置中
 * - 2 人：斜角錯位階梯堆疊（偏移露出雙色邊緣）
 * - 3~4 人：微型 2×2 並排群組（零互擋，四色清晰辨識）
 */
export const StackedTrackTokens: React.FC<{
  items: TrackTokenItem[];
  myPlayerID: string;
  compact?: boolean;
}> = ({ items, myPlayerID, compact = false }) => {
  if (items.length === 0) return null;

  if (items.length === 1) {
    const it = items[0];
    return (
      <WoodenTrackDisc
        player={it.player}
        isMe={it.player.id === myPlayerID}
        size={compact ? 'sm' : 'md'}
        lapBadge={it.lapBadge}
      />
    );
  }

  if (items.length === 2) {
    return (
      <div className="relative flex items-center justify-center w-[28px] h-[20px]">
        <div className="absolute left-0 top-0 z-10">
          <WoodenTrackDisc
            player={items[0].player}
            isMe={items[0].player.id === myPlayerID}
            size="sm"
            lapBadge={items[0].lapBadge}
          />
        </div>
        <div className="absolute right-0 bottom-0 z-20">
          <WoodenTrackDisc
            player={items[1].player}
            isMe={items[1].player.id === myPlayerID}
            size="sm"
            lapBadge={items[1].lapBadge}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-2 gap-[1.5px] place-items-center">
      {items.map((it) => (
        <WoodenTrackDisc
          key={it.player.id}
          player={it.player}
          isMe={it.player.id === myPlayerID}
          size="xs"
          lapBadge={it.lapBadge}
        />
      ))}
    </div>
  );
};

/**
 * 懸停同格玩家詳情羊皮紙浮窗
 */
const TrackCellTooltip: React.FC<{
  title: string;
  subtitle?: string;
  items: TrackTokenItem[];
  myPlayerID: string;
  side: 'left' | 'right';
  align?: 'top' | 'middle' | 'bottom';
  unitLabel: string;
}> = ({
  title,
  subtitle,
  items,
  myPlayerID,
  side,
  align = 'middle',
  unitLabel,
}) => {
  const alignCls =
    align === 'top'
      ? 'top-0'
      : align === 'bottom'
      ? 'bottom-0'
      : 'top-1/2 -translate-y-1/2';

  return (
    <div
      className={`absolute ${alignCls} z-50 pointer-events-none w-[190px] parchment-card rounded-lg p-2 shadow-2xl ${
        side === 'right' ? 'left-full ml-2' : 'right-full mr-2'
      }`}
    >
      <div className="flex items-center justify-between border-b border-[#bfa06e] pb-1 mb-1">
        <span className="text-[11px] font-black text-[#2b170a]">{title}</span>
        {subtitle && (
          <span className="text-[9px] font-extrabold text-[#14532d] bg-[#d4ebd7] px-1 rounded">
            {subtitle}
          </span>
        )}
      </div>
      <div className="space-y-1">
        {items.map((it) => {
          const th = DISC_THEME[it.player.color];
          const isMe = it.player.id === myPlayerID;
          return (
            <div
              key={it.player.id}
              className="flex items-center justify-between gap-1.5 text-[11px]"
            >
              <div className="flex items-center gap-1.5 min-w-0">
                <span
                  className={`w-2.5 h-2.5 rounded-full border shrink-0 ${th.dot}`}
                />
                <span
                  className={`truncate ${
                    isMe ? 'font-black text-[#7c2d12]' : 'font-bold text-[#3a2210]'
                  }`}
                >
                  {it.player.name}
                  {isMe ? ' · 你' : ''}
                </span>
              </div>
              <span className="font-black text-[#2b170a] shrink-0">
                {it.value} {unitLabel}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};

// =========================================================================
// 左上角第一塊：醒目玩家行動狀態與順位列表
// =========================================================================
export const TurnOrderPanel: React.FC<{
  G: GameState;
  myPlayerID: string;
  showOpponentPanel?: boolean;
  onToggleOpponentPanel?: () => void;
}> = ({ G, myPlayerID, showOpponentPanel = false, onToggleOpponentPanel }) => {
  const activePlayerId =
    G.phase === 'ACTION'
      ? G.pendingActions.length > 0
        ? G.pendingActions[0].playerId
        : G.turnOrder[G.currentPlayerIndex]
      : G.phase === 'VATICAN_REPORT'
      ? G.turnOrder.find((id) => !G.vaticanResolvedPlayers.includes(id)) ?? null
      : null;

  const isMyActiveTurn = activePlayerId === myPlayerID && G.phase !== 'GAME_OVER';

  return (
    <section
      className={`rounded-xl overflow-hidden shadow-xl border-2 transition-all ${
        isMyActiveTurn
          ? 'border-[#facc15] ring-2 ring-[#fde047]/70'
          : 'border-[#3b2414]'
      }`}
    >
      {/* 醒目標頭：輪到自己時亮起翠綠金光橫幅 */}
      <div
        className={`px-2.5 py-2 border-b-2 border-[#2b170a] flex items-center justify-between gap-1 ${
          isMyActiveTurn
            ? 'bg-gradient-to-r from-[#15803d] via-[#16a34a] to-[#15803d] text-white'
            : 'bg-gradient-to-b from-[#4a2e19] to-[#321e0f] text-[#f7e7bf]'
        }`}
      >
        <div className="flex items-center gap-1.5 min-w-0">
          {isMyActiveTurn && (
            <span className="relative flex h-2.5 w-2.5 shrink-0">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#fde047] opacity-85" />
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-[#facc15]" />
            </span>
          )}
          <span className="text-xs font-black tracking-wide truncate">
            {isMyActiveTurn
              ? G.phase === 'VATICAN_REPORT'
                ? '輪到你表決！'
                : '輪到你行動！'
              : '玩家行動順位'}
          </span>
        </div>
        <span className="text-[10px] font-extrabold opacity-85 shrink-0">
          R{G.round}
        </span>
      </div>

      {/* 玩家列表 */}
      <div className="bg-[#f4e7c8] p-1.5 space-y-1.5">
        {G.turnOrder.map((pid, idx) => {
          const p = G.players[pid];
          const isActive = pid === activePlayerId && G.phase !== 'GAME_OVER';
          const isMe = pid === myPlayerID;
          const remainingPawns = p.availableWorkers.length;

          return (
            <motion.div
              key={pid}
              layout
              className={`rounded-lg px-2 py-1.5 border-2 transition-all ${
                isActive && isMe
                  ? 'bg-gradient-to-r from-[#166534] to-[#15803d] border-[#fde047] text-white shadow-md scale-[1.02]'
                  : isActive
                  ? 'bg-gradient-to-r from-[#fef08a] to-[#fde047] border-[#b45309] text-[#2b170a] shadow-md scale-[1.02]'
                  : 'bg-[#faf2dc] border-[#b89b6a] text-[#3a2210]'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <div className="flex items-center gap-1.5 min-w-0">
                  {isActive ? (
                    <ChevronRight
                      className={`w-4 h-4 shrink-0 animate-pulse ${
                        isMe ? 'text-[#fde047]' : 'text-[#b45309]'
                      }`}
                    />
                  ) : (
                    <span className="text-[10px] font-black opacity-65 w-3.5 text-center shrink-0">
                      {idx + 1}
                    </span>
                  )}
                  <WoodenTrackDisc player={p} isMe={isMe} size="sm" />
                  <span className="text-xs font-black truncate">
                    {p.name}
                  </span>
                </div>

                {p.isBot && (
                  <span
                    className={`inline-flex items-center gap-0.5 text-[9px] font-black px-1 py-0.2 rounded shrink-0 ${
                      p.botTakenOver
                        ? 'bg-amber-800 text-amber-100'
                        : isActive
                        ? 'bg-[#7c2d12] text-[#fde68a]'
                        : 'bg-[#d9c396] text-[#3b2414]'
                    }`}
                    title={p.botTakenOver ? '玩家離線，目前由 AI 代管中' : '電腦玩家'}
                  >
                    <Bot className="w-2.5 h-2.5" />
                    {p.botTakenOver ? '代管' : 'AI'}
                  </span>
                )}

                {isMe && (
                  <span
                    className={`text-[9px] font-black px-1 py-0.2 rounded shrink-0 ${
                      isActive
                        ? 'bg-[#fde047] text-[#14532d]'
                        : 'bg-[#3b2414] text-[#f7e7bf]'
                    }`}
                  >
                    你
                  </span>
                )}
              </div>

              {/* 下排：狀態徽章 ＋ 剩餘 4 枚家族成員圓點 */}
              <div className="mt-1 flex items-center justify-between gap-1 pl-4">
                <span
                  className={`text-[9.5px] font-extrabold ${
                    isActive && isMe
                      ? 'text-[#fef08a]'
                      : isActive
                      ? 'text-[#9a3412]'
                      : 'text-[#6d4c2a]'
                  }`}
                >
                  {isActive
                    ? p.isBot
                      ? '🤖 思考中…'
                      : G.phase === 'VATICAN_REPORT'
                      ? '教廷表決中'
                      : G.pendingActions.length > 0
                      ? '結算獎勵中'
                      : '行動中'
                    : remainingPawns === 0
                    ? '本輪已畢'
                    : '等待中'}
                </span>

                <div
                  className="flex items-center gap-0.5"
                  title={`本輪剩餘 ${remainingPawns}/4 枚家族成員`}
                >
                  {[0, 1, 2, 3].map((dotIdx) => (
                    <span
                      key={dotIdx}
                      className={`w-2 h-2 rounded-full border ${
                        dotIdx < remainingPawns
                          ? isActive && isMe
                            ? 'bg-[#fde047] border-[#14532d]'
                            : 'bg-[#8c5420] border-[#2b170a]'
                          : isActive && isMe
                          ? 'bg-white/20 border-white/40'
                          : 'bg-[#d8c49a] border-[#9e8052]'
                      }`}
                    />
                  ))}
                </div>
              </div>
            </motion.div>
          );
        })}

        {onToggleOpponentPanel && (
          <button
            type="button"
            onClick={onToggleOpponentPanel}
            className={`w-full mt-1 py-1.5 px-2 rounded-lg border text-[11px] font-black inline-flex items-center justify-center gap-1 transition shadow-sm ${
              showOpponentPanel
                ? 'bg-[#3b2414] border-[#241308] text-[#fde68a]'
                : 'bg-[#e8d5ac] hover:bg-[#dfc692] border-[#8f6c3d] text-[#3a2210]'
            }`}
            title="檢視所有對手的資源、已買發展卡與已打出領袖"
          >
            <Users className="w-3.5 h-3.5 shrink-0" />
            <span>{showOpponentPanel ? '收合對手詳情' : '對手卡片詳情'}</span>
          </button>
        )}
      </div>
    </section>
  );
};

// =========================================================================
// 左上角第二塊：勝利點數統計面板（無格子，紅金紋章風格）
// =========================================================================
export const VictoryScorePanel: React.FC<{
  G: GameState;
  myPlayerID: string;
}> = ({ G, myPlayerID }) => {
  const players = G.turnOrder.map((pid) => G.players[pid]);
  const sorted = [...players].sort((a, b) => b.resources.vp - a.resources.vp);
  const topVp = sorted[0]?.resources.vp ?? 0;

  return (
    <section className="rounded-xl overflow-hidden shadow-xl border-2 border-[#7f1d1d]">
      {/* 紅金勝利盾標頭 */}
      <div className="bg-gradient-to-b from-[#991b1b] to-[#741414] text-[#fff6df] px-2.5 py-1 border-b-2 border-[#2b170a] flex items-center gap-1.5">
        <ResourceIcon type="vp" size={20} />
        <span className="text-xs font-black tracking-wide">勝利點數</span>
      </div>

      {/* 統計列表 */}
      <div className="bg-[#f6ead0] p-1.5 space-y-1">
        {sorted.map((p, rankIdx) => {
          const isMe = p.id === myPlayerID;
          const isLeader = topVp > 0 && p.resources.vp === topVp;
          return (
            <div
              key={p.id}
              className={`flex items-center justify-between gap-1.5 px-2 py-1 rounded-lg border ${
                isMe
                  ? 'bg-[#f4d8c4] border-[#b9583c] shadow-sm'
                  : 'bg-[#fbf4e3] border-[#cfb486]'
              }`}
            >
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="w-3.5 flex items-center justify-center shrink-0">
                  {isLeader ? (
                    <Crown className="w-3.5 h-3.5 text-[#ca8a04]" />
                  ) : (
                    <span className="text-[10px] font-black text-[#7c5c39]">
                      {rankIdx + 1}
                    </span>
                  )}
                </span>
                <WoodenTrackDisc player={p} isMe={isMe} size="sm" />
                <span
                  className={`text-xs truncate ${
                    isMe ? 'font-black text-[#6b1a12]' : 'font-bold text-[#3a2210]'
                  }`}
                >
                  {p.name}
                </span>
                {p.isBot && (
                  <Bot className="w-3 h-3 text-[#7c2d12] shrink-0" />
                )}
              </div>

              <span className="text-sm font-black text-[#991b1b] tabular-nums shrink-0">
                {p.resources.vp}
              </span>
            </div>
          );
        })}
      </div>
    </section>
  );
};

// =========================================================================
// 左上角第三塊：本輪三顆立體骰子盒（黑／白／橘）
// =========================================================================
export const DicePanel: React.FC<{ G: GameState }> = ({ G }) => (
  <section className="rounded-xl overflow-hidden shadow-xl border-2 border-[#3b2414]">
    <div className="bg-gradient-to-b from-[#4a2e19] to-[#321e0f] text-[#f7e7bf] px-2.5 py-1 border-b border-[#241308] text-center">
      <span className="text-[11px] font-black tracking-wide">本輪骰數</span>
    </div>
    <motion.div
      key={`dice-r${G.round}-${G.dice.black}-${G.dice.white}-${G.dice.orange}`}
      initial={{ rotate: -6, scale: 0.92 }}
      animate={{ rotate: 0, scale: 1 }}
      transition={{ type: 'spring', stiffness: 320, damping: 20 }}
      className="bg-[#ebd9b3] p-2 flex items-center justify-around gap-1"
    >
      <Die3D color="black" value={G.dice.black} size={34} />
      <Die3D color="white" value={G.dice.white} size={34} />
      <Die3D color="orange" value={G.dice.orange} size={34} />
    </motion.div>
  </section>
);

/**
 * 《文藝復興家族》左側特殊代幣供應池面板（顯示剩餘可抽取數量與棄置數）
 */
export const SpecialTokenPoolPanel: React.FC<{ G: GameState }> = ({ G }) => {
  if (!G.settings.useHousesOfRenaissance) return null;
  const remaining = G.specialTokenDeck?.length ?? 0;
  const discarded = G.specialTokenDiscard?.length ?? 0;
  return (
    <section
      className="rounded-xl overflow-hidden shadow-xl border-2 border-[#3b2414]"
      title="特殊代幣公共供應池：牌庫抽空時會自動將棄置代幣重洗補回"
    >
      <div className="bg-gradient-to-b from-[#3d3935] to-[#262320] text-[#fde68a] px-2.5 py-0.5 border-b border-[#1c1917] flex items-center justify-between">
        <span className="text-[11px] font-black tracking-wide">特殊代幣池</span>
        {discarded > 0 && (
          <span className="text-[10px] font-bold text-[#d6d3d1]">
            棄 {discarded}
          </span>
        )}
      </div>
      <div className="bg-[#ebd9b3] px-3 py-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <SpecialTokenIcon size={28} />
          <span className="text-xs font-extrabold text-[#4a2e14]">剩餘可拿</span>
        </div>
        <span className="text-lg font-black text-[#2b170a] tabular-nums">
          {remaining}
        </span>
      </div>
    </section>
  );
};

import { getFamilyTileById } from '../../engine/familyTiles';
import { ColoredRuleText } from './ColoredRuleText';
import { FamilyCrestIcon, LeaderCardMiniIcon } from './icons/GameIcons';

const FamilyTileSidebarPanel: React.FC<{
  G: GameState;
  myPlayerID: string;
  isMyTurn?: boolean;
  onUseEsteExchange?: () => void;
}> = ({ G, myPlayerID, isMyTurn = false, onUseEsteExchange }) => {
  const player = G.players[myPlayerID];
  const family = player ? getFamilyTileById(player.familyTileId) : undefined;
  if (!player || !family) return null;

  return (
    <section className="flex-1 flex flex-col rounded-xl overflow-visible shadow-xl border-2 border-[#3b2414] bg-[#f6e8c8]">
      <div className="rounded-t-[10px] bg-gradient-to-b from-[#4a2e19] to-[#321e0f] text-[#fde68a] px-2.5 py-1.5 border-b border-[#241308] flex items-center justify-between gap-1.5 shrink-0">
        <div className="flex items-center gap-1.5 min-w-0">
          <FamilyCrestIcon
            accentColor={family.accentColor}
            secondaryColor={family.secondaryColor}
            size={18}
          />
          <span className="text-xs font-black tracking-wide truncate">
            {family.name}家族
          </span>
        </div>
        {family.id === 'orsini' && (
          <span className="text-[11px] font-black text-[#fef08a] shrink-0">
            {player.orsiniSetsClaimed ?? 0}/4
          </span>
        )}
      </div>
      <div className="p-2.5 flex-1 min-h-0 flex flex-col justify-between gap-2 text-left">
        <p
          className={`text-[#3d2511] font-bold ${
            family.id === 'orsini' || family.description.length <= 52
              ? 'text-[14px] leading-relaxed'
              : 'text-[13px] leading-snug'
          }`}
        >
          <ColoredRuleText
            text={
              family.id === 'orsini'
                ? '每當你湊齊一組 4 種不同類型發展卡各 1 張時依組數領取獎勵：'
                : family.description
            }
          />
        </p>
        <div className="space-y-1.5">
          {family.id === 'orsini' && (
            <div className="space-y-0.5 bg-[#f5e7c9] border border-[#c5a162] rounded-lg p-1.5 text-[11px]">
              {[
                { stage: 1, label: '第 1 組：抽 2 張領袖卡' },
                { stage: 2, label: '第 2 組：無視條件打 1 領袖' },
                { stage: 3, label: '第 3 組：+10 勝利點數' },
                { stage: 4, label: '第 4 組：+15 勝利點數' },
              ].map((item) => {
                const done = (player.orsiniSetsClaimed ?? 0) >= item.stage;
                return (
                  <div
                    key={item.stage}
                    className={`flex items-center justify-between ${
                      done
                        ? 'text-emerald-800 font-black line-through opacity-70'
                        : 'text-[#3d2511] font-bold'
                    }`}
                  >
                    <span>{item.label}</span>
                    {done && <span className="no-underline">✓</span>}
                  </div>
                );
              })}
            </div>
          )}
          {family.id === 'della_rovere' && (
            <div className="space-y-1 bg-[#eef2ff] border border-indigo-300 rounded-lg p-1.5 text-[11px] text-[#1e1b4b]">
              {[5, 10, 15].map((step) => {
                const tile = G.specialFaithTiles?.find((t) => t.step === step);
                const done = Boolean(tile?.claimedByPlayerId);
                return (
                  <div
                    key={step}
                    className={`group relative flex items-center justify-between gap-1 rounded px-0.5 hover:bg-indigo-100/80 ${
                      done ? 'opacity-45 line-through' : ''
                    }`}
                  >
                    <span className="font-black text-[#312e81] w-7 shrink-0">
                      {step}格
                    </span>
                    <div className="flex items-center gap-0.5 flex-1">
                      {step === 15 ? (
                        <ResourceIcon type="vp" value={10} size={18} />
                      ) : (
                        <>
                          <ResourceIcon type="wood" value={1} size={16} />
                          <ResourceIcon type="stone" value={1} size={16} />
                          <ResourceIcon
                            type="coin"
                            value={step === 10 ? 2 : 1}
                            size={16}
                          />
                          <ResourceIcon type="servant" value={1} size={16} />
                          <ResourceIcon type="military" value={1} size={16} />
                          <LeaderCardMiniIcon
                            size={18}
                            mode={step === 5 ? 'draw' : 'free'}
                            badge={step === 5 ? '2' : undefined}
                          />
                        </>
                      )}
                    </div>
                    {done && <span className="text-emerald-700 font-black no-underline">✓</span>}
                    {/* Hover 往右側浮出放大獎勵預覽卡 */}
                    <div className="hidden group-hover:flex flex-col gap-1 absolute left-full top-1/2 -translate-y-1/2 ml-2 z-50 pointer-events-none w-max max-w-[240px] rounded-xl border-2 border-[#4338ca] bg-[#eef2ff] px-2.5 py-2 shadow-xl text-[#1e1b4b] no-underline">
                      <div className="text-[11px] font-black text-[#312e81]">
                        德拉羅維雷 · 第 {step} 格獎勵
                      </div>
                      {step === 15 ? (
                        <div className="flex items-center gap-1.5 text-xs font-bold">
                          <ResourceIcon type="vp" value={10} size={24} />
                          <span>+10 點勝利點數</span>
                        </div>
                      ) : (
                        <>
                          <div className="flex items-center gap-1">
                            <ResourceIcon type="wood" value={1} size={22} />
                            <ResourceIcon type="stone" value={1} size={22} />
                            <ResourceIcon
                              type="coin"
                              value={step === 10 ? 2 : 1}
                              size={22}
                            />
                            <ResourceIcon type="servant" value={1} size={22} />
                            <ResourceIcon type="military" value={1} size={22} />
                            <LeaderCardMiniIcon
                              size={24}
                              mode={step === 5 ? 'draw' : 'free'}
                              badge={step === 5 ? '2' : undefined}
                            />
                          </div>
                          <div className="text-[11px] font-black text-[#78350f]">
                            {step === 5
                              ? '（抽 2 張領袖卡）'
                              : '（免費打出 1 張領袖卡）'}
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
          {family.id === 'da_montefeltro' && (
            <div className="text-xs font-bold text-amber-900 bg-amber-100/90 border border-amber-400 rounded px-2 py-1">
              累積：{player.montefeltroBank?.wood ?? 0} 木、{player.montefeltroBank?.stone ?? 0} 石
            </div>
          )}
          {family.id === 'este' && onUseEsteExchange && (
            <button
              type="button"
              disabled={!isMyTurn || player.resources.military < 1}
              onClick={() => onUseEsteExchange()}
              className="w-full py-1.5 rounded-lg bg-blue-700 hover:bg-blue-600 disabled:opacity-40 text-white text-xs font-black transition"
            >
              兌換：1 軍事 → 2 金錢
            </button>
          )}
        </div>
      </div>
    </section>
  );
};

/**
 * 左側整合欄：玩家狀態列表 ＋ 勝利點數統計面板 ＋（擴充）特殊代幣供應池 ＋ 家族板塊面板
 */
export const LeftHudColumn: React.FC<{
  G: GameState;
  myPlayerID: string;
  showOpponentPanel?: boolean;
  onToggleOpponentPanel?: () => void;
  isMyTurn?: boolean;
  onUseEsteExchange?: () => void;
}> = ({
  G,
  myPlayerID,
  showOpponentPanel,
  onToggleOpponentPanel,
  isMyTurn,
  onUseEsteExchange,
}) => (
  <aside className="flex flex-col gap-1.5 w-[216px] shrink-0">
    <TurnOrderPanel
      G={G}
      myPlayerID={myPlayerID}
      showOpponentPanel={showOpponentPanel}
      onToggleOpponentPanel={onToggleOpponentPanel}
    />
    <VictoryScorePanel G={G} myPlayerID={myPlayerID} />
    <SpecialTokenPoolPanel G={G} />
    <FamilyTileSidebarPanel
      G={G}
      myPlayerID={myPlayerID}
      isMyTurn={isMyTurn}
      onUseEsteExchange={onUseEsteExchange}
    />
  </aside>
);

// =========================================================================
// 右側內嵌：軍事點數軌（比照軍事盾深綠＋銀灰配色、無統計面板、無 5 倍數底色）
// =========================================================================
const MILITARY_TERRITORY_MILESTONES: Record<number, number> = {
  3: 3,
  7: 4,
  12: 5,
  18: 6,
};

export const MilitaryTrack: React.FC<{
  G: GameState;
  myPlayerID: string;
}> = ({ G, myPlayerID }) => {
  const [hoveredCell, setHoveredCell] = useState<number | null>(null);
  const players = G.turnOrder.map((pid) => G.players[pid]);

  // 25+ 在頂端，0 在底端（往上爬升）
  const cells = Array.from({ length: 26 }, (_, i) => 25 - i);

  return (
    <aside className="flex flex-col self-stretch w-[96px] shrink-0 rounded-xl overflow-visible shadow-xl border-2 border-[#183823] bg-[#1e5c35]">
      {/* 軌頂：深綠銀框軍事徽章 ＋ 放大版 #1 / #2 勝利點數盾獎勵 Icon */}
      <div className="bg-gradient-to-b from-[#237a45] via-[#1c6237] to-[#154a29] text-[#f4f7f5] px-1.5 py-2 rounded-t-[10px] border-b-2 border-[#cbd5e1]/80 flex flex-col items-center gap-1.5">
        <div className="flex items-center gap-1">
          <ResourceIcon type="military" size={26} />
          <span className="text-xs font-black tracking-wide text-[#eef6f0]">
            軍事
          </span>
        </div>

        {/* #1 與 #2 終局得分獎勵（使用放大版勝利點數盾 Icon） */}
        <div className="w-full flex items-center justify-around bg-[#123d22]/85 rounded-lg border border-[#cbd5e1]/50 py-1 px-1">
          <div
            className="flex flex-col items-center gap-0.5"
            title="遊戲結束時軍事點數第 1 名獲得 5 點勝利點數"
          >
            <span className="text-[10px] font-black text-[#fde047] leading-none">
              #1
            </span>
            <ResourceIcon type="vp" value={5} size={30} />
          </div>
          <div className="w-[1px] h-8 bg-[#cbd5e1]/35" />
          <div
            className="flex flex-col items-center gap-0.5"
            title="遊戲結束時軍事點數第 2 名獲得 2 點勝利點數"
          >
            <span className="text-[10px] font-black text-[#e2e8f0] leading-none">
              #2
            </span>
            <ResourceIcon type="vp" value={2} size={28} />
          </div>
        </div>
      </div>

      {/* 0 ~ 25+ 垂直軌道本體（統一深綠銀灰軍事配色，只凸顯 3/7/12/18 領地門檻） */}
      <div className="flex-1 flex flex-col bg-[#e8f0ea] rounded-b-[10px] border-t border-[#143d22]">
        {cells.map((step) => {
          const milestone = MILITARY_TERRITORY_MILESTONES[step];
          const occupants: TrackTokenItem[] = players
            .filter((p) =>
              step === 25
                ? p.resources.military >= 25
                : p.resources.military === step
            )
            .map((p) => ({
              player: p,
              value: p.resources.military,
              lapBadge:
                p.resources.military > 25 ? `${p.resources.military}` : undefined,
            }));

          return (
            <div
              key={step}
              onMouseEnter={() => occupants.length > 0 && setHoveredCell(step)}
              onMouseLeave={() => setHoveredCell(null)}
              className={`relative flex-1 min-h-0 px-1.5 border-b last:border-b-0 last:rounded-b-[10px] border-[#b2c7b8] flex items-center justify-between transition-colors ${
                milestone
                  ? 'bg-[#c4e0cb] border-l-[3px] border-l-[#1e6f3d]'
                  : 'bg-[#ebf2ec]'
              } ${occupants.length > 0 ? 'cursor-pointer hover:bg-[#d8ecd9]' : ''}`}
            >
              {/* 左：格號 ＋ 領地卡門檻提示 */}
              <div className="flex items-center gap-1 shrink-0">
                <span
                  className={`text-[10.5px] leading-none tabular-nums ${
                    milestone
                      ? 'font-black text-[#124524]'
                      : 'font-bold text-[#3a5c45]'
                  }`}
                >
                  {step}
                  {step === 25 ? '+' : ''}
                </span>
                {milestone && (
                  <span title={`達 ${step} 點軍事點數可持有第 ${milestone} 張領地卡`}>
                    <TowerMiniIcon
                      color="territory"
                      size={18}
                      label={`${milestone}`}
                    />
                  </span>
                )}
              </div>

              {/* 右：玩家木質圓盤（自動處理 1 人 / 2 人錯位 / 3-4 人 2×2 堆疊） */}
              <div className="flex items-center justify-end">
                <StackedTrackTokens
                  items={occupants}
                  myPlayerID={myPlayerID}
                  compact
                />
              </div>

              {/* Hover 浮出該格玩家詳細清單（往主圖板左內側展開） */}
              {hoveredCell === step && occupants.length > 0 && (
                <TrackCellTooltip
                  title={`軍事點數 ${step === 25 ? '25+' : step}`}
                  subtitle={milestone ? `第 ${milestone} 張領地` : undefined}
                  items={occupants}
                  myPlayerID={myPlayerID}
                  side="left"
                  align={step >= 22 ? 'top' : step <= 3 ? 'bottom' : 'middle'}
                  unitLabel="軍事"
                />
              )}
            </div>
          );
        })}
      </div>
    </aside>
  );
};

/**
 * 窄螢幕（< xl）精簡橫向 HUD：玩家行動狀態 ＋ 勝利點數統計 ＋ 軍事點數
 */
export const CompactScoreBar: React.FC<{
  G: GameState;
  myPlayerID: string;
}> = ({ G, myPlayerID }) => {
  const players = G.turnOrder.map((pid) => G.players[pid]);
  const byVp = [...players].sort((a, b) => b.resources.vp - a.resources.vp);
  const activePlayerId =
    G.phase === 'ACTION'
      ? G.pendingActions.length > 0
        ? G.pendingActions[0].playerId
        : G.turnOrder[G.currentPlayerIndex]
      : null;

  return (
    <div className="xl:hidden parchment-scroll rounded-xl px-3 py-2 mb-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
      {/* 玩家行動狀態 ＋ 本輪骰子 */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1 px-1.5 py-0.5 rounded-lg bg-[#d9c192] border border-[#7c5a34]">
          <Die3D color="black" value={G.dice.black} size={24} />
          <Die3D color="white" value={G.dice.white} size={24} />
          <Die3D color="orange" value={G.dice.orange} size={24} />
        </div>
        {G.turnOrder.map((pid, idx) => {
          const p = G.players[pid];
          const isActive = pid === activePlayerId;
          const isMe = pid === myPlayerID;
          return (
            <span
              key={pid}
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border-2 text-[11px] ${
                isActive && isMe
                  ? 'bg-[#15803d] border-[#fde047] text-white font-black shadow'
                  : isActive
                  ? 'bg-[#fde047] border-[#b45309] text-[#2b170a] font-black shadow'
                  : 'bg-[#f8eed6] border-[#bfa06e] text-[#3a2210] font-bold'
              }`}
            >
              <span>{idx + 1}.</span>
              <WoodenTrackDisc player={p} isMe={isMe} size="xs" />
              {p.isBot && <Bot className="w-3 h-3 shrink-0" />}
              <span>{p.name}</span>
              {isActive && (
                <span className="text-[10px]">
                  {p.isBot ? '思考中…' : '◀'}
                </span>
              )}
            </span>
          );
        })}
      </div>

      {/* 勝利點數與軍事點數速覽 */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="inline-flex items-center gap-1 font-black text-[#991b1b]">
          <ResourceIcon type="vp" size={18} />
        </div>
        {byVp.map((p) => (
          <span
            key={p.id}
            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#f5e3d6] border border-[#b98a73] text-[11px] font-bold"
          >
            <WoodenTrackDisc player={p} isMe={p.id === myPlayerID} size="xs" />
            <span className="text-[#991b1b] font-black">{p.resources.vp}分</span>
            <span className="text-[#14532d] font-black">/ {p.resources.military}軍</span>
          </span>
        ))}
      </div>
    </div>
  );
};
