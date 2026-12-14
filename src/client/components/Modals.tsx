import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Award,
  CheckCircle2,
  Church,
  Eye,
  EyeOff,
  Layers,
  Minus,
  Plus,
  Undo2,
} from 'lucide-react';
import { GameOverCeremony } from './GameOverCeremony';
import { getCardById } from '../../engine/cards';
import { getExcommunicationById } from '../../engine/excommunications';
import { COUNCIL_PRIVILEGE_OPTIONS } from '../../engine/mockCards';
import { calculateActionValue, getServantCostMultiplier } from '../../engine/modifiers';
import { CARD_COLORS } from '../../engine/reducers';
import type {
  CardColor,
  CardDefinition,
  CostDiscount,
  CouncilPrivilegeOptionId,
  FloorNumber,
  GameState,
} from '../../engine/types';
import {
  type BonusTowerSelection,
  validateBonusTowerAction,
} from '../../engine/validators';
import { CardVisual } from './CardVisual';
import {
  DifferentPrivilegesIcon,
  HarvestIcon,
  ImmediateLightningIcon,
  PrivilegeIcon,
  ProductionIcon,
  ResourceBundleIcons,
  ResourceIcon,
  TowerMiniIcon,
} from './icons/GameIcons';

interface ModalsProps {
  G: GameState;
  myPlayerID: string;
  isSpectator?: boolean;
  onChoosePrivilege: (choices: CouncilPrivilegeOptionId[]) => void;
  onResolveBonusTower: (selection: BonusTowerSelection) => void;
  onResolveBonusHarvest: (selection: { servantsSpent: number }) => void;
  onResolveBonusProduction: (selection: {
    servantsSpent: number;
    productionChoices?: Record<string, number | null>;
  }) => void;
  onDeclinePending: () => void;
  onUndoMainAction: () => void;
  onVaticanDecision: (supportChurch: boolean) => void;
  onHoverCard?: (card: CardDefinition | null) => void;
  onLeave: () => void;
}

const TOWER_TITLE: Record<CardColor, string> = {
  territory: '領地高塔',
  character: '角色高塔',
  building: '建築高塔',
  venture: '投資高塔',
};

const TOWER_VELVET: Record<CardColor, string> = {
  territory: '#1f643a',
  character: '#1d4d82',
  building: '#a46b14',
  venture: '#552478',
};

