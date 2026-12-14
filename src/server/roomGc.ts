import type { Server } from 'boardgame.io/server';
import type { GameState } from '../engine/types';

export const DEFAULT_ROOM_EMPTY_TTL_MS = 10 * 60 * 1000; // 10 分鐘（全員退出或已結束）
export const DEFAULT_ROOM_IDLE_TTL_MS = 60 * 60 * 1000; // 60 分鐘（完全無操作上限）
export const DEFAULT_ROOM_GC_INTERVAL_MS = 60 * 1000; // 每 60 秒掃描一次

type BgioDb = ReturnType<typeof Server>['db'];

export interface RoomGcOptions {
  /** 房間內無任何真人連線（或已 GAME_OVER）後，經過多久銷毀房間（預設 10 分鐘） */
  emptyTtlMs?: number;
  /** 即使分頁仍掛著，完全無任何狀態更新超過多久強制銷毀（預設 60 分鐘） */
  idleTtlMs?: number;
  /** 定期掃描間隔（預設 60 秒） */
  intervalMs?: number;
  /** 是否在背景輸出回收日誌（預設非測試環境輸出） */
  enableLogs?: boolean;
}

export interface RoomGcDeps {
  db: BgioDb;
  getConnectedHumanCount: (matchID: string, botPlayerIds: Set<string>) => number;
  getBotPlayerIds: (matchID: string) => Set<string>;
  destroyMatchBots: (matchID: string) => void;
}

export interface RoomGcSweepResult {
  scanned: number;
  wiped: { matchID: string; reason: 'empty' | 'game_over' | 'idle' }[];
}

function parsePositiveMs(raw: string | undefined, fallback: number): number {
  if (!raw) return fallback;
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export function resolveRoomGcOptionsFromEnv(
  overrides?: RoomGcOptions
): Required<RoomGcOptions> {
  return {
    emptyTtlMs:
      overrides?.emptyTtlMs ??
      parsePositiveMs(process.env.ROOM_EMPTY_TTL_MS, DEFAULT_ROOM_EMPTY_TTL_MS),
    idleTtlMs:
      overrides?.idleTtlMs ??
      parsePositiveMs(process.env.ROOM_IDLE_TTL_MS, DEFAULT_ROOM_IDLE_TTL_MS),
    intervalMs:
      overrides?.intervalMs ??
      parsePositiveMs(process.env.ROOM_GC_INTERVAL_MS, DEFAULT_ROOM_GC_INTERVAL_MS),
    enableLogs: overrides?.enableLogs ?? !process.env.VITEST,
  };
}

/**
 * 房間生命週期垃圾回收器（Room GC）：
 * 定期掃描 boardgame.io 記憶體資料庫，當所有真人玩家都已退出、對局已結束或完全無操作閒置逾時，
 * 自動清理電腦對手並呼叫 db.wipe(matchID) 銷毀房間實例以釋放記憶體。
 */
export class RoomGarbageCollector {
  private readonly deps: RoomGcDeps;
  private readonly options: Required<RoomGcOptions>;
  private readonly emptySince = new Map<string, number>();
  private timer: NodeJS.Timeout | null = null;
  private sweeping = false;

  constructor(deps: RoomGcDeps, options?: RoomGcOptions) {
    this.deps = deps;
    this.options = resolveRoomGcOptionsFromEnv(options);
  }

  start(): void {
    if (this.timer) return;
    this.timer = setInterval(() => {
      void this.sweep();
    }, this.options.intervalMs);
    if (typeof this.timer.unref === 'function') {
      this.timer.unref();
    }
  }

  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.emptySince.clear();
  }

  async sweep(now = Date.now()): Promise<RoomGcSweepResult> {
    if (this.sweeping) {
      return { scanned: 0, wiped: [] };
    }
    this.sweeping = true;
    const wiped: RoomGcSweepResult['wiped'] = [];

    try {
      const matchIDs = await Promise.resolve(this.deps.db.listMatches());
      const activeSet = new Set(matchIDs);

      // 移除已不存在的房間追蹤記錄
      for (const trackedId of this.emptySince.keys()) {
        if (!activeSet.has(trackedId)) {
          this.emptySince.delete(trackedId);
        }
      }

      for (const matchID of matchIDs) {
        const fetched = await Promise.resolve(
          this.deps.db.fetch(matchID, { state: true, metadata: true })
        );
        const metadata = fetched?.metadata;
        const state = fetched?.state;
        const G = state?.G as GameState | undefined;

        const lastActivityAt =
          metadata?.updatedAt ?? metadata?.createdAt ?? now;
        const idleDuration = Math.max(0, now - lastActivityAt);

        const botIds = this.deps.getBotPlayerIds(matchID);
        const humanCount = this.deps.getConnectedHumanCount(matchID, botIds);
        const isGameOver =
          Boolean(metadata?.gameover) || G?.phase === 'GAME_OVER';

        let wipeReason: 'empty' | 'game_over' | 'idle' | null = null;

        if (idleDuration >= this.options.idleTtlMs) {
          wipeReason = 'idle';
        } else if (humanCount === 0 || isGameOver) {
          let markedAt = this.emptySince.get(matchID);
          if (markedAt === undefined) {
            markedAt = now;
            this.emptySince.set(matchID, markedAt);
          }
          const emptyDuration = Math.max(0, now - markedAt);
          if (
            emptyDuration >= this.options.emptyTtlMs &&
            idleDuration >= this.options.emptyTtlMs
          ) {
            wipeReason = isGameOver ? 'game_over' : 'empty';
          }
        } else {
          // 仍有真人連線且對局進行中，重置空房計時
          this.emptySince.delete(matchID);
        }

        if (wipeReason) {
          this.deps.destroyMatchBots(matchID);
          await Promise.resolve(this.deps.db.wipe(matchID));
          this.emptySince.delete(matchID);
          wiped.push({ matchID, reason: wipeReason });

          if (this.options.enableLogs) {
            const reasonLabel =
              wipeReason === 'empty'
                ? '全員退出閒置逾時'
                : wipeReason === 'game_over'
                  ? '對局已結束逾時'
                  : '長時間無操作逾時';
            console.log(
              `[Lorenzo RoomGC] 已銷毀房間 ${matchID}（原因：${reasonLabel}）`
            );
          }
        }
      }

      return { scanned: matchIDs.length, wiped };
    } catch (err) {
      if (this.options.enableLogs) {
        console.error('[Lorenzo RoomGC Error]', err);
      }
      return { scanned: 0, wiped };
    } finally {
      this.sweeping = false;
    }
  }
}
