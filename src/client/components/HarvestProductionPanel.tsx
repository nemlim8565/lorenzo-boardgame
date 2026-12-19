import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Minus,
  Plus,
  Undo2,
} from 'lucide-react';
import { getCardById } from '../../engine/cards';
import { RESOURCE_LABELS } from '../../engine/mockCards';
import {
  applyResourceGainPenalties,
  calculateActionValue,
  getSpecialTokenGainPenalty,
} from '../../engine/modifiers';
import { getSpecialTokenById } from '../../engine/specialTokens';
import { getEffectivePersonalBonusTile } from '../../engine/personalBonusTiles';
import type {
  ActionValueBreakdown,
  CardColor,
  CardDefinition,
  CardEffect,
  ConvertOption,
  DieColor,
  GameState,
  ResourceBundle,
  ResourceType,
} from '../../engine/types';
import {
  DifferentPrivilegesIcon,
  FamilyPawn,
  HarvestIcon,
  LeaderCardMiniIcon,
  PrivilegeIcon,
  ProductionIcon,
  ResourceBundleIcons,
  ResourceIcon,
  SlottedTokenIcon,
  SpecialTokenIcon,
  TowerMiniIcon,
} from './icons/GameIcons';

const RESOURCE_ORDER: ResourceType[] = [
  'wood',
  'stone',
  'servant',
  'coin',
  'military',
  'faith',
  'vp',
];

const UNDERLINE_BY_COLOR: Record<CardColor, string> = {
  territory: 'decoration-[#166534] text-[#14532d] hover:text-[#15803d]',
  character: 'decoration-[#1d4ed8] text-[#1e3a8a] hover:text-[#2563eb]',
  building: 'decoration-[#b45309] text-[#78350f] hover:text-[#d97706]',
  venture: 'decoration-[#7e22ce] text-[#581c87] hover:text-[#9333ea]',
};

export interface HarvestProductionPanelProps {
  G: GameState;
  myPlayerID: string;
  actionType: 'harvest' | 'production';
  /** 'draft' = 一般落子確認；'bonus' = 卡牌或領袖觸發的免費收成／生產 */
  mode: 'draft' | 'bonus';
  /** 標題前綴（例如「收成單人格」「生產大拱門」「免費收成」） */
  title: string;
  /** 一般放棋時是否為大拱門（-3） */
  isMulti?: boolean;
  /** 一般放棋時派出的家族成員顏色 */
  workerColor?: DieColor;
  /** 免費行動時的基礎點數 */
  overrideBaseValue?: number;
  servantsSpent: number;
  productionChoices: Record<string, number | null>;
  /** 額外驗證錯誤（例如一般落子時的同區限制、佔格衝突等） */
  externalErrors?: string[];
  /** 是否為領袖發動（bonus 模式下左側顯示「取消」；否則若 canUndo 顯示「Undo」） */
  isLeaderBonus?: boolean;
  /** 卡牌免費行動是否支援反悔復原（Undo） */
  canUndo?: boolean;
  /** 本次最多可啟動卡片張數（例如帕拉·斯特羅齊限 1 張領地卡） */
  maxCards?: number;
  /** 當 maxCards 存在時，目前玩家已勾選的卡片 ID 清單 */
  selectedCardIds?: string[];
  onChangeSelectedCardIds?: (next: string[]) => void;
  onChangeServants: (nextServants: number) => void;
  onChangeProductionChoices: (nextChoices: Record<string, number | null>) => void;
  /** 點擊確認時傳回已解析後的明確 productionChoices，確保實際執行與預覽 100% 一致 */
  onConfirm: (resolvedChoices: Record<string, number | null>) => void;
  onCancelOrUndo: () => void;
  /** 僅保留前序主行動、單純略過此步免費收成／生產（與左側 Undo 分流） */
  onDeclineBonus?: () => void;
  onHoverCard?: (card: CardDefinition | null) => void;
}

function buildFormulaText(bd: ActionValueBreakdown): string {
  const parts: string[] = [`基礎 ${bd.baseDie}`];
  for (const mod of bd.modifiers) {
    if (mod.delta === 0) continue;
    const shortLabel = mod.source.includes('大行動格')
      ? '大拱門'
      : mod.source.replace(/（.*?）/g, '').slice(0, 6);
    parts.push(
      `${mod.delta > 0 ? `+ ${mod.delta}` : `- ${Math.abs(mod.delta)}`}(${shortLabel})`
    );
  }
  const servantGain = Math.floor(bd.servants / Math.max(1, bd.servantRatio));
  if (servantGain > 0) {
    parts.push(`+ ${servantGain}(僕)`);
  }
  return `${parts.join(' ')} → 最終 ${bd.finalValue}`;
}

function addBundle(target: ResourceBundle, src: ResourceBundle, sign = 1): void {
  for (const [k, v] of Object.entries(src)) {
    const res = k as ResourceType;
    if (!v) continue;
    target[res] = (target[res] ?? 0) + v * sign;
  }
}

function canAffordBundle(
  pool: Record<ResourceType, number>,
  cost: ResourceBundle
): boolean {
  for (const [k, v] of Object.entries(cost)) {
    const res = k as ResourceType;
    if (!v) continue;
    if ((pool[res] ?? 0) < v) return false;
  }
  return true;
}

function getMissingResources(
  pool: Record<ResourceType, number>,
  cost: ResourceBundle
): string[] {
  const missing: string[] = [];
  for (const [k, v] of Object.entries(cost)) {
    const res = k as ResourceType;
    if (!v) continue;
    const have = pool[res] ?? 0;
    if (have < v) {
      missing.push(`${RESOURCE_LABELS[res]}不足`);
    }
  }
  return missing;
}

