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
  // 領地卡 Territory（綠）— 已完成 22/24 張（對齊官方 96 卡卡名）
  t1_1: '/assets/cards/t1_1.jpg', // 商貿前哨
  t1_2: '/assets/cards/t1_2.jpg', // 林地
  t1_3: '/assets/cards/t1_3.jpg', // 村鎮
  t1_4: '/assets/cards/t1_4.jpg', // 砂礫採石場
  t1_5: '/assets/cards/t1_5.jpg', // 森林
  t1_6: '/assets/cards/t1_6.jpg', // 修道院
  t1_7: '/assets/cards/t1_7.jpg', // 要塞
  t1_8: '/assets/cards/t1_8.jpg', // 城邦
  t2_1: '/assets/cards/t2_1.jpg', // 金礦
  t2_2: '/assets/cards/t2_2.jpg', // 山村
  t2_3: '/assets/cards/t2_3.jpg', // 礦業村鎮
  t2_4: '/assets/cards/t2_4.jpg', // 採石場
  t2_6: '/assets/cards/t2_6.jpg', // 隱修院
  t2_8: '/assets/cards/t2_8.jpg', // 公國
  t3_1: '/assets/cards/t3_1.jpg', // 貿易城鎮
  t3_2: '/assets/cards/t3_2.jpg', // 大莊園
  t3_3: '/assets/cards/t3_3.jpg', // 殖民地
  t3_4: '/assets/cards/t3_4.jpg', // 大理石礦場
  t3_5: '/assets/cards/t3_5.jpg', // 行省
  t3_6: '/assets/cards/t3_6.jpg', // 聖殿
  t3_7: '/assets/cards/t3_7.jpg', // 城堡
  t3_8: '/assets/cards/t3_8.jpg', // 要塞城邦

  // 角色卡 Character（藍）— 已完成 5/24 張
  c1_1: '/assets/cards/c1_1.jpg', // 傭兵隊長
  c1_2: '/assets/cards/c1_2.jpg', // 建築工匠
  c1_5: '/assets/cards/c1_5.jpg', // 農夫
  c1_6: '/assets/cards/c1_6.jpg', // 工藝師
  c1_7: '/assets/cards/c1_7.jpg', // 傳教士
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
