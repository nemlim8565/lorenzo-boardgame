import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import {
  BookOpen,
  Check,
  Church,
  Copy,
  Crown,
  Eye,
  LogOut,
  RotateCw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { getExcommunicationById } from '../../engine/excommunications';
import { getFamilyTileById } from '../../engine/familyTiles';
import { getLeaderById } from '../../engine/leaders';
import {
  BASIC_PERSONAL_BONUS_TILE,
  getEffectivePersonalBonusTile,
  getPersonalBonusTileById,
} from '../../engine/personalBonusTiles';
import type {
  GameState,
  LeaderDefinition,
  LeaderRequirement,
  ResourceType,
} from '../../engine/types';
import {
  AllColorsCardIcon,
  FamilyCrestIcon,
  HarvestIcon,
  MaxLimitWrap,
  ProductionIcon,
  ResourceBundleIcons,
  ResourceIcon,
  SpecialTokenIcon,
  TowerMiniIcon,
} from './icons/GameIcons';
import { ColoredRuleText } from './ColoredRuleText';
import { WoodenTrackDisc } from './ScoreTracks';

interface SetupDraftOverlayProps {
  G: GameState;
  matchID: string;
  myPlayerID: string;
  isSpectator?: boolean;
  spectatorCount?: number;
  onSelectBonusTile: (tileId: string, side?: 'advanced' | 'basic') => void;
  onPickDraftLeader: (leaderId: string) => void;
  onOpenRulebook: () => void;
  onLeave?: () => void;
}

export const LeaderRequirementVisual: React.FC<{ req: LeaderRequirement }> = ({
  req,
}) => {
  switch (req.kind) {
    case 'resources':
      return <ResourceBundleIcons bundle={req.resources} size={26} compact />;
    case 'card_count':
      return (
        <TowerMiniIcon color={req.color} size={28} label={`${req.count}`} />
      );
    case 'any_color_card_count':
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#e8d3a5] border border-[#8f6c3d] text-xs font-black text-[#3a2210]">
          任一色 {req.count} 張
        </span>
      );
    case 'all_colors_card_count':
      return (
        <span className="inline-flex items-center gap-0.5">
          {(['territory', 'character', 'building', 'venture'] as const).map(
            (c) => (
              <TowerMiniIcon
                key={c}
                color={c}
                size={22}
                label={`${req.countPerColor}`}
              />
            )
          )}
        </span>
      );
    case 'max_resource':
      return (
        <MaxLimitWrap
          maxValue={req.max}
          title={`上限條件：最多 ${req.max}`}
        >
          {req.resource === 'special_token' ? (
            <SpecialTokenIcon size={22} />
          ) : (
            <ResourceIcon type={req.resource} size={22} />
          )}
        </MaxLimitWrap>
      );
    case 'max_combined_resources':
      return (
        <MaxLimitWrap
          maxValue={req.max}
          title={`合計上限條件：最多 ${req.max}`}
        >
          {req.resources.map((res, idx) => (
            <React.Fragment key={res}>
              {idx > 0 && (
                <span className="text-[10px] font-black text-[#991b1b]">+</span>
              )}
              <ResourceIcon type={res} size={20} />
            </React.Fragment>
          ))}
        </MaxLimitWrap>
      );
    case 'max_card_count':
      return (
        <MaxLimitWrap
          maxValue={req.max}
          title={`發展卡上限：最多 ${req.max} 張`}
        >
          <TowerMiniIcon color={req.color} size={22} />
        </MaxLimitWrap>
      );
    case 'total_cards':
      return (
        <span className="inline-flex items-center gap-1.5">
          <span
            className="inline-flex items-center"
            title={`任意顏色發展卡合計至少 ${req.count} 張`}
          >
            <AllColorsCardIcon size={26} count={req.count} />
          </span>
          {req.maxOfColor && (
            <MaxLimitWrap
              maxValue={req.maxOfColor.max}
              title={`發展卡上限：最多 ${req.maxOfColor.max} 張`}
            >
              <TowerMiniIcon color={req.maxOfColor.color} size={22} />
            </MaxLimitWrap>
          )}
        </span>
      );
    case 'special_token_count':
      return (
        <span
          className="inline-flex items-center"
          title={`持有至少 ${req.count} 個特殊代幣`}
        >
          <SpecialTokenIcon size={26} count={req.count} />
        </span>
      );
    case 'combined':
      return (
        <span className="inline-flex flex-wrap items-center gap-1.5">
          {req.items.map((item, idx) => (
            <LeaderRequirementVisual key={idx} req={item} />
          ))}
        </span>
      );
  }
};

