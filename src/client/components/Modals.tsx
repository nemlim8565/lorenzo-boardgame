import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Award,
  CheckCircle2,
  Church,
  Crown,
  Eye,
  EyeOff,
  Layers,
  Minus,
  Plus,
  Trophy,
  Undo2,
} from 'lucide-react';
import { getCardById } from '../../engine/cards';
import { getExcommunicationById } from '../../engine/excommunications';
import { COUNCIL_PRIVILEGE_OPTIONS } from '../../engine/mockCards';
import { calculateActionValue } from '../../engine/modifiers';
import { CARD_COLORS } from '../../engine/reducers';
import type {
  CardColor,
  CostDiscount,
  CouncilPrivilegeOptionId,
  FloorNumber,
  GameState,
} from '../../engine/types';
import {
  type BonusTowerSelection,
  validateBonusTowerAction,
} from '../../engine/validators';
import {
  DifferentPrivilegesIcon,
  HarvestIcon,
  PrivilegeIcon,
  ProductionIcon,
  ResourceBundleIcons,
  ResourceIcon,
  TowerMiniIcon,
} from './icons/GameIcons';
import { WoodenTrackDisc } from './ScoreTracks';

interface ModalsProps {
  G: GameState;
  myPlayerID: string;
  onChoosePrivilege: (choices: CouncilPrivilegeOptionId[]) => void;
  onResolveBonusTower: (selection: BonusTowerSelection) => void;
  onResolveBonusHarvest: (selection: { servantsSpent: number }) => void;
  onResolveBonusProduction: (selection: {
    servantsSpent: number;
    productionChoices?: Record<string, number | null>;
  }) => void;
  onDeclinePending: () => void;
  onVaticanDecision: (supportChurch: boolean) => void;
  onLeave: () => void;
}

const TOWER_TITLE: Record<CardColor, string> = {
  territory: '領地高塔',
  character: '角色高塔',
  building: '建築高塔',
  venture: '投資高塔',
};

