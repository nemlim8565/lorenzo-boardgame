import React from 'react';
import { Ban } from 'lucide-react';
import type { CardDefinition, CardEffect } from '../../engine/types';
import { getCardArtPath } from './cardArtMap';
import { ColoredRuleText } from './ColoredRuleText';
import { getSpecialTokenById } from '../../engine/specialTokens';
import {
  AllColorsCardIcon,
  BonusTowerActionIcon,
  DifferentPrivilegesIcon,
  ExtraCardActivateIcon,
  HarvestIcon,
  ImmediateLightningIcon,
  LeaderCardMiniIcon,
  MilitaryFirstIcon,
  PrivilegeIcon,
  ProductionIcon,
  ResourceBundleIcons,
  ResourceIcon,
  SlottedTokenIcon,
  SpecialTokenIcon,
  SpecialTowerNoTaxIcon,
  TowerMiniIcon,
} from './icons/GameIcons';

const CARD_STYLE: Record<
  CardDefinition['color'],
  { stripe: string; topTint: string; ribbonText: string; label: string }
> = {
  territory: { stripe: '#1d663b', topTint: '#dcead7', ribbonText: '#f7efd9', label: '領地卡' },
  character: { stripe: '#1c4f87', topTint: '#d8e4f2', ribbonText: '#f7efd9', label: '角色卡' },
  building: { stripe: '#a66812', topTint: '#f2e0ba', ribbonText: '#fff8e1', label: '建築卡' },
  venture: { stripe: '#57227d', topTint: '#e6daf2', ribbonText: '#f9f0ff', label: '投資卡' },
};

/** 統一轉換為《輝煌的羅倫佐》中文說明書用語並依段落分行 */
function formatRulebookLines(text: string): string[] {
  return text
    .split(/\s*｜\s*/)
    .map((segment) =>
      segment
        .trim()
        .replace(/^費：\s*/, '花費：')
        .replace(/^費\s+/, '花費：')
        .replace(/^費(\d)/, '花費：$1')
        .replace(/終局/g, '遊戲結束時')
        .replace(/(\d+)\s*VP/g, '$1 點勝利點數')
        .replace(/VP/g, '勝利點數')
        .replace(/收成\((\d+)\)/g, '收成 $1')
        .replace(/生產\((\d+)\)/g, '生產 $1')
        .replace(/(\d+)\s*僕(?!人)/g, '$1 僕人')
        .replace(/(\d+)\s*木(?!頭)/g, '$1 木頭')
        .replace(/(\d+)\s*石(?!頭)/g, '$1 石頭')
        .replace(/(\d+)\s*金(?!錢)/g, '$1 金錢')
        .replace(/(\d+)\s*軍(?!事)/g, '$1 軍事')
    )
    .filter(Boolean);
}

// ================= 高塔卡面圖示密度分級縮放 =================
// 依「預估圖示列寬度 ÷ 可用寬度」分級縮放（以 5% 為一級，最小 60%），
// 只縮小真的會溢出的卡面；寬度預估以各圖示在 scale=1 時的實際尺寸加總。
const TOWER_TOP_BUDGET_PX = 142; // 上排：費用 ＋ 立即效果可用寬度（125% 縮放基準）
const TOWER_BOTTOM_BUDGET_PX = 134; // 下排：啟動點數 ＋ 分隔線 ＋ 永久效果可用寬度
const MINI_CARD_BUDGET_PX = 114; // 個人板／對手面板 mini 卡面圖示可用寬度（含 125% 縮放安全餘量）
const MIN_DENSITY_SCALE = 0.6;
const MIN_MINI_SCALE = 0.52;

function bundleWidth(count: number, size: number): number {
  return count <= 0 ? 0 : count * size + (count - 1) * 4;
}

function effectsWidth(effects: CardEffect[], iconSz: number): number {
  const parts = effects.map((e): number => {
    switch (e.kind) {
      case 'gain_resources':
        return bundleWidth(
          Object.values(e.resources).filter((v) => (v ?? 0) !== 0).length,
          iconSz
        );
      case 'council_privilege':
      case 'gain_special_tokens':
      case 'draw_leader_card':
      case 'free_play_leader':
      case 'perm_ignore_one_leader_requirement':
      case 'take_discarded_base_card_free':
        return iconSz + 4;
      case 'gain_per_card':
      case 'gain_per_resource':
      case 'gain_per_played_leader':
        return bundleWidth(Object.keys(e.gain).length, 26) + 8 + 26 + 8;
      case 'gain_per_card_capped_by_value':
        return bundleWidth(Object.keys(e.gain).length, 24) + 8 + 24 + 26;
      case 'slot_special_token_on_activate':
        return 32;
      case 'slot_special_token_on_market':
        return 58;
      case 'perm_no_special_tower_tax':
      case 'jump_to_military_first':
        return 42;
      case 'perm_on_play_leader_gain_token':
        return 66;
      case 'activate_another_card_ignore_value':
        return e.targetColor === 'building_or_territory' ? 68 : 44;
      case 'convert_up_to_activation_value':
        return (
          bundleWidth(Object.keys(e.cost).length, 24) +
          12 +
          bundleWidth(Object.keys(e.gain).length, 24) +
          28
        );
      case 'gain_token_or_pay_tokens_play_leader':
        return 92;
      case 'convert': {
        const multi = e.options.length > 1;
        const sz = multi ? 24 : 30;
        return Math.max(
          ...e.options.map(
            (o) =>
              bundleWidth(Object.keys(o.cost).length, sz) +
              (o.specialTokenCost ? sz + 4 : 0) +
              12 +
              bundleWidth(Object.keys(o.gain).length, sz + 1) +
              (o.specialTokenGain ? sz + 4 : 0) +
              (o.privilegeCount ? sz + 4 : 0) +
              8
          )
        );
      }
      case 'bonus_tower_action':
        return (
          34 +
          (e.discount?.fixed
            ? 8 + bundleWidth(Object.keys(e.discount.fixed).length, 22)
            : 0)
        );
      case 'bonus_harvest':
      case 'bonus_production':
        return 34;
      case 'permanent_action_modifier':
        return (
          44 +
          28 +
          (e.discount?.fixed
            ? 14 + bundleWidth(Object.keys(e.discount.fixed).length, 28)
            : 0) +
          (e.discount?.choice ? 14 + e.discount.choice.options.length * 32 : 0)
        );
      case 'no_tower_floor_bonus':
        return 92;
      default:
        return iconSz;
    }
  });
  return parts.reduce((a, b) => a + b, 0) + Math.max(0, parts.length - 1) * 6;
}

