import React from 'react';
import { Ban } from 'lucide-react';
import type { CardDefinition, CardEffect } from '../../engine/types';
import { getCardArtPath } from './cardArtMap';
import {
  BonusTowerActionIcon,
  DifferentPrivilegesIcon,
  HarvestIcon,
  ImmediateLightningIcon,
  PrivilegeIcon,
  ProductionIcon,
  ResourceBundleIcons,
  ResourceIcon,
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
          Object.values(e.resources).filter((v) => (v ?? 0) > 0).length,
          iconSz
        );
      case 'council_privilege':
        return iconSz;
      case 'gain_per_card':
      case 'gain_per_resource':
        return bundleWidth(Object.keys(e.gain).length, 26) + 8 + 26 + 8;
      case 'convert': {
        const multi = e.options.length > 1;
        const sz = multi ? 24 : 30;
        return Math.max(
          ...e.options.map(
            (o) =>
              bundleWidth(Object.keys(o.cost).length, sz) +
              12 +
              bundleWidth(Object.keys(o.gain).length, sz + 1) +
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
          42 +
          20 +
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
  const costSz = resN > 0 && hasMil ? 29 : resN >= 2 ? 30 : 33;
  const costW =
    bundleWidth(resN, costSz) +
    (hasMil ? costSz + 2 : 0) +
    (resN > 0 && hasMil ? 16 : 0);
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
      className={`flex flex-wrap items-center justify-center ${
        scale < 1 ? 'gap-0.5' : 'gap-1.5'
      }`}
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
                className="inline-flex items-center justify-center gap-2.5"
              >
                {eff.scope === 'harvest' ? (
                  <span className="inline-flex items-center gap-1">
                    <HarvestIcon size={S(compact ? 42 : 40)} />
                    <span className="text-base font-black text-[#174a29]">
                      +{eff.delta}
                    </span>
                  </span>
                ) : eff.scope === 'production' ? (
                  <span className="inline-flex items-center gap-1">
                    <ProductionIcon size={S(compact ? 42 : 40)} />
                    <span className="text-base font-black text-[#7c3f0c]">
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
                    <span className="text-xs font-black text-[#7c3f0c] leading-none">
                      ➔
                    </span>
                    <ResourceBundleIcons
                      bundle={opt.gain}
                      size={convSz + 1}
                      compact
                    />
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
        }
      })}
    </div>
  );
};

export const CardCostVisual: React.FC<{
  card: CardDefinition;
  compact?: boolean;
  scale?: number;
}> = ({ card, compact = true, scale = 1 }) => {
  const hasRes = Boolean(
    card.cost && Object.values(card.cost).some((v) => v && v > 0)
  );
  const hasMil =
    card.militaryRequirement !== undefined && card.militaryCost !== undefined;

  if (!hasRes && !hasMil) return null;
  const resCount = card.cost
    ? Object.values(card.cost).filter((v) => v && v > 0).length
    : 0;
  // 紫卡雙付款或多項費用時微調尺寸避免擠壓，單一費用盡量放大
  const baseSz = compact
    ? hasRes && hasMil
      ? 29
      : resCount >= 2
      ? 30
      : 33
    : 28;
  const sz = scale >= 1 ? baseSz : Math.max(16, Math.round(baseSz * scale));

  return (
    <div
      className={`inline-flex items-center ${scale < 1 ? 'gap-0.5' : 'gap-1'}`}
    >
      {hasRes && <ResourceBundleIcons bundle={card.cost} size={sz} compact />}
      {hasRes && hasMil && (
        <span className="text-xs font-black text-[#57227d]">/</span>
      )}
      {hasMil && (
        <ResourceIcon
          type="military"
          size={sz + 2}
          value={card.militaryRequirement}
          subCost={card.militaryCost}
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
}> = ({
  card,
  variant = 'tower',
  onHover,
  constrainHeight = true,
  compactInspector = false,
}) => {
  const st = CARD_STYLE[card.color];
  const artPath = getCardArtPath(card);

  if (variant === 'mini') {
    const miniScale = getMiniCardScale(card);
    const mS = (n: number) =>
      miniScale >= 1 ? n : Math.max(14, Math.round(n * miniScale));

    return (
      <div
        onMouseEnter={() => onHover?.(card)}
        onMouseLeave={() => onHover?.(null)}
        className="parchment-card rounded-md overflow-hidden flex flex-col w-full h-[60px] cursor-pointer hover:ring-2 hover:ring-[#fde047] transition"
      >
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
          {card.activationValue !== undefined &&
            (card.color === 'territory' ? (
              <HarvestIcon size={mS(32)} value={card.activationValue} />
            ) : (
              <ProductionIcon size={mS(32)} value={card.activationValue} />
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
            <CardCostVisual card={card} compact={c} scale={c ? 0.8 : 1} />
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
              {card.activationValue !== undefined &&
                (card.color === 'territory' ? (
                  <HarvestIcon size={c ? 32 : 42} value={card.activationValue} />
                ) : (
                  <ProductionIcon size={c ? 32 : 42} value={card.activationValue} />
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
                    <span>{line.slice(colonIdx + 1)}</span>
                  </div>
                );
              }
              return <div key={idx}>{line}</div>;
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
      className="parchment-card rounded-md overflow-hidden flex items-stretch flex-1 min-w-0 h-[98px]"
    >
      {/* 左側：4 色識別條 ＋ 乾淨像素插畫方窗（125% 縮放下自動收斂為 78px，預留右側寬裕空間） */}
      <div style={{ backgroundColor: st.stripe }} className="w-1.5 shrink-0" />
      <div className="w-[78px] shrink-0 p-1 bg-[#e5d2a7] border-r-2 border-[#3b2414]">
        <div className="w-full h-full rounded-sm border-2 border-[#2e1a0d] overflow-hidden bg-[#2b1d12]">
          <img
            src={artPath}
            alt={card.name}
            className="w-full h-full object-cover pixel-art"
          />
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
          {card.activationValue !== undefined && (
            <>
              {card.color === 'territory' ? (
                <HarvestIcon size={bS(44)} value={card.activationValue} />
              ) : (
                <ProductionIcon size={bS(44)} value={card.activationValue} />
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
          ) : null}
        </div>
      </div>
    </div>
  );
};
