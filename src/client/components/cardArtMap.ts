import type { CardColor, CardDefinition } from '../../engine/types';

// 原創 32-bit 文藝復興像素風主題圖庫（640×360 輕量最佳化版，23 張主題圖完整覆蓋全 96 張官方卡）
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
    '/assets/cards/char_lady.jpg',
  ],
  building: [
    '/assets/cards/building_cathedral.jpg',
    '/assets/cards/building_palace.jpg',
    '/assets/cards/building_bank.jpg',
    '/assets/cards/building_guild.jpg',
    '/assets/cards/building_fort.jpg',
    '/assets/cards/building_culture.jpg',
  ],
  venture: [
    '/assets/cards/venture_trade.jpg',
    '/assets/cards/venture_army.jpg',
    '/assets/cards/venture_wall.jpg',
    '/assets/cards/venture_church.jpg',
    '/assets/cards/venture_crusade.jpg',
  ],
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
  // 角色卡 Character（藍）— 6 張主題圖完整覆蓋 24 張官方卡
  // =========================================================================
  c1_1: '/assets/cards/char_military.jpg', // 傭兵隊長
  c1_2: '/assets/cards/char_artisan.jpg',  // 建築工匠
  c1_3: '/assets/cards/char_lady.jpg',     // 貴婦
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
  c3_3: '/assets/cards/char_lady.jpg',     // 宮廷貴婦
  c3_4: '/assets/cards/char_noble.jpg',    // 傳令官
  c3_5: '/assets/cards/char_clergy.jpg',   // 紅衣主教
  c3_6: '/assets/cards/char_clergy.jpg',   // 主教
  c3_7: '/assets/cards/char_military.jpg', // 大將軍
  c3_8: '/assets/cards/char_noble.jpg',    // 特使

  // =========================================================================
  // 建築卡 Building（黃）— 6 張主題圖完整覆蓋 24 張官方卡
  // =========================================================================
  b1_1: '/assets/cards/building_bank.jpg',      // 鑄幣廠
  b1_2: '/assets/cards/building_bank.jpg',      // 稅務局
  b1_3: '/assets/cards/building_culture.jpg',   // 凱旋門
  b1_4: '/assets/cards/building_culture.jpg',   // 劇院
  b1_5: '/assets/cards/building_guild.jpg',     // 木匠工坊
  b1_6: '/assets/cards/building_guild.jpg',     // 石匠工坊
  b1_7: '/assets/cards/building_cathedral.jpg', // 小禮拜堂
  b1_8: '/assets/cards/building_palace.jpg',    // 公館
  b2_1: '/assets/cards/building_palace.jpg',    // 市集廣場
  b2_2: '/assets/cards/building_bank.jpg',      // 金庫
  b2_3: '/assets/cards/building_guild.jpg',     // 畫家公會
  b2_4: '/assets/cards/building_guild.jpg',     // 雕塑家公會
  b2_5: '/assets/cards/building_guild.jpg',     // 建築師公會
  b2_6: '/assets/cards/building_cathedral.jpg', // 洗禮堂
  b2_7: '/assets/cards/building_fort.jpg',      // 兵營
  b2_8: '/assets/cards/building_fort.jpg',      // 堅固堡壘
  b3_1: '/assets/cards/building_bank.jpg',      // 銀行
  b3_2: '/assets/cards/building_palace.jpg',    // 商展集市
  b3_3: '/assets/cards/building_culture.jpg',   // 文藝花園
  b3_4: '/assets/cards/building_fort.jpg',      // 小堡壘
  b3_5: '/assets/cards/building_palace.jpg',    // 宮殿
  b3_6: '/assets/cards/building_cathedral.jpg', // 聖殿大教堂
  b3_7: '/assets/cards/building_fort.jpg',      // 軍事學院
  b3_8: '/assets/cards/building_cathedral.jpg', // 大教堂

  // =========================================================================
  // 投資卡 Venture（紫）— 5 張主題圖完整覆蓋 24 張官方卡
  // =========================================================================
  v1_1: '/assets/cards/venture_army.jpg',    // 招募新兵
  v1_2: '/assets/cards/venture_church.jpg',  // 修繕教堂
  v1_3: '/assets/cards/venture_wall.jpg',    // 修築城牆
  v1_4: '/assets/cards/venture_crusade.jpg', // 豎立雕像
  v1_5: '/assets/cards/venture_army.jpg',    // 軍事遠征
  v1_6: '/assets/cards/venture_trade.jpg',   // 收容流民
  v1_7: '/assets/cards/venture_crusade.jpg', // 討伐異端
  v1_8: '/assets/cards/venture_church.jpg',  // 支持主教
  v2_1: '/assets/cards/venture_army.jpg',    // 招募士兵
  v2_2: '/assets/cards/venture_church.jpg',  // 修繕修道院
  v2_3: '/assets/cards/venture_wall.jpg',    // 修築稜堡
  v2_4: '/assets/cards/venture_crusade.jpg', // 效忠國王
  v2_5: '/assets/cards/venture_trade.jpg',   // 開鑿運河
  v2_6: '/assets/cards/venture_trade.jpg',   // 款待外賓
  v2_7: '/assets/cards/venture_crusade.jpg', // 十字軍東征
  v2_8: '/assets/cards/venture_church.jpg',  // 支持紅衣主教
  v3_1: '/assets/cards/venture_army.jpg',    // 僱傭傭兵團
  v3_2: '/assets/cards/venture_church.jpg',  // 修繕大教堂
  v3_3: '/assets/cards/venture_wall.jpg',    // 修築高塔
  v3_4: '/assets/cards/venture_crusade.jpg', // 委託聖藝
  v3_5: '/assets/cards/venture_army.jpg',    // 軍事征服
  v3_6: '/assets/cards/venture_trade.jpg',   // 整修道路
  v3_7: '/assets/cards/venture_crusade.jpg', // 聖戰
  v3_8: '/assets/cards/venture_church.jpg',  // 支持教宗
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