function snapDensityScale(width: number, budget: number): number {
  if (width <= budget) return 1;
  const ratio = budget / width;
  return Math.max(MIN_DENSITY_SCALE, Math.floor(ratio * 20) / 20);
}

export function getTowerRowScales(card: CardDefinition): {
  top: number;
  bottom: number;
} {
  // ---- 上排：費用 ＋ 閃電 ＋ 立即效果 ----
  const resN = card.cost
    ? Object.values(card.cost).filter((v) => (v ?? 0) > 0).length
    : 0;
  const hasMil =
    card.militaryRequirement !== undefined && card.militaryCost !== undefined;
  const hasTokenCost = Boolean(card.specialTokenCost && card.specialTokenCost > 0);
  const costSz = resN > 0 && hasMil ? 29 : resN >= 2 ? 30 : 33;
  const costW =
    bundleWidth(resN, costSz) +
    (hasMil ? costSz + 2 : 0) +
    (resN > 0 && hasMil ? 16 : 0) +
    (hasTokenCost ? costSz + (resN > 0 ? 10 : 0) : 0);
  const immW =
    card.immediateEffects.length > 0
      ? 22 + 2 + effectsWidth(card.immediateEffects, 32)
      : 0;
  const topW = costW + (costW > 0 && immW > 0 ? 4 : 0) + immW;

  // ---- 下排：啟動點數圖示 ＋ 分隔線 ＋ 永久效果／終局勝利盾 ----
  const actW = card.activationValue !== undefined ? 44 + 10 + 2 + 10 : 0;
  const permW =
    card.permanentEffects.length > 0
      ? effectsWidth(card.permanentEffects, 34)
      : card.endGameVp !== undefined
      ? 48
      : card.endGameVpRule
      ? 96
      : 0;
  const bottomW = actW + permW;

  return {
    top: snapDensityScale(topW, TOWER_TOP_BUDGET_PX),
    bottom: snapDensityScale(bottomW, TOWER_BOTTOM_BUDGET_PX),
  };
}

/**
 * 個人板與對手面板 mini 卡面（h-[60px]）專用圖示密度縮放：
 * 同時考量水平寬度與雙排轉換效果的垂直高度，避免資源或效果圖示被裁切。
 */
export function getMiniCardScale(card: CardDefinition): number {
  const actW = card.activationValue !== undefined ? 32 + 6 : 0;
  let effW = 0;
  let hasMultiRowConvert = false;

  if (card.permanentEffects.length > 0) {
    effW = effectsWidth(card.permanentEffects, 32);
    hasMultiRowConvert = card.permanentEffects.some(
      (e) => e.kind === 'convert' && e.options.length > 1
    );
  } else if (card.endGameVp !== undefined) {
    effW = 38;
  } else if (card.endGameVpRule) {
    effW = 84;
  } else if (card.immediateEffects.length > 0) {
    effW = 20 + 4 + effectsWidth(card.immediateEffects, 32);
  }

  const totalW = actW + effW;
  let scale = 1;
  if (totalW > MINI_CARD_BUDGET_PX) {
    scale = Math.max(
      MIN_MINI_SCALE,
      Math.floor((MINI_CARD_BUDGET_PX / totalW) * 20) / 20
    );
  }
  if (hasMultiRowConvert) {
    scale = Math.min(scale, 0.78);
  }
  return scale;
}