const LeaderDraftCard: React.FC<{
  leader: LeaderDefinition;
  staged: boolean;
  locked: boolean;
  onClick: () => void;
}> = ({ leader, staged, locked, onClick }) => {
  const parts = leader.description.split(/\s*｜\s*/);
  const effectText = parts[1] ?? leader.description;

  return (
    <motion.button
      type="button"
      whileHover={{ y: -3 }}
      whileTap={{ scale: 0.98 }}
      onClick={onClick}
      className={`text-left parchment-card rounded-xl overflow-hidden flex flex-col justify-between transition ${
        locked
          ? 'ring-4 ring-[#22c55e] shadow-[0_0_24px_rgba(34,197,94,0.45)]'
          : staged
          ? 'ring-4 ring-[#facc15] shadow-[0_0_24px_rgba(250,204,21,0.55)]'
          : 'hover:ring-2 hover:ring-[#fde68a]'
      }`}
    >
      {/* 頂部領袖金棕標題條 */}
      <div className="bg-gradient-to-r from-[#4a2e19] via-[#6b4122] to-[#4a2e19] text-[#fff6df] px-3 py-2 border-b-2 border-[#2b170a] flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <Crown className="w-4 h-4 text-[#facc15] shrink-0" />
          <span className="font-black text-sm truncate">{leader.name}</span>
        </div>
        <span
          className={`px-1.5 py-0.5 rounded text-[10px] font-black shrink-0 ${
            leader.timing === 'permanent'
              ? 'bg-[#7c2d12] text-[#fde68a] border border-[#f59e0b]/60'
              : 'bg-[#1e6038] text-[#d9f99d] border border-[#86efac]/50'
          }`}
        >
          {leader.timing === 'permanent' ? '永久' : '每輪一次'}
        </span>
      </div>

      {/* 中段：打出條件大圖示 */}
      <div className="p-3 space-y-2.5 flex-1 flex flex-col justify-between">
        <div className="rounded-lg bg-[#efe0bd] border border-[#bfa06e] px-2.5 py-1.5 flex items-center justify-between gap-2">
          <span className="text-[11px] font-extrabold text-[#6b451c] shrink-0">
            打出條件
          </span>
          <LeaderRequirementVisual req={leader.requirement} />
        </div>

        <p className="text-xs font-bold text-[#2b170a] leading-relaxed bg-[#f8eed6] border border-[#ccb07e] rounded-lg p-2.5 flex-1">
          <ColoredRuleText text={effectText} />
        </p>

        <div
          className={`text-center py-1 rounded-lg text-xs font-black ${
            locked
              ? 'bg-[#15803d] text-white'
              : staged
              ? 'bg-[#b45309] text-[#fff7dc]'
              : 'bg-[#e6d3ab] text-[#3a2210]'
          }`}
        >
          {locked
            ? '✓ 已鎖定保留'
            : staged
            ? '已預選 · 請按下方確認'
            : '點選預覽並保留'}
        </div>
      </div>
    </motion.button>
  );
};

export const SetupDraftOverlay: React.FC<SetupDraftOverlayProps> = ({
  G,
  matchID,
  myPlayerID,
  isSpectator = false,
  spectatorCount = 0,
  onSelectBonusTile,
  onPickDraftLeader,
  onOpenRulebook,
  onLeave,
}) => {
  const [copied, setCopied] = useState(false);
  const [stagedLeaderId, setStagedLeaderId] = useState<string | null>(null);
  const [flippedTiles, setFlippedTiles] = useState<Record<string, boolean>>({});
  const draft = G.setupDraft;

  // 每輪輪抽推進或切換階段時清除本地預選，避免殘留上一輪卡片 ID
  useEffect(() => {
    setStagedLeaderId(null);
  }, [draft?.stage, draft?.leaderDraftRound]);

  if (G.phase !== 'SETUP_DRAFT' || !draft) return null;

  const me = G.players[myPlayerID];

  const handleCopyMatchId = async () => {
    try {
      await navigator.clipboard.writeText(matchID);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="fixed inset-0 z-40 bg-[#20140c] flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
      <motion.div
        initial={{ opacity: 0, scale: 0.97 }}
        animate={{ opacity: 1, scale: 1 }}
        className="wood-tray rounded-2xl p-2 max-w-[1260px] w-full shadow-2xl my-auto"
      >
        <div className="parchment-scroll rounded-xl overflow-y-auto max-h-[94dvh]">
          {/* 頂部深木標題帶（內嵌房號一鍵複製，且不遮擋上方 TopBar） */}
          <div className="bg-gradient-to-r from-[#3b2414] via-[#54321a] to-[#3b2414] text-[#fff4d4] px-4 py-3 border-b-2 border-[#241308] flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-[#facc15]" />
                <h2 className="text-base font-black tracking-wide">
                  {draft.stage === 'BONUS_TILE'
                    ? '挑選個人獎勵板塊'
                    : `領袖卡輪抽 第 ${draft.leaderDraftRound} / 3 輪`}
                </h2>
              </div>

              <button
                type="button"
                onClick={handleCopyMatchId}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#241308] hover:bg-[#6b4122] border border-[#d6b272] text-[#fde68a] text-xs font-extrabold transition shadow"
                title="點擊複製房號分享給其他玩家加入"
              >
                <span className="text-[#e5cfa6] font-bold">房號</span>
                <code className="font-mono font-black tracking-wider">
                  {matchID}
                </code>
                {copied ? (
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                ) : (
                  <Copy className="w-3.5 h-3.5 text-[#facc15]" />
                )}
              </button>

              <button
                type="button"
                onClick={onOpenRulebook}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#241308] hover:bg-[#6b4122] border border-[#d6b272] text-[#fde68a] text-xs font-black transition shadow"
              >
                <BookOpen className="w-3.5 h-3.5" />
                說明書
              </button>

              {isSpectator && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#5b21b6] border border-[#c4b5fd]/70 text-[#f5f3ff] text-xs font-black shadow">
                  <Eye className="w-3.5 h-3.5 text-[#ddd6fe]" />
                  觀戰模式
                </span>
              )}

              {(spectatorCount > 0 || isSpectator) && (
                <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#2b170a]/75 border border-[#c4b5fd]/50 text-[#e9d5ff] text-xs font-extrabold">
                  <Eye className="w-3.5 h-3.5 text-[#c4b5fd]" />
                  觀戰 {spectatorCount}
                </span>
              )}

              {isSpectator && onLeave && (
                <button
                  type="button"
                  onClick={onLeave}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#4a1814] hover:bg-[#6e211b] border border-[#c98a7c]/60 text-[#fde2dd] text-xs font-black transition shadow"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  離開
                </button>
              )}
            </div>

            <div className="flex items-center gap-2 text-xs font-bold">
              {draft.stage === 'BONUS_TILE'
                ? draft.bonusTileOrder.map((pid, idx) => {
                    const p = G.players[pid];
                    const done = idx < draft.bonusTileTurnIndex;
                    const active = idx === draft.bonusTileTurnIndex;
                    return (
                      <span
                        key={pid}
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border ${
                          active
                            ? 'bg-[#fde047] border-[#b45309] text-[#2b170a] font-black'
                            : done
                            ? 'bg-[#166534] border-[#86efac]/50 text-[#dcfce7]'
                            : 'bg-[#2b170a]/60 border-[#8f6738] text-[#e5cfa6]'
                        }`}
                      >
                        <WoodenTrackDisc
                          player={p}
                          isMe={pid === myPlayerID}
                          size="xs"
                        />
                        <span>{p.name}</span>
                        {done && <Check className="w-3 h-3" />}
                      </span>
                    );
                  })
                : G.turnOrder.map((pid) => {
                    const p = G.players[pid];
                    const locked = draft.leaderPendingPicks[pid] !== null;
                    return (
                      <span
                        key={pid}
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border ${
                          locked
                            ? 'bg-[#166534] border-[#86efac]/60 text-[#dcfce7] font-black'
                            : 'bg-[#2b170a]/60 border-[#8f6738] text-[#fde68a]'
                        }`}
                      >
                        <WoodenTrackDisc
                          player={p}
                          isMe={pid === myPlayerID}
                          size="xs"
                        />
                        <span>{p.name}</span>
                        <span>{locked ? '✓ 已鎖定' : '思考中…'}</span>
                      </span>
                    );
                  })}
            </div>
          </div>

          {/* 主體雙欄分離設計：左側沈穩「本局情報側欄」＋ 右側寬裕「挑選主舞台」 */}
          <div className="flex flex-col lg:flex-row items-stretch">
            {/* 左側狹長情報側欄（視覺退居配角，隨時可瞄一眼對照順位、絕罰與已選板塊） */}
            <aside className="lg:w-[258px] shrink-0 bg-[#ede0c2] border-b-2 lg:border-b-0 lg:border-r-2 border-[#bfa06e] p-3 space-y-3">
              {/* 1. 本局抽籤順位 */}
              <div className="space-y-1.5">
                <div className="text-[11px] font-black text-[#6b451c] tracking-wide">
                  本局行動順位
                </div>
                <div className="space-y-1">
                  {G.turnOrder.map((pid, idx) => {
                    const p = G.players[pid];
                    const isMe = pid === myPlayerID;
                    const fam = getFamilyTileById(p.familyTileId);
                    return (
                      <div
                        key={pid}
                        className={`rounded-lg px-2 py-1 border flex items-center justify-between gap-1.5 text-xs ${
                          isMe
                            ? 'bg-[#e6f3e8] border-[#15803d]'
                            : 'bg-[#faf1dc] border-[#c8ae7d]'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="font-black text-[#7c2d12] w-4 shrink-0">
                            #{idx + 1}
                          </span>
                          <WoodenTrackDisc
                            player={p}
                            isMe={isMe}
                            size="xs"
                          />
                          <span className="font-black text-[#2b170a] truncate">
                            {p.name}
                          </span>
                          {fam && (
                            <span
                              title={`${fam.name}家族：${fam.description}`}
                              className="inline-flex items-center gap-0.5 px-1 py-0.5 rounded bg-[#f1e1bd] border border-[#b58d52] text-[9.5px] font-black text-[#3a2210] shrink-0"
                            >
                              <FamilyCrestIcon
                                accentColor={fam.accentColor}
                                secondaryColor={fam.secondaryColor}
                                size={11}
                              />
                              <span>{fam.name}</span>
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] font-extrabold text-[#8c4b0f] shrink-0">
                          {p.resources.coin}金
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* 1b. 我的家族板塊（競標完成後於領袖輪抽階段持續顯示，避免忘記） */}
              {draft.stage === 'LEADERS' && me?.familyTileId && (() => {
                const myFam = getFamilyTileById(me.familyTileId);
                if (!myFam) return null;
                return (
                  <div className="space-y-1.5 pt-1 border-t border-[#cbb07e]">
                    <div className="text-[11px] font-black text-[#6b451c] tracking-wide flex items-center gap-1.5">
                      <FamilyCrestIcon
                        accentColor={myFam.accentColor}
                        secondaryColor={myFam.secondaryColor}
                        size={14}
                      />
                      <span>我的家族 · {myFam.name}</span>
                    </div>
                    <div className="rounded-lg bg-[#faf1dc] border border-[#c8ae7d] p-2 text-[11px] font-bold text-[#3d2511] leading-snug">
                      <ColoredRuleText text={myFam.summary} />
                    </div>
                  </div>
                );
              })()}

              {/* 2. 我的個人獎勵板塊（輪抽領袖階段顯示） */}
              {draft.stage === 'LEADERS' && me && (
                (() => {
                  const myTile = getEffectivePersonalBonusTile(me);
                  const hItems = Object.entries(myTile.harvestGain).filter(
                    ([, v]) => v && v > 0
                  ) as [ResourceType, number][];
                  const pItems = Object.entries(myTile.productionGain).filter(
                    ([, v]) => v && v > 0
                  ) as [ResourceType, number][];
                  return (
                    <div className="space-y-1.5 pt-1 border-t border-[#cbb07e]">
                      <div className="text-[11px] font-black text-[#6b451c] tracking-wide">
                        我的獎勵板塊 · {myTile.name}
                      </div>
                      <div className="rounded-lg bg-[#faf1dc] border border-[#c8ae7d] p-2 space-y-1.5">
                        <div className="flex items-center justify-between gap-1">
                          <HarvestIcon size={22} />
                          <div className="flex items-center gap-1">
                            {hItems.map(([res, val]) => (
                              <ResourceIcon
                                key={`h-${res}`}
                                type={res}
                                value={val}
                                size={22}
                              />
                            ))}
                          </div>
                        </div>
                        <div className="flex items-center justify-between gap-1 border-t border-[#e2cfa6] pt-1.5">
                          <ProductionIcon size={22} />
                          <div className="flex items-center gap-1">
                            {pItems.map(([res, val]) => (
                              <ResourceIcon
                                key={`p-${res}`}
                                type={res}
                                value={val}
                                size={22}
                              />
                            ))}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })()
              )}

              {/* 3. 本局三時期教廷絕罰板塊 */}
              <div className="space-y-1.5 pt-1 border-t border-[#cbb07e]">
                <div className="text-[11px] font-black text-[#7f1d1d] flex items-center gap-1">
                  <Church className="w-3.5 h-3.5" />
                  <span>本局教廷絕罰</span>
                </div>
                <div className="space-y-1.5">
                  {G.excommunicationTiles.map((tileId, idx) => {
                    const tile = getExcommunicationById(tileId);
                    if (!tile) return null;
                    const period = idx + 1;
                    return (
                      <div
                        key={tileId}
                        className="rounded-lg border border-[#991b1b]/65 bg-[#fdf3ee] px-2 py-1.5 space-y-0.5"
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-[11px] font-black text-[#7f1d1d] truncate">
                            時期 {period} · {tile.name}
                          </span>
                          <ResourceIcon
                            type="faith"
                            value={period + 2}
                            size={20}
                          />
                        </div>
                        <p className="text-[10.5px] font-semibold text-[#3a2210] leading-snug">
                          {tile.description}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>
            </aside>

            {/* 右側主挑選舞台（空間乾淨不擁擠） */}
            <div className="flex-1 min-w-0 p-4 space-y-3.5">
            {draft.stage === 'BONUS_TILE' ? (
              <>
                {(() => {
                  const currentPickerId =
                    draft.bonusTileOrder[draft.bonusTileTurnIndex];
                  const isMyPick = currentPickerId === myPlayerID;
                  const picker = G.players[currentPickerId];

                  return (
                    <>
                      <div
                        className={`rounded-xl px-4 py-2.5 border-2 text-sm font-black flex flex-wrap items-center justify-between gap-2 ${
                          isMyPick
                            ? 'bg-[#dcfce7] border-[#15803d] text-[#14532d]'
                            : 'bg-[#f6ead0] border-[#b08f59] text-[#5c3917]'
                        }`}
                      >
                        <span>
                          {isMyPick
                            ? '★ 輪到你挑選個人獎勵板塊，請點選下方其中 1 塊'
                            : `等待 ${picker?.name ?? ''} 挑選個人獎勵板塊…`}
                        </span>
                        <span className="text-xs font-bold opacity-90">
                          依反向順位挑選
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                        {draft.availableBonusTileIds.map((tileId) => {
                          const advTile = getPersonalBonusTileById(tileId);
                          const isFlipped = Boolean(flippedTiles[tileId]);
                          const shownTile = isFlipped
                            ? BASIC_PERSONAL_BONUS_TILE
                            : advTile;
                          const harvestItems = Object.entries(
                            shownTile.harvestGain
                          ).filter(([, v]) => v && v > 0) as [
                            ResourceType,
                            number,
                          ][];
                          const prodItems = Object.entries(
                            shownTile.productionGain
                          ).filter(([, v]) => v && v > 0) as [
                            ResourceType,
                            number,
                          ][];

                          const toggleFlip = (e: React.MouseEvent) => {
                            e.stopPropagation();
                            setFlippedTiles((prev) => ({
                              ...prev,
                              [tileId]: !prev[tileId],
                            }));
                          };

                          return (
                            <motion.div
                              key={tileId}
                              whileHover={isMyPick ? { y: -4 } : undefined}
                              className={`parchment-card rounded-xl p-3 flex flex-col gap-3 text-left transition ${
                                isMyPick
                                  ? 'hover:ring-3 hover:ring-[#facc15]'
                                  : 'opacity-80'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-1 border-b border-[#bfa06e] pb-1.5">
                                <span className="font-black text-sm text-[#2b170a] truncate">
                                  {advTile.name}
                                </span>
                                <span
                                  className={`px-1.5 py-0.5 rounded text-[10px] font-black shrink-0 ${
                                    isFlipped
                                      ? 'bg-[#64748b] text-white'
                                      : 'bg-[#b45309] text-[#fef3c7]'
                                  }`}
                                >
                                  {isFlipped ? '基礎面' : '進階面'}
                                </span>
                              </div>

                              <motion.div
                                key={`${tileId}-${isFlipped ? 'basic' : 'adv'}`}
                                initial={{ rotateY: 90, opacity: 0.4 }}
                                animate={{ rotateY: 0, opacity: 1 }}
                                transition={{ duration: 0.25 }}
                                onClick={toggleFlip}
                                title="點擊板塊可翻轉切換進階面／基礎面"
                                className="space-y-2.5 cursor-pointer"
                              >
                                <div className="rounded-lg border border-[#23633a]/60 bg-[#e4efe0] p-2.5 flex items-center justify-between gap-2">
                                  <HarvestIcon size={36} />
                                  <div className="flex items-center gap-1.5">
                                    {harvestItems.map(([res, val]) => (
                                      <ResourceIcon
                                        key={res}
                                        type={res}
                                        value={val}
                                        size={30}
                                      />
                                    ))}
                                  </div>
                                </div>

                                <div className="rounded-lg border border-[#945e14]/60 bg-[#f6e8cb] p-2.5 flex items-center justify-between gap-2">
                                  <ProductionIcon size={36} />
                                  <div className="flex items-center gap-1.5">
                                    {prodItems.map(([res, val]) => (
                                      <ResourceIcon
                                        key={res}
                                        type={res}
                                        value={val}
                                        size={30}
                                      />
                                    ))}
                                  </div>
                                </div>
                              </motion.div>

                              {isMyPick ? (
                                <div className="flex items-center gap-1.5 mt-auto">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onSelectBonusTile(
                                        tileId,
                                        isFlipped ? 'basic' : 'advanced'
                                      )
                                    }
                                    className="flex-1 text-center py-1.5 rounded-lg bg-[#15803d] hover:bg-[#166534] text-white text-xs font-black transition cursor-pointer"
                                  >
                                    選擇此板塊
                                  </button>
                                  <button
                                    type="button"
                                    onClick={toggleFlip}
                                    title={
                                      isFlipped
                                        ? '翻回進階面（正面）'
                                        : '翻至基礎面（反面：收成 1木1石1僕 / 生產 2金1軍）'
                                    }
                                    className="px-2 py-1.5 rounded-lg bg-[#e5d1a6] hover:bg-[#d8be88] border border-[#8f6c3d] text-[#3a2210] text-xs font-black inline-flex items-center gap-1 transition cursor-pointer shrink-0"
                                  >
                                    <RotateCw className="w-3.5 h-3.5" />
                                    <span>翻面</span>
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={toggleFlip}
                                  className="w-full py-1 rounded-lg bg-[#e5d1a6] hover:bg-[#d8be88] border border-[#a68352] text-[#3a2210] text-[11px] font-black inline-flex items-center justify-center gap-1 transition cursor-pointer mt-auto"
                                >
                                  <RotateCw className="w-3 h-3" />
                                  <span>翻面預覽（{isFlipped ? '基礎面' : '進階面'}）</span>
                                </button>
                              )}
                            </motion.div>
                          );
                        })}
                      </div>
                    </>
                  );
                })()}
              </>
            ) : isSpectator ? (
              <div className="space-y-4">
                <div className="rounded-xl px-4 py-3 bg-[#ede9fe] border-2 border-[#7c3aed]/70 text-[#4c1d95] text-xs font-bold flex items-center gap-2">
                  <Eye className="w-4 h-4 text-[#6d28d9] shrink-0" />
                  <span>
                    目前正在進行第 {draft.leaderDraftRound} / 3 輪私密領袖卡輪抽。為維持對局公平，各家族未打出的領袖手牌於觀戰模式中保持隱藏。
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {G.turnOrder.map((pid, idx) => {
                    const p = G.players[pid];
                    const locked = draft.leaderPendingPicks[pid] !== null;
                    const tile = getPersonalBonusTileById(p.personalBonusTileId);
                    return (
                      <div
                        key={pid}
                        className={`rounded-xl border-2 p-3.5 flex items-center justify-between gap-3 ${
                          locked
                            ? 'bg-[#e6f3e8] border-[#15803d]'
                            : 'bg-[#faf1dc] border-[#b08f59]'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="text-xs font-black text-[#7c2d12]">
                            #{idx + 1}
                          </span>
                          <WoodenTrackDisc player={p} isMe={false} size="md" />
                          <div className="min-w-0">
                            <div className="text-sm font-black text-[#2b170a] truncate">
                              {p.name}
                            </div>
                            <div className="text-[11px] font-bold text-[#6d4c2a] truncate">
                              獎勵板塊：{tile.name} · 已保留 {p.leaders.length} 張領袖
                            </div>
                          </div>
                        </div>

                        <span
                          className={`px-2.5 py-1 rounded-full text-xs font-black shrink-0 ${
                            locked
                              ? 'bg-[#166534] text-[#dcfce7]'
                              : 'bg-[#e6d3ab] text-[#6b451c] animate-pulse'
                          }`}
                        >
                          {locked ? '✓ 已鎖定' : '挑選中…'}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : (
              <>
                {(() => {
                  const myPackIds = draft.leaderPacks[myPlayerID] ?? [];
                  const myPickId = draft.leaderPendingPicks[myPlayerID];
                  const validStagedId =
                    stagedLeaderId && myPackIds.includes(stagedLeaderId)
                      ? stagedLeaderId
                      : null;
                  const stagedLeader = validStagedId
                    ? getLeaderById(validStagedId)
                    : undefined;
                  const lockedLeader = myPickId
                    ? getLeaderById(myPickId)
                    : undefined;
                  const canConfirmStaged =
                    Boolean(validStagedId) && validStagedId !== myPickId;

                  return (
                    <>
                      <div className="rounded-xl px-4 py-2 bg-[#f8eed6] border-2 border-[#b08f59] text-xs font-bold text-[#3a2210] flex flex-wrap items-center justify-between gap-2">
                        <span>
                          從手中 {myPackIds.length}{' '}
                          張領袖卡中先點選預選 1 張，確認後再按下「確認保留」鎖定，其餘傳給下家，最後第 4 張將自動收入手牌
                        </span>
                        {lockedLeader && (
                          <span className="px-2 py-0.5 rounded bg-[#166534] text-[#fef08a] font-black shrink-0">
                            已鎖定：{lockedLeader.name}
                          </span>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                        {myPackIds.map((lid) => {
                          const leader = getLeaderById(lid);
                          if (!leader) return null;
                          return (
                            <LeaderDraftCard
                              key={lid}
                              leader={leader}
                              locked={myPickId === lid}
                              staged={validStagedId === lid && myPickId !== lid}
                              onClick={() => setStagedLeaderId(lid)}
                            />
                          );
                        })}
                      </div>

                      {/* 防誤按二次確認操作列 */}
                      <div
                        className={`rounded-xl border-2 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 transition ${
                          canConfirmStaged
                            ? 'bg-[#fef3c7] border-[#b45309]'
                            : lockedLeader
                            ? 'bg-[#e6f3e8] border-[#15803d]'
                            : 'bg-[#f4e5c3] border-[#b08f59]'
                        }`}
                      >
                        <div className="flex items-center gap-2 text-xs font-black text-[#2b170a]">
                          {!canConfirmStaged && lockedLeader && (
                            <>
                              <ShieldCheck className="w-4 h-4 shrink-0 text-[#15803d]" />
                              <span>
                                已鎖定保留「{lockedLeader.name}」，等待其他玩家完成選擇 · 全員完成前可改點他卡重新確認
                              </span>
                            </>
                          )}
                        </div>

                        <div className="flex items-center gap-2">
                          {canConfirmStaged && (
                            <button
                              type="button"
                              onClick={() => setStagedLeaderId(null)}
                              className="px-3 py-1.5 rounded-lg bg-[#e6d3ab] hover:bg-[#d8be89] border border-[#8f6c3d] text-xs font-black text-[#3a2210] transition"
                            >
                              取消預選
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={!canConfirmStaged}
                            onClick={() => {
                              if (validStagedId) {
                                onPickDraftLeader(validStagedId);
                                setStagedLeaderId(null);
                              }
                            }}
                            className={`px-4 py-1.5 rounded-lg border-2 text-xs font-black inline-flex items-center gap-1.5 transition shadow ${
                              canConfirmStaged
                                ? 'bg-[#15803d] hover:bg-[#166534] border-[#fde047] text-white cursor-pointer'
                                : 'bg-[#ccb892] border-[#9c8258] text-[#6d5432] cursor-not-allowed'
                            }`}
                          >
                            <Check className="w-3.5 h-3.5" />
                            {canConfirmStaged && stagedLeader
                              ? `確認保留「${stagedLeader.name}」`
                              : '確認保留此領袖'}
                          </button>
                        </div>
                      </div>

                      {/* 已保留領袖完整清單（顯示名稱、類型、打出條件與能力，方便搭配判斷） */}
                      {me && me.leaders.length > 0 && (
                        <div className="rounded-xl bg-[#efe0bd] border-2 border-[#b08f59] p-3 space-y-2">
                          <div className="flex items-center gap-1.5 text-xs font-black text-[#5c3917]">
                            <Crown className="w-4 h-4 text-[#b45309]" />
                            <span>已保留領袖 · {me.leaders.length} 張</span>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                            {me.leaders.map((inst) => {
                              const l = getLeaderById(inst.leaderId);
                              if (!l) return null;
                              const effectText =
                                l.description.split(/\s*｜\s*/)[1] ??
                                l.description;
                              return (
                                <div
                                  key={inst.leaderId}
                                  className="parchment-card rounded-lg p-2.5 flex flex-col gap-1.5"
                                >
                                  <div className="flex items-center justify-between gap-1.5">
                                    <span className="inline-flex items-center gap-1 font-black text-xs text-[#2b170a] truncate">
                                      <Crown className="w-3.5 h-3.5 text-[#b45309] shrink-0" />
                                      {l.name}
                                    </span>
                                    <span
                                      className={`px-1.5 py-0.5 rounded text-[9px] font-black shrink-0 ${
                                        l.timing === 'permanent'
                                          ? 'bg-[#7c2d12] text-[#fde68a]'
                                          : 'bg-[#1e6038] text-[#d9f99d]'
                                      }`}
                                    >
                                      {l.timing === 'permanent'
                                        ? '永久'
                                        : '每輪一次'}
                                    </span>
                                  </div>
                                  <div className="flex items-center justify-between gap-1 rounded bg-[#efe0bd] border border-[#c5a673] px-2 py-0.5">
                                    <span className="text-[10px] font-extrabold text-[#6b451c] shrink-0">
                                      條件
                                    </span>
                                    <LeaderRequirementVisual
                                      req={l.requirement}
                                    />
                                  </div>
                                  <p className="text-[11px] font-bold text-[#3a2210] leading-snug">
                                    {effectText}
                                  </p>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </>
                  );
                })()}
              </>
            )}
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
};