const ConvertOptionIcons: React.FC<{ opt: ConvertOption }> = ({ opt }) => {
  const hasGainBundle = Object.values(opt.gain).some((v) => v && v > 0);
  return (
    <span className="inline-flex items-center gap-1">
      <ResourceBundleIcons bundle={opt.cost} size={22} compact />
      <ArrowRight className="w-3.5 h-3.5 opacity-80 shrink-0" />
      {hasGainBundle && (
        <ResourceBundleIcons bundle={opt.gain} size={22} compact />
      )}
      {opt.privilegeCount && opt.privilegeCount > 0 ? (
        opt.privilegeCount > 1 ? (
          <DifferentPrivilegesIcon size={20} count={opt.privilegeCount} />
        ) : (
          <PrivilegeIcon size={20} count={opt.privilegeCount} />
        )
      ) : null}
    </span>
  );
};

export const HarvestProductionPanel: React.FC<HarvestProductionPanelProps> = ({
  G,
  myPlayerID,
  actionType,
  mode,
  title,
  isMulti = false,
  workerColor,
  overrideBaseValue,
  servantsSpent,
  productionChoices,
  externalErrors = [],
  isLeaderBonus = false,
  canUndo = false,
  maxCards,
  selectedCardIds = [],
  onChangeSelectedCardIds,
  onChangeServants,
  onChangeProductionChoices,
  onConfirm,
  onCancelOrUndo,
  onDeclineBonus,
  onHoverCard,
}) => {
  const [armedSkip, setArmedSkip] = useState(false);

  useEffect(() => {
    if (!armedSkip) return;
    const timer = window.setTimeout(() => setArmedSkip(false), 3000);
    return () => window.clearTimeout(timer);
  }, [armedSkip]);
  const me = G.players[myPlayerID];
  const isHarvest = actionType === 'harvest';

  const breakdown = useMemo(() => {
    const target = isHarvest
      ? ({ type: 'harvest', isMulti } as const)
      : ({ type: 'production', isMulti } as const);
    return calculateActionValue(G, myPlayerID, {
      workerColor: mode === 'draft' ? workerColor : undefined,
      overrideBaseValue: mode === 'bonus' ? overrideBaseValue : undefined,
      target,
      servantsSpent,
    });
  }, [
    G,
    myPlayerID,
    isHarvest,
    isMulti,
    mode,
    workerColor,
    overrideBaseValue,
    servantsSpent,
  ]);

  const personalTile = useMemo(
    () => (me ? getEffectivePersonalBonusTile(me) : null),
    [me]
  );

  // 所有已持有之收成／生產卡，拆分為「本次觸發」與「差一點可觸發」
  const { eligibleCards, upcomingGroups } = useMemo(() => {
    if (!me) return { eligibleCards: [], upcomingGroups: [] };
    const cardIds = isHarvest ? me.cards.territory : me.cards.building;
    const all = cardIds
      .map((cid, idx) => ({
        card: getCardById(cid),
        key: `${cid}#${idx}`,
        cardId: cid,
      }))
      .filter(
        (item): item is { card: CardDefinition; key: string; cardId: string } =>
          Boolean(item.card && item.card.activationValue !== undefined)
      );

    const eligible = all.filter(
      (item) => breakdown.finalValue >= (item.card.activationValue ?? 99)
    );
    const locked = all
      .filter((item) => breakdown.finalValue < (item.card.activationValue ?? 99))
      .sort(
        (a, b) =>
          (a.card.activationValue ?? 99) - (b.card.activationValue ?? 99)
      );

    // 依「還需再補幾名僕人」分組（最多顯示前 2 檔，精簡清楚）
    const groupMap = new Map<
      number,
      { extraServants: number; cards: CardDefinition[] }
    >();
    for (const item of locked) {
      const gap = (item.card.activationValue ?? 1) - Math.max(0, breakdown.finalValue);
      const extraServants = gap * breakdown.servantRatio;
      const existing = groupMap.get(extraServants);
      if (existing) {
        existing.cards.push(item.card);
      } else {
        groupMap.set(extraServants, { extraServants, cards: [item.card] });
      }
    }
    const groups = Array.from(groupMap.values()).slice(0, 2);

    return { eligibleCards: eligible, upcomingGroups: groups };
  }, [me, isHarvest, breakdown.finalValue, breakdown.servantRatio]);

  // 若有 maxCards 限制（例如帕拉·斯特羅齊限啟動 1 張領地卡），僅以目前有效已選卡片計算轉換預算與預估淨變化
  const validSelectedCardIds = useMemo(() => {
    if (maxCards === undefined) return [];
    const eligibleSet = new Set(eligibleCards.map((item) => item.card.id));
    return selectedCardIds.filter((id) => eligibleSet.has(id)).slice(0, maxCards);
  }, [maxCards, eligibleCards, selectedCardIds]);

  const activeCards = useMemo(() => {
    if (maxCards === undefined) return eligibleCards;
    const selectedSet = new Set(validSelectedCardIds);
    return eligibleCards.filter((item) => selectedSet.has(item.card.id));
  }, [maxCards, eligibleCards, validSelectedCardIds]);

  // 可用於生產轉換的自有資源預算（嚴格排除本輪剛產出的暫存區資源，且先扣掉補點數花費的僕人）
  const availableConvertPool = useMemo<Record<ResourceType, number>>(() => {
    const base: Record<ResourceType, number> = me
      ? { ...me.resources }
      : { wood: 0, stone: 0, servant: 0, coin: 0, military: 0, faith: 0, vp: 0 };
    base.servant = Math.max(0, base.servant - servantsSpent);
    return base;
  }, [me, servantsSpent]);

  // 解析每一張轉換型建築的實際有效選擇（未明確指定時，依剩餘預算智慧預選付得起的第一檔，避免剛開面板就超支）
  const {
    resolvedChoices,
    selectedCostByKey,
    totalConvertCost,
    overBudgetErrors,
    hasAnyConvertCard,
  } = useMemo(() => {
    const resolved: Record<string, number | null> = {};
    const costByKey: Record<string, ResourceBundle> = {};
    const totalCost: ResourceBundle = {};
    let hasConvert = false;

    if (!isHarvest && me) {
      const runningRemaining: Record<ResourceType, number> = {
        ...availableConvertPool,
      };

      for (const item of activeCards) {
        const convertEff = item.card.permanentEffects.find(
          (e) => e.kind === 'convert'
        );
        if (convertEff && convertEff.kind === 'convert') {
          hasConvert = true;

          let chosenIdx: number | null;
          if (item.key in productionChoices) {
            chosenIdx = productionChoices[item.key];
          } else {
            // 智慧預設：找第一個目前剩餘預算付得起的選項，皆付不起則預設不啟動
            const affordableIdx = convertEff.options.findIndex(
              (opt) =>
                canAffordBundle(runningRemaining, opt.cost) &&
                (!opt.specialTokenCost ||
                  (me.specialTokens?.length ?? 0) >= opt.specialTokenCost)
            );
            chosenIdx = affordableIdx >= 0 ? affordableIdx : null;
          }

          resolved[item.key] = chosenIdx;
          if (chosenIdx !== null && convertEff.options[chosenIdx]) {
            const optCost = convertEff.options[chosenIdx].cost;
            costByKey[item.key] = optCost;
            addBundle(totalCost, optCost, 1);
            for (const [k, v] of Object.entries(optCost)) {
              const res = k as ResourceType;
              if (!v) continue;
              runningRemaining[res] = (runningRemaining[res] ?? 0) - v;
            }
          }
          continue;
        }

        // #111/#112：生產 N 次重複轉換（convert_up_to_activation_value）
        const repeatEff = item.card.permanentEffects.find(
          (e) => e.kind === 'convert_up_to_activation_value'
        );
        if (repeatEff && repeatEff.kind === 'convert_up_to_activation_value') {
          hasConvert = true;
          const maxByVal = Math.max(0, breakdown.finalValue);
          let maxByRes = maxByVal;
          for (const [k, v] of Object.entries(repeatEff.cost)) {
            if (!v || v <= 0) continue;
            maxByRes = Math.min(
              maxByRes,
              Math.floor(Math.max(0, runningRemaining[k as ResourceType] ?? 0) / v)
            );
          }
          const rawChoice =
            item.key in productionChoices ? productionChoices[item.key] : maxByRes;
          const times =
            rawChoice === null
              ? 0
              : Math.max(0, Math.min(maxByVal, rawChoice ?? 0));
          resolved[item.key] = times;
          if (times > 0) {
            const scaledCost: ResourceBundle = {};
            for (const [k, v] of Object.entries(repeatEff.cost)) {
              if (v) scaledCost[k as ResourceType] = v * times;
            }
            costByKey[item.key] = scaledCost;
            addBundle(totalCost, scaledCost, 1);
            for (const [k, v] of Object.entries(scaledCost)) {
              const res = k as ResourceType;
              if (!v) continue;
              runningRemaining[res] = (runningRemaining[res] ?? 0) - v;
            }
          }
          continue;
        }

        // #110：領袖會館二選一（+1 特殊代幣 或 付 3 特殊代幣免費打 1 領袖）
        const leaderChoiceEff = item.card.permanentEffects.find(
          (e) => e.kind === 'gain_token_or_pay_tokens_play_leader'
        );
        if (
          leaderChoiceEff &&
          leaderChoiceEff.kind === 'gain_token_or_pay_tokens_play_leader'
        ) {
          resolved[item.key] =
            item.key in productionChoices ? productionChoices[item.key] : 0;
        }
      }
    }

    const overErrors: string[] = [];
    for (const res of RESOURCE_ORDER) {
      const need = totalCost[res] ?? 0;
      const have = availableConvertPool[res] ?? 0;
      if (need > have) {
        overErrors.push(
          `轉換資源超支：${RESOURCE_LABELS[res]}需要 ${need}，可用 ${have}`
        );
      }
    }

    return {
      resolvedChoices: resolved,
      selectedCostByKey: costByKey,
      totalConvertCost: totalCost,
      overBudgetErrors: overErrors,
      hasAnyConvertCard: hasConvert,
    };
  }, [isHarvest, me, activeCards, productionChoices, availableConvertPool]);

  // 個人板塊套用減產絕罰後的實際產出
  const adjustedPersonalGain = useMemo(() => {
    if (!me || !personalTile) return {};
    const raw = isHarvest
      ? personalTile.harvestGain
      : personalTile.productionGain;
    return applyResourceGainPenalties(G, myPlayerID, raw);
  }, [G, myPlayerID, me, personalTile, isHarvest]);

  // 即時計算「預估淨變化」（個人板塊 ＋ 所有已觸發卡固定／按卡／鑲嵌代幣產出 ＋ 已選轉換淨額 － 補點僕人）
  const { netDelta, totalPrivileges, totalSpecialTokens } = useMemo(() => {
    const delta: ResourceBundle = {};
    let privileges = 0;
    let specialTokens = 0;
    if (!me) return { netDelta: delta, totalPrivileges: 0, totalSpecialTokens: 0 };

    const tokenGainPenalty = getSpecialTokenGainPenalty(G, myPlayerID);

    if (servantsSpent > 0) {
      delta.servant = (delta.servant ?? 0) - servantsSpent;
    }

    if (breakdown.finalValue >= 1) {
      addBundle(delta, adjustedPersonalGain, 1);

      for (const item of activeCards) {
        for (const eff of item.card.permanentEffects) {
          if (eff.kind === 'gain_resources') {
            addBundle(
              delta,
              applyResourceGainPenalties(G, myPlayerID, eff.resources),
              1
            );
          } else if (eff.kind === 'gain_special_tokens') {
            specialTokens += Math.max(0, eff.count - tokenGainPenalty);
          } else if (eff.kind === 'slot_special_token_on_activate') {
            const slottedTokenId = me.slottedSpecialTokens?.[item.card.id];
            if (slottedTokenId) {
              const tokenDef = getSpecialTokenById(slottedTokenId);
              if (tokenDef?.effect.kind === 'gain_resources') {
                addBundle(
                  delta,
                  applyResourceGainPenalties(
                    G,
                    myPlayerID,
                    tokenDef.effect.resources
                  ),
                  1
                );
              } else if (tokenDef?.effect.kind === 'council_privilege') {
                privileges += tokenDef.effect.count;
              }
            }
          } else if (eff.kind === 'gain_per_card') {
            const count = me.cards[eff.targetColor].length;
            if (count > 0) {
              const scaled: ResourceBundle = {};
              for (const [k, v] of Object.entries(eff.gain)) {
                if (v) scaled[k as ResourceType] = v * count;
              }
              addBundle(
                delta,
                applyResourceGainPenalties(G, myPlayerID, scaled),
                1
              );
            }
          } else if (eff.kind === 'gain_per_card_capped_by_value') {
            const count = Math.min(
              me.cards[eff.targetColor].length,
              Math.max(0, breakdown.finalValue)
            );
            if (count > 0) {
              const scaled: ResourceBundle = {};
              for (const [k, v] of Object.entries(eff.gain)) {
                if (v) scaled[k as ResourceType] = v * count;
              }
              addBundle(
                delta,
                applyResourceGainPenalties(G, myPlayerID, scaled),
                1
              );
            }
          } else if (eff.kind === 'gain_per_played_leader') {
            const count = me.leaders.filter((l) => l.status === 'played').length;
            if (count > 0) {
              const scaled: ResourceBundle = {};
              for (const [k, v] of Object.entries(eff.gain)) {
                if (v) scaled[k as ResourceType] = v * count;
              }
              addBundle(
                delta,
                applyResourceGainPenalties(G, myPlayerID, scaled),
                1
              );
            }
          } else if (eff.kind === 'gain_per_resource') {
            const baseRes =
              eff.sourceResource === 'servant'
                ? Math.max(0, me.resources.servant - servantsSpent)
                : me.resources[eff.sourceResource];
            const units = Math.floor(baseRes / eff.step);
            if (units > 0) {
              const scaled: ResourceBundle = {};
              for (const [k, v] of Object.entries(eff.gain)) {
                if (v) scaled[k as ResourceType] = v * units;
              }
              addBundle(
                delta,
                applyResourceGainPenalties(G, myPlayerID, scaled),
                1
              );
            }
          } else if (eff.kind === 'convert_up_to_activation_value' && !isHarvest) {
            const times = Math.max(0, resolvedChoices[item.key] ?? 0);
            if (times > 0) {
              const scaledCost: ResourceBundle = {};
              const scaledGain: ResourceBundle = {};
              for (const [k, v] of Object.entries(eff.cost)) {
                if (v) scaledCost[k as ResourceType] = v * times;
              }
              for (const [k, v] of Object.entries(eff.gain)) {
                if (v) scaledGain[k as ResourceType] = v * times;
              }
              addBundle(delta, scaledCost, -1);
              addBundle(
                delta,
                applyResourceGainPenalties(G, myPlayerID, scaledGain),
                1
              );
            }
          } else if (
            eff.kind === 'gain_token_or_pay_tokens_play_leader' &&
            !isHarvest
          ) {
            const chosenIdx = resolvedChoices[item.key];
            if (chosenIdx === 0) {
              specialTokens += Math.max(0, 1 - tokenGainPenalty);
            } else if (chosenIdx === 1) {
              specialTokens -= eff.payTokens;
            }
          } else if (eff.kind === 'council_privilege') {
            privileges += eff.count;
          } else if (eff.kind === 'convert' && !isHarvest) {
            const chosenIdx = resolvedChoices[item.key];
            if (chosenIdx !== null && eff.options[chosenIdx]) {
              const opt = eff.options[chosenIdx];
              addBundle(delta, opt.cost, -1);
              addBundle(
                delta,
                applyResourceGainPenalties(G, myPlayerID, opt.gain),
                1
              );
              if (opt.privilegeCount) {
                privileges += opt.privilegeCount;
              }
              if (opt.specialTokenCost) {
                specialTokens -= opt.specialTokenCost;
              }
              if (opt.specialTokenGain) {
                specialTokens += Math.max(
                  0,
                  opt.specialTokenGain - tokenGainPenalty
                );
              }
            }
          }
        }
      }
    }

    return {
      netDelta: delta,
      totalPrivileges: privileges,
      totalSpecialTokens: specialTokens,
    };
  }, [
    G,
    myPlayerID,
    me,
    servantsSpent,
    breakdown.finalValue,
    adjustedPersonalGain,
    activeCards,
    isHarvest,
    resolvedChoices,
  ]);

  if (!me) return null;

  const netEntries = RESOURCE_ORDER.map((res) => [res, netDelta[res] ?? 0] as const).filter(
    ([, val]) => val !== 0
  );

  const allErrors = [
    ...externalErrors,
    ...(breakdown.finalValue < 1
      ? [`最終點數不足（目前 ${breakdown.finalValue}，需求 1）`]
      : []),
    ...(maxCards !== undefined &&
    eligibleCards.length > 0 &&
    validSelectedCardIds.length === 0
      ? [
          `請先選擇要啟動的${isHarvest ? '領地卡' : '建築卡'}（本次限選 ${maxCards} 張）`,
        ]
      : []),
    ...overBudgetErrors,
  ];
  const canSubmit = allErrors.length === 0;

  const handleToggleSelectCard = (cardId: string) => {
    if (maxCards === undefined || !onChangeSelectedCardIds) return;
    if (validSelectedCardIds.includes(cardId)) {
      onChangeSelectedCardIds(
        validSelectedCardIds.filter((id) => id !== cardId)
      );
      return;
    }
    if (maxCards === 1) {
      onChangeSelectedCardIds([cardId]);
    } else if (validSelectedCardIds.length < maxCards) {
      onChangeSelectedCardIds([...validSelectedCardIds, cardId]);
    }
  };

  const handleSelectConvertOption = (key: string, value: number | null) => {
    onChangeProductionChoices({
      ...resolvedChoices,
      [key]: value,
    });
  };

  // 左側取消／Undo 按鈕文字與樣式
  const leftIsUndo = mode === 'bonus' && !isLeaderBonus && canUndo;
  const leftLabel = leftIsUndo ? 'Undo' : '取消';

  const renderNonConvertEffect = (eff: CardEffect, idx: number) => {
    if (eff.kind === 'gain_resources') {
      return (
        <ResourceBundleIcons
          key={idx}
          bundle={eff.resources}
          size={24}
          compact
        />
      );
    }
    if (eff.kind === 'gain_per_card') {
      const owned = me.cards[eff.targetColor].length;
      return (
        <span
          key={idx}
          className="inline-flex items-center gap-1 text-[11px] font-black text-[#3a2210]"
        >
          <ResourceBundleIcons bundle={eff.gain} size={22} compact />
          <span>×</span>
          <TowerMiniIcon color={eff.targetColor} size={18} />
          <span className="text-[10px] text-[#6d4c2a]">({owned})</span>
        </span>
      );
    }
    if (eff.kind === 'gain_per_card_capped_by_value') {
      const owned = me.cards[eff.targetColor].length;
      const cap = Math.max(0, breakdown.finalValue);
      const effective = Math.min(owned, cap);
      return (
        <span
          key={idx}
          className="inline-flex items-center gap-1 text-[11px] font-black text-[#3a2210]"
          title={`持有 ${owned} 張，上限為本次點數 ${cap} → 實際觸發 ${effective} 次`}
        >
          <ResourceBundleIcons bundle={eff.gain} size={22} compact />
          <span>×</span>
          <TowerMiniIcon color={eff.targetColor} size={18} />
          <span className="px-1 py-0.5 rounded bg-[#e8d3a5] border border-[#8f6c3d] text-[10px] text-[#5c3010]">
            {effective}（卡 {owned} / 上限 {cap}）
          </span>
        </span>
      );
    }
    if (eff.kind === 'gain_per_played_leader') {
      const played = me.leaders.filter((l) => l.status === 'played').length;
      return (
        <span
          key={idx}
          className="inline-flex items-center gap-1 text-[11px] font-black text-[#3a2210]"
        >
          <ResourceBundleIcons bundle={eff.gain} size={22} compact />
          <span>×</span>
          <LeaderCardMiniIcon size={20} />
          <span className="text-[10px] text-[#6d4c2a]">({played})</span>
        </span>
      );
    }
    if (eff.kind === 'gain_special_tokens') {
      return <SpecialTokenIcon key={idx} size={24} count={eff.count} />;
    }
    if (eff.kind === 'slot_special_token_on_activate') {
      return <SlottedTokenIcon key={idx} size={24} variant="activate" />;
    }
    if (eff.kind === 'council_privilege') {
      return eff.count > 1 && eff.mustBeDifferent ? (
        <DifferentPrivilegesIcon key={idx} size={22} count={eff.count} />
      ) : (
        <PrivilegeIcon key={idx} size={22} count={eff.count} />
      );
    }
    return null;
  };

  return (
    <div className="wood-tray rounded-2xl p-1.5 shadow-[0_18px_48px_rgba(12,6,2,0.82)] w-full">
      <div
        style={{
          maxHeight:
            'calc(100dvh - var(--topbar-h, 44px) - var(--tray-h, 96px) - 28px)',
        }}
        className="parchment-scroll rounded-xl overflow-y-auto flex flex-col"
      >
        {/* 1. 頂部主題標題列（僅顯示主標題與完整點數公式，無副標） */}
        <div
          className={`px-4 py-2.5 border-b-2 border-[#241308] text-[#fff6df] flex items-center justify-between gap-2 ${
            isHarvest
              ? 'bg-gradient-to-r from-[#175c32] via-[#217a43] to-[#175c32]'
              : 'bg-gradient-to-r from-[#8c520d] via-[#b06b15] to-[#8c520d]'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            {mode === 'draft' && workerColor && (
              <FamilyPawn
                playerColor={me.color}
                workerColor={workerColor}
                value={breakdown.baseDie}
                size="sm"
              />
            )}
            {isHarvest ? (
              <HarvestIcon size={30} value={Math.max(0, breakdown.finalValue)} />
            ) : (
              <ProductionIcon
                size={30}
                value={Math.max(0, breakdown.finalValue)}
              />
            )}
            <h3 className="text-sm font-black tracking-wide truncate">
              {title} ·{' '}
              <span
                className={
                  breakdown.finalValue < 1 ? 'text-rose-200' : 'text-[#fef08a]'
                }
              >
                {buildFormulaText(breakdown)}
              </span>
            </h3>
          </div>
        </div>

        {/* 主內容區 */}
        <div className="p-3.5 space-y-3">
          {/* 2. 中上橫向雙欄列：「補僕人提升點數」＋「預估淨變化」 */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {/* 左：補僕人 */}
            <div className="flex items-center justify-between gap-2 bg-[#efe0bd] border-2 border-[#a88652] rounded-xl px-3 py-2 text-xs font-bold text-[#2b170a]">
              <div className="flex items-center gap-1.5">
                <ResourceIcon type="servant" size={24} />
                <span className="font-black">補僕人</span>
                {breakdown.servantRatio > 1 && (
                  <span className="text-[10px] font-black text-[#991b1b]">
                    ({breakdown.servantRatio}:1)
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={servantsSpent <= 0}
                  onClick={() =>
                    onChangeServants(
                      Math.max(0, servantsSpent - breakdown.servantRatio)
                    )
                  }
                  className="p-1 rounded bg-[#e2cca0] hover:bg-[#d6b982] border border-[#7c5a34] disabled:opacity-40 transition"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <span className="font-black tabular-nums min-w-[44px] text-center">
                  {servantsSpent} / {me.resources.servant}
                </span>
                <button
                  type="button"
                  disabled={
                    servantsSpent + breakdown.servantRatio >
                    me.resources.servant
                  }
                  onClick={() => {
                    const next = servantsSpent + breakdown.servantRatio;
                    if (next <= me.resources.servant) {
                      onChangeServants(next);
                    }
                  }}
                  className="p-1 rounded bg-[#e2cca0] hover:bg-[#d6b982] border border-[#7c5a34] disabled:opacity-40 transition"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* 右：預估淨變化 */}
            <div className="flex items-center justify-between gap-2 bg-[#efe0bd] border-2 border-[#a88652] rounded-xl px-3 py-2 text-xs font-bold text-[#2b170a]">
              <span className="font-black shrink-0 text-[#5c3917]">
                預估淨變化
              </span>
              <div className="flex flex-wrap items-center justify-end gap-1.5">
                {netEntries.length === 0 &&
                totalPrivileges === 0 &&
                totalSpecialTokens === 0 ? (
                  <span className="text-[11px] font-semibold text-[#785320]">
                    無變化
                  </span>
                ) : (
                  <>
                    {netEntries.map(([res, delta]) => (
                      <span
                        key={res}
                        title={`${RESOURCE_LABELS[res]} ${
                          delta > 0 ? `+${delta}` : delta
                        }`}
                        className="inline-flex items-center gap-0.5"
                      >
                        <ResourceIcon type={res} size={22} />
                        <span
                          className={`text-xs font-black tabular-nums ${
                            delta > 0 ? 'text-[#15803d]' : 'text-[#b91c1c]'
                          }`}
                        >
                          {delta > 0 ? `+${delta}` : delta}
                        </span>
                      </span>
                    ))}
                    {totalPrivileges > 0 && (
                      <span
                        title={`議會特權 +${totalPrivileges}`}
                        className="inline-flex items-center gap-0.5"
                      >
                        <PrivilegeIcon size={22} count={totalPrivileges} />
                        <span className="text-xs font-black text-[#4c2e9c]">
                          +{totalPrivileges}
                        </span>
                      </span>
                    )}
                    {totalSpecialTokens !== 0 && (
                      <span
                        title={`特殊標記 ${
                          totalSpecialTokens > 0
                            ? `+${totalSpecialTokens}`
                            : totalSpecialTokens
                        }`}
                        className="inline-flex items-center gap-0.5"
                      >
                        <SpecialTokenIcon size={22} />
                        <span
                          className={`text-xs font-black tabular-nums ${
                            totalSpecialTokens > 0
                              ? 'text-[#15803d]'
                              : 'text-[#b91c1c]'
                          }`}
                        >
                          {totalSpecialTokens > 0
                            ? `+${totalSpecialTokens}`
                            : totalSpecialTokens}
                        </span>
                      </span>
                    )}
                  </>
                )}
              </div>
            </div>
          </div>

          {/* 3. 中央「本次將觸發項目」列表（純圖示公式，隱藏立即效果與卡費） */}
          <div className="space-y-1.5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <div className="font-black text-[#3a2210] flex items-center gap-2 flex-wrap">
                <span>
                  本次將觸發項目（啟動點數 ≤ {Math.max(0, breakdown.finalValue)}）
                </span>
                {maxCards !== undefined && (
                  <span className="px-2 py-0.5 rounded-full bg-amber-100 border border-amber-600 text-amber-900 text-[10.5px] font-black">
                    限選 {maxCards} 張（已選 {validSelectedCardIds.length} / {maxCards}）
                  </span>
                )}
              </div>
              {hasAnyConvertCard && (
                <span className="text-[10.5px] font-bold text-[#7c3f0c]">
                  轉換僅可用原有資源
                </span>
              )}
            </div>

            <div className="space-y-1.5 max-h-56 overflow-y-auto pr-0.5">
              {/* 固定第一列：個人獎勵板塊 */}
              <div className="rounded-lg bg-[#faf1dc] border border-[#c7ab7a] px-2.5 py-2 flex items-center justify-between gap-2">
                <span className="font-black text-[#3a2210]">
                  個人獎勵板塊
                </span>
                <ResourceBundleIcons
                  bundle={adjustedPersonalGain}
                  size={24}
                  compact
                />
              </div>

              {/* 所有已達標卡片 */}
              {eligibleCards.map(({ card, key }) => {
                const convertEff = card.permanentEffects.find(
                  (e) => e.kind === 'convert'
                );
                const repeatEff = card.permanentEffects.find(
                  (e) => e.kind === 'convert_up_to_activation_value'
                );
                const leaderChoiceEff = card.permanentEffects.find(
                  (e) => e.kind === 'gain_token_or_pay_tokens_play_leader'
                );
                const nonConvertEffects = card.permanentEffects.filter(
                  (e) =>
                    e.kind !== 'convert' &&
                    e.kind !== 'convert_up_to_activation_value' &&
                    e.kind !== 'gain_token_or_pay_tokens_play_leader'
                );
                const curChoice = resolvedChoices[key] ?? null;

                // 計算扣除本卡目前所選費用後，「其他卡已耗費的資源」→ 算出本卡可用的剩餘預算
                const myCurrentCost = selectedCostByKey[key] ?? {};
                const remainingForThisCard: Record<ResourceType, number> = {
                  ...availableConvertPool,
                };
                for (const res of RESOURCE_ORDER) {
                  const otherUsed =
                    (totalConvertCost[res] ?? 0) - (myCurrentCost[res] ?? 0);
                  remainingForThisCard[res] =
                    (availableConvertPool[res] ?? 0) - otherUsed;
                }

                const isCardSelected =
                  maxCards === undefined ||
                  validSelectedCardIds.includes(card.id);

                return (
                  <div
                    key={key}
                    onClick={
                      maxCards !== undefined
                        ? () => handleToggleSelectCard(card.id)
                        : undefined
                    }
                    className={`rounded-lg border px-2.5 py-2 flex flex-wrap items-center justify-between gap-2 transition ${
                      maxCards !== undefined
                        ? isCardSelected
                          ? 'bg-[#e6f4ea] border-2 border-[#15803d] shadow-sm cursor-pointer'
                          : 'bg-[#faf1dc]/75 border-[#c7ab7a] opacity-75 hover:opacity-100 hover:border-[#8f6c3d] cursor-pointer'
                        : 'bg-[#faf1dc] border-[#c7ab7a]'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      {maxCards !== undefined && (
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-black shrink-0 border ${
                            isCardSelected
                              ? 'bg-[#15803d] border-[#14532d] text-white'
                              : 'bg-[#efe0bd] border-[#9e7c4c] text-[#5c3917]'
                          }`}
                        >
                          {isCardSelected ? '已選' : '選擇'}
                        </span>
                      )}
                      <span
                        onMouseEnter={() => onHoverCard?.(card)}
                        onMouseLeave={() => onHoverCard?.(null)}
                        className={`font-black underline decoration-2 underline-offset-2 cursor-pointer transition ${
                          UNDERLINE_BY_COLOR[card.color]
                        }`}
                      >
                        {card.name}
                      </span>
                      <span className="text-[10.5px] font-bold text-[#6d4c2a] shrink-0">
                        · 啟動 {card.activationValue}
                      </span>
                    </div>

                    {!isHarvest &&
                    convertEff &&
                    convertEff.kind === 'convert' ? (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleSelectConvertOption(key, null)}
                          className={`px-2 py-1 rounded-md border text-[11px] font-black transition ${
                            curChoice === null
                              ? 'bg-[#3b2414] border-[#241308] text-[#fff6df] shadow-sm'
                              : 'bg-[#efe0bd] hover:bg-[#e5d0a1] border-[#9e7c4c] text-[#5c3917]'
                          }`}
                        >
                          不啟動
                        </button>
                        {convertEff.options.map((opt, idx) => {
                          const isSelected = curChoice === idx;
                          const affordable = canAffordBundle(
                            remainingForThisCard,
                            opt.cost
                          );
                          const missing = affordable
                            ? []
                            : getMissingResources(
                                remainingForThisCard,
                                opt.cost
                              );
                          const isDisabled = !isSelected && !affordable;

                          return (
                            <button
                              key={idx}
                              type="button"
                              disabled={isDisabled}
                              onClick={() =>
                                handleSelectConvertOption(key, idx)
                              }
                              title={
                                isDisabled
                                  ? `剩餘自有資源不足（${missing.join('、')}）`
                                  : opt.label
                              }
                              className={`px-2 py-1 rounded-md border text-[11px] font-black inline-flex items-center gap-1 transition ${
                                isSelected
                                  ? 'bg-[#b86f12] border-[#452404] text-white ring-1 ring-[#fde047] shadow-sm'
                                  : isDisabled
                                    ? 'bg-[#e7dcc4] border-[#c7b593] text-[#8c7a5b] opacity-45 cursor-not-allowed'
                                    : 'bg-[#efe0bd] hover:bg-[#e5d0a1] border-[#9e7c4c] text-[#3a2210]'
                              }`}
                            >
                              <ConvertOptionIcons opt={opt} />
                            </button>
                          );
                        })}
                      </div>
                    ) : !isHarvest &&
                      repeatEff &&
                      repeatEff.kind === 'convert_up_to_activation_value' ? (
                      (() => {
                        const maxByVal = Math.max(0, breakdown.finalValue);
                        let maxByRes = maxByVal;
                        for (const [k, v] of Object.entries(repeatEff.cost)) {
                          if (!v || v <= 0) continue;
                          maxByRes = Math.min(
                            maxByRes,
                            Math.floor(
                              Math.max(0, remainingForThisCard[k as ResourceType] ?? 0) / v
                            )
                          );
                        }
                        const curTimes = Math.max(0, curChoice ?? 0);
                        return (
                          <div className="flex items-center gap-1.5">
                            <ResourceBundleIcons bundle={repeatEff.cost} size={18} compact />
                            <ArrowRight className="w-3 h-3 text-[#7c3f0c]" />
                            <ResourceBundleIcons bundle={repeatEff.gain} size={18} compact />
                            <button
                              type="button"
                              disabled={curTimes <= 0}
                              onClick={() =>
                                handleSelectConvertOption(key, Math.max(0, curTimes - 1))
                              }
                              className="p-1 rounded bg-[#e2cca0] hover:bg-[#d6b982] border border-[#7c5a34] disabled:opacity-40"
                            >
                              <Minus className="w-3 h-3" />
                            </button>
                            <span className="font-black text-xs tabular-nums min-w-[42px] text-center text-[#2b170a]">
                              {curTimes} / {maxByVal}次
                            </span>
                            <button
                              type="button"
                              disabled={curTimes >= maxByRes}
                              onClick={() =>
                                handleSelectConvertOption(
                                  key,
                                  Math.min(maxByRes, curTimes + 1)
                                )
                              }
                              className="p-1 rounded bg-[#e2cca0] hover:bg-[#d6b982] border border-[#7c5a34] disabled:opacity-40"
                            >
                              <Plus className="w-3 h-3" />
                            </button>
                          </div>
                        );
                      })()
                    ) : !isHarvest &&
                      leaderChoiceEff &&
                      leaderChoiceEff.kind === 'gain_token_or_pay_tokens_play_leader' ? (
                      (() => {
                        const canPayLeader =
                          (me.specialTokens?.length ?? 0) >= leaderChoiceEff.payTokens &&
                          me.leaders.some((l) => l.status === 'in_hand');
                        return (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleSelectConvertOption(key, 0)}
                              className={`px-2 py-1 rounded-md border text-[11px] font-black inline-flex items-center gap-1 ${
                                (curChoice ?? 0) === 0
                                  ? 'bg-[#b86f12] border-[#452404] text-white'
                                  : 'bg-[#efe0bd] border-[#9e7c4c] text-[#3a2210]'
                              }`}
                            >
                              <SpecialTokenIcon size={16} />
                              <span>+1 代幣</span>
                            </button>
                            <button
                              type="button"
                              disabled={!canPayLeader}
                              onClick={() => handleSelectConvertOption(key, 1)}
                              className={`px-2 py-1 rounded-md border text-[11px] font-black inline-flex items-center gap-1 ${
                                curChoice === 1
                                  ? 'bg-[#b86f12] border-[#452404] text-white'
                                  : 'bg-[#efe0bd] border-[#9e7c4c] text-[#3a2210] disabled:opacity-45'
                              }`}
                            >
                              <SpecialTokenIcon size={16} count={leaderChoiceEff.payTokens} />
                              <span>➔ 免費打領袖</span>
                            </button>
                          </div>
                        );
                      })()
                    ) : (
                      <div className="flex flex-wrap items-center gap-2">
                        {nonConvertEffects.map((eff, idx) =>
                          renderNonConvertEffect(eff, idx)
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* 4. 「差一點可觸發」微提示（圖示僕人 ＋ 底線預覽卡名） */}
            {upcomingGroups.length > 0 && (
              <div className="pt-1 space-y-1">
                {upcomingGroups.map((group) => (
                  <div
                    key={group.extraServants}
                    className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold text-[#6d4c2a]/90 px-1"
                  >
                    <span>再補</span>
                    <span className="inline-flex items-center gap-0.5 font-black text-[#4c1d95]">
                      <ResourceIcon
                        type="servant"
                        value={group.extraServants}
                        size={20}
                      />
                    </span>
                    <span>可多觸發：</span>
                    {group.cards.map((card, i) => (
                      <React.Fragment key={`${card.id}-${i}`}>
                        {i > 0 && <span>、</span>}
                        <span
                          onMouseEnter={() => onHoverCard?.(card)}
                          onMouseLeave={() => onHoverCard?.(null)}
                          className={`font-black underline decoration-2 underline-offset-2 cursor-pointer transition ${
                            UNDERLINE_BY_COLOR[card.color]
                          }`}
                        >
                          {card.name}
                        </span>
                        <span className="text-[10px] text-[#785320]">
                          (啟動 {card.activationValue})
                        </span>
                      </React.Fragment>
                    ))}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 錯誤／超支紅框警示 */}
          {allErrors.length > 0 && (
            <div className="rounded-lg bg-rose-100 border-2 border-rose-700 px-3 py-2 text-xs font-bold text-rose-900 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{allErrors.join('；')}</span>
            </div>
          )}

          {/* 5. 底部左右操作列（名稱簡化：取消 / Undo ｜ 確認） */}
          <div className="flex items-center justify-between pt-1">
            <button
              type="button"
              onClick={() => {
                onHoverCard?.(null);
                onCancelOrUndo();
              }}
              className={`px-4 py-2 rounded-xl border-2 text-xs font-black inline-flex items-center gap-1.5 transition ${
                leftIsUndo
                  ? 'bg-[#e6d3ab] hover:bg-rose-100 border-[#8c1d18]/60 text-[#7f1d1d]'
                  : 'bg-[#e2cca0] hover:bg-[#d4b781] border-[#6d4c2a] text-[#3a2210]'
              }`}
            >
              {(leftIsUndo || isLeaderBonus) && (
                <Undo2 className="w-3.5 h-3.5" />
              )}
              {leftLabel}
            </button>

            <div className="flex items-center gap-2.5">
              {mode === 'bonus' && onDeclineBonus && (
                <button
                  type="button"
                  onClick={() => {
                    const maxPossibleValue =
                      breakdown.finalValue +
                      Math.floor(
                        Math.max(0, me.resources.servant - servantsSpent) /
                          breakdown.servantRatio
                      );
                    if (maxPossibleValue < 1 || armedSkip) {
                      setArmedSkip(false);
                      onHoverCard?.(null);
                      onDeclineBonus();
                    } else {
                      setArmedSkip(true);
                    }
                  }}
                  className={`px-3.5 py-2 rounded-xl border-2 text-xs font-black transition ${
                    armedSkip
                      ? 'bg-amber-600 hover:bg-amber-700 border-amber-900 text-white shadow'
                      : 'bg-[#efe0bd] hover:bg-[#e3cfa2] border-[#8c6b3f] text-[#5c3917]'
                  }`}
                >
                  {armedSkip ? '再按一次確認略過' : '略過免費行動'}
                </button>
              )}

              <button
                type="button"
                disabled={!canSubmit}
                onClick={() => {
                  setArmedSkip(false);
                  onHoverCard?.(null);
                  onConfirm(resolvedChoices);
                }}
                className={`px-6 py-2 rounded-xl disabled:opacity-40 border-2 text-white font-black text-sm inline-flex items-center gap-1.5 shadow transition ${
                  isHarvest
                    ? 'bg-[#1e7a44] hover:bg-[#196638] border-[#113d22]'
                    : 'bg-[#9a5b10] hover:bg-[#7f490b] border-[#452404]'
                }`}
              >
                <CheckCircle2 className="w-4 h-4" />
                確認
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
