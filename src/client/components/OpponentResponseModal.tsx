import React from 'react';
import { Eye, ShieldAlert } from 'lucide-react';
import { getCardById } from '../../engine/cards';
import type {
  CardDefinition,
  GameState,
  OpponentResponseChoice,
} from '../../engine/types';
import { ColoredRuleText } from './ColoredRuleText';

interface OpponentResponseModalProps {
  G: GameState;
  myPlayerID: string;
  isSpectator?: boolean;
  onRespond: (choice: OpponentResponseChoice) => void;
  onHoverCard?: (card: CardDefinition | null) => void;
}

const BASIC_RESOURCES: {
  key: 'wood' | 'stone' | 'coin' | 'servant';
  label: string;
}[] = [
  { key: 'wood', label: '木頭' },
  { key: 'stone', label: '石頭' },
  { key: 'coin', label: '金錢' },
  { key: 'servant', label: '僕人' },
];

export const OpponentResponseModal: React.FC<OpponentResponseModalProps> = ({
  G,
  myPlayerID,
  isSpectator = false,
  onRespond,
  onHoverCard,
}) => {
  const task = G.opponentResponseQueue?.[0];
  if (!task) return null;

  const targetPlayer = G.players[task.targetPlayerId];
  const sourcePlayer = G.players[task.sourcePlayerId];
  const isMyResponse = !isSpectator && task.targetPlayerId === myPlayerID;

  if (!isMyResponse) {
    return (
      <div
        style={{ top: 'calc(var(--topbar-h, 44px) + 8px)' }}
        className="fixed inset-x-0 z-40 flex justify-center px-3 pointer-events-none"
      >
        <div className="wood-tray rounded-full p-1 shadow-[0_10px_28px_rgba(12,6,2,0.65)]">
          <div className="parchment-scroll rounded-full px-4 py-1.5 flex items-center gap-2 text-xs font-black text-[#2b170a]">
            <Eye className="w-3.5 h-3.5 text-[#8c1d18] shrink-0" />
            <span>
              等待 <strong className="text-[#8c4b0f]">{targetPlayer?.name ?? task.targetPlayerId}</strong> 回應「
              <strong className="text-[#8c1d18]">{task.sourceCardName}</strong>」互動效果
              {(G.opponentResponseQueue?.length ?? 0) > 1
                ? `（剩餘 ${G.opponentResponseQueue!.length} 位對手）`
                : ''}
            </span>
          </div>
        </div>
      </div>
    );
  }

  const me = G.players[myPlayerID];
  if (!me) return null;

  return (
    <div className="fixed inset-0 z-[60] bg-[#1a0e06]/80 flex items-center justify-center p-3">
      <div className="wood-tray rounded-2xl p-2 max-w-md w-full shadow-2xl">
        <div className="parchment-scroll rounded-xl p-4 space-y-3">
          <div className="flex items-center gap-2 border-b border-[#c9a86e] pb-2">
            <ShieldAlert className="w-4 h-4 text-[#991b1b] shrink-0" />
            <div>
              <h3 className="text-sm font-black text-[#2b170a]">
                對手互動回應：{task.sourceCardName}
              </h3>
              <p className="text-xs font-bold text-[#6d4c2a]">
                由 {sourcePlayer?.name ?? task.sourcePlayerId} 觸發，請選擇你的回應方式
              </p>
            </div>
          </div>

          {task.kind === 'DISCARD_CARD_CHOICE' && task.allowedColors && (
            <div className="space-y-1.5 max-h-72 overflow-y-auto">
              <p className="text-xs font-bold text-[#3d2511]">
                請選擇 1 張符合類型的己方發展卡棄置：
              </p>
              {task.allowedColors.flatMap((color) =>
                me.cards[color].map((cid, idx) => {
                  const card = getCardById(cid);
                  return (
                    <button
                      key={`${cid}_${idx}`}
                      type="button"
                      onMouseEnter={() => card && onHoverCard?.(card)}
                      onMouseLeave={() => onHoverCard?.(null)}
                      onClick={() => {
                        onHoverCard?.(null);
                        onRespond({ kind: 'discard_card', cardId: cid });
                      }}
                      className="w-full p-2.5 rounded-lg border border-[#a67c3d] bg-[#fbf1da] hover:bg-[#f2dfba] text-left space-y-0.5 transition"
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
                })
              )}
            </div>
          )}

          {task.kind === 'PAY_RESOURCE_OR_VP' && task.resourceOption && (
            <div className="space-y-2">
              {(() => {
                const resKey = task.resourceOption!.resource;
                const amt = task.resourceOption!.amount;
                const vpAmt = task.vpFallbackAmount ?? 3;
                const label = resKey === 'coin' ? '金錢' : '僕人';
                const canPayRes = me.resources[resKey] >= amt;
                return (
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={!canPayRes}
                      onClick={() => onRespond({ kind: 'pay_resource' })}
                      className="py-3 px-2 rounded-xl border-2 border-[#a67c3d] bg-[#fbf1da] hover:bg-[#f2dfba] disabled:opacity-40 disabled:cursor-not-allowed text-xs font-black text-[#2b170a]"
                    >
                      給予 {amt} {label}
                      <div className="text-[10px] font-bold text-[#6d4c2a] mt-0.5">
                        持有：{me.resources[resKey]}
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => onRespond({ kind: 'pay_vp' })}
                      className="py-3 px-2 rounded-xl border-2 border-[#991b1b] bg-[#fee2e2] hover:bg-[#fecaca] text-xs font-black text-[#7f1d1d]"
                    >
                      支付 {vpAmt} 勝利點數
                      <div className="text-[10px] font-bold text-[#991b1b] mt-0.5">
                        持有：{me.resources.vp}
                      </div>
                    </button>
                  </div>
                );
              })()}
            </div>
          )}

          {task.kind === 'GIVE_ANY_RESOURCE_BUNDLE' && (
            <div className="space-y-2">
              {(() => {
                const amount = task.tributeAmount ?? 1;
                const anyFull = BASIC_RESOURCES.some(
                  (r) => me.resources[r.key] >= amount
                );
                return (
                  <>
                    <p className="text-xs font-bold text-[#3d2511]">
                      請選擇 1 種資源進貢給 {sourcePlayer?.name ?? ''}（需求 {amount} 單位）：
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      {BASIC_RESOURCES.map((r) => {
                        const have = me.resources[r.key];
                        const disabled = anyFull ? have < amount : have <= 0;
                        const actual = Math.min(have, amount);
                        return (
                          <button
                            key={r.key}
                            type="button"
                            disabled={disabled}
                            onClick={() =>
                              onRespond({
                                kind: 'give_resource',
                                resource: r.key,
                              })
                            }
                            className="py-2.5 px-2 rounded-xl border-2 border-[#a67c3d] bg-[#fbf1da] hover:bg-[#f2dfba] disabled:opacity-40 disabled:cursor-not-allowed text-xs font-black text-[#2b170a]"
                          >
                            給予 {actual} {r.label}
                            <div className="text-[10px] font-bold text-[#6d4c2a] mt-0.5">
                              持有：{have}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </>
                );
              })()}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
