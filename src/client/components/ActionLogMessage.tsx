import React from 'react';
import { ALL_CARDS_WITH_EXPANSIONS } from '../../engine/cards';
import type { CardColor, CardDefinition } from '../../engine/types';

const CARD_BY_NAME: Record<string, CardDefinition> = Object.fromEntries(
  ALL_CARDS_WITH_EXPANSIONS.map((card) => [card.name, card])
);

const CARD_LINK_COLOR: Record<CardColor, string> = {
  territory: 'text-[#165b33] decoration-[#165b33]/75 hover:text-[#0f3f23]',
  character: 'text-[#18477a] decoration-[#18477a]/75 hover:text-[#0f2f54]',
  building: 'text-[#8c5209] decoration-[#8c5209]/75 hover:text-[#633804]',
  venture: 'text-[#57227d] decoration-[#57227d]/75 hover:text-[#3c1557]',
};

// 依卡名長度由長至短排序，確保「聖殿大教堂」優先於「大教堂／聖殿」比對
const SORTED_CARD_NAMES = Array.from(
  new Set(ALL_CARDS_WITH_EXPANSIONS.map((c) => c.name))
)
  .sort((a, b) => b.length - a.length)
  .map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));

const QUOTED_CARD_REGEX = new RegExp(`「(${SORTED_CARD_NAMES.join('|')})」`, 'g');
const TRIGGER_ITEM_REGEX = new RegExp(`^(${SORTED_CARD_NAMES.join('|')})([（(].*)?$`);

function formatLogText(message: string): string {
  return message
    .replace(/終局/g, '遊戲結束')
    .replace(/(\d+)\s*VP/g, '$1 點勝利點數')
    .replace(/VP/g, '勝利點數');
}

export const ActionLogMessage: React.FC<{
  message: string;
  activeCardId?: string | null;
  onSelectCard: (card: CardDefinition) => void;
}> = ({ message, activeCardId, onSelectCard }) => {
  const formatted = formatLogText(message);

  const renderCardButton = (card: CardDefinition, key: string) => {
    const isActive = activeCardId === card.id;
    return (
      <button
        key={key}
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onSelectCard(card);
        }}
        title={`點擊預覽「${card.name}」卡片效果`}
        className={`inline font-extrabold underline decoration-2 underline-offset-2 cursor-pointer transition rounded-sm px-0.5 ${
          CARD_LINK_COLOR[card.color]
        } ${isActive ? 'bg-[#fde68a]/80 ring-1 ring-[#b45309]/50' : 'hover:bg-[#f1dfba]'}`}
      >
        {card.name}
      </button>
    );
  };

  // 先處理「觸發：卡A、卡B(轉換)」片段，再處理「卡名」引號片段
  const triggerMarker = '觸發：';
  const triggerIdx = formatted.indexOf(triggerMarker);
  const headText = triggerIdx >= 0 ? formatted.slice(0, triggerIdx + triggerMarker.length) : formatted;
  const triggerText = triggerIdx >= 0 ? formatted.slice(triggerIdx + triggerMarker.length) : null;

  const nodes: React.ReactNode[] = [];
  let lastIdx = 0;
  let match: RegExpExecArray | null;
  QUOTED_CARD_REGEX.lastIndex = 0;

  while ((match = QUOTED_CARD_REGEX.exec(headText)) !== null) {
    if (match.index > lastIdx) {
      nodes.push(headText.slice(lastIdx, match.index));
    }
    const cardName = match[1];
    const card = CARD_BY_NAME[cardName];
    if (card) {
      nodes.push('「');
      nodes.push(renderCardButton(card, `q_${match.index}_${card.id}`));
      nodes.push('」');
    } else {
      nodes.push(match[0]);
    }
    lastIdx = match.index + match[0].length;
  }
  if (lastIdx < headText.length) {
    nodes.push(headText.slice(lastIdx));
  }

  if (triggerText !== null) {
    const parts = triggerText.split('、');
    parts.forEach((part, idx) => {
      if (idx > 0) nodes.push('、');
      const m = part.match(TRIGGER_ITEM_REGEX);
      const card = m ? CARD_BY_NAME[m[1]] : undefined;
      if (m && card) {
        nodes.push(renderCardButton(card, `t_${idx}_${card.id}`));
        if (m[2]) nodes.push(m[2]);
      } else {
        nodes.push(part);
      }
    });
  }

  return <>{nodes}</>;
};