export const Modals: React.FC<ModalsProps> = ({
  G,
  myPlayerID,
  isSpectator = false,
  onChoosePrivilege,
  onResolveBonusTower,
  onResolveBonusHarvest,
  onResolveBonusProduction,
  onDeclinePending,
  onUndoMainAction,
  onVaticanDecision,
  onHoverCard,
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
  const [confirmDeclineTower, setConfirmDeclineTower] =
    useState<boolean>(false);

  const activePendingId = G.pendingActions[0]?.id ?? null;

  // 切換至新的待辦選擇時自動恢復展開，避免玩家漏看新連鎖
  useEffect(() => {
    setMinimized(false);
    setSelectedPrivileges([]);
    setConfirmDeclineTower(false);
  }, [activePendingId]);

  // 1. 遊戲結束逐項結算儀式（動態排行超車 ＋ 羊皮紙完整明細總表）
  if (G.phase === 'GAME_OVER' && G.finalScores) {
    return (
      <GameOverCeremony
        finalScores={G.finalScores}
        players={G.players}
        myPlayerID={myPlayerID}
        onLeave={onLeave}
      />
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

  // 觀戰模式下不以全屏彈窗遮擋主桌面，改以頂部輕量浮動狀態條提示目前等待對象
  if (isSpectator) {
    return (
      <div className="fixed top-[56px] inset-x-0 z-30 flex justify-center px-3 pointer-events-none">
        <div className="wood-tray rounded-full p-1 shadow-[0_10px_28px_rgba(12,6,2,0.65)]">
          <div className="parchment-scroll rounded-full px-4 py-1.5 flex items-center gap-2 text-xs font-black text-[#2b170a]">
            {G.phase === 'VATICAN_REPORT' ? (
              <Church className="w-3.5 h-3.5 text-[#8c1d18] shrink-0" />
            ) : (
              <Eye className="w-3.5 h-3.5 text-[#5b21b6] shrink-0" />
            )}
            <span>
              等待 <strong className="text-[#8c4b0f]">{ownerName}</strong> 處理：
              {pendingTitleMap[pending.type]}
            </span>
          </div>
        </div>
      </div>
    );
  }

  // 行動階段他家玩家的待處理選擇（議會特權、免費高塔／收成／生產、生產轉換）不對其他玩家彈窗，
  // 避免遮蔽圖板與打斷下一動思考（左上角玩家列表已會提示目前行動者）
  if (!isMine && pending.type !== 'VATICAN_DECISION') {
    return null;
  }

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
    const canCancelLeaderActivate =
      isMine && typeof pending.payload.activatedLeaderId === 'string';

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
                      {(canCancelLeaderDiscard || canCancelLeaderActivate) && (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedPrivileges([]);
                            onDeclinePending();
                          }}
                          title={
                            canCancelLeaderActivate
                              ? '取消本次領袖發動並保留使用次數'
                              : '取消棄置領袖卡並收回手牌'
                          }
                          className="px-4 py-2 rounded-xl bg-[#e6d3ab] hover:bg-[#d8be89] border-2 border-[#7c5a34] text-[#3a2210] font-black text-sm inline-flex items-center gap-1 transition"
                        >
                          <Undo2 className="w-4 h-4" />
                          {canCancelLeaderActivate ? '取消發動' : '取消'}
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

  // 3. 連鎖免費高塔拿卡（BONUS_TOWER_ACTION：對齊主圖板四高塔由左到右橫式大圖示卡片）
  if (pending.type === 'BONUS_TOWER_ACTION') {
    const allowedColors = (pending.payload.allowedColors as CardColor[]) ?? [];
    const baseValue = Number(pending.payload.baseValue ?? 1);
    const discount = pending.payload.discount as CostDiscount | undefined;
    const sourceName = String(pending.payload.sourceName ?? '卡片連鎖');
    const isColorAllowed = (c: CardColor) =>
      allowedColors.length === 0 || allowedColors.includes(c);
    const servantRatio = getServantCostMultiplier(G, myPlayerID);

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
      <div className="fixed inset-0 z-50 bg-[#1a0e06]/84 backdrop-blur-sm flex items-center justify-center p-2 sm:p-3">
        <div className="wood-tray rounded-2xl p-2 max-w-[1520px] w-[98vw] shadow-2xl">
          <div className="parchment-scroll rounded-xl overflow-hidden max-h-[92vh] flex flex-col">
            <div className="bg-gradient-to-r from-[#1c4f87] via-[#2563a6] to-[#1c4f87] text-[#fff6df] px-4 py-2.5 border-b-2 border-[#241308] flex flex-wrap items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2">
                <Layers className="w-5 h-5 text-[#fde68a]" />
                <h3 className="text-sm font-black">
                  免費高塔行動 · 基礎點數 {baseValue}
                </h3>
                {discount?.fixed && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#102e52] border border-[#93c5fd]/50 text-[11px] font-black text-[#fde68a]">
                    <span>折抵</span>
                    <ResourceBundleIcons bundle={discount.fixed} size={20} compact />
                  </span>
                )}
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

            <div className="p-3 space-y-2.5 overflow-y-auto">
              {!isMine ? (
                <p className="text-sm font-bold text-[#3a2210] py-6 text-center">
                  正在等待 <strong className="text-[#8c4b0f]">{ownerName}</strong>{' '}
                  選擇免費拿取的高塔發展卡…
                </p>
              ) : (
                <>
                  {/* 四座高塔由左至右完全比照主圖板排列（領地 → 角色 → 建築 → 投資） */}
                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-2 items-start">
                    {CARD_COLORS.map((color) => {
                      const allowed = isColorAllowed(color);
                      const hasTax = G.towers[color].some(
                        (f) => f.worker !== null
                      );
                      return (
                        <div
                          key={color}
                          className={`rounded-xl border-2 border-[#3b2818] overflow-hidden shadow-md transition ${
                            allowed
                              ? ''
                              : 'opacity-35 grayscale-[45%] pointer-events-none'
                          }`}
                        >
                          {/* 塔頂標題列 */}
                          <div className="bg-gradient-to-b from-[#e4d8be] to-[#c2b191] border-b-2 border-[#3b2818] px-2.5 py-1.5 flex items-center justify-between">
                            <span className="inline-flex items-center gap-1.5 text-xs font-black text-[#2b170a]">
                              <TowerMiniIcon color={color} size={18} />
                              <span>{TOWER_TITLE[color]}</span>
                            </span>
                            {hasTax && (
                              <span className="px-1.5 py-0.5 rounded bg-[#991b1b] text-[#fde68a] text-[10px] font-black">
                                塔稅 3 金
                              </span>
                            )}
                          </div>

                          {/* 塔身四層卡位（4F → 1F 等高對齊） */}
                          <div
                            style={{ backgroundColor: TOWER_VELVET[color] }}
                            className="p-1.5 space-y-1.5"
                          >
                            {[...G.towers[color]].reverse().map((floorObj) => {
                              const card = floorObj.cardId
                                ? getCardById(floorObj.cardId)
                                : undefined;
                              const isPicked =
                                bonusTowerPick?.color === color &&
                                bonusTowerPick?.floor === floorObj.floor;

                              // 評估直接可拿或補僕人可拿（作為高亮與自動補僕建議）
                              const checkZero =
                                allowed && card
                                  ? validateBonusTowerAction(
                                      G,
                                      myPlayerID,
                                      { allowedColors, baseValue, discount },
                                      {
                                        color,
                                        floor: floorObj.floor,
                                        servantsSpent: 0,
                                        ventureCostChoice: 'resource',
                                      }
                                    )
                                  : null;
                              const checkZeroMil =
                                allowed &&
                                card &&
                                card.militaryRequirement !== undefined
                                  ? validateBonusTowerAction(
                                      G,
                                      myPlayerID,
                                      { allowedColors, baseValue, discount },
                                      {
                                        color,
                                        floor: floorObj.floor,
                                        servantsSpent: 0,
                                        ventureCostChoice: 'military',
                                      }
                                    )
                                  : null;
                              const canTakeZero = Boolean(
                                checkZero?.isValid || checkZeroMil?.isValid
                              );
                              const baseValForFloor =
                                checkZero?.actionValueBreakdown.finalValue ??
                                baseValue;
                              const pointsShort = Math.max(
                                0,
                                floorObj.requiredValue - baseValForFloor
                              );
                              const minServantsNeeded =
                                pointsShort * servantRatio;
                              const canTakeWithServants =
                                allowed &&
                                Boolean(card) &&
                                !canTakeZero &&
                                minServantsNeeded > 0 &&
                                minServantsNeeded <=
                                  (me?.resources.servant ?? 0);

                              return (
                                <div
                                  key={floorObj.floor}
                                  role={allowed && card ? 'button' : undefined}
                                  tabIndex={allowed && card ? 0 : -1}
                                  onClick={() => {
                                    if (!allowed || !card) return;
                                    setBonusTowerPick({
                                      color,
                                      floor: floorObj.floor,
                                    });
                                    setBonusServants(
                                      canTakeZero
                                        ? 0
                                        : canTakeWithServants
                                        ? minServantsNeeded
                                        : 0
                                    );
                                    if (
                                      checkZeroMil?.isValid &&
                                      !checkZero?.isValid
                                    ) {
                                      setBonusVentureChoice('military');
                                    } else {
                                      setBonusVentureChoice('resource');
                                    }
                                  }}
                                  onKeyDown={(e) => {
                                    if (
                                      allowed &&
                                      card &&
                                      (e.key === 'Enter' || e.key === ' ')
                                    ) {
                                      e.preventDefault();
                                      setBonusTowerPick({
                                        color,
                                        floor: floorObj.floor,
                                      });
                                    }
                                  }}
                                  className={`rounded-lg flex items-stretch gap-1 h-[98px] transition relative ${
                                    !card
                                      ? 'opacity-55'
                                      : isPicked
                                      ? 'ring-4 ring-[#facc15] shadow-[0_0_20px_rgba(250,204,21,0.7)] cursor-pointer'
                                      : canTakeZero
                                      ? 'ring-2 ring-emerald-400/90 hover:ring-3 hover:ring-[#fde047] cursor-pointer'
                                      : canTakeWithServants
                                      ? 'ring-2 ring-amber-400/90 hover:ring-3 hover:ring-[#fde047] cursor-pointer'
                                      : 'opacity-70 hover:opacity-95 cursor-pointer'
                                  }`}
                                >
                                  {card ? (
                                    <CardVisual
                                      card={card}
                                      variant="tower"
                                      onHover={onHoverCard}
                                    />
                                  ) : (
                                    <div className="flex-1 h-[98px] rounded-md border-2 border-dashed border-[#ead7b0]/40 bg-black/20 flex items-center justify-center text-[11px] text-[#f5e7c7]/55 italic">
                                      已被拿取
                                    </div>
                                  )}

                                  {/* 右側石砌點數台（含 3F/4F 閃電樓層獎勵與需求點數） */}
                                  <div className="w-[48px] shrink-0 h-[98px] rounded-md bg-gradient-to-b from-[#e5d8bc] to-[#c4b18e] border-2 border-[#3a2313] flex flex-col items-center justify-between py-1 px-0.5 shadow-inner relative">
                                    <div className="h-[32px] flex items-center justify-center">
                                      {floorObj.floorBonus ? (
                                        <span className="inline-flex items-center justify-center gap-0.5">
                                          <ImmediateLightningIcon size={15} />
                                          <ResourceBundleIcons
                                            bundle={floorObj.floorBonus}
                                            size={26}
                                            compact
                                          />
                                        </span>
                                      ) : (
                                        <span className="text-[10px] font-extrabold text-[#6b4f30]/75">
                                          {floorObj.floor}F
                                        </span>
                                      )}
                                    </div>

                                    <div
                                      className={`w-10 h-10 rounded-full border-2 shadow-inner flex items-center justify-center text-[15px] font-black ${
                                        isPicked
                                          ? 'bg-[#fde047] border-[#92400e] text-[#2b170a]'
                                          : 'bg-[#b5a17d] border-[#4d341c] text-[#2b170a]'
                                      }`}
                                    >
                                      {floorObj.requiredValue}
                                    </div>

                                    {allowed && card && (
                                      <div className="absolute -bottom-1.5 right-0.5 z-10 pointer-events-none">
                                        {isPicked ? (
                                          <span className="px-1.5 py-0.5 rounded bg-[#facc15] border border-[#422006] text-[#2b170a] text-[9px] font-black shadow">
                                            已選
                                          </span>
                                        ) : canTakeZero ? (
                                          <span className="px-1.5 py-0.5 rounded bg-emerald-600 border border-[#173d24] text-white text-[9px] font-extrabold shadow">
                                            可拿
                                          </span>
                                        ) : canTakeWithServants ? (
                                          <span className="px-1.5 py-0.5 rounded bg-amber-400 border border-[#5c3605] text-[#2b170a] text-[9px] font-extrabold shadow">
                                            +{minServantsNeeded}僕
                                          </span>
                                        ) : null}
                                      </div>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* 僕人加點與紫卡雙付款調整 */}
                  <div className="flex flex-wrap items-center justify-between gap-3 bg-[#efe0bd] border-2 border-[#a88652] rounded-xl p-2.5 text-xs font-bold text-[#2b170a]">
                    <div className="flex flex-wrap items-center gap-3">
                      <div className="flex items-center gap-2">
                        <ResourceIcon type="servant" size={24} />
                        <span>補僕人加點：</span>
                        <button
                          type="button"
                          onClick={() =>
                            setBonusServants(
                              Math.max(0, bonusServants - servantRatio)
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
                          disabled={
                            bonusServants + servantRatio >
                            (me?.resources.servant ?? 0)
                          }
                          onClick={() => {
                            const next = bonusServants + servantRatio;
                            if (next <= (me?.resources.servant ?? 0)) {
                              setBonusServants(next);
                            }
                          }}
                          className="p-1 rounded bg-[#e2cca0] border border-[#7c5a34] disabled:opacity-40"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {pickedCard && (
                        <span className="px-2.5 py-1 rounded-lg bg-[#faf1dc] border border-[#bfa06e] text-xs font-black text-[#2b170a]">
                          已選：{pickedCard.name}
                          {currentValidation
                            ? ` · 最終點數 ${currentValidation.actionValueBreakdown.finalValue}`
                            : ''}
                        </span>
                      )}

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
                  </div>

                  {currentValidation && !currentValidation.isValid && (
                    <div className="rounded-lg bg-rose-100 border-2 border-rose-700 p-2.5 text-xs font-bold text-rose-900 flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{currentValidation.reasons.join('；')}</span>
                    </div>
                  )}

                  {/* 底部操作列：反悔復原（Undo）置於最左、確認拿取置於最右，拉開距離避免誤觸 */}
                  <div className="flex items-center justify-between gap-4 pt-1">
                    <button
                      type="button"
                      onClick={() => setConfirmDeclineTower(true)}
                      className="px-4 py-2 rounded-xl bg-[#e6d3ab] hover:bg-rose-100 border-2 border-[#8c1d18]/60 text-xs font-black text-[#7f1d1d] inline-flex items-center gap-1.5 transition"
                    >
                      <Undo2 className="w-3.5 h-3.5" />
                      {G.canUndoMainAction ? '反悔復原（Undo）' : '放棄本次免費拿卡'}
                    </button>

                    <button
                      type="button"
                      disabled={!currentValidation?.isValid || !bonusTowerPick}
                      onClick={() => {
                        if (!bonusTowerPick) return;
                        onHoverCard?.(null);
                        onResolveBonusTower({
                          color: bonusTowerPick.color,
                          floor: bonusTowerPick.floor,
                          servantsSpent: bonusServants,
                          ventureCostChoice: bonusVentureChoice,
                        });
                        setBonusTowerPick(null);
                        setBonusServants(0);
                      }}
                      className="px-6 py-2 rounded-xl bg-[#1d5fa7] hover:bg-[#174d8a] disabled:opacity-40 border-2 border-[#0e2d52] text-white font-black text-sm shadow-md transition"
                    >
                      確認免費拿取
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>

        {/* 反悔復原（Undo）二次確認視窗 */}
        {confirmDeclineTower && (
          <div className="fixed inset-0 z-[70] bg-[#1a0e06]/78 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="wood-tray rounded-2xl p-2 max-w-md w-full shadow-2xl">
              <div className="parchment-scroll rounded-xl overflow-hidden">
                <div className="bg-gradient-to-r from-[#6b1414] via-[#8c1d18] to-[#6b1414] text-[#fff4d4] px-4 py-3 border-b-2 border-[#3b0b08] flex items-center gap-2">
                  <Undo2 className="w-5 h-5 text-[#fde047] shrink-0" />
                  <h4 className="text-sm font-black tracking-wide">
                    {G.canUndoMainAction
                      ? '確認反悔並復原本次行動（Undo）'
                      : '確認放棄本次免費拿卡'}
                  </h4>
                </div>
                <div className="p-4 space-y-4">
                  {G.canUndoMainAction ? (
                    <p className="text-xs font-bold text-[#3a2210] leading-relaxed">
                      確定要反悔並完整復原這次購買「{sourceName}」的行動嗎？系統將把該張卡牌放回原高塔樓層、退還所有支付的資源／塔稅／墊點僕人、扣除已發放的立即獎勵與特權，並將家族成員退回手中讓你重新決策。
                    </p>
                  ) : (
                    <p className="text-xs font-bold text-[#3a2210] leading-relaxed">
                      確定要放棄這次「{sourceName}」觸發的免費高塔行動（基礎點數{' '}
                      {baseValue}）嗎？放棄後將直接結束此連鎖機會，無法復原。
                    </p>
                  )}
                  <div className="flex items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => setConfirmDeclineTower(false)}
                      className="px-4 py-2 rounded-xl bg-[#e6d3ab] hover:bg-[#d8be89] border-2 border-[#7c5a34] text-xs font-black text-[#3a2210] transition"
                    >
                      返回繼續選擇
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmDeclineTower(false);
                        setBonusTowerPick(null);
                        setBonusServants(0);
                        onHoverCard?.(null);
                        if (G.canUndoMainAction) {
                          onUndoMainAction();
                        } else {
                          onDeclinePending();
                        }
                      }}
                      className="px-4 py-2 rounded-xl bg-[#991b1b] hover:bg-[#7f1d1d] border-2 border-[#450a0a] text-xs font-black text-white shadow transition"
                    >
                      {G.canUndoMainAction ? '確認復原（Undo）' : '確認放棄'}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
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
                      disabled={
                        bonusServants + breakdown.servantRatio >
                        (me?.resources.servant ?? 0)
                      }
                      onClick={() => {
                        const next = bonusServants + breakdown.servantRatio;
                        if (next <= (me?.resources.servant ?? 0)) {
                          setBonusServants(next);
                        }
                      }}
                      className="p-1 rounded bg-[#e2cca0] border border-[#7c5a34] disabled:opacity-40"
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
                      title={
                        typeof pending.payload.activatedLeaderId === 'string'
                          ? '取消本次領袖發動並保留本輪使用次數'
                          : undefined
                      }
                      className="px-4 py-2 rounded-xl bg-[#e2cca0] hover:bg-[#d4b781] border-2 border-[#6d4c2a] text-xs font-black text-[#3a2210] inline-flex items-center gap-1.5 transition"
                    >
                      {typeof pending.payload.activatedLeaderId === 'string' ? (
                        <>
                          <Undo2 className="w-3.5 h-3.5" />
                          取消發動
                        </>
                      ) : (
                        '放棄'
                      )}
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

  // 5. 教廷開示彈窗（教廷紅金大教堂風格；僅對尚待抉擇的本人顯示，其他人不跳等待視窗遮擋圖板）
  if (G.phase === 'VATICAN_REPORT') {
    const myVaticanAction = G.pendingActions.find(
      (pa) => pa.type === 'VATICAN_DECISION' && pa.playerId === myPlayerID
    );
    if (!myVaticanAction) {
      return null;
    }
    const requiredFaith = Number(myVaticanAction.payload.requiredFaith ?? 3);
    const currentFaith = Number(myVaticanAction.payload.currentFaith ?? 0);
    const vpReward = Number(myVaticanAction.payload.vpReward ?? 0);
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
            </div>
          </div>
        </div>
      </div>
    );
  }

  return null;
};
