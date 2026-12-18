import React from 'react';
import { Minus, Plus, SkipForward, ScrollText, Shield } from 'lucide-react';
import {
  DEFAULT_PERSONAL_BONUS_TILE,
  getCardById,
} from '../../engine/mockCards';
import { CARD_COLORS } from '../../engine/reducers';
import type { DieColor, GameState } from '../../engine/types';
import { hasAnyLegalMove } from '../../engine/validators';
import {
  CARD_COLOR_LABELS,
  DIE_LABELS,
  DIE_STYLES,
  formatResourceBundle,
  PLAYER_COLOR_BADGE,
  TOWER_THEME,
} from './uiHelpers';

interface PlayerPanelProps {
  G: GameState;
  myPlayerID: string;
  selectedWorker: DieColor | null;
  onSelectWorker: (color: DieColor) => void;
  servantsSpent: number;
  onChangeServants: (next: number) => void;
  onPassTurn: () => void;
}

const RESOURCE_DISPLAY: { key: keyof GameState['players'][string]['resources']; label: string; tone: string }[] = [
  { key: 'wood', label: '木頭', tone: 'text-amber-400' },
  { key: 'stone', label: '石頭', tone: 'text-stone-300' },
  { key: 'servant', label: '僕人', tone: 'text-violet-300' },
  { key: 'coin', label: '金錢', tone: 'text-yellow-300' },
  { key: 'vp', label: 'VP', tone: 'text-emerald-300' },
  { key: 'military', label: '軍事', tone: 'text-rose-300' },
  { key: 'faith', label: '信仰', tone: 'text-sky-300' },
];

