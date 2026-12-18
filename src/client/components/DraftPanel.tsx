import React, { useEffect } from 'react';
import { motion } from 'framer-motion';
import {
  AlertCircle,
  CheckCircle2,
  Minus,
  Plus,
  Sparkles,
  Wand2,
  X,
} from 'lucide-react';
import { getCardById } from '../../engine/cards';
import { RESOURCE_LABELS } from '../../engine/mockCards';
import { simulateAction } from '../../engine/simulator';
import { getSpecialTokenById } from '../../engine/specialTokens';
import type {
  ActionDraft,
  CardDefinition,
  GameState,
  ResourceBundle,
  ResourceType,
} from '../../engine/types';
import { makeHypotheticalMyTurnState } from '../preMove';
import { HarvestProductionPanel } from './HarvestProductionPanel';
import {
  FamilyPawn,
  ResourceBundleIcons,
  ResourceIcon,
  SpecialTokenIcon,
} from './icons/GameIcons';
import { formatResourceBundle } from './uiHelpers';

interface DraftPanelProps {
  G: GameState;
  myPlayerID: string;
  draft: ActionDraft;
  isPreMoveMode?: boolean;
  onChangeDraft: (next: ActionDraft) => void;
  onCancel: () => void;
  onConfirm: (overrideDraft?: ActionDraft) => void;
  onHoverCard?: (card: CardDefinition | null) => void;
}

const TOWER_NAME: Record<string, string> = {
  territory: '領地高塔',
  character: '角色高塔',
  building: '建築高塔',
  venture: '投資高塔',
  special: '特殊高塔',
};

function getTargetTitle(G: GameState, draft: ActionDraft): string {
  const { target } = draft;
  switch (target.type) {
    case 'tower': {
      const cardId =
        target.color === 'special'
          ? G.specialTower?.[target.floor - 1]?.cardId
          : G.towers[target.color][target.floor - 1]?.cardId;
      const card = cardId ? getCardById(cardId) : undefined;
      return `${TOWER_NAME[target.color] ?? '高塔'} ${target.floor}F${
        card ? ` · ${card.name}` : ''
      }`;
    }
    case 'harvest':
      return target.isMulti ? '收成大拱門 · 點數 -3' : '收成單人格';
    case 'production':
      return target.isMulti ? '生產大拱門 · 點數 -3' : '生產單人格';
    case 'market':
      return `市集第 ${target.slotIndex + 1} 格`;
    case 'council':
      return '議會宮殿';
    case 'leader_space':
      return `領袖專屬行動格`;
  }
}

