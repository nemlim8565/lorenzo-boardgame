import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Bot,
  ChevronDown,
  ChevronUp,
  Crown,
  ScrollText,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { getCardById } from '../../engine/cards';
import { getFamilyTileById } from '../../engine/familyTiles';
import {
  getEffectiveLeaderDefinition,
  getLeaderById,
} from '../../engine/leaders';
import { getEffectivePersonalBonusTile } from '../../engine/personalBonusTiles';
import type {
  CardColor,
  CardDefinition,
  GameState,
  ResourceType,
} from '../../engine/types';
import { CardVisual } from './CardVisual';
import {
  FamilyCrestIcon,
  HarvestIcon,
  ProductionIcon,
  ResourceBundleIcons,
  ResourceIcon,
  SpecialTokenIcon,
  TowerMiniIcon,
} from './icons/GameIcons';
import { WoodenTrackDisc } from './ScoreTracks';

interface OpponentPanelProps {
  G: GameState;
  myPlayerID: string;
  isSpectator?: boolean;
  matchData?: { id: number; name?: string; isConnected?: boolean }[];
  open: boolean;
  onClose: () => void;
  onHoverCard: (card: CardDefinition | null) => void;
}

const ALL_RESOURCES: ResourceType[] = [
  'wood',
  'stone',
  'servant',
  'coin',
  'vp',
  'military',
  'faith',
];

const CARD_COLOR_META: {
  color: CardColor;
  label: string;
  sectionBg: string;
  sectionBorder: string;
  titleColor: string;
}[] = [
  {
    color: 'territory',
    label: '領地',
    sectionBg: 'bg-[#e5efe0]',
    sectionBorder: 'border-[#23633a]/70',
    titleColor: 'text-[#174a29]',
  },
  {
    color: 'building',
    label: '建築',
    sectionBg: 'bg-[#f4e5c8]',
    sectionBorder: 'border-[#945e14]/70',
    titleColor: 'text-[#6b3f08]',
  },
  {
    color: 'character',
    label: '角色',
    sectionBg: 'bg-[#e3ecf7]',
    sectionBorder: 'border-[#1f508a]/70',
    titleColor: 'text-[#173c69]',
  },
  {
    color: 'venture',
    label: '投資',
    sectionBg: 'bg-[#efe6f7]',
    sectionBorder: 'border-[#5a2b82]/70',
    titleColor: 'text-[#431c63]',
  },
];