export const Modals: React.FC<ModalsProps> = ({
  G,
  myPlayerID,
  onChoosePrivilege,
  onResolveBonusTower,
  onResolveBonusHarvest,
  onResolveBonusProduction,
  onDeclinePending,
  onVaticanDecision,
  onLeave,
}) => {
  const [selectedPrivileges, setSelectedPrivileges] = useState<
    CouncilPrivilegeOptionId[]
  >([]);
  const [bonusServants, setBonusServants] = useState<number>(0);
  const [bonusTowerPick, setBonusTowerPick] = useState<{
    color: CardColor;
    floor: FloorNumber;
  } | null>(null);
  const [bonusVentureChoice, setBonusVentureChoice] = useState<
    'resource' | 'military'
  >('resource');
  const [bonusProdChoices, setBonusProdChoices] = useState<
    Record<string, number | null>
  >({});
  const [minimized, setMinimized] = useState<boolean>(false);

  const activePendingId = G.pendingActions[0]?.id ?? null;

  // 切換至新的待辦選擇時自動恢復展開，避免玩家漏看新連鎖
  useEffect(() => {
    setMinimized(false);
    setSelectedPrivileges([]);
  }, [activePendingId]);

  // 1. 遊戲結束計分總表（雕刻木框 ＋ 羊皮紙榮耀榜）
  if (G.phase === 'GAME_OVER' && G.finalScores) {
    const winner = G.finalScores[0];
    return (
      <div className="fixed inset-0 z-50 bg-[#1a0e06]/85 backdrop-blur-sm flex items-center justify-center p-4">
        <div className="wood-tray rounded-2xl p-2 max-w-4xl w-full shadow-2xl">
          <div className="parchment-scroll rounded-xl overflow-hidden">
            <div className="bg-gradient-to-r from-[#5e1212] via-[#8c1d18] to-[#5e1212] text-[#fff6df] px-6 py-4 border-b-2 border-[#d4a442] text-center space-y-1">
              <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-[#3b150e] border-2 border-[#facc15] text-[#fde047] mb-1 shadow">
                <Trophy className="w-6 h-6" />
              </div>
              <h2 className="text-2xl font-black tracking-wide">
                遊戲結束 · 最終計分總表
              </h2>
              {winner && (
                <p className="text-sm font-bold text-[#fde68a]">
                  獲勝者：{winner.playerName} · 總計 {winner.totalVp} 點勝利點數
                </p>
              )}
            </div>

            <div className="p-5 space-y-4">
              <div className="overflow-x-auto">
                <table className="w-full text-sm border-collapse text-[#2b170a]">
                  <thead>
                    <tr className="border-b-2 border-[#9e7c4c] text-[#5c3917] text-xs font-black">
                      <th className="py-2 px-2 text-left">名次</th>
                      <th className="py-2 px-2 text-left">家族</th>
                      <th className="py-2 px-2 text-right">場內分數</th>
                      <th className="py-2 px-2 text-right">領地</th>
                      <th className="py-2 px-2 text-right">角色</th>
                      <th className="py-2 px-2 text-right">投資</th>
                      <th className="py-2 px-2 text-right">軍事排名</th>
                      <th className="py-2 px-2 text-right">剩餘資源</th>
                      <th className="py-2 px-2 text-right text-[#991b1b]">
                        絕罰扣分
                      </th>
                      <th className="py-2 px-2 text-right text-[#8c1d18]">
                        總分
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {G.finalScores.map((row) => {
                      const p = G.players[row.playerId];
                      return (
                        <tr
                          key={row.playerId}
                          className={`border-b border-[#c9b080] ${
                            row.rank === 1 ? 'bg-[#fae8b6]/70' : ''
                          }`}
                        >
                          <td className="py-2.5 px-2 font-black text-[#8c4b0f]">
                            <span className="inline-flex items-center gap-1">
                              {row.rank === 1 && (
                                <Crown className="w-4 h-4 text-[#ca8a04]" />
                              )}
                              #{row.rank}
                            </span>
                          </td>
                          <td className="py-2.5 px-2 font-black">
                            <span className="inline-flex items-center gap-1.5">
                              {p && (
                                <WoodenTrackDisc
                                  player={p}
                                  isMe={row.playerId === myPlayerID}
                                  size="sm"
                                />
                              )}
                              <span>{row.playerName}</span>
                              {row.playerId === myPlayerID && (
                                <span className="text-[10px] px-1 rounded bg-[#3b2414] text-[#fde68a]">
                                  你
                                </span>
                              )}
                            </span>
                          </td>
                          <td className="py-2.5 px-2 text-right font-bold">
                            {row.inGameVp}
                          </td>
                          <td className="py-2.5 px-2 text-right font-bold text-[#166534]">
                            +{row.territoryVp}
                          </td>
                          <td className="py-2.5 px-2 text-right font-bold text-[#1d4ed8]">
                            +{row.characterVp}
                          </td>
                          <td className="py-2.5 px-2 text-right font-bold text-[#6b21a8]">
                            +{row.ventureVp}
                          </td>
                          <td className="py-2.5 px-2 text-right font-bold text-[#14532d]">
                            +{row.militaryVp}
                          </td>
                          <td className="py-2.5 px-2 text-right font-bold text-[#6d4c2a]">
                            +{row.resourceVp}
                          </td>
                          <td className="py-2.5 px-2 text-right font-black text-[#991b1b]">
                            {row.excommunicationPenaltyVp < 0
                              ? row.excommunicationPenaltyVp
                              : 0}
                          </td>
                          <td className="py-2.5 px-2 text-right">
                            <span className="inline-flex justify-end">
                              <ResourceIcon
                                type="vp"
                                value={row.totalVp}
                                size={34}
                              />
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={onLeave}
                  className="px-5 py-2 rounded-xl bg-[#3b2414] hover:bg-[#52321c] border-2 border-[#d6b272] text-[#fde68a] font-black text-sm transition shadow"
                >
                  返回大廳
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const pending = G.pendingActions[0];
  if (!pending) return null;

  const me = G.players[myPlayerID];
  const isMine = pending.playerId === myPlayerID;
  const ownerName = G.players[pending.playerId]?.name ?? pending.playerId;
  const stackCount = G.pendingActions.length;

  const pendingTitleMap: Record<typeof pending.type, string> = {
    COUNCIL_PRIVILEGE: '議會特權待選擇',
    BONUS_TOWER_ACTION: '免費高塔行動待選擇',
    BONUS_HARVEST: '免費收成待確認',
    BONUS_PRODUCTION: '免費生產待確認',
    PRODUCTION_CHOICE: '生產轉換待選擇',
    VATICAN_DECISION: `第 ${G.period} 時期教廷開示待抉擇`,
  };

  // 暫時收合檢視圖板模式：不擋主桌面與個人板，隨時可一鍵恢復選擇視窗
  if (minimized) {
    return (
      <div className="fixed top-[56px] inset-x-0 z-40 flex justify-center px-3 pointer-events-none">
        <div className="pointer-events-auto wood-tray rounded-full p-1 shadow-[0_10px_28px_rgba(12,6,2,0.75)]">
          <div className="parchment-scroll rounded-full px-3.5 py-1.5 flex items-center gap-3">
            <span className="text-xs font-black text-[#2b170a]">
              {pendingTitleMap[pending.type]}
            </span>
            <button
              type="button"
              onClick={() => setMinimized(false)}
              className="px-3 py-1 rounded-full bg-[#3f3185] hover:bg-[#31256b] border border-[#1d1542] text-[#fff6df] text-xs font-black inline-flex items-center gap-1.5 transition shadow"
            >
              <Eye className="w-3.5 h-3.5" />
              顯示選擇視窗
            </button>
          </div>
        </div>
      </div>
    );
  }

  // 2. 議會特權選擇彈窗（羊皮紙大圖示 5 選 N）
  if (pending.type === 'COUNCIL_PRIVILEGE') {
    const count = Number(pending.payload.count ?? 1);
    const mustBeDifferent = Boolean(pending.payload.mustBeDifferent ?? true);
    const sourceName = String(pending.payload.sourceName ?? '');
    const canCancelLeaderDiscard =
      isMine && typeof pending.payload.discardedLeaderId === 'string';

    const toggleOption = (id: CouncilPrivilegeOptionId) => {
      if (selectedPrivileges.includes(id)) {
        setSelectedPrivileges(selectedPrivileges.filter((x) => x !== id));
      } else if (selectedPrivileges.length < count) {
        setSelectedPrivileges([...selectedPrivileges, id]);
      } else if (count === 1) {
        setSelectedPrivileges([id]);
      }
    };

    const handleConfirm = () => {
      if (selectedPrivileges.length !== count) return;
      onChoosePrivilege(selectedPrivileges);
      setSelectedPrivileges([]);
    };

    return (
      <div className="fixed inset-0 z-50 bg-[#1a0e06]/80 backdrop-blur-sm flex items-center justify-center p-4">
        <div className="wood-tray rounded-2xl p-2 max-w-lg w-full shadow-2xl">
          <div className="parchment-scroll rounded-xl overflow-hidden">
            <div className="bg-gradient-to-r from-[#2e2461] via-[#3f3185] to-[#2e2461] text-[#fff6df] px-4 py-3 border-b-2 border-[#241308] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {count >= 2 && mustBeDifferent ? (
                  <DifferentPrivilegesIcon size={26} count={count} />
                ) : (
                  <PrivilegeIcon size={28} count={count} />
                )}
                <div>
                  <h3 className="text-sm font-black">
                    議會特權 · 任選 {count} 項
                    {mustBeDifferent && count > 1 ? '不可重複' : ''}
                  </h3>
                  {sourceName && (
                    <div className="text-[10px] text-[#e0d8ff]">
                      來源：{sourceName}
                    </div>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                {stackCount > 1 && (
                  <span className="text-[10px] px-2 py-0.5 rounded bg-[#1d1542] border border-[#a594f9] text-[#ede9fe] font-black">
                    連鎖剩 {stackCount} 項
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => setMinimized(true)}
                  className="px-2.5 py-1 rounded-lg bg-[#1d1542]/80 hover:bg-[#1d1542] border border-[#a594f9]/70 text-[#f3efff] text-[11px] font-black inline-flex items-center gap-1 transition"
                  title="暫時隱藏視窗以檢視圖板與現有資源"
                >
                  <EyeOff className="w-3.5 h-3.5" />
                  隱藏視窗
                </button>
              </div>
            </div>

            <div className="p-4 space-y-3">
              {!isMine ? (
                <p className="text-sm font-bold text-[#3a2210] py-4 text-center">
                  正在等待 <strong className="text-[#8c4b0f]">{ownerName}</strong>{' '}
                  選擇議會特權…
                </p>
              ) : (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {(
                      Object.keys(
                        COUNCIL_PRIVILEGE_OPTIONS
                      ) as CouncilPrivilegeOptionId[]
                    ).map((optId) => {
                      const opt = COUNCIL_PRIVILEGE_OPTIONS[optId];
                      const picked = selectedPrivileges.includes(optId);
                      return (
                        <button
                          key={optId}
                          type="button"
                          onClick={() => toggleOption(optId)}
                          className={`p-3 rounded-xl border-2 text-left transition flex items-center justify-between gap-2 ${
                            picked
                              ? 'bg-[#e6def8] border-[#4c2e9c] ring-2 ring-[#7c3aed]/50 shadow-md'
                              : 'bg-[#faf1dc] border-[#b08f59] hover:border-[#4c2e9c]'
                          }`}
                        >
                          <div className="flex items-center gap-2">
                            <ResourceBundleIcons
                              bundle={opt.reward}
                              size={32}
                              compact
                            />
                            <span className="font-black text-xs text-[#2b170a]">
                              {opt.label}
                            </span>
                          </div>
                          {picked && (
                            <CheckCircle2 className="w-5 h-5 text-[#4c2e9c] shrink-0" />
                          )}
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1">
                    <span className="text-xs font-extrabold text-[#5c3917]">
                      已選擇 {selectedPrivileges.length} / {count} 項
                    </span>
                    <div className="flex items-center gap-2">
                      {canCancelLeaderDiscard && (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedPrivileges([]);
                            onDeclinePending();
                          }}
                          title="取消棄置領袖卡並收回手牌"
                          className="px-4 py-2 rounded-xl bg-[#e6d3ab] hover:bg-[#d8be89] border-2 border-[#7c5a34] text-[#3a2210] font-black text-sm inline-flex items-center gap-1 transition"
                        >
                          <Undo2 className="w-4 h-4" />
                          取消
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={selectedPrivileges.length !== count}
                        onClick={handleConfirm}
                        className="px-5 py-2 rounded-xl bg-[#3f3185] hover:bg-[#31256b] disabled:opacity-40 border-2 border-[#1d1542] text-white font-black text-sm transition shadow"
                      >
                        確認領取
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // 3. 連鎖免費高塔拿卡（BONUS_TOWER_ACTION）
  if (pending.type === 'BONUS_TOWER_ACTION') {
    const allowedColors = (pending.payload.allowedColors as CardColor[]) ?? [];
    const baseValue = Number(pending.payload.baseValue ?? 1);
    const discount = pending.payload.discount as CostDiscount | undefined;
    const sourceName = String(pending.payload.sourceName ?? '卡片連鎖');
    const displayColors =
      allowedColors.length > 0 ? allowedColors : CARD_COLORS;

    const currentValidation =
      isMine && bonusTowerPick
        ? validateBonusTowerAction(
            G,
            myPlayerID,
            { allowedColors, baseValue, discount },
            {
              color: bonusTowerPick.color,
              floor: bonusTowerPick.floor,
              servantsSpent: bonusServants,
              ventureCostChoice: bonusVentureChoice,
            }
          )
        : null;

    const pickedCard =
      bonusTowerPick &&
      G.towers[bonusTowerPick.color][bonusTowerPick.floor - 1]?.cardId
        ? getCardById(
            G.towers[bonusTowerPick.color][bonusTowerPick.floor - 1].cardId!
          )
        : undefined;

    const hasDualCost = Boolean(
      pickedCard &&
        pickedCard.cost &&
        pickedCard.militaryRequirement !== undefined &&
        pickedCard.militaryCost !== undefined
    );

    return (
      <div className="fixed inset-0 z-50 bg-[#1a0e06]/82 backdrop-blur-sm flex items-center justify-center p-4">
        <div className="wood-tray rounded-2xl p-2 max-w-3xl w-full shadow-2xl">
          <div className="parchment-scroll rounded-xl overflow-hidden max-h-[88vh] flex flex-col">
            <div className="bg-gradient-to-r from-[#1c4f87] via-[#2563a6] to-[#1c4f87] text-[#fff6df] px-4 py-3 border-b-2 border-[#241308] flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2">
                <Layers className="w-5 h-5 text-[#fde68a]" />
                <h3 className="text-sm font-black">
                  免費高塔行動 · 基礎點數 {baseValue}
                </h3>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-[#dbeafe]">
                  來源：{sourceName}
                </span>
                <button
                  type="button"
                  onClick={() => setMinimized(true)}
                  className="px-2.5 py-1 rounded-lg bg-[#102e52]/80 hover:bg-[#102e52] border border-[#93c5fd]/60 text-[#eff6ff] text-[11px] font-black inline-flex items-center gap-1 transition"
                  title="暫時隱藏視窗以檢視圖板"
                >
                  <EyeOff className="w-3.5 h-3.5" />
                  隱藏視窗
                </button>
              </div>
            </div>

            <div className="p-4 space-y-3 overflow-y-auto">
              {!isMine ? (
                <p className="text-sm font-bold text-[#3a2210] py-6 text-center">
                  正在等待 <strong className="text-[#8c4b0f]">{ownerName}</strong>{' '}
                  選擇免費拿取的高塔發展卡…
                </p>
              ) : (
                <>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {displayColors.map((color) => (
                      <div
                        key={color}
                        className="rounded-xl border-2 border-[#9e7c4c] bg-[#f8eed6] p-2.5 space-y-1.5"
                      >
                        <div className="flex items-center justify-between text-xs font-black text-[#2b170a]">
                          <span className="inline-flex items-center gap-1.5">
                            <TowerMiniIcon color={color} size={18} />
                            <span>{TOWER_TITLE[color]}</span>
                          </span>
                          {G.towers[color].some((f) => f.worker !== null) && (
                            <span className="px-1.5 py-0.5 rounded bg-[#991b1b] text-[#fde68a] text-[10px]">
                              塔稅 3 金
                            </span>
                          )}
                        </div>
                        {[...G.towers[color]].reverse().map((floorObj) => {
                          const card = floorObj.cardId
                            ? getCardById(floorObj.cardId)
                            : undefined;
                          if (!card) return null;
                          const isPicked =
                            bonusTowerPick?.color === color &&
                            bonusTowerPick?.floor === floorObj.floor;
                          return (
                            <button
                              key={floorObj.floor}
                              type="button"
                              onClick={() =>
                                setBonusTowerPick({
                                  color,
                                  floor: floorObj.floor,
                                })
                              }
                              className={`w-full text-left p-2 rounded-lg border-2 text-xs transition ${
                                isPicked
                                  ? 'bg-[#dbeafe] border-[#1d4ed8] ring-2 ring-[#3b82f6]/50'
                                  : 'bg-[#fcf5e3] border-[#c7ab7a] hover:border-[#1d4ed8]'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2 font-black text-[#2b170a]">
                                <span>
                                  {floorObj.floor}F · 需 {floorObj.requiredValue}{' '}
                                  · {card.name}
                                </span>
                                {card.cost && (
                                  <ResourceBundleIcons
                                    bundle={card.cost}
                                    size={22}
                                    compact
                                  />
                                )}
                              </div>
                              <div className="text-[11px] font-semibold text-[#5c3f21] mt-0.5">
                                {card.description
                                  .replace(/終局/g, '遊戲結束時')
                                  .replace(/(\d+)\s*VP/g, '$1 點勝利點數')}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    ))}
                  </div>

                  {/* 僕人與紫卡雙付款調整 */}
                  <div className="flex flex-wrap items-center justify-between gap-3 bg-[#efe0bd] border-2 border-[#a88652] rounded-xl p-2.5 text-xs font-bold text-[#2b170a]">
                    <div className="flex items-center gap-2">
                      <ResourceIcon type="servant" size={24} />
                      <span>補僕人加點：</span>
                      <button
                        type="button"
                        onClick={() =>
                          setBonusServants(Math.max(0, bonusServants - 1))
                        }
                        className="p-1 rounded bg-[#e2cca0] border border-[#7c5a34]"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="font-black">
                        {bonusServants} / {me?.resources.servant ?? 0}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setBonusServants(
                            Math.min(me?.resources.servant ?? 0, bonusServants + 1)
                          )
                        }
                        className="p-1 rounded bg-[#e2cca0] border border-[#7c5a34]"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {hasDualCost && (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setBonusVentureChoice('resource')}
                          className={`px-2.5 py-1 rounded-lg border-2 font-black ${
                            bonusVentureChoice === 'resource'
                              ? 'bg-[#57227d] border-[#2e104d] text-white'
                              : 'bg-[#faf1dc] border-[#9e7c4c]'
                          }`}
                        >
                          資源付款
                        </button>
                        <button
                          type="button"
                          onClick={() => setBonusVentureChoice('military')}
                          className={`px-2.5 py-1 rounded-lg border-2 font-black ${
                            bonusVentureChoice === 'military'
                              ? 'bg-[#57227d] border-[#2e104d] text-white'
                              : 'bg-[#faf1dc] border-[#9e7c4c]'
                          }`}
                        >
                          軍事付款
                        </button>
                      </div>
                    )}
                  </div>

                  {currentValidation && !currentValidation.isValid && (
                    <div className="rounded-lg bg-rose-100 border-2 border-rose-700 p-2.5 text-xs font-bold text-rose-900 flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{currentValidation.reasons.join('；')}</span>
                    </div>
                  )}

                  <div className="flex items-center justify-between pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setBonusTowerPick(null);
                        setBonusServants(0);
                        onDeclinePending();
                      }}
                      className="px-4 py-2 rounded-xl bg-[#e2cca0] hover:bg-[#d4b781] border-2 border-[#6d4c2a] text-xs font-black text-[#3a2210]"
                    >
                      放棄本次免費拿卡
                    </button>
                    <button
                      type="button"
                      disabled={!currentValidation?.isValid || !bonusTowerPick}
                      onClick={() => {
                        if (!bonusTowerPick) return;
                        onResolveBonusTower({
                          color: bonusTowerPick.color,
                          floor: bonusTowerPick.floor,
                          servantsSpent: bonusServants,
                          ventureCostChoice: bonusVentureChoice,
                        });
                        setBonusTowerPick(null);
                        setBonusServants(0);
                      }}
                      className="px-5 py-2 rounded-xl bg-[#1d5fa7] hover:bg-[#174d8a] disabled:opacity-40 border-2 border-[#0e2d52] text-white font-black text-sm shadow"
                    >
                      確認免費拿取
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // 4. 連鎖免費收成 / 免費生產（BONUS_HARVEST / BONUS_PRODUCTION）
  if (
    pending.type === 'BONUS_HARVEST' ||
    pending.type === 'BONUS_PRODUCTION'
  ) {
    const isHarvest = pending.type === 'BONUS_HARVEST';
    const baseValue = Number(pending.payload.baseValue ?? 1);
    const sourceName = String(pending.payload.sourceName ?? '連鎖效果');
    const breakdown = calculateActionValue(G, myPlayerID, {
      overrideBaseValue: baseValue,
      target: isHarvest
        ? { type: 'harvest', isMulti: false }
        : { type: 'production', isMulti: false },
      servantsSpent: bonusServants,
    });

    const eligibleCards = (
      isHarvest ? me?.cards.territory ?? [] : me?.cards.building ?? []
    )
      .map((cid, idx) => ({
        card: getCardById(cid),
        key: `${cid}#${idx}`,
      }))
      .filter(
        (item) =>
          item.card &&
          item.card.activationValue !== undefined &&
          breakdown.finalValue >= item.card.activationValue
      );

    return (
      <div className="fixed inset-0 z-50 bg-[#1a0e06]/82 backdrop-blur-sm flex items-center justify-center p-4">
        <div className="wood-tray rounded-2xl p-2 max-w-xl w-full shadow-2xl">
          <div className="parchment-scroll rounded-xl overflow-hidden">
            <div
              className={`px-4 py-3 border-b-2 border-[#241308] text-[#fff6df] flex items-center justify-between gap-2 ${
                isHarvest
                  ? 'bg-gradient-to-r from-[#17522e] via-[#1f6f3d] to-[#17522e]'
                  : 'bg-gradient-to-r from-[#7c480a] via-[#a66210] to-[#7c480a]'
              }`}
            >
              <div className="flex items-center gap-2">
                {isHarvest ? (
                  <HarvestIcon value={breakdown.finalValue} size={34} />
                ) : (
                  <ProductionIcon value={breakdown.finalValue} size={34} />
                )}
                <div>
                  <h3 className="text-sm font-black">
                    免費{isHarvest ? '收成' : '生產'} · 基礎 {baseValue} → 最終{' '}
                    {breakdown.finalValue}
                  </h3>
                  <div className="text-[10px] opacity-85">來源：{sourceName}</div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMinimized(true)}
                className="px-2.5 py-1 rounded-lg bg-black/25 hover:bg-black/40 border border-[#fde68a]/50 text-[#fff6df] text-[11px] font-black inline-flex items-center gap-1 transition"
                title="暫時隱藏視窗以檢視圖板"
              >
                <EyeOff className="w-3.5 h-3.5" />
                隱藏視窗
              </button>
            </div>

            <div className="p-4 space-y-3">
              {!isMine ? (
                <p className="text-sm font-bold text-[#3a2210] py-5 text-center">
                  正在等待 <strong className="text-[#8c4b0f]">{ownerName}</strong>{' '}
                  執行免費{isHarvest ? '收成' : '生產'}…
                </p>
              ) : (
                <>
                  <div className="flex items-center gap-2 bg-[#efe0bd] border-2 border-[#a88652] rounded-xl p-2.5 text-xs font-bold text-[#2b170a]">
                    <ResourceIcon type="servant" size={24} />
                    <span>補僕人提升點數：</span>
                    <button
                      type="button"
                      onClick={() =>
                        setBonusServants(
                          Math.max(0, bonusServants - breakdown.servantRatio)
                        )
                      }
                      className="p-1 rounded bg-[#e2cca0] border border-[#7c5a34]"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="font-black">
                      {bonusServants} / {me?.resources.servant ?? 0}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setBonusServants(
                          Math.min(
                            me?.resources.servant ?? 0,
                            bonusServants + breakdown.servantRatio
                          )
                        )
                      }
                      className="p-1 rounded bg-[#e2cca0] border border-[#7c5a34]"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="space-y-1.5 text-xs">
                    <div className="font-black text-[#3a2210]">
                      本次將觸發的卡片（啟動點數 ≤ {breakdown.finalValue}）：
                    </div>
                    {eligibleCards.length === 0 ? (
                      <div className="text-[#6d4c2a] font-semibold">
                        無符合點數的卡片，但仍會觸發你的個人獎勵板塊。
                      </div>
                    ) : (
                      <div className="space-y-1.5 max-h-48 overflow-y-auto">
                        {eligibleCards.map(({ card, key }) => {
                          const convertEff = card!.permanentEffects.find(
                            (e) => e.kind === 'convert'
                          );
                          const curChoice =
                            key in bonusProdChoices ? bonusProdChoices[key] : 0;

                          return (
                            <div
                              key={key}
                              className="rounded-lg bg-[#faf1dc] border border-[#c7ab7a] p-2 space-y-1"
                            >
                              <div className="font-black text-[#2b170a]">
                                {card!.name} · 啟動 {card!.activationValue}
                              </div>
                              {!isHarvest &&
                              convertEff &&
                              convertEff.kind === 'convert' ? (
                                <div className="flex flex-wrap gap-1">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setBonusProdChoices({
                                        ...bonusProdChoices,
                                        [key]: null,
                                      })
                                    }
                                    className={`px-2 py-0.5 rounded border text-[11px] font-bold ${
                                      curChoice === null
                                        ? 'bg-[#3b2414] border-[#241308] text-white'
                                        : 'bg-[#efe0bd] border-[#9e7c4c] text-[#5c3917]'
                                    }`}
                                  >
                                    不啟動
                                  </button>
                                  {convertEff.options.map((opt, idx) => (
                                    <button
                                      key={idx}
                                      type="button"
                                      onClick={() =>
                                        setBonusProdChoices({
                                          ...bonusProdChoices,
                                          [key]: idx,
                                        })
                                      }
                                      className={`px-2 py-0.5 rounded border text-[11px] font-bold ${
                                        curChoice === idx
                                          ? 'bg-[#a46310] border-[#452404] text-white'
                                          : 'bg-[#efe0bd] border-[#9e7c4c] text-[#3a2210]'
                                      }`}
                                    >
                                      {opt.label}
                                    </button>
                                  ))}
                                </div>
                              ) : (
                                <div className="text-[11px] font-semibold text-[#5c3f21]">
                                  {card!.description
                                    .replace(/終局/g, '遊戲結束時')
                                    .replace(/(\d+)\s*VP/g, '$1 點勝利點數')}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-between pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setBonusServants(0);
                        setBonusProdChoices({});
                        onDeclinePending();
                      }}
                      className="px-4 py-2 rounded-xl bg-[#e2cca0] hover:bg-[#d4b781] border-2 border-[#6d4c2a] text-xs font-black text-[#3a2210]"
                    >
                      放棄
                    </button>
                    <button
                      type="button"
                      disabled={breakdown.finalValue < 1}
                      onClick={() => {
                        if (isHarvest) {
                          onResolveBonusHarvest({ servantsSpent: bonusServants });
                        } else {
                          onResolveBonusProduction({
                            servantsSpent: bonusServants,
                            productionChoices: bonusProdChoices,
                          });
                        }
                        setBonusServants(0);
                        setBonusProdChoices({});
                      }}
                      className="px-5 py-2 rounded-xl bg-[#1e7a44] hover:bg-[#196638] disabled:opacity-40 border-2 border-[#113d22] text-white font-black text-sm shadow"
                    >
                      確認執行免費{isHarvest ? '收成' : '生產'}
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // 5. 教廷開示彈窗（教廷紅金大教堂風格）
  if (G.phase === 'VATICAN_REPORT') {
    const myVaticanAction = G.pendingActions.find(
      (pa) => pa.type === 'VATICAN_DECISION' && pa.playerId === myPlayerID
    );
    const activeVatican = myVaticanAction ?? pending;
    const vaticanOwnerName =
      G.players[activeVatican.playerId]?.name ?? activeVatican.playerId;
    const requiredFaith = Number(activeVatican.payload.requiredFaith ?? 3);
    const currentFaith = Number(activeVatican.payload.currentFaith ?? 0);
    const vpReward = Number(activeVatican.payload.vpReward ?? 0);
    const currentTile = getExcommunicationById(
      G.excommunicationTiles[G.period - 1]
    );

    return (
      <div className="fixed inset-0 z-50 bg-[#1a0e06]/84 backdrop-blur-sm flex items-center justify-center p-4">
        <div className="wood-tray rounded-2xl p-2 max-w-lg w-full shadow-2xl">
          <div className="parchment-scroll rounded-xl overflow-hidden">
            <div className="bg-gradient-to-r from-[#5e1212] via-[#8c1d18] to-[#5e1212] text-[#fff6df] px-4 py-3 border-b-2 border-[#d4a442] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Church className="w-5 h-5 text-[#fde68a]" />
                <h3 className="text-sm font-black">
                  第 {G.period} 時期教廷開示
                </h3>
              </div>
              <div className="flex items-center gap-2">
                <div className="inline-flex items-center gap-1 text-xs font-black text-[#fde68a]">
                  <span>門檻</span>
                  <ResourceIcon type="faith" value={requiredFaith} size={24} />
                </div>
                <button
                  type="button"
                  onClick={() => setMinimized(true)}
                  className="px-2.5 py-1 rounded-lg bg-[#3b0b08]/80 hover:bg-[#3b0b08] border border-[#facc15]/60 text-[#fef3c7] text-[11px] font-black inline-flex items-center gap-1 transition"
                  title="暫時隱藏視窗以檢視圖板"
                >
                  <EyeOff className="w-3.5 h-3.5" />
                  隱藏視窗
                </button>
              </div>
            </div>

            <div className="p-4 space-y-3">
              {currentTile && (
                <div className="rounded-xl bg-[#fae6dc] border-2 border-[#991b1b] p-3 text-xs space-y-1">
                  <div className="font-black text-[#7f1d1d]">
                    本時期絕罰板塊：{currentTile.name}
                  </div>
                  <p className="font-semibold text-[#3a2210] leading-relaxed">
                    {currentTile.description}
                  </p>
                </div>
              )}

              {!myVaticanAction ? (
                <p className="text-sm font-bold text-[#3a2210] py-4 text-center">
                  正在等待{' '}
                  <strong className="text-[#8c4b0f]">{vaticanOwnerName}</strong>{' '}
                  做出教廷開示決定…
                </p>
              ) : (
                <>
                  <div className="flex items-center justify-center gap-3 py-1 text-sm font-black text-[#2b170a]">
                    <span>你目前持有</span>
                    <ResourceIcon type="faith" value={currentFaith} size={32} />
                    <span>已達教廷門檻，請抉擇：</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() => onVaticanDecision(true)}
                      className="p-3.5 rounded-xl border-2 border-[#166534] bg-[#e2f2e6] hover:bg-[#d1ebd8] text-left space-y-1.5 transition shadow-sm"
                    >
                      <div className="font-black text-sm text-[#14532d] flex items-center justify-between">
                        <span className="inline-flex items-center gap-1">
                          <Award className="w-4 h-4" />
                          支持教會
                        </span>
                        <ResourceIcon type="vp" value={vpReward} size={30} />
                      </div>
                      <p className="text-xs font-semibold text-[#234d31]">
                        信仰點數歸零，立即獲得 {vpReward} 點勝利點數並免受絕罰。
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => onVaticanDecision(false)}
                      className="p-3.5 rounded-xl border-2 border-[#991b1b] bg-[#fce8e6] hover:bg-[#f7d5d1] text-left space-y-1.5 transition shadow-sm"
                    >
                      <div className="font-black text-sm text-[#7f1d1d]">
                        拒絕支持
                      </div>
                      <p className="text-xs font-semibold text-[#5c1c1c]">
                        保留全部 {currentFaith} 點信仰點數，但承受「
                        {currentTile?.name ?? `第 ${G.period} 時期絕罰`}」。
                      </p>
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return null;
};