export const DraftPanel: React.FC<DraftPanelProps> = ({
  G,
  myPlayerID,
  draft,
  isPreMoveMode = false,
  onChangeDraft,
  onCancel,
  onConfirm,
  onHoverCard,
}) => {
  const me = G.players[myPlayerID];
  const evalState = isPreMoveMode
    ? makeHypotheticalMyTurnState(G, myPlayerID)
    : G;
  const sim = simulateAction(evalState, myPlayerID, draft);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onCancel();
      } else if (e.key === 'Enter' && sim.isValid) {
        e.preventDefault();
        onConfirm();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onCancel, onConfirm, sim.isValid]);

  if (!me) return null;

  // 收成／生產一般放棋改用與免費收成／生產統一的圖 1 融合版 HarvestProductionPanel
  if (draft.target.type === 'harvest' || draft.target.type === 'production') {
    const isHarvest = draft.target.type === 'harvest';
    const isMulti = draft.target.isMulti;
    const panelTitle = isHarvest
      ? isMulti
        ? '收成大拱門'
        : '收成單人格'
      : isMulti
        ? '生產大拱門'
        : '生產單人格';
    const externalErrors = sim.blockingReasons.filter(
      (r) => !r.includes('點數不足')
    );

    return (
      <div
        style={{ bottom: 'calc(var(--tray-h, 96px) + 8px)' }}
        className="fixed inset-x-0 z-40 flex justify-center px-3 pointer-events-none"
      >
        <motion.section
          initial={{ opacity: 0, y: 14, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 14, scale: 0.98 }}
          transition={{ type: 'spring', stiffness: 360, damping: 28 }}
          className="pointer-events-auto w-[min(680px,100%)]"
        >
          <HarvestProductionPanel
            G={evalState}
            myPlayerID={myPlayerID}
            actionType={draft.target.type}
            mode="draft"
            title={panelTitle}
            isMulti={isMulti}
            workerColor={draft.workerColor}
            servantsSpent={draft.servantsSpent}
            productionChoices={draft.productionChoices ?? {}}
            externalErrors={externalErrors}
            onChangeServants={(nextServants) =>
              onChangeDraft({ ...draft, servantsSpent: nextServants })
            }
            onChangeProductionChoices={(nextChoices) =>
              onChangeDraft({ ...draft, productionChoices: nextChoices })
            }
            onConfirm={(resolvedChoices) =>
              onConfirm({
                ...draft,
                productionChoices: isHarvest ? undefined : resolvedChoices,
              })
            }
            onCancelOrUndo={onCancel}
            onHoverCard={onHoverCard}
          />
        </motion.section>
      </div>
    );
  }

  const { actionValueBreakdown: bd } = sim;

  const targetCard =
    draft.target.type === 'tower'
      ? (() => {
          const cid =
            draft.target.color === 'special'
              ? G.specialTower?.[draft.target.floor - 1]?.cardId
              : G.towers[draft.target.color][draft.target.floor - 1]?.cardId;
          return cid ? getCardById(cid) : undefined;
        })()
      : undefined;

  const hasDualVentureCost = Boolean(
    targetCard &&
      targetCard.ventureCostMode !== 'both' &&
      targetCard.cost &&
      Object.values(targetCard.cost).some((v) => v && v > 0) &&
      targetCard.militaryRequirement !== undefined &&
      targetCard.militaryCost !== undefined
  );

  const handleToggleFlexibleDiscount = (res: ResourceType, maxAmt: number) => {
    const current: ResourceBundle = { ...(draft.discountAllocations ?? {}) };
    const currentTotal = Object.values(current).reduce(
      (sum, v) => sum + (v ?? 0),
      0
    );
    const curVal = current[res] ?? 0;

    if (curVal > 0) {
      current[res] = curVal - 1;
      if (current[res] === 0) delete current[res];
    } else if (currentTotal < maxAmt) {
      current[res] = curVal + 1;
    } else {
      onChangeDraft({
        ...draft,
        discountAllocations: { [res]: 1 },
      });
      return;
    }
    onChangeDraft({
      ...draft,
      discountAllocations: current,
    });
  };

  return (
    <div
      style={{ bottom: 'calc(var(--tray-h, 96px) + 8px)' }}
      className="fixed inset-x-0 z-40 flex justify-center px-3 pointer-events-none"
    >
      <motion.section
        initial={{ opacity: 0, y: 14, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 14, scale: 0.98 }}
        transition={{ type: 'spring', stiffness: 360, damping: 28 }}
        className="pointer-events-auto wood-tray w-[min(980px,100%)] rounded-2xl p-1.5 shadow-2xl"
      >
        <div
          style={{
            maxHeight:
              'calc(100dvh - var(--topbar-h, 44px) - var(--tray-h, 80px) - 24px)',
          }}
          className="parchment-scroll rounded-xl p-2.5 space-y-2 overflow-y-auto"
        >
      {/* 標題列 */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#b59460] pb-1.5">
        <div className="flex items-center gap-2.5">
          <FamilyPawn
            playerColor={me.color}
            workerColor={draft.workerColor}
            value={bd.finalValue}
            size="sm"
          />
          <div>
            <div className="flex items-center gap-1.5 text-[#2b170a] font-extrabold text-sm sm:text-base">
              <Wand2 className="w-4 h-4 text-[#8c4b0f]" />
              <span>落子確認：{getTargetTitle(G, draft)}</span>
            </div>
            <div className="text-[11px] text-[#6d4c2a] font-semibold">
              按 Enter 確認落子 ｜ 按 Esc 取消讓棋子彈回木盤
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={onCancel}
          className="p-1 rounded hover:bg-[#dec799] text-[#5e3f21]"
          title="取消預演"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
        {/* 左欄：行動點數拆解 ＋ 僕人微調 */}
        <div className="rounded-lg bg-[#f8eed6] border-2 border-[#9e7c4c] p-2.5 space-y-2">
          <div className="text-xs font-extrabold text-[#5c3917]">
            行動點數公式
          </div>
          <div className="text-xs space-y-1 text-[#2c1a0e] font-medium">
            <div className="flex justify-between">
              <span>基礎骰值</span>
              <span className="font-mono font-extrabold">{bd.baseDie}</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="inline-flex items-center gap-1">
                <span>僕人加點</span>
                <ResourceIcon type="servant" size={13} />
                <span className="text-[10px] text-[#6d4c2a]">
                  ({draft.servantsSpent}僕{bd.servantRatio > 1 ? ` ${bd.servantRatio}:1` : ''})
                </span>
              </span>
              <span className="font-mono font-extrabold text-[#6b21a8]">
                +{bd.servants}
              </span>
            </div>
            {bd.modifiers.map((m, idx) => (
              <div key={idx} className="flex justify-between">
                <span className="text-[#614223]">{m.source}</span>
                <span
                  className={`font-mono font-extrabold ${
                    m.delta >= 0 ? 'text-emerald-700' : 'text-rose-700'
                  }`}
                >
                  {m.delta >= 0 ? `+${m.delta}` : m.delta}
                </span>
              </div>
            ))}
            <div className="flex justify-between border-t border-[#bfa06e] pt-1 font-extrabold text-sm">
              <span>最終 / 需求</span>
              <span
                className={
                  bd.finalValue >= bd.requiredValue
                    ? 'text-emerald-700'
                    : 'text-rose-700'
                }
              >
                {bd.finalValue} / {bd.requiredValue}
              </span>
            </div>
          </div>

          <div className="pt-1 flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() =>
                onChangeDraft({
                  ...draft,
                  servantsSpent: Math.max(
                    0,
                    draft.servantsSpent - bd.servantRatio
                  ),
                })
              }
              disabled={draft.servantsSpent <= 0}
              className="p-1.5 rounded bg-[#e5d1a6] hover:bg-[#d8be88] disabled:opacity-40 border border-[#7c5a34] text-[#2b170a]"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <span className="inline-flex items-center gap-1 text-xs font-extrabold px-2 py-1 rounded bg-[#efe0bd] border border-[#8b6840] text-[#2b170a]">
              <ResourceIcon type="servant" size={14} />
              {draft.servantsSpent} / {me.resources.servant}
            </span>
            <button
              type="button"
              onClick={() =>
                onChangeDraft({
                  ...draft,
                  servantsSpent: Math.min(
                    me.resources.servant,
                    draft.servantsSpent + bd.servantRatio
                  ),
                })
              }
              disabled={
                draft.servantsSpent + bd.servantRatio > me.resources.servant
              }
              className="p-1.5 rounded bg-[#e5d1a6] hover:bg-[#d8be88] disabled:opacity-40 border border-[#7c5a34] text-[#2b170a]"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>

            {sim.minServantsNeeded !== null &&
              sim.minServantsNeeded !== draft.servantsSpent && (
                <button
                  type="button"
                  onClick={() =>
                    onChangeDraft({
                      ...draft,
                      servantsSpent: sim.minServantsNeeded!,
                    })
                  }
                  className="px-2 py-1 rounded bg-[#c9881b] hover:bg-[#b57612] text-white font-extrabold text-[11px] border border-[#5c3605]"
                >
                  補到剛好 ({sim.minServantsNeeded}僕)
                </button>
              )}
          </div>
        </div>

        {/* 中欄：付款方式／折扣／生產轉換 */}
        <div className="rounded-lg bg-[#f8eed6] border-2 border-[#9e7c4c] p-2.5 space-y-2">
          <div className="text-xs font-extrabold text-[#5c3917]">
            付款與轉換選項
          </div>

          {draft.target.type === 'tower' && targetCard && (
            <div className="space-y-2 text-xs">
              <div className="flex flex-wrap items-center gap-1.5 text-[#3a2210] font-semibold">
                <span>需支付：</span>
                <ResourceBundleIcons
                  bundle={sim.totalCost}
                  size={26}
                  emptyText="免費"
                />
                {sim.towerTax > 0 && (
                  <span className="text-[10px] text-[#991b1b] font-extrabold">
                    含 3 金塔稅
                  </span>
                )}
              </div>

              {hasDualVentureCost && (
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      onChangeDraft({ ...draft, ventureCostChoice: 'resource' })
                    }
                    className={`px-2 py-1.5 rounded border text-[11px] font-extrabold ${
                      (draft.ventureCostChoice ?? 'resource') === 'resource'
                        ? 'bg-[#57227d] border-[#2e104d] text-white'
                        : 'bg-[#efe0bd] border-[#8b6840] text-[#3a2210]'
                    }`}
                  >
                    資源：{formatResourceBundle(targetCard.cost)}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onChangeDraft({ ...draft, ventureCostChoice: 'military' })
                    }
                    className={`px-2 py-1.5 rounded border text-[11px] font-extrabold ${
                      draft.ventureCostChoice === 'military'
                        ? 'bg-[#57227d] border-[#2e104d] text-white'
                        : 'bg-[#efe0bd] border-[#8b6840] text-[#3a2210]'
                    }`}
                  >
                    軍事：需{targetCard.militaryRequirement} 付
                    {targetCard.militaryCost}
                  </button>
                </div>
              )}

              {/* #141 雙費擇一：以資源支付 或 以特殊代幣支付 */}
              {targetCard.specialTokenCostMode === 'either' &&
                targetCard.specialTokenCost &&
                targetCard.specialTokenCost > 0 && (
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        onChangeDraft({
                          ...draft,
                          specialTokenCostChoice: 'resource',
                          selectedSpecialTokenIndices: undefined,
                        })
                      }
                      className={`px-2 py-1.5 rounded border text-[11px] font-extrabold ${
                        (draft.specialTokenCostChoice ?? 'resource') === 'resource'
                          ? 'bg-[#57227d] border-[#2e104d] text-white'
                          : 'bg-[#efe0bd] border-[#8b6840] text-[#3a2210]'
                      }`}
                    >
                      資源：{formatResourceBundle(targetCard.cost)}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onChangeDraft({
                          ...draft,
                          specialTokenCostChoice: 'tokens',
                        })
                      }
                      className={`px-2 py-1.5 rounded border text-[11px] font-extrabold inline-flex items-center justify-center gap-1 ${
                        draft.specialTokenCostChoice === 'tokens'
                          ? 'bg-[#57227d] border-[#2e104d] text-white'
                          : 'bg-[#efe0bd] border-[#8b6840] text-[#3a2210]'
                      }`}
                    >
                      <SpecialTokenIcon size={16} />
                      <span>付 {targetCard.specialTokenCost} 特殊代幣</span>
                    </button>
                  </div>
                )}

              {/* 支付特殊代幣自選介面（#127 或 #141 選代幣支付） */}
              {targetCard.specialTokenCost &&
                targetCard.specialTokenCost > 0 &&
                (targetCard.specialTokenCostMode !== 'either' ||
                  draft.specialTokenCostChoice === 'tokens') &&
                (me.specialTokens?.length ?? 0) > 0 && (
                  <div className="rounded-lg bg-[#efe0bd] border border-[#b99558] p-2 space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] font-black text-[#5c3010]">
                      <span>
                        選擇要支付的 {targetCard.specialTokenCost} 個特殊代幣
                      </span>
                      <span className="text-[10px] text-[#7c3f0c]">
                        已選 {draft.selectedSpecialTokenIndices?.length ?? 0}/
                        {targetCard.specialTokenCost}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1 max-h-24 overflow-y-auto">
                      {(me.specialTokens ?? []).map((tid, idx) => {
                        const chosen = (
                          draft.selectedSpecialTokenIndices ?? []
                        ).includes(idx);
                        const def = getSpecialTokenById(tid);
                        return (
                          <button
                            key={`${tid}_${idx}`}
                            type="button"
                            onClick={() => {
                              const prev = draft.selectedSpecialTokenIndices ?? [];
                              let next: number[];
                              if (chosen) {
                                next = prev.filter((i) => i !== idx);
                              } else if (prev.length >= targetCard.specialTokenCost!) {
                                next = [...prev.slice(1), idx];
                              } else {
                                next = [...prev, idx];
                              }
                              onChangeDraft({
                                ...draft,
                                selectedSpecialTokenIndices: next,
                              });
                            }}
                            className={`px-2 py-1 rounded border text-[10.5px] font-bold transition ${
                              chosen
                                ? 'bg-[#7c2d12] border-[#fde047] text-white'
                                : 'bg-[#fbf1da] border-[#a67c3d] text-[#2b170a] hover:bg-[#f2dfba]'
                            }`}
                          >
                            {def?.description ?? tid}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

              {sim.flexibleDiscountPool &&
                sim.flexibleDiscountPool.length > 0 && (
                  <div className="space-y-1">
                    <div className="text-[11px] text-[#1d4d82] font-extrabold">
                      彈性折扣（
                      {sim.flexibleDiscountPool.map((p) => p.source).join('、')}
                      ）：
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {Array.from(
                        new Set(
                          sim.flexibleDiscountPool.flatMap(
                            (p) => p.eligibleResources
                          )
                        )
                      ).map((res) => {
                        const allocated = draft.discountAllocations?.[res] ?? 0;
                        const maxAmt = sim.flexibleDiscountPool!.reduce(
                          (s, p) => s + p.amount,
                          0
                        );
                        return (
                          <button
                            key={res}
                            type="button"
                            onClick={() =>
                              handleToggleFlexibleDiscount(res, maxAmt)
                            }
                            className={`inline-flex items-center gap-1 px-2 py-1 rounded border text-xs font-extrabold ${
                              allocated > 0
                                ? 'bg-[#1d4d82] border-[#0f2947] text-white'
                                : 'bg-[#efe0bd] border-[#8b6840] text-[#3a2210]'
                            }`}
                          >
                            <ResourceIcon type={res} size={13} />
                            <span>
                              折 {RESOURCE_LABELS[res]} ({allocated})
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
            </div>
          )}

          {draft.target.type !== 'tower' && (
            <div className="text-xs text-[#6d4c2a] font-medium">
              確認點數與右側淨資源變化後，點擊「確認落子」即可完成。
            </div>
          )}
        </div>

        {/* 右欄：資源 Delta 預覽與確認鍵 */}
        <div className="rounded-lg bg-[#f8eed6] border-2 border-[#9e7c4c] p-2.5 flex flex-col justify-between gap-2.5">
          <div className="space-y-2">
            <div className="text-xs font-extrabold text-[#5c3917]">
              預估淨變化
            </div>

            {sim.isValid ? (
              <div className="space-y-2">
                <ResourceBundleIcons
                  bundle={sim.resourceDelta}
                  size={28}
                  signed
                  emptyText="無直接資源增減"
                />

                {sim.willTriggerPendingActions.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {sim.willTriggerPendingActions.map((label, idx) => (
                      <span
                        key={idx}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#ede3f7] border border-[#5d2685] text-[#441963] text-[11px] font-extrabold"
                      >
                        <Sparkles className="w-3 h-3" />
                        連鎖：{label}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="rounded bg-rose-100 border-2 border-rose-700 p-2 space-y-1">
                <div className="flex items-center gap-1 text-xs font-extrabold text-rose-900">
                  <AlertCircle className="w-3.5 h-3.5" />
                  尚未通過檢核：
                </div>
                <ul className="list-disc list-inside text-[11px] text-rose-900 font-semibold space-y-0.5">
                  {sim.blockingReasons.map((r, i) => (
                    <li key={i}>{r}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onCancel}
              className="px-3.5 py-2 rounded-lg bg-[#e2cca0] hover:bg-[#d4b781] border-2 border-[#6d4c2a] text-xs font-extrabold text-[#3a2210]"
            >
              取消
            </button>
            <button
              type="button"
              disabled={!sim.isValid}
              onClick={() => onConfirm()}
              className={`px-4 py-2 rounded-lg disabled:bg-[#bfa982] disabled:text-[#7c6544] border-2 text-white font-extrabold text-xs flex items-center gap-1.5 shadow transition ${
                isPreMoveMode
                  ? 'bg-[#6d28d9] hover:bg-[#5b21b6] border-[#3b0764]'
                  : 'bg-[#1e7a44] hover:bg-[#196638] border-[#113d22]'
              }`}
            >
              <CheckCircle2 className="w-4 h-4" />
              {isPreMoveMode ? '確認預約行動' : '確認落子'}
            </button>
          </div>
        </div>
      </div>
        </div>
      </motion.section>
    </div>
  );
};
