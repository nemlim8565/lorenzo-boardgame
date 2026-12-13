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

export const EffectRowVisual: React.FC<{
  effects: CardEffect[];
  compact?: boolean;
  zone?: 'top' | 'bottom' | 'inspector';
}> = ({ effects, compact = true, zone = 'bottom' }) => {
  if (effects.length === 0) return null;
  const iconSz = zone === 'inspector' ? 30 : zone === 'top' ? 32 : compact ? 34 : 30;

  return (
    <div className="flex flex-wrap items-center justify-center gap-1.5">
      {effects.map((eff, idx) => {
        switch (eff.kind) {
          case 'gain_resources':
            return (
              <ResourceBundleIcons
                key={idx}
                bundle={eff.resources}
                size={iconSz}
                compact
              />
            );

          case 'council_privilege':
            return eff.count >= 2 && eff.mustBeDifferent ? (
              <DifferentPrivilegesIcon
                key={idx}
                size={Math.max(24, iconSz - 4)}
                count={eff.count}
              />
            ) : (
              <span key={idx} title={`獲得 ${eff.count} 個議會特權`}>
                <PrivilegeIcon size={iconSz} count={eff.count} />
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
                  size={compact ? 26 : 28}
                  compact
                />
                <span>/</span>
                <TowerMiniIcon color={eff.targetColor} size={compact ? 26 : 28} />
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
                  size={compact ? 26 : 28}
                  compact
                />
                <span>/</span>
                <ResourceIcon
                  type={eff.sourceResource}
                  size={compact ? 26 : 28}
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
                    <HarvestIcon size={compact ? 42 : 40} />
                    <span className="text-base font-black text-[#174a29]">
                      +{eff.delta}
                    </span>
                  </span>
                ) : eff.scope === 'production' ? (
                  <span className="inline-flex items-center gap-1">
                    <ProductionIcon size={compact ? 42 : 40} />
                    <span className="text-base font-black text-[#7c3f0c]">
                      +{eff.delta}
                    </span>
                  </span>
                ) : (
                  <TowerMiniIcon
                    color={eff.scope}
                    size={compact ? 42 : 42}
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
                        size={compact ? 28 : 28}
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
                          <ResourceIcon type={r} size={compact ? 28 : 28} />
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
                  size={compact ? 34 : 36}
                />
                {eff.discount?.fixed && (
                  <span className="inline-flex items-center gap-0.5">
                    <span className="text-xs font-black text-[#991b1b]">-</span>
                    <ResourceBundleIcons
                      bundle={eff.discount.fixed}
                      size={compact ? 22 : 24}
                      compact
                    />
                  </span>
                )}
              </span>
            );

          case 'bonus_harvest':
            return (
              <span key={idx} title={`免費執行點數 ${eff.baseValue} 收成`}>
                <HarvestIcon size={compact ? 34 : 36} value={eff.baseValue} />
              </span>
            );

          case 'bonus_production':
            return (
              <span key={idx} title={`免費執行點數 ${eff.baseValue} 生產`}>
                <ProductionIcon size={compact ? 34 : 36} value={eff.baseValue} />
              </span>
            );

          case 'convert': {
            const multiRow = eff.options.length > 1;
            const convSz = multiRow ? 24 : 30;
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
}> = ({ card, compact = true }) => {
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
  const sz = compact
    ? hasRes && hasMil
      ? 29
      : resCount >= 2
      ? 30
      : 33
    : 28;

  return (
    <div className="inline-flex items-center gap-1">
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
}> = ({ card, variant = 'tower', onHover }) => {
  const st = CARD_STYLE[card.color];
  const artPath = getCardArtPath(card);

  if (variant === 'mini') {
    return (
      <div
        onMouseEnter={() => onHover?.(card)}
        onMouseLeave={() => onHover?.(null)}
        className="parchment-card rounded-md overflow-hidden flex flex-col w-full h-[60px] cursor-pointer hover:ring-2 hover:ring-[#fde047] transition"
      >
        {/* 個人板精簡純數值卡面（無插畫與卡名，放大效果圖示；懸停看完整預覽） */}
        <div
          style={{ backgroundColor: st.stripe }}
          className="h-1.5 w-full shrink-0 border-b border-[#3a2313]"
        />
        <div className="px-1 py-0.5 flex-1 flex items-center justify-center gap-1.5 min-h-0">
          {card.activationValue !== undefined &&
            (card.color === 'territory' ? (
              <HarvestIcon size={32} value={card.activationValue} />
            ) : (
              <ProductionIcon size={32} value={card.activationValue} />
            ))}
          {card.permanentEffects.length > 0 ? (
            <EffectRowVisual effects={card.permanentEffects} compact zone="top" />
          ) : card.endGameVp !== undefined ? (
            <ResourceIcon type="vp" size={38} value={card.endGameVp} isEndgame />
          ) : card.immediateEffects.length > 0 ? (
            <span className="inline-flex items-center gap-1">
              <ImmediateLightningIcon size={20} />
              <EffectRowVisual effects={card.immediateEffects} compact zone="top" />
            </span>
          ) : null}
        </div>
      </div>
    );
  }

  if (variant === 'inspector') {
    return (
      <div className="parchment-card rounded-xl overflow-hidden w-[250px]">
        <div
          style={{ backgroundColor: st.stripe, color: st.ribbonText }}
          className="px-3 py-2 border-b-2 border-[#3a2313] flex items-center justify-between gap-2"
        >
          <div className="min-w-0">
            <div className="text-[10px] opacity-90 font-bold">
              {st.label} · 時期 {card.period}
              {card.officialNumber ? ` · #${card.officialNumber}` : ''}
            </div>
            <div className="font-extrabold text-base leading-tight truncate">
              {card.name}
            </div>
          </div>
          <div className="shrink-0">
            <CardCostVisual card={card} compact={false} />
          </div>
        </div>

        <div className="p-2.5 space-y-2">
          <div className="relative h-32 w-full rounded border-2 border-[#3a2313] overflow-hidden">
            <img
              src={artPath}
              alt={card.name}
              className="w-full h-full object-cover pixel-art"
            />
            {card.endGameVp !== undefined && (
              <div className="absolute bottom-1.5 right-1.5">
                <ResourceIcon
                  type="vp"
                  size={44}
                  value={card.endGameVp}
                  isEndgame
                />
              </div>
            )}
          </div>

          {card.immediateEffects.length > 0 && (
            <div className="flex items-center justify-between bg-[#f7ebd0] px-2.5 py-1.5 rounded border border-[#bfa06e]">
              <span className="inline-flex items-center gap-1 text-xs font-extrabold text-[#5c3917]">
                <ImmediateLightningIcon size={18} />
                <span>立即效果</span>
              </span>
              <EffectRowVisual
                effects={card.immediateEffects}
                compact={false}
                zone="inspector"
              />
            </div>
          )}

          {card.permanentEffects.length > 0 && (
            <div className="bg-[#f7ebd0] px-2.5 py-2 rounded border border-[#bfa06e] flex items-center justify-center gap-2.5">
              {card.activationValue !== undefined &&
                (card.color === 'territory' ? (
                  <HarvestIcon size={42} value={card.activationValue} />
                ) : (
                  <ProductionIcon size={42} value={card.activationValue} />
                ))}
              <EffectRowVisual
                effects={card.permanentEffects}
                compact={false}
                zone="inspector"
              />
            </div>
          )}

          <div className="text-[11.5px] text-[#3a2313] bg-[#e9d7b1] border border-[#a98552] rounded p-2 leading-relaxed font-semibold space-y-1">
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
  return (
    <div
      onMouseEnter={() => onHover?.(card)}
      onMouseLeave={() => onHover?.(null)}
      className="parchment-card rounded-md overflow-hidden flex items-stretch flex-1 min-w-0 h-[98px] 2xl:h-[104px]"
    >
      {/* 左側：4 色識別條 ＋ 乾淨像素插畫方窗（125% 縮放下自動收斂為 78px，預留右側寬裕空間） */}
      <div style={{ backgroundColor: st.stripe }} className="w-1.5 shrink-0" />
      <div className="w-[78px] 2xl:w-[96px] shrink-0 p-1 bg-[#e5d2a7] border-r-2 border-[#3b2414]">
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
          className="h-[42px] 2xl:h-[46px] px-1.5 2xl:px-2 border-b border-[#b08f59] flex items-center justify-between gap-1"
        >
          <div className="flex items-center shrink-0">
            <CardCostVisual card={card} compact />
          </div>
          <div className="flex items-center gap-0.5 shrink-0">
            {card.immediateEffects.length > 0 && (
              <>
                <span title="立即效果（取得此卡當下立刻獲得）" className="inline-flex items-center">
                  <ImmediateLightningIcon size={22} />
                </span>
                <EffectRowVisual
                  effects={card.immediateEffects}
                  compact
                  zone="top"
                />
              </>
            )}
          </div>
        </div>

        <div className="flex-1 px-2 flex items-center justify-center gap-2.5">
          {card.activationValue !== undefined && (
            <>
              {card.color === 'territory' ? (
                <HarvestIcon size={44} value={card.activationValue} />
              ) : (
                <ProductionIcon size={44} value={card.activationValue} />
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