export const OpponentPanel: React.FC<OpponentPanelProps> = ({
  G,
  myPlayerID,
  isSpectator = false,
  matchData,
  open,
  onClose,
  onHoverCard,
}) => {
  const targetPlayerIds = useMemo(
    () =>
      isSpectator
        ? G.turnOrder
        : G.turnOrder.filter((pid) => pid !== myPlayerID),
    [G.turnOrder, isSpectator, myPlayerID]
  );

  // 個別對手的收合狀態（預設全部展開）
  const [collapsedMap, setCollapsedMap] = useState<Record<string, boolean>>({});

  const togglePlayer = (pid: string) => {
    setCollapsedMap((prev) => ({ ...prev, [pid]: !prev[pid] }));
  };

  const allCollapsed =
    targetPlayerIds.length > 0 &&
    targetPlayerIds.every((pid) => Boolean(collapsedMap[pid]));

  const toggleAll = () => {
    const nextVal = !allCollapsed;
    const next: Record<string, boolean> = {};
    for (const pid of targetPlayerIds) {
      next[pid] = nextVal;
    }
    setCollapsedMap(next);
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.aside
          initial={{ x: -580, opacity: 0 }}
          animate={{ x: 0, opacity: 1 }}
          exit={{ x: -580, opacity: 0 }}
          transition={{ type: 'spring', stiffness: 320, damping: 28 }}
          style={{
            top: 'calc(var(--topbar-h, 44px) + 8px)',
            bottom: 'calc(var(--tray-h, 96px) + 8px)',
          }}
          className="wood-tray fixed left-3 z-40 w-[560px] max-w-[94vw] rounded-2xl p-1.5 shadow-2xl flex flex-col overflow-hidden"
        >
          <div className="parchment-scroll rounded-xl overflow-hidden flex-1 flex flex-col min-h-0">
            {/* 深胡桃木捲軸標頭 */}
            <div className="bg-gradient-to-b from-[#4a2e19] to-[#321e0f] text-[#f7e7bf] px-3.5 py-2 border-b-2 border-[#241308] flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-1.5 font-black text-xs tracking-wide">
                <Users className="w-4 h-4 text-[#fde68a]" />
                <span>
                  {isSpectator
                    ? `全場家族資訊（${targetPlayerIds.length}）`
                    : `對手資訊面板（${targetPlayerIds.length}）`}
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                {targetPlayerIds.length > 1 && (
                  <button
                    type="button"
                    onClick={toggleAll}
                    className="px-2 py-0.5 rounded bg-[#241308] hover:bg-[#613c21] border border-[#8f6738] text-[10px] font-black text-[#fde68a] transition"
                  >
                    {allCollapsed ? '全部展開' : '全部收合'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  className="p-1 rounded hover:bg-[#613c21] text-[#f7e7bf]"
                  title="收合對手資訊面板"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* 對手手風琴列表 */}
            <div className="p-2.5 flex-1 overflow-y-auto space-y-3 min-h-0">
              {targetPlayerIds.map((pid) => {
                const p = G.players[pid];
                if (!p) return null;
                const orderIdx = G.turnOrder.indexOf(pid);
                const isCollapsed = Boolean(collapsedMap[pid]);
                const remainingPawns = p.availableWorkers.length;

                const playedLeaders = p.leaders.filter(
                  (l) => l.status === 'played'
                );
                const inHandLeaderCount = p.leaders.filter(
                  (l) => l.status === 'in_hand'
                ).length;

                const seatConn = matchData?.find((m) => String(m.id) === pid);
                const isOfflineHuman =
                  !p.isBot &&
                  seatConn !== undefined &&
                  seatConn.isConnected === false;

                const bonusTile = getEffectivePersonalBonusTile(p);
                const family = getFamilyTileById(p.familyTileId);

                return (
                  <div
                    key={pid}
                    className="rounded-xl border-2 border-[#9e7c4c] bg-[#f8eed6] shadow-sm overflow-hidden"
                  >
                    {/* 對手標頭（點擊展開／收合） */}
                    <button
                      type="button"
                      onClick={() => togglePlayer(pid)}
                      className="w-full px-3 py-2 bg-[#efe0bd] hover:bg-[#e7d3a7] border-b border-[#cfb383] flex items-center justify-between gap-2 text-left transition"
                    >
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="text-[10px] font-black text-[#7c5c39] shrink-0">
                          #{orderIdx + 1}
                        </span>
                        <WoodenTrackDisc player={p} isMe={false} size="sm" />
                        <span className="text-sm font-black text-[#2b170a] truncate">
                          {p.name}
                        </span>
                        {family && (
                          <span
                            title={`${family.name}家族：${family.description}`}
                            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-[#f8eed6] border border-[#b58d52] text-[10px] font-black text-[#3a2210] shrink-0"
                          >
                            <FamilyCrestIcon
                              accentColor={family.accentColor}
                              secondaryColor={family.secondaryColor}
                              size={12}
                            />
                            <span>{family.name}</span>
                          </span>
                        )}
                        {p.isBot && (
                          <span
                            className={`inline-flex items-center gap-0.5 text-[9.5px] font-black px-1.5 py-0.5 rounded shrink-0 ${
                              p.botTakenOver
                                ? 'bg-amber-800 text-amber-100'
                                : 'bg-[#4a2e19] text-[#fde68a]'
                            }`}
                          >
                            <Bot className="w-2.5 h-2.5" />
                            {p.botTakenOver ? '代管' : 'AI'}
                          </span>
                        )}
                        {isOfflineHuman && (
                          <span className="text-[9.5px] font-black px-1.5 py-0.5 rounded bg-amber-700 text-amber-100 shrink-0">
                            離線
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2.5 shrink-0">
                        <span className="text-xs font-black text-[#991b1b] tabular-nums">
                          {p.resources.vp} 分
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
                                  ? 'bg-[#8c5420] border-[#2b170a]'
                                  : 'bg-[#dfd0b0] border-[#a88d62]'
                              }`}
                            />
                          ))}
                        </div>
                        {isCollapsed ? (
                          <ChevronDown className="w-4 h-4 text-[#5c3917]" />
                        ) : (
                          <ChevronUp className="w-4 h-4 text-[#5c3917]" />
                        )}
                      </div>
                    </button>

                    {/* 1. 當前 7 項基礎資源 ＋ 4 色卡片張數（收合後仍常駐可見） */}
                    <div className="px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2 bg-[#f8eed6]">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {ALL_RESOURCES.map((res) => (
                          <ResourceIcon
                            key={res}
                            type={res}
                            value={p.resources[res]}
                            size={res === 'vp' || res === 'military' ? 28 : 25}
                          />
                        ))}
                        {G.settings.useHousesOfRenaissance && (
                          <span
                            title={`特殊代幣：${p.specialTokens?.length ?? 0} 個`}
                            className="inline-flex items-center"
                          >
                            <SpecialTokenIcon
                              size={25}
                              count={p.specialTokens?.length ?? 0}
                            />
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {isCollapsed ? (
                          <div
                            className="flex items-center gap-1"
                            title="領地 / 角色 / 建築 / 投資持卡張數"
                          >
                            {(
                              [
                                'territory',
                                'character',
                                'building',
                                'venture',
                              ] as const
                            ).map((c) => (
                              <TowerMiniIcon
                                key={c}
                                color={c}
                                size={20}
                                label={`${p.cards[c].length}`}
                              />
                            ))}
                          </div>
                        ) : (
                          <div className="flex items-center gap-2 rounded-lg bg-[#efe0bd] border border-[#bfa06e] px-2 py-1 shrink-0">
                            <div
                              className="flex items-center gap-1"
                              title={`${bonusTile.name} — 收成獎勵`}
                            >
                              <HarvestIcon size={18} />
                              <ResourceBundleIcons
                                bundle={bonusTile.harvestGain}
                                size={18}
                                compact
                              />
                            </div>
                            <div className="w-[1px] h-4 bg-[#bfa06e]" />
                            <div
                              className="flex items-center gap-1"
                              title={`${bonusTile.name} — 生產獎勵`}
                            >
                              <ProductionIcon size={18} />
                              <ResourceBundleIcons
                                bundle={bonusTile.productionGain}
                                size={18}
                                compact
                              />
                            </div>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* 展開內容 */}
                    {!isCollapsed && (
                      <div className="px-2.5 pb-2.5 pt-1 space-y-2.5 border-t border-[#e5d4b0]">

                        {/* 2. 四色發展卡區（比照個人面板直接以 CardVisual mini 呈現完整能力圖示） */}
                        <div className="space-y-1.5">
                          {CARD_COLOR_META.map((meta) => {
                            const ids = p.cards[meta.color];
                            return (
                              <div
                                key={meta.color}
                                className={`rounded-xl border ${meta.sectionBorder} ${meta.sectionBg} p-1.5 space-y-1`}
                              >
                                <div className="flex items-center justify-between px-0.5">
                                  <div className="flex items-center gap-1.5">
                                    <TowerMiniIcon
                                      color={meta.color}
                                      size={17}
                                      label={`${ids.length}`}
                                    />
                                    <span
                                      className={`text-[11px] font-black ${meta.titleColor}`}
                                    >
                                      {meta.label}
                                    </span>
                                  </div>
                                  <span
                                    className={`text-[10px] font-black opacity-75 ${meta.titleColor}`}
                                  >
                                    {ids.length} / 6
                                  </span>
                                </div>

                                {ids.length === 0 ? (
                                  <div className="text-[10px] font-semibold text-[#7c5c39]/80 px-1 py-0.5">
                                    尚未持有{meta.label}卡
                                  </div>
                                ) : (
                                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                                    {ids.map((cid, idx) => {
                                      const card = getCardById(cid);
                                      if (!card) return null;
                                      return (
                                        <CardVisual
                                          key={`${cid}-${idx}`}
                                          card={card}
                                          variant="mini"
                                          onHover={onHoverCard}
                                        />
                                      );
                                    })}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>

                        {/* 3. 已打出領袖卡 ＋ 手牌剩餘張數（進階模式） */}
                        {(G.settings.useAdvancedRules ||
                          p.leaders.length > 0) && (
                          <div className="rounded-xl border border-[#b08f59] bg-[#f4e7c8] p-2 space-y-1.5">
                            <div className="flex items-center justify-between text-[11px] font-black text-[#4a2e19]">
                              <span className="inline-flex items-center gap-1">
                                <Crown className="w-3.5 h-3.5 text-[#a46b14]" />
                                已打出領袖（{playedLeaders.length}）
                              </span>
                              <span className="text-[10px] font-bold text-[#7c5c39]">
                                手牌剩餘 {inHandLeaderCount} 張
                              </span>
                            </div>

                            {playedLeaders.length === 0 ? (
                              <div className="text-[10px] font-semibold text-[#8a6532]">
                                尚未打出領袖卡
                              </div>
                            ) : (
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                                {playedLeaders.map((inst) => {
                                  const baseDef = getLeaderById(inst.leaderId);
                                  const effDef =
                                    getEffectiveLeaderDefinition(inst);
                                  if (!baseDef || !effDef) return null;
                                  const copiedDef = inst.copiedLeaderId
                                    ? getLeaderById(inst.copiedLeaderId)
                                    : undefined;

                                  return (
                                    <div
                                      key={inst.leaderId}
                                      className="rounded-lg bg-[#faf1dc] border border-[#c4a168] px-2 py-1.5 space-y-0.5"
                                    >
                                      <div className="flex items-center justify-between gap-1">
                                        <span className="text-[11px] font-black text-[#3a2210] truncate">
                                          {baseDef.name}
                                          {copiedDef
                                            ? ` → ${copiedDef.name}`
                                            : ''}
                                        </span>
                                        <span
                                          className={`px-1.5 py-0.5 rounded text-[9px] font-black shrink-0 ${
                                            effDef.timing === 'permanent'
                                              ? 'bg-[#7c2d12] text-[#fde68a]'
                                              : inst.usedThisRound
                                              ? 'bg-[#d6c3a1] text-[#6d4c2a]'
                                              : 'bg-[#15803d] text-white'
                                          }`}
                                        >
                                          {effDef.timing === 'permanent'
                                            ? '永久'
                                            : inst.usedThisRound
                                            ? '已用'
                                            : '可用'}
                                        </span>
                                      </div>
                                      <div className="text-[10px] font-bold text-[#5c3917] leading-snug">
                                        {effDef.description.split('｜')[1]?.trim() ??
                                          effDef.description}
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        )}

                        {/* 4. 個人獎勵板塊名稱 ＋ 教會絕罰 */}
                        <div className="pt-1 border-t border-[#d8be90] flex flex-wrap items-center justify-between gap-1.5 text-[10px]">
                          <span className="inline-flex items-center gap-1 font-bold text-[#5c3917]">
                            <Sparkles className="w-3 h-3 text-[#a46b14]" />
                            {bonusTile.name}
                          </span>

                          {p.excommunicatedPeriods.length > 0 ? (
                            <div className="flex items-center gap-1">
                              {p.excommunicatedPeriods.map((ep) => (
                                <span
                                  key={ep}
                                  className="px-1.5 py-0.5 rounded bg-[#8c1d18] border border-[#f5d380] text-[#fff3d6] text-[9.5px] font-black shadow-sm"
                                >
                                  時期 {ep} 絕罰
                                </span>
                              ))}
                            </div>
                          ) : (
                            <span className="inline-flex items-center gap-0.5 text-[9.5px] font-semibold text-[#7c5c39]">
                              <ScrollText className="w-2.5 h-2.5" />
                              無絕罰
                            </span>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </motion.aside>
      )}
    </AnimatePresence>
  );
};
