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
import { HarvestProductionPanel } from './HarvestProductionPanel';
import { OpponentResponseModal } from './OpponentResponseModal';
import { getCardById } from '../../engine/cards';
import { getExcommunicationById } from '../../engine/excommunications';
import { getLeaderById } from '../../engine/leaders';
import { COUNCIL_PRIVILEGE_OPTIONS } from '../../engine/mockCards';
import { getServantCostMultiplier } from '../../engine/modifiers';
import { CARD_COLORS } from '../../engine/reducers';
import { getSpecialTokenById } from '../../engine/specialTokens';
import type {
  CardColor,
  CardDefinition,
  CostDiscount,
  CouncilPrivilegeOptionId,
  FloorNumber,
  GameState,
  OpponentResponseChoice,
} from '../../engine/types';
import {
  type BonusTowerSelection,
  validateBonusTowerAction,
} from '../../engine/validators';
import { CardVisual } from './CardVisual';
import { ColoredRuleText } from './ColoredRuleText';
import {
  DifferentPrivilegesIcon,
  ImmediateLightningIcon,
  PrivilegeIcon,
  ResourceBundleIcons,
  ResourceIcon,
  SpecialTokenIcon,
  TowerMiniIcon,
} from './icons/GameIcons';

interface ModalsProps {
  G: GameState;
  myPlayerID: string;
  isSpectator?: boolean;
  onChoosePrivilege: (choices: CouncilPrivilegeOptionId[]) => void;
  onChoosePrivilegeWithOptions?: (
    choices: CouncilPrivilegeOptionId[],
    options?: { useMontefeltroBank?: boolean }
  ) => void;
  onResolveBonusTower: (selection: BonusTowerSelection) => void;
  onResolveBonusHarvest: (selection: { servantsSpent: number }) => void;
  onResolveBonusProduction: (selection: {
    servantsSpent: number;
    productionChoices?: Record<string, number | null>;
  }) => void;
  onResolveFreePlayLeader?: (
    leaderId: string,
    options?: { copiedLeaderId?: string }
  ) => void;
  onResolveGonzagaTake?: (
    selection: { color: CardColor; floor: FloorNumber } | null
  ) => void;
  onResolveHorPending?: (payload: Record<string, unknown>) => void;
  onResolveOpponentResponse?: (choice: OpponentResponseChoice) => void;
  onDeclinePending: () => void;
  onUndoMainAction: () => void;
  onVaticanDecision: (supportChurch: boolean) => void;
  onHoverCard?: (card: CardDefinition | null) => void;
  isHost?: boolean;
  rematchBusy?: boolean;
  onCreateRematch?: () => void;
  onJoinRematch?: (matchId: string) => void;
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
  onChoosePrivilegeWithOptions,
  onResolveBonusTower,
  onResolveBonusHarvest,
  onResolveBonusProduction,
  onResolveFreePlayLeader,
  onResolveGonzagaTake,
  onResolveHorPending,
  onResolveOpponentResponse,
  onDeclinePending,
  onUndoMainAction,
  onVaticanDecision,
  onHoverCard,
  isHost = false,
  rematchBusy = false,
  onCreateRematch,
  onJoinRematch,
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
  const [beatriceTokenIdx, setBeatriceTokenIdx] = useState<number>(0);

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
        isHost={isHost}
        isSpectator={isSpectator}
        rematchMatchId={G.rematchMatchId}
        rematchBusy={rematchBusy}
        onCreateRematch={onCreateRematch}
        onJoinRematch={onJoinRematch}
        onLeave={onLeave}
      />
    );
  }

  // 跨玩家互動回應優先渲染（讓被指定對手看到回應視窗，其他玩家看到頂部等待條）
  if (
    G.opponentResponseQueue &&
    G.opponentResponseQueue.length > 0 &&
    onResolveOpponentResponse
  ) {
    return (
      <OpponentResponseModal
        G={G}
        myPlayerID={myPlayerID}
        isSpectator={isSpectator}
        onRespond={onResolveOpponentResponse}
        onHoverCard={onHoverCard}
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
    FREE_PLAY_LEADER: '免費打出領袖卡待選擇',
    REDEEM_SPECIAL_TOKEN_CHOICE: '特殊代幣二選一待決定',
    MONTEFELTRO_PRIVILEGE_CHOICE: '蒙特費爾特羅板塊資源選擇',
    GONZAGA_ROUND_END_TAKE: '貢扎加輪末免費拿卡',
    PAY_SPECIAL_TOKENS_SELECT: '選擇支付之特殊代幣',
    SLOT_SPECIAL_TOKEN: '置放特殊代幣於卡片',
    TAKE_DISCARDED_BASE_CARD: '從基礎棄牌堆免費拿卡',
    ACTIVATE_EXTRA_CARD_FREE: '額外免費啟動卡片',
    TORQUEMADA_DISCARD_CHAR: '托爾克馬達棄置角色卡',
    BRAMANTE_MODE_CHOICE: '布拉曼特選擇生產或收成',
    BEATRICE_EXCHANGE_CHOICE: '貝阿特麗切特殊代幣兌換',
    SLOTTED_TOKEN_CHOICE: '鑲嵌特殊代幣二選一',
    OPPONENT_INTERACTION_WAIT: '等待對手回應互動效果',
    BORROW_OPPONENT_ACTION: '借用對手建築／領地行動',
    DISCARD_OWN_CARD_FOR_VP: '棄置己方卡片換取勝利點數',
    EMPTY_MARKET_OR_PRIVILEGE: '領取空市集格獎勵或議會特權',
    COPY_OWN_TERRITORY_HARVEST: '複製另 1 張己方領地收成',
    KS9_FREE_CHARACTER_FROM_BOARD: '免費從圖板拿取 1 張角色卡',
    COPY_OPPONENT_CHAR_IMMEDIATE: '複製對手角色卡立即效果',
    COPY_OWN_VENTURE_IMMEDIATE: '複製己方投資卡立即效果',
    VISCONTI_ACTIVATE_TOKEN: '啟動維斯孔蒂家族代幣',
    RAFFAELLO_EXCHANGE_CHOICE: '拉斐爾金錢與勝利點數兌換',
  };

  // 觀戰模式下不以全屏彈窗遮擋主桌面，改以頂部輕量浮動狀態條提示目前等待對象
  if (isSpectator) {
    return (
      <div
        style={{ top: 'calc(var(--topbar-h, 44px) + 8px)' }}
        className="fixed inset-x-0 z-30 flex justify-center px-3 pointer-events-none"
      >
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

  // 統一固定於選擇視窗下方的獨立放大眼睛切換鈕（無文字說明，頻繁切換時滑鼠無須移動）
  const floatingToggleBar = (
    <div
      style={{ bottom: 'calc(var(--tray-h, 96px) + 14px)' }}
      className="fixed inset-x-0 z-[65] flex justify-center pointer-events-none"
    >
      <button
        type="button"
        onClick={() => setMinimized((v) => !v)}
        className="pointer-events-auto w-12 h-12 rounded-full bg-[#3f3185] hover:bg-[#31256b] border-2 border-[#f5d380] text-[#fff6df] flex items-center justify-center transition shadow-[0_10px_28px_rgba(12,6,2,0.75)] hover:scale-105 active:scale-95"
        title={
          minimized
            ? '顯示選擇視窗'
            : '隱藏選擇視窗以檢視圖板'
        }
        aria-label={minimized ? '顯示選擇視窗' : '隱藏選擇視窗'}
      >
        {minimized ? (
          <Eye className="w-6 h-6" />
        ) : (
          <EyeOff className="w-6 h-6" />
        )}
      </button>
    </div>
  );

  // 暫時收合檢視圖板模式：不擋主桌面與個人板，隨時可於同一位置一鍵恢復選擇視窗
  if (minimized) {
    return floatingToggleBar;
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
      <>
        {floatingToggleBar}
        <div className="fixed inset-0 z-50 bg-[#1a0e06]/80 backdrop-blur-sm flex items-center justify-center p-3 overflow-y-auto">
        <div className="wood-tray rounded-2xl p-2 max-w-lg w-full shadow-2xl my-auto">
          <div className="parchment-scroll rounded-xl overflow-y-auto max-h-[92dvh]">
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
                    )
                      .filter(
                        (optId) =>
                          (optId !== 'special_token' ||
                            Boolean(G.settings.useHousesOfRenaissance)) &&
                          (optId !== 'faith' || me?.familyTileId !== 'della_scala')
                      )
                      .map((optId) => {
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
                            {optId === 'special_token' ? (
                              <SpecialTokenIcon size={30} count={1} />
                            ) : (
                              <ResourceBundleIcons
                                bundle={opt.reward}
                                size={32}
                                compact
                              />
                            )}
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

                  {/* 蒙特費爾特羅家族：改領取板塊累積之全部木石以取代 1 個議會特權 */}
                  {me?.familyTileId === 'da_montefeltro' &&
                    ((me.montefeltroBank?.wood ?? 0) + (me.montefeltroBank?.stone ?? 0)) > 0 &&
                    count === 1 &&
                    onChoosePrivilegeWithOptions && (
                      <button
                        type="button"
                        onClick={() => {
                          onChoosePrivilegeWithOptions([], { useMontefeltroBank: true });
                          setSelectedPrivileges([]);
                        }}
                        className="w-full py-2 px-3 rounded-xl border-2 border-amber-700 bg-amber-100 hover:bg-amber-200 text-amber-950 text-xs font-black transition"
                      >
                        蒙特費爾特羅能力：改領取板塊全部資源（{me.montefeltroBank?.wood ?? 0} 木頭 ＋ {me.montefeltroBank?.stone ?? 0} 石頭）
                      </button>
                    )}

                  <div className="flex items-center justify-between gap-2 pt-1">
                    <span className="text-xs font-extrabold text-[#5c3917]">
                      已選擇 {selectedPrivileges.length} / {count} 項
                    </span>
                    <div className="flex items-center gap-2">
                      {(canCancelLeaderDiscard ||
                        canCancelLeaderActivate ||
                        G.canUndoMainAction) && (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedPrivileges([]);
                            if (canCancelLeaderDiscard || canCancelLeaderActivate) {
                              onDeclinePending();
                            } else {
                              onUndoMainAction();
                            }
                          }}
                          title={
                            canCancelLeaderActivate
                              ? '取消本次領袖發動並保留使用次數'
                              : canCancelLeaderDiscard
                                ? '取消棄置領袖卡並收回手牌'
                                : '反悔並完整復原本次行動'
                          }
                          className="px-4 py-2 rounded-xl bg-[#e6d3ab] hover:bg-[#d8be89] border-2 border-[#7c5a34] text-[#3a2210] font-black text-sm inline-flex items-center gap-1 transition"
                        >
                          <Undo2 className="w-4 h-4" />
                          {canCancelLeaderActivate
                            ? '取消發動'
                            : canCancelLeaderDiscard
                              ? '取消'
                              : '取消（復原）'}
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
      </>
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
      <>
        {floatingToggleBar}
        <div className="fixed inset-0 z-50 bg-[#1a0e06]/84 backdrop-blur-sm flex items-center justify-center p-2 sm:p-3">
        <div className="wood-tray rounded-2xl p-2 max-w-[1520px] w-[98vw] shadow-2xl">
          <div className="parchment-scroll rounded-xl overflow-hidden max-h-[92dvh] flex flex-col">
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

                  {/* 底部操作列：Undo 置於最左（直接執行不跳確認）、確認置於最右 */}
                  <div className="flex items-center justify-between gap-4 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        if (G.canUndoMainAction) {
                          setBonusTowerPick(null);
                          setBonusServants(0);
                          onHoverCard?.(null);
                          onUndoMainAction();
                        } else {
                          setConfirmDeclineTower(true);
                        }
                      }}
                      className="px-4 py-2 rounded-xl bg-[#e6d3ab] hover:bg-rose-100 border-2 border-[#8c1d18]/60 text-xs font-black text-[#7f1d1d] inline-flex items-center gap-1.5 transition"
                    >
                      <Undo2 className="w-3.5 h-3.5" />
                      {G.canUndoMainAction ? '取消（復原）' : '取消'}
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
                      確認
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>

        {/* 反悔復原（Undo）二次確認視窗 */}
        {confirmDeclineTower && (
          <div className="fixed inset-0 z-[70] bg-[#1a0e06]/78 backdrop-blur-sm flex items-center justify-center p-3 overflow-y-auto">
            <div className="wood-tray rounded-2xl p-2 max-w-md w-full shadow-2xl my-auto">
              <div className="parchment-scroll rounded-xl overflow-y-auto max-h-[90dvh]">
                <div className="bg-gradient-to-r from-[#6b1414] via-[#8c1d18] to-[#6b1414] text-[#fff4d4] px-4 py-3 border-b-2 border-[#3b0b08] flex items-center gap-2">
                  <Undo2 className="w-5 h-5 text-[#fde047] shrink-0" />
                  <h4 className="text-sm font-black tracking-wide">
                    {G.canUndoMainAction
                      ? '確認取消並復原本次行動（Undo）'
                      : '確認取消本次免費拿卡'}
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
                      {G.canUndoMainAction ? '確認復原（Undo）' : '確認取消'}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
      </>
    );
  }

  // 4. 連鎖免費收成 / 免費生產（BONUS_HARVEST / BONUS_PRODUCTION：與一般落子共用 HarvestProductionPanel）
  if (
    pending.type === 'BONUS_HARVEST' ||
    pending.type === 'BONUS_PRODUCTION'
  ) {
    const isHarvest = pending.type === 'BONUS_HARVEST';
    const baseValue = Number(pending.payload.baseValue ?? 1);
    const isLeaderBonus =
      typeof pending.payload.activatedLeaderId === 'string';
    const canUndoBonus = !isLeaderBonus && Boolean(G.canUndoMainAction);

    return (
      <>
        {floatingToggleBar}
        <div className="fixed inset-0 z-50 bg-[#1a0e06]/82 backdrop-blur-sm flex items-center justify-center p-3 overflow-y-auto">
          <div className="max-w-[680px] w-full my-auto">
            <HarvestProductionPanel
              G={G}
              myPlayerID={myPlayerID}
              actionType={isHarvest ? 'harvest' : 'production'}
              mode="bonus"
              title={isHarvest ? '免費收成' : '免費生產'}
              overrideBaseValue={baseValue}
              servantsSpent={bonusServants}
              productionChoices={bonusProdChoices}
              isLeaderBonus={isLeaderBonus}
              canUndo={canUndoBonus}
              onChangeServants={setBonusServants}
              onChangeProductionChoices={setBonusProdChoices}
              onConfirm={(resolvedChoices) => {
                if (isHarvest) {
                  onResolveBonusHarvest({ servantsSpent: bonusServants });
                } else {
                  onResolveBonusProduction({
                    servantsSpent: bonusServants,
                    productionChoices: resolvedChoices,
                  });
                }
                setBonusServants(0);
                setBonusProdChoices({});
              }}
              onCancelOrUndo={() => {
                setBonusServants(0);
                setBonusProdChoices({});
                if (canUndoBonus) {
                  onUndoMainAction();
                } else {
                  onDeclinePending();
                }
              }}
              onHoverCard={onHoverCard}
            />
          </div>
        </div>
      </>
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
      <>
        {floatingToggleBar}
        <div className="fixed inset-0 z-50 bg-[#1a0e06]/84 backdrop-blur-sm flex items-center justify-center p-3 overflow-y-auto">
        <div className="wood-tray rounded-2xl p-2 max-w-lg w-full shadow-2xl my-auto">
          <div className="parchment-scroll rounded-xl overflow-y-auto max-h-[92dvh]">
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
      </>
    );
  }

  // 6. 《文藝復興家族》擴充連鎖彈窗（僅對本人顯示）
  if (isMine && me) {
    if (pending.type === 'FREE_PLAY_LEADER' && onResolveFreePlayLeader) {
      const allowed = pending.payload.allowedLeaderIds as string[] | undefined;
      const playableHand = me.leaders.filter(
        (l) => l.status === 'in_hand' && (!allowed || allowed.includes(l.leaderId))
      );
      return (
        <>
          {floatingToggleBar}
          <div className="fixed inset-0 z-50 bg-[#1a0e06]/80 backdrop-blur-sm flex items-center justify-center p-3">
            <div className="wood-tray rounded-2xl p-2 max-w-lg w-full shadow-2xl">
              <div className="parchment-scroll rounded-xl p-4 space-y-3 max-h-[85dvh] overflow-y-auto">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-black text-[#2b170a]">
                    免費打出領袖卡（無視條件）
                  </h3>
                  {G.canUndoMainAction && (
                    <button
                      type="button"
                      onClick={() => onUndoMainAction()}
                      className="px-2.5 py-1 rounded-lg bg-[#e8d5b0] hover:bg-[#dcc396] text-xs font-black text-[#3a2210] inline-flex items-center gap-1"
                    >
                      <Undo2 className="w-3.5 h-3.5" />
                      取消（復原）
                    </button>
                  )}
                </div>
                <div className="space-y-2">
                  {playableHand.map((inst) => {
                    const def = getLeaderById(inst.leaderId);
                    return (
                      <button
                        key={inst.leaderId}
                        type="button"
                        onClick={() => onResolveFreePlayLeader(inst.leaderId)}
                        className="w-full p-2.5 rounded-xl border-2 border-[#a67c3d] bg-[#fbf1da] hover:bg-[#f2dfba] text-left transition"
                      >
                        <div className="text-xs font-black text-[#2b170a]">
                          {def?.name ?? inst.leaderId}
                        </div>
                        <div className="text-[11px] text-[#5c3c1b] mt-0.5">
                          <ColoredRuleText text={def?.description ?? ''} />
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </>
      );
    }

    if (pending.type === 'GONZAGA_ROUND_END_TAKE' && onResolveGonzagaTake) {
      const options: { color: CardColor; floor: FloorNumber; cardId: string }[] = [];
      for (const color of CARD_COLORS) {
        for (const f of G.towers[color]) {
          if (f.cardId) options.push({ color, floor: f.floor, cardId: f.cardId });
        }
      }
      return (
        <>
          {floatingToggleBar}
          <div className="fixed inset-0 z-50 bg-[#1a0e06]/80 backdrop-blur-sm flex items-center justify-center p-3">
            <div className="wood-tray rounded-2xl p-2 max-w-xl w-full shadow-2xl">
              <div className="parchment-scroll rounded-xl p-4 space-y-3 max-h-[85dvh] overflow-y-auto">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-black text-[#2b170a]">
                    貢扎加輪末能力：花費 7 僕人免費拿取 1 張基礎高塔剩餘卡
                  </h3>
                  <button
                    type="button"
                    onClick={() => onResolveGonzagaTake(null)}
                    className="px-2.5 py-1 rounded-lg bg-[#e8d5b0] hover:bg-[#dcc396] text-xs font-black text-[#3a2210]"
                  >
                    取消（本輪不發動）
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {options.map((opt) => {
                    const card = getCardById(opt.cardId);
                    return (
                      <button
                        key={`${opt.color}_${opt.floor}`}
                        type="button"
                        onClick={() =>
                          onResolveGonzagaTake({ color: opt.color, floor: opt.floor })
                        }
                        className="p-2 rounded-xl border-2 border-[#a67c3d] bg-[#fbf1da] hover:bg-[#f2dfba] text-left transition"
                      >
                        <div className="text-xs font-black text-[#2b170a]">
                          {card?.name ?? opt.cardId}
                        </div>
                        <div className="text-[11px] text-[#5c3c1b]">
                          {card?.description}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </>
      );
    }

    if (onResolveHorPending) {
      if (pending.type === 'BRAMANTE_MODE_CHOICE') {
        return (
          <div className="fixed inset-0 z-50 bg-[#1a0e06]/80 flex items-center justify-center p-3">
            <div className="wood-tray rounded-2xl p-2 max-w-sm w-full shadow-2xl">
              <div className="parchment-scroll rounded-xl p-4 space-y-3 text-center">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-black text-[#2b170a]">
                    布拉曼特專屬行動格（點數 {String(pending.payload.baseValue ?? 1)}）
                  </h3>
                  {G.canUndoMainAction && (
                    <button
                      type="button"
                      onClick={() => onUndoMainAction()}
                      className="px-2.5 py-1 rounded-lg bg-[#e8d5b0] hover:bg-[#dcc396] text-xs font-black text-[#3a2210] inline-flex items-center gap-1 shrink-0"
                    >
                      <Undo2 className="w-3.5 h-3.5" />
                      取消（復原）
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => onResolveHorPending({ mode: 'harvest' })}
                    className="py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-black"
                  >
                    執行收成
                  </button>
                  <button
                    type="button"
                    onClick={() => onResolveHorPending({ mode: 'production' })}
                    className="py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-black"
                  >
                    執行生產
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      }

      if (pending.type === 'BEATRICE_EXCHANGE_CHOICE') {
        const myTokens = me.specialTokens ?? [];
        const safeIdx =
          beatriceTokenIdx >= 0 && beatriceTokenIdx < myTokens.length
            ? beatriceTokenIdx
            : 0;
        return (
          <div className="fixed inset-0 z-50 bg-[#1a0e06]/80 flex items-center justify-center p-3">
            <div className="wood-tray rounded-2xl p-2 max-w-md w-full shadow-2xl">
              <div className="parchment-scroll rounded-xl p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-black text-[#2b170a]">
                    貝阿特麗切：選擇棄置 1 個特殊代幣
                  </h3>
                  <button
                    type="button"
                    onClick={() => {
                      setBeatriceTokenIdx(0);
                      if (G.canUndoMainAction) {
                        onUndoMainAction();
                      } else {
                        onDeclinePending();
                      }
                    }}
                    className="px-2.5 py-1 rounded-lg bg-[#e8d5b0] hover:bg-[#dcc396] text-xs font-black text-[#3a2210] inline-flex items-center gap-1 shrink-0"
                  >
                    <Undo2 className="w-3.5 h-3.5" />
                    取消發動
                  </button>
                </div>
                {myTokens.length > 0 && (
                  <div className="space-y-1 max-h-40 overflow-y-auto">
                    {myTokens.map((tid, idx) => {
                      const def = getSpecialTokenById(tid);
                      const active = idx === safeIdx;
                      return (
                        <button
                          key={`${tid}_${idx}`}
                          type="button"
                          onClick={() => setBeatriceTokenIdx(idx)}
                          className={`w-full px-2.5 py-1.5 rounded-lg border text-left text-xs font-bold transition ${
                            active
                              ? 'bg-[#7c2d12] border-[#fde047] text-white'
                              : 'bg-[#fbf1da] border-[#a67c3d] text-[#2b170a] hover:bg-[#f2dfba]'
                          }`}
                        >
                          {def?.description ?? tid}
                        </button>
                      );
                    })}
                  </div>
                )}
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onResolveHorPending({ choice: 'coins', tokenIndex: safeIdx });
                      setBeatriceTokenIdx(0);
                    }}
                    className="py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-black"
                  >
                    獲得 5 金錢
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onResolveHorPending({ choice: 'vp', tokenIndex: safeIdx });
                      setBeatriceTokenIdx(0);
                    }}
                    className="py-2.5 rounded-xl bg-rose-700 hover:bg-rose-600 text-white text-xs font-black"
                  >
                    獲得 5 勝利點數
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      }

      if (pending.type === 'REDEEM_SPECIAL_TOKEN_CHOICE') {
        const tokenIds = (pending.payload.tokenIds as string[]) ?? [];
        return (
          <div className="fixed inset-0 z-50 bg-[#1a0e06]/80 flex items-center justify-center p-3">
            <div className="wood-tray rounded-2xl p-2 max-w-md w-full shadow-2xl">
              <div className="parchment-scroll rounded-xl p-4 space-y-3">
                <h3 className="text-sm font-black text-[#2b170a]">
                  馬爾西利奧·費奇諾：選擇 1 個特殊代幣保留
                </h3>
                <div className="space-y-2">
                  {tokenIds.map((tid, idx) => (
                    <button
                      key={`${tid}_${idx}`}
                      type="button"
                      onClick={() => onResolveHorPending({ keepIndex: idx })}
                      className="w-full p-2.5 rounded-xl border-2 border-[#a67c3d] bg-[#fbf1da] hover:bg-[#f2dfba] text-left text-xs font-black text-[#2b170a]"
                    >
                      {getSpecialTokenById(tid)?.description ?? tid}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        );
      }

      if (pending.type === 'SLOT_SPECIAL_TOKEN') {
        return (
          <div className="fixed inset-0 z-50 bg-[#1a0e06]/80 flex items-center justify-center p-3">
            <div className="wood-tray rounded-2xl p-2 max-w-md w-full shadow-2xl">
              <div className="parchment-scroll rounded-xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-black text-[#2b170a]">
                    選擇 1 個特殊代幣置於「{String(pending.payload.cardName ?? '')}」
                  </h3>
                  <button
                    type="button"
                    onClick={() => onResolveHorPending({ tokenIndex: -1 })}
                    className="px-2 py-1 rounded bg-[#e8d5b0] hover:bg-[#dcc396] text-xs font-black text-[#3a2210]"
                  >
                    取消（稍後再鑲嵌）
                  </button>
                </div>
                <div className="space-y-1.5">
                  {(me.specialTokens ?? []).map((tid, idx) => (
                    <button
                      key={`${tid}_${idx}`}
                      type="button"
                      onClick={() => onResolveHorPending({ tokenIndex: idx })}
                      className="w-full p-2 rounded-lg border border-[#a67c3d] bg-[#fbf1da] hover:bg-[#f2dfba] text-left text-xs font-bold text-[#2b170a]"
                    >
                      {getSpecialTokenById(tid)?.description ?? tid}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        );
      }

      if (pending.type === 'TAKE_DISCARDED_BASE_CARD') {
        const onlyColor = pending.payload.onlyColor as CardColor | undefined;
        const filteredDiscards = (G.discardedBaseCards ?? []).filter((cid) => {
          const card = getCardById(cid);
          return card && (!onlyColor || card.color === onlyColor);
        });
        const colorName = onlyColor ? TOWER_TITLE[onlyColor].replace('高塔', '卡') : '發展卡';
        return (
          <div className="fixed inset-0 z-50 bg-[#1a0e06]/80 flex items-center justify-center p-3">
            <div className="wood-tray rounded-2xl p-2 max-w-lg w-full shadow-2xl">
              <div className="parchment-scroll rounded-xl p-4 space-y-3 max-h-[82dvh] overflow-y-auto">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-black text-[#2b170a]">
                    從基礎棄牌堆免費拿取 1 張{colorName}
                  </h3>
                  <button
                    type="button"
                    onClick={() =>
                      G.canUndoMainAction
                        ? onUndoMainAction()
                        : onResolveHorPending({ cardId: null })
                    }
                    className="px-2 py-1 rounded bg-[#e8d5b0] hover:bg-[#dcc396] text-xs font-black text-[#3a2210]"
                  >
                    {G.canUndoMainAction ? '取消（復原）' : '取消'}
                  </button>
                </div>
                {filteredDiscards.length === 0 ? (
                  <div className="text-xs text-[#6b451c] text-center py-4">
                    基礎棄牌堆目前沒有符合條件的{colorName}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {filteredDiscards.map((cid) => {
                      const card = getCardById(cid);
                      return (
                        <button
                          key={cid}
                          type="button"
                          onMouseEnter={() => card && onHoverCard?.(card)}
                          onMouseLeave={() => onHoverCard?.(null)}
                          onClick={() => {
                            onHoverCard?.(null);
                            onResolveHorPending({ cardId: cid });
                          }}
                          className="p-2 rounded-lg border border-[#a67c3d] bg-[#fbf1da] hover:bg-[#f2dfba] text-left"
                        >
                          <div className="text-xs font-black text-[#2b170a]">
                            {card?.name ?? cid}
                          </div>
                          <div className="text-[11px] text-[#5c3c1b]">
                            <ColoredRuleText text={card?.description ?? ''} />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      }

      if (pending.type === 'ACTIVATE_EXTRA_CARD_FREE') {
        const targetColor = pending.payload.targetColor as
          | 'building'
          | 'territory'
          | 'building_or_territory';
        const excludeSet = new Set<string>([
          ...(typeof pending.payload.excludeCardId === 'string'
            ? [pending.payload.excludeCardId]
            : []),
          ...(Array.isArray(pending.payload.excludeCardIds)
            ? (pending.payload.excludeCardIds as string[])
            : []),
        ]);
        const rawPool =
          targetColor === 'building_or_territory'
            ? [...me.cards.building, ...me.cards.territory]
            : me.cards[targetColor];
        const candidates = rawPool.filter((id) => !excludeSet.has(id));
        const targetLabel =
          targetColor === 'building_or_territory'
            ? '建築卡或領地卡'
            : targetColor === 'building'
              ? '建築卡'
              : '領地卡';
        return (
          <div className="fixed inset-0 z-50 bg-[#1a0e06]/80 flex items-center justify-center p-3">
            <div className="wood-tray rounded-2xl p-2 max-w-md w-full shadow-2xl">
              <div className="parchment-scroll rounded-xl p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-black text-[#2b170a]">
                    選擇另 1 張{targetLabel}免費啟動
                  </h3>
                  <button
                    type="button"
                    onClick={() =>
                      G.canUndoMainAction
                        ? onUndoMainAction()
                        : onResolveHorPending({ cardId: null })
                    }
                    className="px-2 py-1 rounded bg-[#e8d5b0] hover:bg-[#dcc396] text-xs font-black text-[#3a2210]"
                  >
                    {G.canUndoMainAction ? '取消（復原）' : '取消'}
                  </button>
                </div>
                <div className="space-y-1.5 max-h-64 overflow-y-auto">
                  {candidates.map((cid) => {
                    const card = getCardById(cid);
                    return (
                      <button
                        key={cid}
                        type="button"
                        onMouseEnter={() => card && onHoverCard?.(card)}
                        onMouseLeave={() => onHoverCard?.(null)}
                        onClick={() => {
                          onHoverCard?.(null);
                          onResolveHorPending({ cardId: cid });
                        }}
                        className="w-full p-2 rounded-lg border border-[#a67c3d] bg-[#fbf1da] hover:bg-[#f2dfba] text-left space-y-0.5"
                      >
                        <div className="text-xs font-black text-[#2b170a]">
                          {card?.name ?? cid}
                        </div>
                        {card?.description && (
                          <div className="text-[11px] text-[#5c3c1b] leading-snug">
                            <ColoredRuleText text={card.description} />
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        );
      }

      if (pending.type === 'SLOTTED_TOKEN_CHOICE') {
        const options = (pending.payload.options as Record<string, number>[]) ?? [];
        return (
          <div className="fixed inset-0 z-50 bg-[#1a0e06]/80 flex items-center justify-center p-3">
            <div className="wood-tray rounded-2xl p-2 max-w-sm w-full shadow-2xl">
              <div className="parchment-scroll rounded-xl p-4 space-y-3 text-center">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-black text-[#2b170a]">
                    鑲嵌特殊代幣二選一（{String(pending.payload.sourceName ?? '')}）
                  </h3>
                  {G.canUndoMainAction && (
                    <button
                      type="button"
                      onClick={() => onUndoMainAction()}
                      className="px-2.5 py-1 rounded-lg bg-[#e8d5b0] hover:bg-[#dcc396] text-xs font-black text-[#3a2210] inline-flex items-center gap-1 shrink-0"
                    >
                      <Undo2 className="w-3.5 h-3.5" />
                      取消（復原）
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {options.map((bundle, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => onResolveHorPending({ choiceIndex: idx })}
                      className="py-2.5 px-2 rounded-xl border-2 border-[#a67c3d] bg-[#fbf1da] hover:bg-[#f2dfba] flex items-center justify-center gap-1"
                    >
                      <ResourceBundleIcons bundle={bundle} size={24} compact />
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        );
      }

      if (pending.type === 'TORQUEMADA_DISCARD_CHAR') {
        return (
          <div className="fixed inset-0 z-50 bg-[#1a0e06]/80 flex items-center justify-center p-3">
            <div className="wood-tray rounded-2xl p-2 max-w-md w-full shadow-2xl">
              <div className="parchment-scroll rounded-xl p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-black text-[#2b170a]">
                    托爾克馬達：選擇棄置 1 張角色卡以獲得 3 信仰點數
                  </h3>
                  <button
                    type="button"
                    onClick={() => {
                      if (G.canUndoMainAction) {
                        onUndoMainAction();
                      } else {
                        onDeclinePending();
                      }
                    }}
                    className="px-2.5 py-1 rounded-lg bg-[#e8d5b0] hover:bg-[#dcc396] text-xs font-black text-[#3a2210] inline-flex items-center gap-1 shrink-0"
                  >
                    <Undo2 className="w-3.5 h-3.5" />
                    取消發動
                  </button>
                </div>
                <div className="space-y-1.5">
                  {me.cards.character.map((cid) => (
                    <button
                      key={cid}
                      type="button"
                      onClick={() => onResolveHorPending({ cardId: cid })}
                      className="w-full p-2 rounded-lg border border-[#a67c3d] bg-[#fbf1da] hover:bg-[#f2dfba] text-left text-xs font-bold text-[#2b170a]"
                    >
                      {getCardById(cid)?.name ?? cid}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        );
      }

      // ================= 《帕齊陰謀》與 Kickstarter 單人連鎖彈窗 =================
      if (pending.type === 'VISCONTI_ACTIVATE_TOKEN') {
        const inactive = (me.viscontiTokens ?? []).filter((t) => !t.activated);
        const labelMap: Record<string, string> = {
          visconti_coins: '2 金錢',
          visconti_wood_vp: '1 木頭 ＋ 1 勝利點數',
          visconti_stone_vp: '1 石頭 ＋ 1 勝利點數',
          visconti_faith: '1 信仰點數',
          visconti_mil_serv: '1 軍事點數 ＋ 1 僕人',
        };
        return (
          <div className="fixed inset-0 z-50 bg-[#1a0e06]/80 flex items-center justify-center p-3">
            <div className="wood-tray rounded-2xl p-2 max-w-md w-full shadow-2xl">
              <div className="parchment-scroll rounded-xl p-4 space-y-3">
                <h3 className="text-sm font-black text-[#0c4a6e]">
                  維斯孔蒂家族：選擇啟動 1 枚代幣（同時再次觸發所有已啟動代幣）
                </h3>
                <div className="space-y-1.5">
                  {inactive.map((tok) => (
                    <button
                      key={tok.id}
                      type="button"
                      onClick={() => onResolveHorPending({ tokenId: tok.id })}
                      className="w-full p-2.5 rounded-xl border-2 border-sky-500 bg-sky-50 hover:bg-sky-100 text-left text-xs font-black text-sky-950 transition"
                    >
                      啟動：{labelMap[tok.id] ?? tok.id}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        );
      }

      if (pending.type === 'RAFFAELLO_EXCHANGE_CHOICE') {
        return (
          <div className="fixed inset-0 z-50 bg-[#1a0e06]/80 flex items-center justify-center p-3">
            <div className="wood-tray rounded-2xl p-2 max-w-sm w-full shadow-2xl">
              <div className="parchment-scroll rounded-xl p-4 space-y-3 text-center">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-black text-[#2b170a]">
                    拉斐爾·桑齊奧：選擇兌換方案
                  </h3>
                  <button
                    type="button"
                    onClick={() =>
                      G.canUndoMainAction ? onUndoMainAction() : onDeclinePending()
                    }
                    className="px-2 py-1 rounded bg-[#e8d5b0] hover:bg-[#dcc396] text-xs font-black text-[#3a2210]"
                  >
                    取消
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={me.resources.vp < 1}
                    onClick={() => onResolveHorPending({ mode: 'vp_to_coins' })}
                    className="py-3 px-2 rounded-xl border-2 border-[#a67c3d] bg-[#fbf1da] hover:bg-[#f2dfba] disabled:opacity-40 text-xs font-black text-[#2b170a]"
                  >
                    1 勝利點數 → 3 金錢
                  </button>
                  <button
                    type="button"
                    disabled={me.resources.coin < 1}
                    onClick={() => onResolveHorPending({ mode: 'coin_to_vp' })}
                    className="py-3 px-2 rounded-xl border-2 border-[#a67c3d] bg-[#fbf1da] hover:bg-[#f2dfba] disabled:opacity-40 text-xs font-black text-[#2b170a]"
                  >
                    1 金錢 → 3 勝利點數
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      }

      if (pending.type === 'BORROW_OPPONENT_ACTION') {
        const mode = pending.payload.mode === 'harvest' ? 'harvest' : 'production';
        const baseValue = Number(pending.payload.baseValue ?? 2);
        const opponents = G.turnOrder
          .filter((pid) => pid !== myPlayerID)
          .map((pid) => G.players[pid])
          .filter((opp) =>
            mode === 'production'
              ? opp.cards.building.length > 0
              : opp.cards.territory.length > 0
          );
        return (
          <div className="fixed inset-0 z-50 bg-[#1a0e06]/80 flex items-center justify-center p-3">
            <div className="wood-tray rounded-2xl p-2 max-w-md w-full shadow-2xl">
              <div className="parchment-scroll rounded-xl p-4 space-y-3">
                <h3 className="text-sm font-black text-[#2b170a]">
                  選擇要借用的對手（點數 {baseValue} {mode === 'production' ? '生產' : '收成'}）
                </h3>
                <div className="space-y-2 max-h-72 overflow-y-auto">
                  {opponents.map((opp) => {
                    const cardIds =
                      mode === 'production'
                        ? opp.cards.building
                        : opp.cards.territory;
                    return (
                      <button
                        key={opp.id}
                        type="button"
                        onClick={() =>
                          onResolveHorPending({
                            targetPlayerId: opp.id,
                            servantsSpent: 0,
                          })
                        }
                        className="w-full p-2.5 rounded-xl border border-[#a67c3d] bg-[#fbf1da] hover:bg-[#f2dfba] text-left space-y-1"
                      >
                        <div className="text-xs font-black text-[#2b170a]">
                          {opp.name}（{cardIds.length} 張{mode === 'production' ? '建築' : '領地'}）
                        </div>
                        <div className="text-[11px] text-[#5c3c1b] font-bold">
                          {cardIds
                            .map((cid) => {
                              const c = getCardById(cid);
                              return c ? `${c.name}(${c.activationValue ?? '-'})` : cid;
                            })
                            .join('、')}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        );
      }

      if (pending.type === 'DISCARD_OWN_CARD_FOR_VP') {
        const targetKind = pending.payload.target as 'character' | 'played_leader';
        const vpGain = Number(pending.payload.vp ?? 6);
        return (
          <div className="fixed inset-0 z-50 bg-[#1a0e06]/80 flex items-center justify-center p-3">
            <div className="wood-tray rounded-2xl p-2 max-w-md w-full shadow-2xl">
              <div className="parchment-scroll rounded-xl p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-black text-[#2b170a]">
                    選擇棄置 1 張{targetKind === 'character' ? '角色卡' : '已打出領袖'}以獲得 {vpGain} 勝利點數
                  </h3>
                  <button
                    type="button"
                    onClick={() => onResolveHorPending({ skip: true })}
                    className="px-2 py-1 rounded bg-[#e8d5b0] hover:bg-[#dcc396] text-xs font-black text-[#3a2210]"
                  >
                    不棄置
                  </button>
                </div>
                <div className="space-y-1.5 max-h-64 overflow-y-auto">
                  {targetKind === 'character'
                    ? me.cards.character.map((cid) => (
                        <button
                          key={cid}
                          type="button"
                          onClick={() => onResolveHorPending({ cardId: cid })}
                          className="w-full p-2 rounded-lg border border-[#a67c3d] bg-[#fbf1da] hover:bg-[#f2dfba] text-left text-xs font-bold text-[#2b170a]"
                        >
                          {getCardById(cid)?.name ?? cid}
                        </button>
                      ))
                    : me.leaders
                        .filter((l) => l.status === 'played')
                        .map((l) => (
                          <button
                            key={l.leaderId}
                            type="button"
                            onClick={() => onResolveHorPending({ leaderId: l.leaderId })}
                            className="w-full p-2 rounded-lg border border-[#a67c3d] bg-[#fbf1da] hover:bg-[#f2dfba] text-left text-xs font-bold text-[#2b170a]"
                          >
                            {getLeaderById(l.leaderId)?.name ?? l.leaderId}
                          </button>
                        ))}
                </div>
              </div>
            </div>
          </div>
        );
      }

      if (pending.type === 'EMPTY_MARKET_OR_PRIVILEGE') {
        const maxSlots = G.turnOrder.length >= 4 ? 4 : 2;
        const marketLabels = [
          '市集 1：+5 金錢',
          '市集 2：+5 僕人',
          '市集 3：+3 軍事、+2 金錢',
          '市集 4：+2 不同議會特權',
        ];
        const emptyIndices = Array.from({ length: maxSlots }, (_, i) => i).filter(
          (i) => G.boardSpaces.market[i] === null
        );
        return (
          <div className="fixed inset-0 z-50 bg-[#1a0e06]/80 flex items-center justify-center p-3">
            <div className="wood-tray rounded-2xl p-2 max-w-md w-full shadow-2xl">
              <div className="parchment-scroll rounded-xl p-4 space-y-3">
                <h3 className="text-sm font-black text-[#2b170a]">
                  黑市商行：領取空市集格獎勵 或 1 個議會特權
                </h3>
                <div className="space-y-1.5">
                  {emptyIndices.map((idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => onResolveHorPending({ choice: `market_${idx}` })}
                      className="w-full p-2.5 rounded-xl border border-[#a67c3d] bg-[#fbf1da] hover:bg-[#f2dfba] text-left text-xs font-black text-[#2b170a]"
                    >
                      {marketLabels[idx]}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => onResolveHorPending({ choice: 'privilege' })}
                    className="w-full p-2.5 rounded-xl border-2 border-[#7c2d12] bg-[#fef3c7] hover:bg-[#fde68a] text-left text-xs font-black text-[#7c2d12]"
                  >
                    改領 1 個議會特權
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      }

      if (
        pending.type === 'COPY_OWN_TERRITORY_HARVEST' ||
        pending.type === 'COPY_OPPONENT_CHAR_IMMEDIATE' ||
        pending.type === 'COPY_OWN_VENTURE_IMMEDIATE'
      ) {
        let title = '選擇要複製的卡片';
        let cardIds: string[] = [];
        if (pending.type === 'COPY_OWN_TERRITORY_HARVEST') {
          title = '雙生莊園：選擇複製另 1 張己方領地卡收成效果';
          const ex = pending.payload.excludeCardId as string | undefined;
          cardIds = me.cards.territory.filter((cid) => cid !== ex);
        } else if (pending.type === 'COPY_OWN_VENTURE_IMMEDIATE') {
          title = '遠征紀念堂：選擇複製 1 張己方投資卡立即效果';
          cardIds = me.cards.venture.filter(
            (cid) => (getCardById(cid)?.immediateEffects.length ?? 0) > 0
          );
        } else {
          title = '選擇複製 1 張對手角色卡立即效果';
          const copied = pending.payload.oncePerTurnPerCard
            ? (me.ks11CopiedCardIdsThisTurn ?? [])
            : [];
          for (const pid of G.turnOrder) {
            if (pid === myPlayerID) continue;
            for (const cid of G.players[pid].cards.character) {
              if (copied.includes(cid)) continue;
              const c = getCardById(cid);
              if (
                c &&
                c.immediateEffects.length > 0 &&
                !c.immediateEffects.some(
                  (e) => e.kind === 'copy_opponent_character_immediate'
                )
              ) {
                cardIds.push(cid);
              }
            }
          }
        }
        return (
          <div className="fixed inset-0 z-50 bg-[#1a0e06]/80 flex items-center justify-center p-3">
            <div className="wood-tray rounded-2xl p-2 max-w-md w-full shadow-2xl">
              <div className="parchment-scroll rounded-xl p-4 space-y-3">
                <h3 className="text-sm font-black text-[#2b170a]">{title}</h3>
                <div className="space-y-1.5 max-h-64 overflow-y-auto">
                  {cardIds.map((cid, idx) => {
                    const card = getCardById(cid);
                    return (
                      <button
                        key={`${cid}_${idx}`}
                        type="button"
                        onMouseEnter={() => card && onHoverCard?.(card)}
                        onMouseLeave={() => onHoverCard?.(null)}
                        onClick={() => {
                          onHoverCard?.(null);
                          onResolveHorPending({ cardId: cid });
                        }}
                        className="w-full p-2 rounded-lg border border-[#a67c3d] bg-[#fbf1da] hover:bg-[#f2dfba] text-left space-y-0.5"
                      >
                        <div className="text-xs font-black text-[#2b170a]">
                          {card?.name ?? cid}
                        </div>
                        {card?.description && (
                          <div className="text-[11px] text-[#5c3c1b]">
                            <ColoredRuleText text={card.description} />
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        );
      }

      if (pending.type === 'KS9_FREE_CHARACTER_FROM_BOARD') {
        const floors = G.towers.character.filter((f) => f.cardId !== null);
        return (
          <div className="fixed inset-0 z-50 bg-[#1a0e06]/80 flex items-center justify-center p-3">
            <div className="wood-tray rounded-2xl p-2 max-w-md w-full shadow-2xl">
              <div className="parchment-scroll rounded-xl p-4 space-y-3">
                <h3 className="text-sm font-black text-[#2b170a]">
                  狂熱者小鎮：免費從角色高塔拿取 1 張角色卡（免付塔稅）
                </h3>
                <div className="space-y-1.5">
                  {floors.map((f) => {
                    const card = f.cardId ? getCardById(f.cardId) : undefined;
                    return (
                      <button
                        key={f.floor}
                        type="button"
                        onMouseEnter={() => card && onHoverCard?.(card)}
                        onMouseLeave={() => onHoverCard?.(null)}
                        onClick={() => {
                          onHoverCard?.(null);
                          onResolveHorPending({ floor: f.floor });
                        }}
                        className="w-full p-2 rounded-lg border border-[#a67c3d] bg-[#fbf1da] hover:bg-[#f2dfba] text-left space-y-0.5"
                      >
                        <div className="text-xs font-black text-[#2b170a]">
                          {f.floor} 樓：{card?.name ?? f.cardId}
                        </div>
                        {card?.description && (
                          <div className="text-[11px] text-[#5c3c1b]">
                            <ColoredRuleText text={card.description} />
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        );
      }
    }
  }

  return null;
};
