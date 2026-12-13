import type { CardColor, CardDefinition } from '../../engine/types';

// 原創 32-bit 文藝復興像素風主題圖庫（640×360 輕量最佳化版，每色 5–6 張共用主題覆蓋全 96 張卡）
const COLOR_ART_POOL: Record<CardColor, string[]> = {
  territory: [
    '/assets/cards/territory_forest.jpg',
    '/assets/cards/territory_quarry.jpg',
    '/assets/cards/territory_manor.jpg',
    '/assets/cards/territory_abbey.jpg',
    '/assets/cards/territory_fortress.jpg',
    '/assets/cards/territory_city.jpg',
  ],
  character: [
    '/assets/cards/char_military.jpg',
    '/assets/cards/char_artisan.jpg',
    '/assets/cards/char_farmer.jpg',
    '/assets/cards/char_clergy.jpg',
    '/assets/cards/char_noble.jpg',
  ],
  building: [
    '/assets/cards/building_cathedral.jpg',
    '/assets/cards/building_palace.jpg',
  ],
  venture: ['/assets/cards/venture_trade.jpg'],
};

const CARD_ART_OVERRIDES: Partial<Record<string, string>> = {
  // =========================================================================
  // 領地卡 Territory（綠）— 6 張主題圖完整覆蓋 24 張官方卡
  // =========================================================================
  t1_1: '/assets/cards/territory_fortress.jpg', // 商貿前哨
  t1_2: '/assets/cards/territory_forest.jpg',   // 林地
  t1_3: '/assets/cards/territory_city.jpg',     // 村鎮
  t1_4: '/assets/cards/territory_quarry.jpg',   // 砂礫採石場
  t1_5: '/assets/cards/territory_forest.jpg',   // 森林
  t1_6: '/assets/cards/territory_abbey.jpg',    // 修道院
  t1_7: '/assets/cards/territory_fortress.jpg', // 要塞
  t1_8: '/assets/cards/territory_city.jpg',     // 城邦
  t2_1: '/assets/cards/territory_quarry.jpg',   // 金礦
  t2_2: '/assets/cards/territory_manor.jpg',    // 山村
  t2_3: '/assets/cards/territory_quarry.jpg',   // 礦業村鎮
  t2_4: '/assets/cards/territory_quarry.jpg',   // 採石場
  t2_5: '/assets/cards/territory_manor.jpg',    // 莊園
  t2_6: '/assets/cards/territory_abbey.jpg',    // 隱修院
  t2_7: '/assets/cards/territory_manor.jpg',    // 領主宅邸
  t2_8: '/assets/cards/territory_city.jpg',     // 公國
  t3_1: '/assets/cards/territory_city.jpg',     // 貿易城鎮
  t3_2: '/assets/cards/territory_manor.jpg',    // 大莊園
  t3_3: '/assets/cards/territory_city.jpg',     // 殖民地
  t3_4: '/assets/cards/territory_quarry.jpg',   // 大理石礦場
  t3_5: '/assets/cards/territory_manor.jpg',    // 行省
  t3_6: '/assets/cards/territory_abbey.jpg',    // 聖殿
  t3_7: '/assets/cards/territory_fortress.jpg', // 城堡
  t3_8: '/assets/cards/territory_fortress.jpg', // 要塞城邦

  // =========================================================================
  // 角色卡 Character（藍）— 現有 5 張主題圖（待補 char_lady.jpg 湊滿 6 張）
  // =========================================================================
  c1_1: '/assets/cards/char_military.jpg', // 傭兵隊長
  c1_2: '/assets/cards/char_artisan.jpg',  // 建築工匠
  c1_3: '/assets/cards/char_noble.jpg',    // 貴婦（待切換 char_lady.jpg）
  c1_4: '/assets/cards/char_military.jpg', // 騎士
  c1_5: '/assets/cards/char_farmer.jpg',   // 農夫
  c1_6: '/assets/cards/char_artisan.jpg',  // 工藝師
  c1_7: '/assets/cards/char_clergy.jpg',   // 傳教士
  c1_8: '/assets/cards/char_clergy.jpg',   // 修道院院長
  c2_1: '/assets/cards/char_military.jpg', // 軍團長
  c2_2: '/assets/cards/char_artisan.jpg',  // 建築師
  c2_3: '/assets/cards/char_noble.jpg',    // 贊助人
  c2_4: '/assets/cards/char_military.jpg', // 英雄
  c2_5: '/assets/cards/char_farmer.jpg',   // 莊園總管
  c2_6: '/assets/cards/char_noble.jpg',    // 學者
  c2_7: '/assets/cards/char_noble.jpg',    // 教廷使節
  c2_8: '/assets/cards/char_noble.jpg',    // 王室使節
  c3_1: '/assets/cards/char_noble.jpg',    // 貴族
  c3_2: '/assets/cards/char_noble.jpg',    // 總督
  c3_3: '/assets/cards/char_noble.jpg',    // 宮廷貴婦（待切換 char_lady.jpg）
  c3_4: '/assets/cards/char_noble.jpg',    // 傳令官
  c3_5: '/assets/cards/char_clergy.jpg',   // 紅衣主教
  c3_6: '/assets/cards/char_clergy.jpg',   // 主教
  c3_7: '/assets/cards/char_military.jpg', // 大將軍
  c3_8: '/assets/cards/char_noble.jpg',    // 特使

  // =========================================================================
  // 建築卡 Building（黃）— 現有 2 張主題圖（待補 bank/guild/fort/culture 共 4 張）
  // =========================================================================
  b1_1: '/assets/cards/building_palace.jpg',    // 鑄幣廠（待切換 building_bank.jpg）
  b1_2: '/assets/cards/building_palace.jpg',    // 稅務局（待切換 building_bank.jpg）
  b1_3: '/assets/cards/building_palace.jpg',    // 凱旋門（待切換 building_culture.jpg）
  b1_4: '/assets/cards/building_palace.jpg',    // 劇院（待切換 building_culture.jpg）
  b1_5: '/assets/cards/building_cathedral.jpg', // 木匠工坊（待切換 building_guild.jpg）
  b1_6: '/assets/cards/building_cathedral.jpg', // 石匠工坊（待切換 building_guild.jpg）
  b1_7: '/assets/cards/building_cathedral.jpg', // 小禮拜堂
  b1_8: '/assets/cards/building_palace.jpg',    // 公館
  b2_1: '/assets/cards/building_palace.jpg',    // 市集廣場
  b2_2: '/assets/cards/building_palace.jpg',    // 金庫（待切換 building_bank.jpg）
  b2_3: '/assets/cards/building_cathedral.jpg', // 畫家公會（待切換 building_guild.jpg）
  b2_4: '/assets/cards/building_cathedral.jpg', // 雕塑家公會（待切換 building_guild.jpg）
  b2_5: '/assets/cards/building_cathedral.jpg', // 建築師公會（待切換 building_guild.jpg）
  b2_6: '/assets/cards/building_cathedral.jpg', // 洗禮堂
  b2_7: '/assets/cards/building_palace.jpg',    // 兵營（待切換 building_fort.jpg）
  b2_8: '/assets/cards/building_palace.jpg',    // 堅固堡壘（待切換 building_fort.jpg）
  b3_1: '/assets/cards/building_palace.jpg',    // 銀行（待切換 building_bank.jpg）
  b3_2: '/assets/cards/building_palace.jpg',    // 商展集市
  b3_3: '/assets/cards/building_palace.jpg',    // 文藝花園（待切換 building_culture.jpg）
  b3_4: '/assets/cards/building_palace.jpg',    // 小堡壘（待切換 building_fort.jpg）
  b3_5: '/assets/cards/building_palace.jpg',    // 宮殿
  b3_6: '/assets/cards/building_cathedral.jpg', // 聖殿大教堂
  b3_7: '/assets/cards/building_palace.jpg',    // 軍事學院（待切換 building_fort.jpg）
  b3_8: '/assets/cards/building_cathedral.jpg', // 大教堂

  // =========================================================================
  // 投資卡 Venture（紫）— 現有 1 張主題圖（待補 army/wall/church/crusade 共 4 張）
  // =========================================================================
  v1_1: '/assets/cards/venture_trade.jpg', // 招募新兵（待切換 venture_army.jpg）
  v1_2: '/assets/cards/venture_trade.jpg', // 修繕教堂（待切換 venture_church.jpg）
  v1_3: '/assets/cards/venture_trade.jpg', // 修築城牆（待切換 venture_wall.jpg）
  v1_4: '/assets/cards/venture_trade.jpg', // 豎立雕像（待切換 venture_crusade.jpg）
  v1_5: '/assets/cards/venture_trade.jpg', // 軍事遠征（待切換 venture_army.jpg）
  v1_6: '/assets/cards/venture_trade.jpg', // 收容流民
  v1_7: '/assets/cards/venture_trade.jpg', // 討伐異端（待切換 venture_crusade.jpg）
  v1_8: '/assets/cards/venture_trade.jpg', // 支持主教（待切換 venture_church.jpg）
  v2_1: '/assets/cards/venture_trade.jpg', // 招募士兵（待切換 venture_army.jpg）
  v2_2: '/assets/cards/venture_trade.jpg', // 修繕修道院（待切換 venture_church.jpg）
  v2_3: '/assets/cards/venture_trade.jpg', // 修築稜堡（待切換 venture_wall.jpg）
  v2_4: '/assets/cards/venture_trade.jpg', // 效忠國王（待切換 venture_crusade.jpg）
  v2_5: '/assets/cards/venture_trade.jpg', // 開鑿運河
  v2_6: '/assets/cards/venture_trade.jpg', // 款待外賓
  v2_7: '/assets/cards/venture_trade.jpg', // 十字軍東征（待切換 venture_crusade.jpg）
  v2_8: '/assets/cards/venture_trade.jpg', // 支持紅衣主教（待切換 venture_church.jpg）
  v3_1: '/assets/cards/venture_trade.jpg', // 僱傭傭兵團（待切換 venture_army.jpg）
  v3_2: '/assets/cards/venture_trade.jpg', // 修繕大教堂（待切換 venture_church.jpg）
  v3_3: '/assets/cards/venture_trade.jpg', // 修築高塔（待切換 venture_wall.jpg）
  v3_4: '/assets/cards/venture_trade.jpg', // 委託聖藝（待切換 venture_crusade.jpg）
  v3_5: '/assets/cards/venture_trade.jpg', // 軍事征服（待切換 venture_army.jpg）
  v3_6: '/assets/cards/venture_trade.jpg', // 整修道路
  v3_7: '/assets/cards/venture_trade.jpg', // 聖戰（待切換 venture_crusade.jpg）
  v3_8: '/assets/cards/venture_trade.jpg', // 支持教宗（待切換 venture_church.jpg）
};

export function getCardArtPath(card: CardDefinition): string {
  const override = CARD_ART_OVERRIDES[card.id];
  if (override) return override;

  const pool = COLOR_ART_POOL[card.color];
  if (pool.length === 1) return pool[0];

  const numMatch = card.id.match(/(\d+)$/);
  const idx = numMatch ? Number(numMatch[1]) % pool.length : 0;
  return pool[idx];
}