export const EffectRowVisual: React.FC<{
  effects: CardEffect[];
  compact?: boolean;
  zone?: 'top' | 'bottom' | 'inspector';
  scale?: number;
}> = ({ effects, compact = true, zone = 'bottom', scale = 1 }) => {
  if (effects.length === 0) return null;
  const S = (n: number) => (scale >= 1 ? n : Math.max(14, Math.round(n * scale)));
  const iconSz = zone === 'inspector' ? 30 : zone === 'top' ? 32 : compact ? 34 : 30;

  return (
    <div
      className={`flex ${
        zone === 'inspector' ? 'flex-wrap' : 'flex-nowrap'
      } items-center justify-center ${scale < 1 ? 'gap-1' : 'gap-1.5'}`}
    >
      {effects.map((eff, idx) => {
        switch (eff.kind) {
          case 'gain_resources':
            return (
              <ResourceBundleIcons
                key={idx}
                bundle={eff.resources}
                size={S(iconSz)}
                compact
              />
            );

          case 'council_privilege':
            return eff.count >= 2 && eff.mustBeDifferent ? (
              <DifferentPrivilegesIcon
                key={idx}
                size={S(Math.max(24, iconSz - 4))}
                count={eff.count}
              />
            ) : (
              <span key={idx} title={`獲得 ${eff.count} 個議會特權`}>
                <PrivilegeIcon size={S(iconSz)} count={eff.count} />
              </span>
            );

          case 'gain_per_card':
            return (
              <span
                key={idx}
                className="inline-flex items-center gap-1 font-black text-[#3a2210] text-xs"
              >
                <ResourceBundleIcons
                  bundle={eff.gain}
                  size={S(compact ? 26 : 28)}
                  compact
                />
                <span>/</span>
                <TowerMiniIcon color={eff.targetColor} size={S(compact ? 26 : 28)} />
              </span>
            );

          case 'gain_per_resource':
            return (
              <span
                key={idx}
                className="inline-flex items-center gap-1 font-black text-[#3a2210] text-xs"
              >
                <ResourceBundleIcons
                  bundle={eff.gain}
                  size={S(compact ? 26 : 28)}
                  compact
                />
                <span>/</span>
                <ResourceIcon
                  type={eff.sourceResource}
                  size={S(compact ? 26 : 28)}
                  value={eff.step}
                />
              </span>
            );

          case 'permanent_action_modifier':
            return (
              <div
                key={idx}
                className={`inline-flex items-center justify-center shrink-0 ${
                  scale < 1 ? 'gap-1' : 'gap-2'
                }`}
              >
                {eff.scope === 'harvest' ? (
                  <span className="inline-flex items-center gap-0.5">
                    <HarvestIcon size={S(compact ? 40 : 40)} />
                    <span
                      className={`${
                        scale < 1 ? 'text-xs' : 'text-base'
                      } font-black text-[#174a29]`}
                    >
                      +{eff.delta}
                    </span>
                  </span>
                ) : eff.scope === 'production' ? (
                  <span className="inline-flex items-center gap-0.5">
                    <ProductionIcon size={S(compact ? 40 : 40)} />
                    <span
                      className={`${
                        scale < 1 ? 'text-xs' : 'text-base'
                      } font-black text-[#7c3f0c]`}
                    >
                      +{eff.delta}
                    </span>
                  </span>
                ) : (
                  <TowerMiniIcon
                    color={eff.scope}
                    size={S(compact ? 42 : 42)}
                    label={`+${eff.delta}`}
                  />
                )}

                {eff.discount?.fixed && (
                  <>
                    <div className="w-[2px] h-9 bg-[#b89762]" />
                    <span className="inline-flex items-center gap-0.5">
                      <span className="text-sm font-black text-[#991b1b]">-</span>
                      <ResourceBundleIcons
                        bundle={eff.discount.fixed}
                        size={S(compact ? 28 : 28)}
                        compact
                      />
                    </span>
                  </>
                )}

                {eff.discount?.choice && (
                  <>
                    <div className="w-[2px] h-9 bg-[#b89762]" />
                    <span className="inline-flex items-center gap-0.5">
                      <span className="text-sm font-black text-[#991b1b]">
                        -{eff.discount.choice.amount}
                      </span>
                      {eff.discount.choice.options.map((r, rIdx) => (
                        <React.Fragment key={r}>
                          {rIdx > 0 && (
                            <span className="text-xs font-black text-[#6d4c2a]">
                              /
                            </span>
                          )}
                          <ResourceIcon type={r} size={S(compact ? 28 : 28)} />
                        </React.Fragment>
                      ))}
                    </span>
                  </>
                )}
              </div>
            );

          case 'no_tower_floor_bonus':
            return (
              <span
                key={idx}
                title="無法領取高塔 3、4 樓圖板格獎勵"
                className="inline-flex items-center gap-1 text-[#991b1b] font-black text-xs"
              >
                <Ban className="w-5 h-5" />
                <span>禁高塔格獎</span>
              </span>
            );

          case 'bonus_tower_action':
            return (
              <span
                key={idx}
                className="inline-flex items-center gap-1"
                title={
                  eff.allowedColors.length === 0 || eff.allowedColors.length >= 4
                    ? `免費執行 1 次點數 ${eff.baseValue} 任一高塔行動`
                    : `免費執行 1 次點數 ${eff.baseValue} 指定高塔行動`
                }
              >
                <BonusTowerActionIcon
                  allowedColors={eff.allowedColors}
                  baseValue={eff.baseValue}
                  size={S(compact ? 34 : 36)}
                />
                {eff.discount?.fixed && (
                  <span className="inline-flex items-center gap-0.5">
                    <span className="text-xs font-black text-[#991b1b]">-</span>
                    <ResourceBundleIcons
                      bundle={eff.discount.fixed}
                      size={S(compact ? 22 : 24)}
                      compact
                    />
                  </span>
                )}
              </span>
            );

          case 'bonus_harvest':
            return (
              <span key={idx} title={`免費執行點數 ${eff.baseValue} 收成`}>
                <HarvestIcon size={S(compact ? 34 : 36)} value={eff.baseValue} />
              </span>
            );

          case 'bonus_production':
            return (
              <span key={idx} title={`免費執行點數 ${eff.baseValue} 生產`}>
                <ProductionIcon size={S(compact ? 34 : 36)} value={eff.baseValue} />
              </span>
            );

          case 'convert': {
            const multiRow = eff.options.length > 1;
            const convSz = S(multiRow ? 24 : 30);
            return (
              <div key={idx} className="flex flex-col gap-0.5 w-full">
                {eff.options.map((opt, oIdx) => (
                  <div
                    key={oIdx}
                    className="flex items-center justify-center gap-1"
                  >
                    <ResourceBundleIcons
                      bundle={opt.cost}
                      size={convSz}
                      compact
                    />
                    {opt.specialTokenCost ? (
                      <SpecialTokenIcon
                        size={convSz}
                        count={opt.specialTokenCost > 1 ? opt.specialTokenCost : undefined}
                      />
                    ) : null}
                    <span className="text-xs font-black text-[#7c3f0c] leading-none">
                      ➔
                    </span>
                    <ResourceBundleIcons
                      bundle={opt.gain}
                      size={convSz + 1}
                      compact
                    />
                    {opt.specialTokenGain ? (
                      <SpecialTokenIcon
                        size={convSz}
                        count={opt.specialTokenGain > 1 ? opt.specialTokenGain : undefined}
                      />
                    ) : null}
                    {opt.privilegeCount ? (
                      <PrivilegeIcon
                        size={convSz}
                        count={opt.privilegeCount}
                      />
                    ) : null}
                  </div>
                ))}
              </div>
            );
          }

          case 'gain_special_tokens':
            return (
              <span key={idx} title={`獲得 ${eff.count} 個特殊代幣`}>
                <SpecialTokenIcon
                  size={S(iconSz)}
                  count={eff.count > 1 ? eff.count : undefined}
                />
              </span>
            );

          case 'draw_leader_card':
            return (
              <span key={idx} title={`抽取 ${eff.count} 張領袖卡`}>
                <LeaderCardMiniIcon
                  size={S(iconSz)}
                  mode="draw"
                  badge={eff.count > 1 ? `×${eff.count}` : undefined}
                />
              </span>
            );

          case 'free_play_leader':
            return (
              <span key={idx} title="無視所有條件免費打出 1 張領袖卡">
                <LeaderCardMiniIcon size={S(iconSz)} mode="free" />
              </span>
            );

          case 'gain_per_played_leader':
            return (
              <span
                key={idx}
                className="inline-flex items-center gap-1 font-black text-[#3a2210] text-xs"
                title="依已打出領袖卡數量獲得獎勵"
              >
                <ResourceBundleIcons
                  bundle={eff.gain}
                  size={S(compact ? 26 : 28)}
                  compact
                />
                <span>/</span>
                <LeaderCardMiniIcon size={S(compact ? 26 : 28)} />
              </span>
            );

          case 'gain_per_card_capped_by_value':
            return (
              <span
                key={idx}
                className="inline-flex items-center gap-0.5 font-black text-[#3a2210] text-xs"
                title="每張對應發展卡獲得獎勵（上限為本次行動點數 N）"
              >
                <ResourceBundleIcons
                  bundle={eff.gain}
                  size={S(compact ? 24 : 26)}
                  compact
                />
                <span>/</span>
                <TowerMiniIcon color={eff.targetColor} size={S(compact ? 24 : 26)} />
                <span className="px-1 py-0.5 rounded bg-[#e8d3a5] border border-[#8f6c3d] text-[9px] font-black text-[#5c3010] leading-none">
                  上限 N
                </span>
              </span>
            );

          case 'slot_special_token_on_activate':
            return (
              <span key={idx} title="放置 1 個特殊代幣於此卡，每次啟動時同時獲得該標記獎勵">
                <SlottedTokenIcon size={S(compact ? 28 : 30)} variant="activate" />
              </span>
            );

          case 'slot_special_token_on_market':
            return (
              <span key={idx} title="放置 1 個特殊代幣於此卡，每次進入市集時同時獲得該標記獎勵">
                <SlottedTokenIcon size={S(compact ? 28 : 30)} variant="market" />
              </span>
            );

          case 'convert_up_to_activation_value':
            return (
              <span
                key={idx}
                className="inline-flex items-center gap-0.5 font-black text-[#3a2210] text-xs"
                title="依本次啟動點數 N，最多重複轉換 N 次"
              >
                <ResourceBundleIcons bundle={eff.cost} size={S(24)} compact />
                <span className="text-xs font-black text-[#7c3f0c]">➔</span>
                <ResourceBundleIcons bundle={eff.gain} size={S(25)} compact />
                <span className="px-1 py-0.5 rounded bg-[#e8d3a5] border border-[#8f6c3d] text-[9px] font-black text-[#5c3010] leading-none">
                  ×N
                </span>
              </span>
            );

          case 'gain_token_or_pay_tokens_play_leader':
            return (
              <span
                key={idx}
                className="inline-flex items-center gap-1 font-black text-[#3a2210] text-xs"
                title={`獲得 1 個特殊代幣，或棄置 ${eff.payTokens} 個特殊代幣免費打出 1 張領袖卡`}
              >
                <SpecialTokenIcon size={S(24)} />
                <span className="text-[#7c2d12]">/</span>
                <SpecialTokenIcon size={S(22)} count={eff.payTokens} />
                <span className="text-[#7c3f0c]">➔</span>
                <LeaderCardMiniIcon size={S(24)} mode="free" />
              </span>
            );

          case 'perm_no_special_tower_tax':
            return (
              <span key={idx} title="進入已有人佔據的第 5 座特殊高塔免付 3 金錢塔稅">
                <SpecialTowerNoTaxIcon size={S(compact ? 30 : 32)} />
              </span>
            );

          case 'perm_on_play_leader_gain_token':
            return (
              <span
                key={idx}
                className="inline-flex items-center gap-1"
                title="每當你打出 1 張領袖卡，獲得 1 個特殊代幣"
              >
                <LeaderCardMiniIcon size={S(26)} />
                <span className="text-xs font-black text-[#7c3f0c]">➔</span>
                <SpecialTokenIcon size={S(24)} />
              </span>
            );

          case 'perm_ignore_one_leader_requirement':
            return (
              <span key={idx} title="打出領袖卡時可忽略其中 1 項條件">
                <LeaderCardMiniIcon size={S(compact ? 30 : 32)} mode="ignore_req" />
              </span>
            );

          case 'jump_to_military_first':
            return (
              <span key={idx} title="軍事軌直接躍升至與第 1 名相同位置">
                <MilitaryFirstIcon size={S(compact ? 30 : 32)} />
              </span>
            );

          case 'activate_another_card_ignore_value':
            return (
              <span
                key={idx}
                title={`無視點數額外啟動 ${eff.count ?? 1} 張發展卡`}
              >
                <ExtraCardActivateIcon
                  size={S(compact ? 24 : 26)}
                  targetColor={eff.targetColor}
                  count={eff.count}
                />
              </span>
            );

          case 'take_discarded_base_card_free':
            return (
              <span
                key={idx}
                title={
                  eff.onlyColor
                    ? '從基礎棄牌堆免費拿取 1 張指定顏色發展卡'
                    : '從基礎棄牌堆免費拿取 1 張發展卡'
                }
              >
                <AllColorsCardIcon
                  size={S(compact ? 28 : 30)}
                  discarded
                  onlyColor={eff.onlyColor}
                />
              </span>
            );

          case 'lose_resources':
            return (
              <span
                key={idx}
                className="inline-flex items-center gap-0.5 px-1 py-0.5 rounded bg-[#fee2e2] border border-[#991b1b]/60 text-[10px] font-black text-[#991b1b]"
                title="強制扣除資源或分數"
              >
                <span>−</span>
                <ResourceBundleIcons bundle={eff.resources} size={S(compact ? 18 : 20)} />
              </span>
            );

          case 'lose_all_servants':
            return (
              <span
                key={idx}
                className="inline-flex items-center gap-0.5 px-1 py-0.5 rounded bg-[#fee2e2] border border-[#991b1b]/60 text-[10px] font-black text-[#991b1b]"
              >
                <span>棄全僕</span>
                {eff.gain && (
                  <>
                    <span>→</span>
                    <ResourceBundleIcons bundle={eff.gain} size={S(compact ? 18 : 20)} />
                  </>
                )}
              </span>
            );

          case 'choice_gain':
            return (
              <span key={idx} className="inline-flex items-center gap-0.5 text-[10px] font-black text-[#3a2210]">
                {eff.options.map((o, oIdx) => (
                  <React.Fragment key={oIdx}>
                    {oIdx > 0 && <span className="text-[#8c4b0f]">/</span>}
                    <ResourceBundleIcons bundle={o.gain} size={S(compact ? 20 : 22)} />
                  </React.Fragment>
                ))}
              </span>
            );

          case 'perm_ignore_large_space_penalty':
            return (
              <span
                key={idx}
                className="px-1 py-0.5 rounded bg-[#dcfce7] border border-[#15803d]/60 text-[10px] font-black text-[#14532d]"
              >
                {eff.space === 'production' ? '生產大格免-3' : '收成大格免-3'}
              </span>
            );

          case 'borrow_opponent_action':
            return (
              <span
                key={idx}
                className="px-1 py-0.5 rounded bg-[#e0f2fe] border border-[#0369a1]/60 text-[10px] font-black text-[#0c4a6e]"
              >
                借對手{eff.mode === 'production' ? '生產' : '收成'} {eff.baseValue}
              </span>
            );

          case 'opponents_discard_card':
            return (
              <span
                key={idx}
                className="px-1 py-0.5 rounded bg-[#fee2e2] border border-[#991b1b]/60 text-[10px] font-black text-[#991b1b]"
              >
                對手棄卡
              </span>
            );

          case 'extort_opponents':
            return (
              <span
                key={idx}
                className="px-1 py-0.5 rounded bg-[#fef3c7] border border-[#b45309]/60 text-[10px] font-black text-[#78350f]"
              >
                對手繳{eff.opponentResourceOption.amount}
                {eff.opponentResourceOption.resource === 'coin' ? '金' : '僕'}/3勝
              </span>
            );

          case 'discard_own_card_for_vp':
            return (
              <span
                key={idx}
                className="px-1 py-0.5 rounded bg-[#fef3c7] border border-[#b45309]/60 text-[10px] font-black text-[#78350f]"
              >
                棄{eff.target === 'character' ? '角色' : '領袖'}→+{eff.vp}勝
              </span>
            );

          case 'empty_market_or_privilege':
            return (
              <span
                key={idx}
                className="px-1 py-0.5 rounded bg-[#fef3c7] border border-[#b45309]/60 text-[10px] font-black text-[#78350f]"
              >
                空市集/特權
              </span>
            );

          case 'tribute_from_opponents':
            return (
              <span
                key={idx}
                className="px-1 py-0.5 rounded bg-[#fef3c7] border border-[#b45309]/60 text-[10px] font-black text-[#78350f]"
              >
                對手各貢{eff.amount}資源
              </span>
            );

          case 'copy_own_territory_harvest':
            return (
              <span key={idx} className="px-1 py-0.5 rounded bg-[#dcfce7] border border-[#15803d]/60 text-[10px] font-black text-[#14532d]">
                複製己方領地
              </span>
            );

          case 'opponents_lose_resource':
            return (
              <span key={idx} className="px-1 py-0.5 rounded bg-[#fee2e2] border border-[#991b1b]/60 text-[10px] font-black text-[#991b1b]">
                對手−{eff.amount}{eff.resource === 'military' ? '軍' : '信'}
              </span>
            );

          case 'ks9_free_character_from_board':
            return (
              <span key={idx} className="px-1 py-0.5 rounded bg-[#dbeafe] border border-[#1d4ed8]/60 text-[10px] font-black text-[#1e3a8a]">
                免費拿角色(免稅)
              </span>
            );

          case 'copy_opponent_character_immediate':
            return (
              <span key={idx} className="px-1 py-0.5 rounded bg-[#ede9fe] border border-[#6d28d9]/60 text-[10px] font-black text-[#4c1d95]">
                複製對手角色立即
              </span>
            );

          case 'perm_double_tower_bonuses':
            return (
              <span key={idx} className="px-1 py-0.5 rounded bg-[#fef3c7] border border-[#b45309]/60 text-[10px] font-black text-[#78350f]">
                高塔樓層獎×2
              </span>
            );

          case 'perm_on_excommunicated_gain_vp':
            return (
              <span key={idx} className="px-1 py-0.5 rounded bg-[#fee2e2] border border-[#991b1b]/60 text-[10px] font-black text-[#991b1b]">
                被絕罰+{eff.vp}勝
              </span>
            );

          case 'perm_opponents_production_penalty':
            return (
              <span key={idx} className="px-1 py-0.5 rounded bg-[#fee2e2] border border-[#991b1b]/60 text-[10px] font-black text-[#991b1b]">
                對手生產{eff.delta}
              </span>
            );

          case 'gain_vp_per_four_vp':
            return (
              <span key={idx} className="px-1 py-0.5 rounded bg-[#fef3c7] border border-[#b45309]/60 text-[10px] font-black text-[#78350f]">
                每4勝+1勝
              </span>
            );

          case 'copy_own_venture_immediate':
            return (
              <span key={idx} className="px-1 py-0.5 rounded bg-[#f3e8ff] border border-[#7e22ce]/60 text-[10px] font-black text-[#581c87]">
                複製己方投資立即
              </span>
            );

          case 'convert_servant_to_leader':
            return (
              <span key={idx} className="px-1 py-0.5 rounded bg-[#ede9fe] border border-[#6d28d9]/60 text-[10px] font-black text-[#4c1d95]">
                {eff.servants}僕→1領袖
              </span>
            );
        }
      })}
    </div>
  );
};

