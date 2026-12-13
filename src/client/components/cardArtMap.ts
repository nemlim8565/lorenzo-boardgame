import type { CardColor, CardDefinition } from '../../engine/types';

// 原創 32-bit 像素風插畫對應表（零版權疑慮；
// 已完成單卡專屬美術者登錄於 CARD_ART_OVERRIDES，其餘卡片自動回退至 COLOR_ART_POOL）
const COLOR_ART_POOL: Record<CardColor, string[]> = {
  territory: ['/assets/cards/territory_1.jpg', '/assets/cards/territory_2.jpg'],
  character: ['/assets/cards/character_1.jpg'],
  building: ['/assets/cards/building_1.jpg', '/assets/cards/building_2.jpg'],
  venture: ['/assets/cards/venture_1.jpg'],
};

const CARD_ART_OVERRIDES: Partial<Record<string, string>> = {
  // 領地卡 Territory（綠）— 已完成 16/24 張
  t1_1: '/assets/cards/t1_1.jpg', // 前哨哨站
  t1_2: '/assets/cards/t1_2.jpg', // 林間伐木場
  t1_3: '/assets/cards/t1_3.jpg', // 山村莊園
  t1_5: '/assets/cards/t1_5.jpg', // 修道院領地
  t1_6: '/assets/cards/t1_6.jpg', // 自治市鎮
  t1_7: '/assets/cards/t1_7.jpg', // 砂礫採石場
  t2_1: '/assets/cards/t2_1.jpg', // 修道院村落
  t2_2: '/assets/cards/t2_2.jpg', // 堅固城堡
  t2_5: '/assets/cards/t2_5.jpg', // 河港商埠
  t2_6: '/assets/cards/t2_6.jpg', // 邊境要塞
  t2_7: '/assets/cards/t2_7.jpg', // 山麓礦場
  t3_1: '/assets/cards/t3_1.jpg', // 公國領地
  t3_2: '/assets/cards/t3_2.jpg', // 繁華大城
  t3_5: '/assets/cards/t3_5.jpg', // 帝國林場
  t3_6: '/assets/cards/t3_6.jpg', // 駐軍要塞城
  t3_7: '/assets/cards/t3_7.jpg', // 富饒行省
};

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
