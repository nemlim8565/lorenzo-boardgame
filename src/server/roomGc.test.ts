import { describe, expect, it, vi } from 'vitest';
import { RoomGarbageCollector } from './roomGc';

interface FakeMatch {
  metadata: {
    createdAt: number;
    updatedAt: number;
    gameover?: unknown;
  };
  state: {
    G: { phase: string };
  };
}

function createFakeEnv(initial: Record<string, FakeMatch>) {
  const store = new Map<string, FakeMatch>(Object.entries(initial));
  const humanCounts = new Map<string, number>();
  const botIdsMap = new Map<string, Set<string>>();
  const destroyedBots: string[] = [];
  const wipedIds: string[] = [];

  const db = {
    listMatches: vi.fn(async () => Array.from(store.keys())),
    fetch: vi.fn(async (matchID: string) => store.get(matchID)),
    wipe: vi.fn(async (matchID: string) => {
      store.delete(matchID);
      wipedIds.push(matchID);
    }),
  };

  const gc = new RoomGarbageCollector(
    {
      db: db as never,
      getConnectedHumanCount: (matchID) => humanCounts.get(matchID) ?? 0,
      getBotPlayerIds: (matchID) => botIdsMap.get(matchID) ?? new Set(),
      destroyMatchBots: (matchID) => {
        destroyedBots.push(matchID);
      },
    },
    {
      emptyTtlMs: 10 * 60 * 1000, // 10 分鐘
      idleTtlMs: 60 * 60 * 1000, // 60 分鐘
      intervalMs: 60 * 1000,
      enableLogs: false,
    }
  );

  return { store, humanCounts, botIdsMap, destroyedBots, wipedIds, gc };
}

describe('RoomGarbageCollector：閒置與空房自動清理機制', () => {
  it('所有真人退出超過 emptyTtlMs（10 分鐘）後自動銷毀房間並清理該房電腦', async () => {
    const t0 = 1_700_000_000_000;
    const { store, humanCounts, destroyedBots, gc } = createFakeEnv({
      match_empty: {
        metadata: { createdAt: t0, updatedAt: t0 },
        state: { G: { phase: 'ACTION' } },
      },
    });
    humanCounts.set('match_empty', 0);

    // 第 1 次掃描（剛退出）：僅開始計時，不立即刪除
    const r1 = await gc.sweep(t0);
    expect(r1.wiped).toHaveLength(0);
    expect(store.has('match_empty')).toBe(true);

    // 過了 9 分鐘：尚未達 10 分鐘門檻，保留緩衝
    const r2 = await gc.sweep(t0 + 9 * 60 * 1000);
    expect(r2.wiped).toHaveLength(0);
    expect(store.has('match_empty')).toBe(true);

    // 過了 10 分鐘：觸發銷毀並同步清理電腦
    const r3 = await gc.sweep(t0 + 10 * 60 * 1000);
    expect(r3.wiped).toEqual([{ matchID: 'match_empty', reason: 'empty' }]);
    expect(store.has('match_empty')).toBe(false);
    expect(destroyedBots).toEqual(['match_empty']);
  });

  it('真人玩家於緩衝期內重新連線會重置空房計時，不會誤刪活躍房間', async () => {
    const t0 = 1_700_000_000_000;
    const { store, humanCounts, gc } = createFakeEnv({
      match_rejoin: {
        metadata: { createdAt: t0, updatedAt: t0 },
        state: { G: { phase: 'ACTION' } },
      },
    });

    // t0 時全員暫時斷線
    humanCounts.set('match_rejoin', 0);
    await gc.sweep(t0);

    // 第 8 分鐘有人重新連線 → 重置空房計時
    humanCounts.set('match_rejoin', 2);
    const rReconnect = await gc.sweep(t0 + 8 * 60 * 1000);
    expect(rReconnect.wiped).toHaveLength(0);

    // 第 9 分鐘再度全部斷線 → 應重新起算 10 分鐘，第 12 分鐘不應被刪
    humanCounts.set('match_rejoin', 0);
    await gc.sweep(t0 + 9 * 60 * 1000);
    const rStillAlive = await gc.sweep(t0 + 12 * 60 * 1000);
    expect(rStillAlive.wiped).toHaveLength(0);
    expect(store.has('match_rejoin')).toBe(true);

    // 滿新的 10 分鐘（第 19 分鐘）才回收
    const rWiped = await gc.sweep(t0 + 19 * 60 * 1000);
    expect(rWiped.wiped).toEqual([{ matchID: 'match_rejoin', reason: 'empty' }]);
    expect(store.has('match_rejoin')).toBe(false);
  });

  it('GAME_OVER 已結束對局即使仍有人停留在結算頁，超過 emptyTtlMs 也會回收', async () => {
    const t0 = 1_700_000_000_000;
    const { store, humanCounts, gc } = createFakeEnv({
      match_done: {
        metadata: { createdAt: t0, updatedAt: t0, gameover: { winner: '0' } },
        state: { G: { phase: 'GAME_OVER' } },
      },
    });
    humanCounts.set('match_done', 3);

    await gc.sweep(t0);
    const r = await gc.sweep(t0 + 10 * 60 * 1000);
    expect(r.wiped).toEqual([{ matchID: 'match_done', reason: 'game_over' }]);
    expect(store.has('match_done')).toBe(false);
  });

  it('進行中房間若掛機分頁無操作超過 idleTtlMs（60 分鐘）仍會強制回收，但正常遊玩不會誤刪', async () => {
    const t0 = 1_700_000_000_000;
    const { store, humanCounts, gc } = createFakeEnv({
      match_active: {
        metadata: { createdAt: t0, updatedAt: t0 },
        state: { G: { phase: 'ACTION' } },
      },
      match_stale: {
        metadata: { createdAt: t0, updatedAt: t0 },
        state: { G: { phase: 'ACTION' } },
      },
    });
    humanCounts.set('match_active', 4);
    humanCounts.set('match_stale', 1);

    // 第 50 分鐘 match_active 有新操作
    store.get('match_active')!.metadata.updatedAt = t0 + 50 * 60 * 1000;

    // 第 60 分鐘掃描：match_stale 超過 60 分鐘無操作被回收，match_active 保留
    const r = await gc.sweep(t0 + 60 * 60 * 1000);
    expect(r.wiped).toEqual([{ matchID: 'match_stale', reason: 'idle' }]);
    expect(store.has('match_stale')).toBe(false);
    expect(store.has('match_active')).toBe(true);
  });
});