export const EndGameVpRuleVisual: React.FC<{
  rule: NonNullable<CardDefinition['endGameVpRule']>;
  size?: number;
}> = ({ rule, size = 30 }) => {
  const iconSz = Math.max(18, Math.round(size * 0.78));
  if (rule.kind === 'if_never_excommunicated') {
    return (
      <span
        className="inline-flex items-center gap-1 font-black text-[#3a2210] text-xs"
        title="若整局從未被教會絕罰，獲得此勝利點數"
      >
        <ResourceIcon type="vp" size={size} value={rule.vp} isEndgame />
        <span className="px-1 py-0.5 rounded bg-[#fef3c7] border border-[#b45309]/60 text-[10px] font-black text-[#92400e] leading-none">
          無絕罰
        </span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 font-black text-[#3a2210] text-xs">
      <ResourceIcon type="vp" size={size} value={rule.vpPerUnit} isEndgame />
      {'maxVp' in rule && (
        <span className="px-1 py-0.5 rounded bg-[#fee2e2] border border-[#b91c1c]/60 text-[10px] font-black text-[#991b1b] leading-none">
          ≤{rule.maxVp}
        </span>
      )}
      <span>/</span>
      {rule.kind === 'per_special_token' && <SpecialTokenIcon size={iconSz} />}
      {rule.kind === 'per_wood_stone_pair' && (
        <span className="inline-flex items-center gap-0.5">
          <ResourceIcon type="wood" size={iconSz} />
          <ResourceIcon type="stone" size={iconSz} />
        </span>
      )}
      {rule.kind === 'per_servant' && <ResourceIcon type="servant" size={iconSz} />}
      {rule.kind === 'per_military_step' && (
        <ResourceIcon type="military" size={iconSz} value={rule.step} />
      )}
      {rule.kind === 'per_played_leader' && (
        <span className="px-1 py-0.5 rounded bg-[#ede9fe] border border-[#6d28d9]/60 text-[10px] font-black text-[#4c1d95] leading-none">
          領袖
        </span>
      )}
      {rule.kind === 'per_card_color' && (
        <span className="px-1 py-0.5 rounded bg-[#fef3c7] border border-[#92400e]/60 text-[10px] font-black text-[#78350f] leading-none">
          {rule.color === 'territory'
            ? '領地'
            : rule.color === 'character'
              ? '角色'
              : rule.color === 'building'
                ? '建築'
                : '投資'}
        </span>
      )}
    </span>
  );
};

export const CardCostVisual: React.FC<{
  card: CardDefinition;
  compact?: boolean;
  scale?: number;
  onDarkHeader?: boolean;
}> = ({ card, compact = true, scale = 1, onDarkHeader = false }) => {
  const hasRes = Boolean(
    card.cost && Object.values(card.cost).some((v) => v && v > 0)
  );
  const hasAltRes = Boolean(
    card.alternativeResourceCosts && card.alternativeResourceCosts.length > 0
  );
  const hasMilPerOpp = Boolean(card.militaryPerOpponent && card.militaryPerOpponent > 0);
  const hasDiscardCost = Boolean(card.discardOwnedCardColor);
  const hasMil =
    card.militaryRequirement !== undefined && card.militaryCost !== undefined;
  const hasTokenCost = Boolean(
    card.specialTokenCost && card.specialTokenCost > 0
  );

  if (!hasRes && !hasAltRes && !hasMilPerOpp && !hasDiscardCost && !hasMil && !hasTokenCost) {
    return null;
  }

  if (hasMilPerOpp) {
    return (
      <span className="inline-flex items-center gap-0.5 text-[11px] font-black text-[#fef3c7]">
        <ResourceIcon
          type="military"
          size={Math.round((compact ? 22 : 26) * scale)}
          value={card.militaryPerOpponent}
        />
        <span>×對手</span>
      </span>
    );
  }

  if (hasAltRes && card.alternativeResourceCosts) {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-black">
        {card.alternativeResourceCosts.map((bundle, idx) => (
          <React.Fragment key={idx}>
            {idx > 0 && (
              <span className={onDarkHeader ? 'text-[#fde68a]' : 'text-[#5b3216]'}>
                /
              </span>
            )}
            <ResourceBundleIcons
              bundle={bundle}
              size={Math.round((compact ? 22 : 26) * scale)}
            />
          </React.Fragment>
        ))}
      </span>
    );
  }
  const resCount = card.cost
    ? Object.values(card.cost).filter((v) => v && v > 0).length
    : 0;
  // 紫卡雙付款或多項費用時微調尺寸避免擠壓，單一費用盡量放大
  const baseSz = compact
    ? hasRes && (hasMil || hasTokenCost)
      ? 28
      : resCount >= 2
      ? 30
      : 33
    : 28;
  const sz = scale >= 1 ? baseSz : Math.max(16, Math.round(baseSz * scale));
  const slashClass = onDarkHeader
    ? 'text-sm font-black text-[#fff6df] drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)] px-0.5'
    : 'text-sm font-black text-[#3a2210] px-0.5';

  return (
    <div
      className={`inline-flex items-center ${scale < 1 ? 'gap-0.5' : 'gap-1'}`}
    >
      {hasRes && <ResourceBundleIcons bundle={card.cost} size={sz} compact />}
      {hasRes && hasMil && card.ventureCostMode !== 'both' && (
        <span className={slashClass}>/</span>
      )}
      {hasMil && (
        <ResourceIcon
          type="military"
          size={sz + 2}
          value={card.militaryRequirement}
          subCost={card.militaryCost}
        />
      )}
      {hasTokenCost && (hasRes || hasMil) && card.specialTokenCostMode === 'either' && (
        <span className={slashClass}>/</span>
      )}
      {hasTokenCost && (
        <SpecialTokenIcon
          size={sz}
          count={card.specialTokenCost! > 1 ? card.specialTokenCost : undefined}
        />
      )}
    </div>
  );
};

// ================= 正式卡面元件（高塔採緊湊橫式無字卡面；放大鏡才顯示卡名與繁中詳述） =================
export const CardVisual: React.FC<{
  card: CardDefinition;
  variant?: 'tower' | 'mini' | 'inspector';
  onHover?: (card: CardDefinition | null) => void;
  constrainHeight?: boolean;
  compactInspector?: boolean;
  slottedTokenId?: string;
  emphasizeColor?: boolean;
}> = ({
  card,
  variant = 'tower',
  onHover,
  constrainHeight = true,
  compactInspector = false,
  slottedTokenId,
  emphasizeColor = false,
}) => {
  const st = CARD_STYLE[card.color];
  const artPath = getCardArtPath(card);
  const isVariableActivation = card.permanentEffects.some(
    (e) =>
      e.kind === 'gain_per_card_capped_by_value' ||
      e.kind === 'convert_up_to_activation_value'
  );
  const displayActivationValue: number | string | undefined =
    card.activationValue !== undefined
      ? isVariableActivation
        ? 'N'
        : card.activationValue
      : undefined;

  if (variant === 'mini') {
    const miniScale = getMiniCardScale(card);
    const mS = (n: number) =>
      miniScale >= 1 ? n : Math.max(14, Math.round(n * miniScale));

    const slottedDef = slottedTokenId ? getSpecialTokenById(slottedTokenId) : undefined;
    return (
      <div
        onMouseEnter={() => onHover?.(card)}
        onMouseLeave={() => onHover?.(null)}
        title={slottedDef ? `已鑲嵌特殊代幣：${slottedDef.description}` : undefined}
        className="parchment-card relative rounded-md overflow-hidden flex flex-col w-full h-[60px] cursor-pointer hover:ring-2 hover:ring-[#fde047] transition"
      >
        {slottedDef && (
          <span className="absolute bottom-0.5 right-0.5 z-10 px-1 py-0.2 rounded bg-[#2c2a29]/90 border border-[#d4af37] text-[8.5px] font-black text-[#fde68a] max-w-[92%] truncate pointer-events-none">
            {slottedDef.description}
          </span>
        )}
        {/* 個人板／對手面板精簡純數值卡面（依圖示密度自動縮放，避免資源或效果圖示被裁切） */}
        <div
          style={{ backgroundColor: st.stripe }}
          className="h-1.5 w-full shrink-0 border-b border-[#3a2313]"
        />
        <div
          className={`px-1 py-0.5 flex-1 flex items-center justify-center min-h-0 ${
            miniScale < 0.85 ? 'gap-0.5' : 'gap-1.5'
          }`}
        >
          {displayActivationValue !== undefined &&
            (card.color === 'territory' ? (
              <HarvestIcon size={mS(32)} value={displayActivationValue} />
            ) : (
              <ProductionIcon size={mS(32)} value={displayActivationValue} />
            ))}
          {card.permanentEffects.length > 0 ? (
            <EffectRowVisual
              effects={card.permanentEffects}
              compact
              zone="top"
              scale={miniScale}
            />
          ) : card.endGameVp !== undefined ? (
            <ResourceIcon
              type="vp"
              size={mS(38)}
              value={card.endGameVp}
              isEndgame
            />
          ) : card.endGameVpRule ? (
            <EndGameVpRuleVisual rule={card.endGameVpRule} size={mS(30)} />
          ) : card.immediateEffects.length > 0 ? (
            <span className="inline-flex items-center gap-0.5">
              <ImmediateLightningIcon size={mS(20)} />
              <EffectRowVisual
                effects={card.immediateEffects}
                compact
                zone="top"
                scale={miniScale}
              />
            </span>
          ) : null}
        </div>
      </div>
    );
  }

  if (variant === 'inspector') {
    const c = compactInspector;
    const hasMultiRowPerm = card.permanentEffects.some(
      (e) => e.kind === 'convert' && e.options.length > 1
    );
    return (
      <div
        className="parchment-card rounded-xl overflow-hidden flex flex-col shrink-0"
        style={{
          width: c ? '212px' : '250px',
          maxWidth: '84vw',
          ...(constrainHeight
            ? {
                maxHeight:
                  'calc(100dvh - var(--topbar-h, 44px) - var(--tray-h, 80px) - 28px)',
              }
            : {}),
        }}
      >
        <div
          style={{
            backgroundColor: st.stripe,
            color: st.ribbonText,
            ...(c ? { height: '48px' } : {}),
          }}
          className={`${
            c ? 'px-2 py-1.5 gap-1.5' : 'px-3 py-2 gap-2'
          } border-b-2 border-[#3a2313] flex items-center justify-between shrink-0`}
        >
          <div className="min-w-0">
            <div
              style={{ fontSize: '10px' }}
              className="opacity-90 font-bold leading-tight"
            >
              {st.label} · 時期 {card.period}
              {card.officialNumber ? ` · #${card.officialNumber}` : ''}
            </div>
            <div
              style={{ fontSize: c ? '14px' : '16px' }}
              className="font-extrabold leading-tight truncate"
            >
              {card.name}
            </div>
          </div>
          <div className="shrink-0">
            <CardCostVisual card={card} compact={c} scale={c ? 0.8 : 1} onDarkHeader />
          </div>
        </div>

        <div
          className={`${c ? 'p-2 space-y-1.5' : 'p-2.5 space-y-2'} ${
            constrainHeight ? 'overflow-y-auto min-h-0' : ''
          }`}
        >
          <div
            style={{ height: c ? '108px' : '128px' }}
            className="relative w-full rounded border-2 border-[#3a2313] overflow-hidden shrink-0"
          >
            <img
              src={artPath}
              alt={card.name}
              className="w-full h-full object-cover pixel-art"
            />
            {card.endGameVp !== undefined && card.permanentEffects.length > 0 && (
              <div className="absolute bottom-1 right-1">
                <ResourceIcon
                  type="vp"
                  size={c ? 36 : 44}
                  value={card.endGameVp}
                  isEndgame
                />
              </div>
            )}
          </div>

          {card.immediateEffects.length > 0 ? (
            <div
              style={c ? { height: '44px' } : undefined}
              className={`flex items-center justify-between bg-[#f7ebd0] rounded border border-[#bfa06e] overflow-hidden shrink-0 ${
                c ? 'px-2 py-1' : 'px-2.5 py-1.5'
              }`}
            >
              <span
                style={{ fontSize: '12px' }}
                className="inline-flex items-center gap-1 font-extrabold text-[#5c3917] shrink-0"
              >
                <ImmediateLightningIcon size={c ? 14 : 18} />
                <span>立即效果</span>
              </span>
              <EffectRowVisual
                effects={card.immediateEffects}
                compact={c}
                zone="inspector"
                scale={c ? 0.78 : 1}
              />
            </div>
          ) : c ? (
            <div
              style={{ height: '44px' }}
              className="rounded shrink-0"
              aria-hidden="true"
            />
          ) : null}

          {card.permanentEffects.length > 0 ? (
            <div
              style={c ? { height: '58px' } : undefined}
              className={`bg-[#f7ebd0] rounded border border-[#bfa06e] flex items-center justify-center overflow-hidden shrink-0 ${
                c ? 'px-2 py-1 gap-1.5' : 'px-2.5 py-2 gap-2.5'
              }`}
            >
              {displayActivationValue !== undefined &&
                (card.color === 'territory' ? (
                  <HarvestIcon size={c ? 32 : 42} value={displayActivationValue} />
                ) : (
                  <ProductionIcon size={c ? 32 : 42} value={displayActivationValue} />
                ))}
              <EffectRowVisual
                effects={card.permanentEffects}
                compact={c}
                zone="inspector"
                scale={c ? (hasMultiRowPerm ? 0.68 : 0.8) : 1}
              />
            </div>
          ) : card.endGameVp !== undefined ? (
            <div
              style={c ? { height: '58px' } : undefined}
              className={`bg-[#f7ebd0] rounded border border-[#bfa06e] flex items-center justify-between overflow-hidden shrink-0 ${
                c ? 'px-2.5 py-1' : 'px-3 py-1.5'
              }`}
            >
              <span
                style={{ fontSize: '12px' }}
                className="font-extrabold text-[#5c3917] shrink-0"
              >
                遊戲結束得分
              </span>
              <ResourceIcon
                type="vp"
                size={c ? 38 : 44}
                value={card.endGameVp}
                isEndgame
              />
            </div>
          ) : card.endGameVpRule ? (
            <div
              style={c ? { height: '58px' } : undefined}
              className={`bg-[#f7ebd0] rounded border border-[#bfa06e] flex items-center justify-between overflow-hidden shrink-0 ${
                c ? 'px-2 py-1' : 'px-3 py-1.5'
              }`}
            >
              <span
                style={{ fontSize: '12px' }}
                className="font-extrabold text-[#5c3917] shrink-0"
              >
                遊戲結束得分
              </span>
              <EndGameVpRuleVisual
                rule={card.endGameVpRule}
                size={c ? 28 : 34}
              />
            </div>
          ) : c ? (
            <div
              style={{ height: '58px' }}
              className="rounded shrink-0"
              aria-hidden="true"
            />
          ) : null}

          <div
            style={{
              fontSize: c ? '12px' : '11.5px',
              ...(c ? { height: '102px' } : {}),
            }}
            className={`text-[#3a2313] bg-[#e9d7b1] border border-[#a98552] rounded font-semibold shrink-0 ${
              c
                ? 'p-1.5 leading-snug space-y-0.5 overflow-y-auto'
                : 'p-2 leading-relaxed space-y-1'
            }`}
          >
            {formatRulebookLines(card.description).map((line, idx) => {
              const colonIdx = line.indexOf('：');
              if (colonIdx > 0 && colonIdx <= 8) {
                return (
                  <div key={idx}>
                    <span className="font-extrabold text-[#5c3010]">
                      {line.slice(0, colonIdx + 1)}
                    </span>
                    <ColoredRuleText text={line.slice(colonIdx + 1)} />
                  </div>
                );
              }
              return (
                <div key={idx}>
                  <ColoredRuleText text={line} />
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  // variant === 'tower'：v4 橫式無字大圖示桌遊卡（鎖定高度 104px，放大圖示填滿留白）
  // 圖示過多的卡面依每排圖示數量分級縮放（≤4 原尺寸、5 → 90%、6 → 80%、≥7 → 70%）
  const rowScale = getTowerRowScales(card);
  const tS = (n: number) =>
    rowScale.top >= 1 ? n : Math.max(16, Math.round(n * rowScale.top));
  const bS = (n: number) =>
    rowScale.bottom >= 1 ? n : Math.max(24, Math.round(n * rowScale.bottom));
  return (
    <div
      onMouseEnter={() => onHover?.(card)}
      onMouseLeave={() => onHover?.(null)}
      style={emphasizeColor ? { boxShadow: `inset 0 0 0 2px ${st.stripe}` } : undefined}
      className="parchment-card rounded-md overflow-hidden flex items-stretch flex-1 min-w-0 h-[98px]"
    >
      {/* 左側：4 色識別條 ＋ 乾淨像素插畫方窗（第 5 特殊高塔加強色條與左上色標以一眼辨識牌色） */}
      <div
        style={{ backgroundColor: st.stripe }}
        className={`${emphasizeColor ? 'w-2.5' : 'w-1.5'} shrink-0`}
      />
      <div className="w-[78px] shrink-0 p-1 bg-[#e5d2a7] border-r-2 border-[#3b2414]">
        <div className="relative w-full h-full rounded-sm border-2 border-[#2e1a0d] overflow-hidden bg-[#2b1d12]">
          <img
            src={artPath}
            alt={card.name}
            className="w-full h-full object-cover pixel-art"
          />
          {emphasizeColor && (
            <span
              style={{ backgroundColor: st.stripe, color: st.ribbonText }}
              className="absolute top-0.5 left-0.5 px-1 py-0.2 rounded text-[9px] font-black leading-tight shadow border border-black/40"
            >
              {st.label.replace('卡', '')}
            </span>
          )}
        </div>
      </div>

      {/* 右側大圖示區：上段（左費用／右立即）＋ 下段（大號斧頭收成／齒輪生產／彩色卡+2／紅金桂冠勝利盾） */}
      <div className="flex-1 min-w-0 flex flex-col">
        <div
          style={{ backgroundColor: st.topTint }}
          className="h-[42px] px-1.5 border-b border-[#b08f59] flex items-center justify-between gap-1"
        >
          <div className="flex items-center shrink-0">
            <CardCostVisual card={card} compact scale={rowScale.top} />
          </div>
          <div className="flex items-center gap-0.5 shrink-0">
            {card.immediateEffects.length > 0 && (
              <>
                <span title="立即效果（取得此卡當下立刻獲得）" className="inline-flex items-center">
                  <ImmediateLightningIcon size={tS(22)} />
                </span>
                <EffectRowVisual
                  effects={card.immediateEffects}
                  compact
                  zone="top"
                  scale={rowScale.top}
                />
              </>
            )}
          </div>
        </div>

        <div className="flex-1 px-2 flex items-center justify-center gap-2.5">
          {displayActivationValue !== undefined && (
            <>
              {card.color === 'territory' ? (
                <HarvestIcon size={bS(44)} value={displayActivationValue} />
              ) : (
                <ProductionIcon size={bS(44)} value={displayActivationValue} />
              )}
              <div className="w-[2px] h-10 bg-[#b89762] shrink-0" />
            </>
          )}

          {card.permanentEffects.length > 0 ? (
            <div className="flex-1 flex items-center justify-center min-w-0">
              <EffectRowVisual
                effects={card.permanentEffects}
                compact
                zone="bottom"
                scale={rowScale.bottom}
              />
            </div>
          ) : card.endGameVp !== undefined ? (
            <ResourceIcon
              type="vp"
              size={48}
              value={card.endGameVp}
              isEndgame
            />
          ) : card.endGameVpRule ? (
            <EndGameVpRuleVisual rule={card.endGameVpRule} size={bS(34)} />
          ) : null}
        </div>
      </div>
    </div>
  );
};
