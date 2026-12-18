import type { AuctionTileDefinition } from './types';

// 《文藝復興家族》5 片官方競標板塊 A–E（對齊 houses_of_renaissance_values.md §三）
// rowIndex 0 = 最底格（第 6 列，資源最豐厚） → rowIndex 5 = 最頂鎖定格（第 1 列，資源最少）
export const AUCTION_TILES: AuctionTileDefinition[] = [
  {
    id: 'auc_1',
    name: '競標板塊 A（伐木僕役）',
    rows: [
      { rowIndex: 0, resources: { servant: 5, wood: 3, coin: 3, stone: 1 } },
      { rowIndex: 1, resources: { servant: 5, wood: 3, coin: 2 } },
      { rowIndex: 2, resources: { servant: 4, wood: 2, coin: 2 } },
      { rowIndex: 3, resources: { servant: 3, wood: 2, coin: 1 } },
      { rowIndex: 4, resources: { servant: 2, wood: 1, coin: 1 } },
      { rowIndex: 5, resources: { servant: 1, wood: 1 } },
    ],
  },
  {
    id: 'auc_2',
    name: '競標板塊 B（銀庫石匠）',
    rows: [
      { rowIndex: 0, resources: { coin: 6, servant: 2, stone: 3, wood: 1 } },
      { rowIndex: 1, resources: { coin: 5, servant: 2, stone: 3 } },
      { rowIndex: 2, resources: { coin: 4, servant: 2, stone: 2 } },
      { rowIndex: 3, resources: { coin: 3, servant: 1, stone: 2 } },
      { rowIndex: 4, resources: { coin: 2, servant: 1, stone: 1 } },
      { rowIndex: 5, resources: { coin: 1, servant: 1 } },
    ],
  },
  {
    id: 'auc_3',
    name: '競標板塊 C（僕役工坊）',
    rows: [
      { rowIndex: 0, resources: { coin: 4, stone: 1, servant: 6, wood: 1 } },
      { rowIndex: 1, resources: { coin: 3, stone: 1, servant: 5, wood: 1 } },
      { rowIndex: 2, resources: { coin: 2, stone: 1, servant: 4, wood: 1 } },
      { rowIndex: 3, resources: { coin: 2, stone: 1, servant: 3 } },
      { rowIndex: 4, resources: { coin: 1, stone: 1, servant: 2 } },
      { rowIndex: 5, resources: { coin: 1, stone: 1 } },
    ],
  },
  {
    id: 'auc_4',
    name: '競標板塊 D（教廷商會）',
    rows: [
      { rowIndex: 0, resources: { coin: 6, wood: 2, stone: 2, faith: 1 } },
      { rowIndex: 1, resources: { coin: 6, wood: 1, stone: 1, faith: 1 } },
      { rowIndex: 2, resources: { coin: 6, wood: 1, stone: 1 } },
      { rowIndex: 3, resources: { coin: 5, wood: 1 } },
      { rowIndex: 4, resources: { coin: 4 } },
      { rowIndex: 5, resources: { coin: 2 } },
    ],
  },
  {
    id: 'auc_5',
    name: '競標板塊 E（軍備遠征）',
    rows: [
      { rowIndex: 0, resources: { coin: 4, military: 3, servant: 3, faith: 1 } },
      { rowIndex: 1, resources: { coin: 4, military: 3, servant: 3 } },
      { rowIndex: 2, resources: { coin: 4, military: 2, servant: 2 } },
      { rowIndex: 3, resources: { coin: 2, military: 2, servant: 2 } },
      { rowIndex: 4, resources: { coin: 2, military: 1, servant: 1 } },
      { rowIndex: 5, resources: { coin: 1, military: 1 } },
    ],
  },
];

export const AUCTION_TILE_BY_ID: Record<string, AuctionTileDefinition> =
  Object.fromEntries(AUCTION_TILES.map((t) => [t.id, t]));

export function getAuctionTileById(id: string): AuctionTileDefinition | undefined {
  return AUCTION_TILE_BY_ID[id];
}
