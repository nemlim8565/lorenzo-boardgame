import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Church,
  Eye,
  Hand,
  ScrollText,
  Users,
} from 'lucide-react';
import type {
  CardDefinition,
  ExcommunicationTile,
  GameState,
} from '../../engine/types';
import { CardVisual } from './CardVisual';
import { ResourceIcon, TowerMiniIcon } from './icons/GameIcons';
import { PLAYER_COLOR_BADGE } from './uiHelpers';

interface InspectorSidebarProps {
  G: GameState;
  myPlayerID: string;
  hoveredCard: CardDefinition | null;
  hoveredExcomm: ExcommunicationTile | null;
}

export const InspectorSidebar: React.FC<InspectorSidebarProps> = ({
  G,
  myPlayerID,
  hoveredCard,
  hoveredExcomm,
}) => {
  const [logExpanded, setLogExpanded] = useState(true);

  return (
    <aside className="w-full xl:w-[320px] shrink-0 space-y-3">
      {/* 1. 卡牌／懲罰高畫質放大鏡 */}
      <div className="rounded-2xl border-2 border-amber-800/70 bg-[#1a110b]/95 p-3 shadow-xl space-y-2">
        <div className="flex items-center gap-1.5 text-xs font-extrabold text-amber-300">
          <Eye className="w-4 h-4" />
          <span>圖板放大檢視器</span>
        </div>

        {hoveredCard ? (
          <CardVisual card={hoveredCard} variant="inspector" />
        ) : hoveredExcomm ? (
          <div className="rounded-xl border-2 border-rose-600/70 bg-rose-950/60 p-3 space-y-2">
            <div className="flex items-center gap-2 text-rose-200 font-bold text-sm">
              <Church className="w-4 h-4 text-rose-400" />
              <span>
                第 {hoveredExcomm.period} 時期懲罰：{hoveredExcomm.name}
              </span>
            </div>
            <p className="text-xs text-rose-100 leading-relaxed">
              {hoveredExcomm.description}
            </p>
          </div>
        ) : (
          <div className="rounded-xl border border-amber-900/50 bg-[#120b07]/80 p-3 text-xs text-amber-100/75 space-y-2">
            <div className="flex items-center gap-1.5 text-amber-300 font-bold">
              <Hand className="w-4 h-4" />
              <span>2D 實體桌遊操作提示</span>
            </div>
            <ul className="space-y-1 text-[11px] list-disc list-inside text-amber-100/70">
              <li>
                按住底部個人板的<strong className="text-amber-200">木質家族棋子</strong>，直接拖曳至主圖板任一亮光圓槽！
              </li>
              <li>
                <span className="text-emerald-300 font-bold">綠光</span>＝直接可放；
                <span className="text-amber-300 font-bold">金光 +N僕</span>＝補僕人可放；
                <span className="text-stone-400 font-bold">灰暗</span>＝不可放。
              </li>
              <li>滑鼠移到任何發展卡或教會懲罰板塊上，此處即刻放大詳閱！</li>
            </ul>
          </div>
        )}
      </div>

      {/* 2. 所有玩家實體資源與軍事／VP 摘要 */}
      <div className="rounded-2xl border-2 border-amber-800/70 bg-[#1a110b]/95 p-3 shadow-xl space-y-2">
        <div className="flex items-center gap-1.5 text-xs font-extrabold text-amber-300">
          <Users className="w-4 h-4" />
          <span>場上家族勢力總覽</span>
        </div>

        <div className="space-y-2">
          {G.turnOrder.map((pid, idx) => {
            const p = G.players[pid];
            const isCurrent =
              G.phase === 'ACTION' && G.currentPlayerIndex === idx;
            const isMe = pid === myPlayerID;

            return (
              <div
                key={pid}
                className={`rounded-xl border p-2 space-y-1.5 transition ${
                  isCurrent
                    ? 'bg-amber-950/50 border-amber-400/80 shadow-md'
                    : isMe
                    ? 'bg-[#261a11] border-amber-700/60'
                    : 'bg-[#140d08] border-amber-950/80'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span
                      className={`px-1.5 py-0.5 rounded-full border text-[10px] font-extrabold shrink-0 ${
                        PLAYER_COLOR_BADGE[p.color]
                      }`}
                    >
                      #{idx + 1}
                    </span>
                    <span className="text-xs font-bold text-amber-50 truncate">
                      {p.name}
                      {isMe ? ' (你)' : ''}
                    </span>
                  </div>
                  <div className="flex items-center gap-1 text-[10px] text-amber-200/80 shrink-0">
                    <span>棋 {p.availableWorkers.length}/4</span>
                  </div>
                </div>

                {/* 視覺化資源列 */}
                <div className="grid grid-cols-7 gap-1 text-center">
                  {(
                    [
                      'wood',
                      'stone',
                      'servant',
                      'coin',
                      'vp',
                      'military',
                      'faith',
                    ] as const
                  ).map((res) => (
                    <div
                      key={res}
                      className="rounded bg-[#0f0906] border border-amber-950/80 py-0.5 flex flex-col items-center"
                    >
                      <ResourceIcon type={res} size={12} />
                      <span className="text-[10px] font-extrabold text-amber-100 leading-tight mt-0.5">
                        {p.resources[res]}
                      </span>
                    </div>
                  ))}
                </div>

                {/* 四色卡片張數小徽章 */}
                <div className="flex items-center justify-between text-[10px] text-amber-200/75">
                  <div className="flex items-center gap-2">
                    {(
                      ['territory', 'character', 'building', 'venture'] as const
                    ).map((c) => (
                      <span key={c} className="inline-flex items-center gap-0.5">
                        <TowerMiniIcon color={c} size={11} />
                        <span className="font-bold">{p.cards[c].length}</span>
                      </span>
                    ))}
                  </div>
                  {p.excommunicatedPeriods.length > 0 && (
                    <span className="text-rose-300 font-bold">
                      懲罰 P{p.excommunicatedPeriods.join(',')}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 3. 可折疊編年史（行動紀錄） */}
      <div className="rounded-2xl border-2 border-amber-800/70 bg-[#1a110b]/95 p-3 shadow-xl">
        <button
          type="button"
          onClick={() => setLogExpanded((v) => !v)}
          className="w-full flex items-center justify-between text-xs font-extrabold text-amber-300"
        >
          <span className="flex items-center gap-1.5">
            <ScrollText className="w-4 h-4" />
            <span>佛羅倫斯行動編年史（{G.actionLog.length}）</span>
          </span>
          {logExpanded ? (
            <ChevronUp className="w-4 h-4" />
          ) : (
            <ChevronDown className="w-4 h-4" />
          )}
        </button>

        {logExpanded && (
          <div className="mt-2 space-y-1 max-h-56 overflow-y-auto pr-1 text-[11px]">
            {[...G.actionLog]
              .reverse()
              .slice(0, 25)
              .map((entry) => (
                <div
                  key={entry.id}
                  className="text-amber-100/85 bg-[#120b07] border border-amber-950/90 rounded-lg px-2 py-1 leading-snug"
                >
                  <span className="text-amber-500 font-bold mr-1">
                    [R{entry.round}]
                  </span>
                  {entry.message}
                </div>
              ))}
          </div>
        )}
      </div>
    </aside>
  );
};
