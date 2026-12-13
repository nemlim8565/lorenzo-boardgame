import type { CardColor, CardDefinition } from '../../engine/types';

// 原創 32-bit 像素風插畫對應表（目前已產出 6 張高畫質原創像素圖檔，零版權疑慮；
// 後續補齊 96 張獨立卡面時只需於 CARD_ART_OVERRIDES 對應各 cardId 即可無縫替換）
const COLOR_ART_POOL: Record<CardColor, string[]> = {
  territory: ['/assets/cards/territory_1.jpg', '/assets/cards/territory_2.jpg'],
  character: ['/assets/cards/character_1.jpg'],
  building: ['/assets/cards/building_1.jpg', '/assets/cards/building_2.jpg'],
  venture: ['/assets/cards/venture_1.jpg'],
};

const CARD_ART_OVERRIDES: Partial<Record<string, string>> = {};

export function getCardArtPath(card: CardDefinition): string {
  const override = CARD_ART_OVERRIDES[card.id];
  if (override) return override;

  const pool = COLOR_ART_POOL[card.color];
  if (pool.length === 1) return pool[0];

  // 依卡號尾數穩定交錯分配不同主題插畫，讓同塔畫面更具層次感
  const numMatch = card.id.match(/(\d+)$/);
  const idx = numMatch ? Number(numMatch[1]) % pool.length : 0;
  return pool[idx];
}