export const PlayerPanel: React.FC<PlayerPanelProps> = ({
  G,
  myPlayerID,
  selectedWorker,
  onSelectWorker,
  servantsSpent,
  onChangeServants,
  onPassTurn,
}) => {
  const me = G.players[myPlayerID];
  if (!me) return null;

  const isMyActionTurn =
    G.phase === 'ACTION' &&
    G.pendingActions.length === 0 &&
    G.turnOrder[G.currentPlayerIndex] === myPlayerID;

  const canMakeMove = isMyActionTurn ? hasAnyLegalMove(G, myPlayerID) : true;
  const selectedBaseDie =
    selectedWorker === null
      ? 0
      : selectedWorker === 'neutral'
      ? 0
      : selectedWorker === 'brown'
      ? 3
      : G.dice[selectedWorker];

  return (
    <div className="space-y-4">
      {/* 自己的控制面板 */}
      <div className="rounded-xl border border-stone-700 bg-stone-900 p-4 space-y-4 shadow-md">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span
              className={`px-2 py-0.5 rounded border text-xs font-bold ${
                PLAYER_COLOR_BADGE[me.color]
              }`}
            >
              你
            </span>
            <h2 className="font-bold text-base text-stone-100">{me.name}</h2>
          </div>
          {me.excommunicatedPeriods.length > 0 && (
            <span className="text-xs px-2 py-0.5 rounded bg-rose-950 border border-rose-700 text-rose-200">
              教會懲罰：時期 {me.excommunicatedPeriods.join(', ')}
            </span>
          )}
        </div>

        {/* 資源列 */}
        <div className="grid grid-cols-4 sm:grid-cols-7 gap-2">
          {RESOURCE_DISPLAY.map((item) => (
            <div
              key={item.key}
              className="rounded-lg bg-stone-950 border border-stone-800 px-2 py-1.5 text-center"
            >
              <div className="text-[11px] text-stone-400">{item.label}</div>
              <div className={`text-lg font-bold ${item.tone}`}>
                {me.resources[item.key]}
              </div>
            </div>
          ))}
        </div>

        {/* 個人獎勵板塊提示 */}
        <div className="text-xs text-stone-400 bg-stone-950/60 border border-stone-800 rounded-lg px-3 py-2 flex flex-wrap gap-x-4 gap-y-1">
          <span>
            <strong className="text-emerald-300">個人收成：</strong>
            +{formatResourceBundle(DEFAULT_PERSONAL_BONUS_TILE.harvestGain)}
          </span>
          <span>
            <strong className="text-amber-300">個人生產：</strong>
            +{formatResourceBundle(DEFAULT_PERSONAL_BONUS_TILE.productionGain)}
          </span>
        </div>

        {/* 工人選取 ＋ 僕人加點 */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="space-y-1.5">
            <div className="text-xs font-semibold text-stone-300">
              1. 選擇可用家族成員（圖板將以綠／黃／灰三色高亮，點擊格子進入沙盒預演）
            </div>
            <div className="flex flex-wrap gap-2">
              {me.availableWorkers.length === 0 ? (
                <span className="text-xs text-stone-500">本輪成員已全數派遣</span>
              ) : (
                me.availableWorkers.map((color) => {
                  const baseVal =
                    color === 'neutral'
                      ? 0
                      : color === 'brown'
                      ? 3
                      : G.dice[color];
                  const active = selectedWorker === color;
                  return (
                    <button
                      key={color}
                      type="button"
                      onClick={() => onSelectWorker(color)}
                      className={`px-3 py-2 rounded-lg border text-sm font-bold transition flex items-center gap-1.5 ${
                        DIE_STYLES[color]
                      } ${
                        active
                          ? 'ring-2 ring-amber-400 scale-105 shadow-lg'
                          : 'opacity-75 hover:opacity-100'
                      }`}
                    >
                      <span>{DIE_LABELS[color]}成員</span>
                      <span className="text-xs px-1.5 py-0.5 rounded bg-black/30">
                        點數 {baseVal}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="text-xs font-semibold text-stone-300">
              2. 花費僕人加點（1:1）
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onChangeServants(Math.max(0, servantsSpent - 1))}
                disabled={servantsSpent <= 0}
                className="p-2 rounded-lg bg-stone-800 hover:bg-stone-700 disabled:opacity-40 border border-stone-600"
              >
                <Minus className="w-4 h-4" />
              </button>
              <span className="min-w-[84px] text-center font-bold text-sm bg-stone-950 border border-stone-700 rounded-lg py-1.5 px-2">
                +{servantsSpent} 僕
              </span>
              <button
                type="button"
                onClick={() =>
                  onChangeServants(
                    Math.min(me.resources.servant, servantsSpent + 1)
                  )
                }
                disabled={servantsSpent >= me.resources.servant}
                className="p-2 rounded-lg bg-stone-800 hover:bg-stone-700 disabled:opacity-40 border border-stone-600"
              >
                <Plus className="w-4 h-4" />
              </button>
              {selectedWorker && (
                <span className="text-xs text-amber-300 font-semibold ml-1">
                  目前點數：{selectedBaseDie + servantsSpent}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* 若陷入無合法動作（例如僅剩中立成員且 0 僕人）提供跳過按鈕 */}
        {isMyActionTurn && !canMakeMove && (
          <div className="p-3 rounded-lg bg-amber-950/70 border border-amber-600/60 flex items-center justify-between gap-2">
            <span className="text-xs text-amber-200">
              目前剩餘成員與資源無任何合法行動格，可安全棄置剩餘成員並跳過回合。
            </span>
            <button
              type="button"
              onClick={onPassTurn}
              className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-stone-950 font-bold text-xs shrink-0"
            >
              <SkipForward className="w-3.5 h-3.5" />
              跳過本回合
            </button>
          </div>
        )}

        {/* 已擁有的發展卡 */}
        <div className="space-y-2 pt-2 border-t border-stone-800">
          <div className="text-xs font-semibold text-stone-300">
            已擁有的發展卡（每色上限 6 張）
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
            {CARD_COLORS.map((color) => {
              const cardIds = me.cards[color];
              const theme = TOWER_THEME[color];
              return (
                <div
                  key={color}
                  className={`rounded-lg border p-2 bg-stone-950/70 ${theme.border}`}
                >
                  <div className="text-xs font-bold mb-1 flex items-center justify-between">
                    <span>{CARD_COLOR_LABELS[color]}</span>
                    <span className="text-stone-400">{cardIds.length}/6</span>
                  </div>
                  {cardIds.length === 0 ? (
                    <div className="text-[11px] text-stone-500">尚無卡片</div>
                  ) : (
                    <ul className="space-y-1">
                      {cardIds.map((cid, idx) => {
                        const card = getCardById(cid);
                        return (
                          <li
                            key={`${cid}-${idx}`}
                            className="text-[11px] bg-stone-900 rounded px-1.5 py-1 border border-stone-800"
                            title={card?.description}
                          >
                            <div className="font-semibold text-stone-100">
                              {card?.name ?? cid}
                            </div>
                            <div className="text-[10px] text-stone-400 truncate">
                              {card?.description}
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* 其他玩家資源總覽 ＋ 行動紀錄 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        <div className="rounded-xl border border-stone-800 bg-stone-900/90 p-3 space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-bold text-stone-300">
            <Shield className="w-3.5 h-3.5 text-amber-400" />
            所有玩家狀態總覽
          </div>
          <div className="space-y-1.5">
            {G.turnOrder.map((pid, idx) => {
              const p = G.players[pid];
              return (
                <div
                  key={pid}
                  className={`rounded-lg border px-2.5 py-2 text-xs flex flex-wrap items-center justify-between gap-2 ${
                    pid === myPlayerID
                      ? 'bg-stone-800/80 border-amber-600/50'
                      : 'bg-stone-950/70 border-stone-800'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <span
                      className={`px-1.5 py-0.5 rounded border text-[11px] font-bold ${
                        PLAYER_COLOR_BADGE[p.color]
                      }`}
                    >
                      #{idx + 1} {p.name}
                    </span>
                    <span className="text-stone-400">
                      剩餘工人 {p.availableWorkers.length}/4
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2 text-[11px] text-stone-200">
                    <span>木{p.resources.wood}</span>
                    <span>石{p.resources.stone}</span>
                    <span>僕{p.resources.servant}</span>
                    <span>金{p.resources.coin}</span>
                    <span className="text-emerald-300 font-bold">
                      VP {p.resources.vp}
                    </span>
                    <span className="text-rose-300">
                      軍 {p.resources.military}
                    </span>
                    <span className="text-sky-300">
                      信 {p.resources.faith}
                    </span>
                    <span className="text-stone-400">
                      卡 綠{p.cards.territory.length}/藍{p.cards.character.length}/黃{p.cards.building.length}/紫{p.cards.venture.length}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="rounded-xl border border-stone-800 bg-stone-900/90 p-3 flex flex-col">
          <div className="flex items-center gap-1.5 text-xs font-bold text-stone-300 mb-2">
            <ScrollText className="w-3.5 h-3.5 text-amber-400" />
            最近行動紀錄
          </div>
          <div className="space-y-1 max-h-48 overflow-y-auto pr-1 text-xs">
            {[...G.actionLog].reverse().slice(0, 20).map((entry) => (
              <div
                key={entry.id}
                className="text-stone-300 bg-stone-950/60 border border-stone-800/80 rounded px-2 py-1"
              >
                <span className="text-stone-500 mr-1.5">[R{entry.round}]</span>
                {entry.message}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
