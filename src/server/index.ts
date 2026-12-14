import type { IncomingMessage } from 'http';
import { Origins, Server, SocketIO } from 'boardgame.io/server';
import { LorenzoGame } from '../game/lorenzoGame';
import {
  type AddBotOptions,
  BotApiError,
  ServerBotManager,
  type UpdateBotOptions,
} from './botManager';
import { RoomGarbageCollector, type RoomGcOptions } from './roomGc';

async function parseJsonBody(
  req: IncomingMessage,
  existingBody?: unknown
): Promise<Record<string, unknown>> {
  if (existingBody && typeof existingBody === 'object') {
    return existingBody as Record<string, unknown>;
  }
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer | string) => {
      chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
    });
    req.on('end', () => {
      if (chunks.length === 0) {
        resolve({});
        return;
      }
      const raw = Buffer.concat(chunks).toString('utf-8').trim();
      if (!raw) {
        resolve({});
        return;
      }
      try {
        const parsed = JSON.parse(raw);
        resolve(
          parsed && typeof parsed === 'object'
            ? (parsed as Record<string, unknown>)
            : {}
        );
      } catch {
        reject(new BotApiError(400, '無效的 JSON 請求內容'));
      }
    });
    req.on('error', (err) => reject(err));
  });
}

class SpectatorAwareSocketIO extends SocketIO {
  getSpectatorCount(matchID: string): number {
    const matchClients = this.roomInfo.get(matchID);
    if (!matchClients) return 0;
    let count = 0;
    for (const socketId of matchClients) {
      const client = this.clientInfo.get(socketId);
      if (
        client &&
        (client.playerID === null ||
          client.playerID === undefined ||
          client.playerID === '')
      ) {
        count += 1;
      }
    }
    return count;
  }

  /**
   * 統計指定房間目前的真人連線數（含真人玩家與觀戰者，排除伺服器託管的電腦玩家）
   */
  getConnectedHumanCount(matchID: string, botPlayerIds: Set<string>): number {
    const matchClients = this.roomInfo.get(matchID);
    if (!matchClients) return 0;
    let count = 0;
    for (const socketId of matchClients) {
      const client = this.clientInfo.get(socketId);
      if (!client) continue;
      if (client.playerID && botPlayerIds.has(client.playerID)) {
        continue;
      }
      count += 1;
    }
    return count;
  }
}

// 透過環境變數 ALLOWED_ORIGINS 設定正式網域（逗號分隔，例如 https://lorenzo.example.com；未設定時保留本機與區網）
const extraOrigins = (process.env.ALLOWED_ORIGINS ?? '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

function extractHostCredentials(
  headers: IncomingMessage['headers'],
  body: Record<string, unknown>
): string | undefined {
  const headerVal = headers['x-host-credentials'];
  if (typeof headerVal === 'string' && headerVal.trim()) {
    return headerVal.trim();
  }
  if (typeof body.hostCredentials === 'string' && body.hostCredentials.trim()) {
    return body.hostCredentials.trim();
  }
  return undefined;
}

export function createLorenzoServer(
  port: number,
  options?: { roomGcOptions?: RoomGcOptions }
) {
  const transport = new SpectatorAwareSocketIO();

  const server = Server({
    games: [LorenzoGame],
    transport,
    origins: extraOrigins.includes('*')
      ? [/.*/]
      : [
          Origins.LOCALHOST,
          Origins.LOCALHOST_IN_DEVELOPMENT,
          /^http:\/\/127\.0\.0\.1(:\d+)?$/,
          /^http:\/\/192\.168\.\d+\.\d+(:\d+)?$/,
          ...extraOrigins,
        ],
  });

  // 查詢指定房間目前的即時觀戰人數（依據 Socket.IO 線上無 playerID 連線數計算）
  server.router.get('/api/matches/:matchID/spectators', async (ctx) => {
    const matchID = String(ctx.params.matchID ?? '').trim();
    if (!matchID) {
      ctx.status = 400;
      ctx.body = { ok: false, count: 0, error: '缺少房間代碼' };
      return;
    }
    const count = transport.getSpectatorCount(matchID);
    ctx.status = 200;
    ctx.body = { ok: true, matchID, count };
  });

  // 房主於等待大廳踢除離線／幽靈玩家時，同步釋放 boardgame.io Lobby 席位 metadata，讓新玩家或原玩家可重新加入
  server.router.post('/api/lobby/kick', async (ctx) => {
    try {
      const body = await parseJsonBody(
        ctx.req,
        (ctx.request as { body?: unknown }).body
      );

      const matchID = String(body.matchID ?? '');
      const hostPlayerID = String(body.hostPlayerID ?? '');
      const hostCredentials = String(body.hostCredentials ?? '');
      const targetPlayerID = String(body.targetPlayerID ?? '');

      if (
        !matchID ||
        hostPlayerID !== '0' ||
        !hostCredentials ||
        !targetPlayerID
      ) {
        ctx.status = 400;
        ctx.body = { ok: false, error: '缺少必要參數' };
        return;
      }

      const fetched = await server.db.fetch(matchID, { metadata: true });
      const metadata = fetched?.metadata;
      if (!metadata) {
        ctx.status = 404;
        ctx.body = { ok: false, error: '找不到房間' };
        return;
      }

      const hostSeat = metadata.players[0];
      if (!hostSeat || hostSeat.credentials !== hostCredentials) {
        ctx.status = 403;
        ctx.body = { ok: false, error: '僅房主可踢除席位' };
        return;
      }

      const targetIndex = Number(targetPlayerID);
      if (
        !Number.isInteger(targetIndex) ||
        targetIndex <= 0 ||
        !metadata.players[targetIndex]
      ) {
        ctx.status = 400;
        ctx.body = { ok: false, error: '無效的目標席位' };
        return;
      }

      delete metadata.players[targetIndex].name;
      delete metadata.players[targetIndex].credentials;
      delete metadata.players[targetIndex].data;
      await server.db.setMetadata(matchID, metadata);

      ctx.status = 200;
      ctx.body = { ok: true };
    } catch (err) {
      ctx.status = 500;
      ctx.body = {
        ok: false,
        error: err instanceof Error ? err.message : '踢除席位失敗',
      };
    }
  });

  const botManager = new ServerBotManager({
    serverUrl: `http://127.0.0.1:${port}`,
    db: server.db,
  });

  const handleBotError = (
    ctx: { status: number; body: unknown },
    err: unknown
  ) => {
    if (err instanceof BotApiError) {
      ctx.status = err.status;
      ctx.body = { error: err.message };
      return;
    }
    const msg = err instanceof Error ? err.message : String(err);
    console.error('[Lorenzo Bot API Error]', err);
    ctx.status = 500;
    ctx.body = { error: msg };
  };

  // 1. 快捷一鍵補滿所有空席
  server.router.post('/bot-api/matches/:matchID/bots/fill', async (ctx) => {
    try {
      const body = await parseJsonBody(ctx.req, (ctx.request as { body?: unknown }).body);
      const hostCredentials = extractHostCredentials(ctx.req.headers, body);
      const result = await botManager.fillEmptySeats(
        ctx.params.matchID,
        hostCredentials,
        body as Omit<AddBotOptions, 'seatId'>
      );
      ctx.status = 200;
      ctx.body = result;
    } catch (err) {
      handleBotError(ctx, err);
    }
  });

  // 2. 於指定空席或第一個空席加入電腦
  server.router.post('/bot-api/matches/:matchID/bots', async (ctx) => {
    try {
      const body = await parseJsonBody(ctx.req, (ctx.request as { body?: unknown }).body);
      const hostCredentials = extractHostCredentials(ctx.req.headers, body);
      const result = await botManager.addBot(
        ctx.params.matchID,
        hostCredentials,
        body as AddBotOptions
      );
      ctx.status = 200;
      ctx.body = result;
    } catch (err) {
      handleBotError(ctx, err);
    }
  });

  // 3. 更新指定席位電腦的難度、流派性格或思考延遲
  server.router.patch(
    '/bot-api/matches/:matchID/bots/:playerID',
    async (ctx) => {
      try {
        const body = await parseJsonBody(ctx.req, (ctx.request as { body?: unknown }).body);
        const hostCredentials = extractHostCredentials(ctx.req.headers, body);
        const result = await botManager.updateBot(
          ctx.params.matchID,
          ctx.params.playerID,
          hostCredentials,
          body as UpdateBotOptions
        );
        ctx.status = 200;
        ctx.body = result;
      } catch (err) {
        handleBotError(ctx, err);
      }
    }
  );

  // 4. 移除電腦並釋放 Lobby 席位
  server.router.delete(
    '/bot-api/matches/:matchID/bots/:playerID',
    async (ctx) => {
      try {
        const body = await parseJsonBody(ctx.req, (ctx.request as { body?: unknown }).body);
        const hostCredentials = extractHostCredentials(ctx.req.headers, body);
        const result = await botManager.removeBot(
          ctx.params.matchID,
          ctx.params.playerID,
          hostCredentials
        );
        ctx.status = 200;
        ctx.body = result;
      } catch (err) {
        handleBotError(ctx, err);
      }
    }
  );

  const roomGc = new RoomGarbageCollector(
    {
      db: server.db,
      getConnectedHumanCount: (matchID, botIds) =>
        transport.getConnectedHumanCount(matchID, botIds),
      getBotPlayerIds: (matchID) => botManager.getBotPlayerIds(matchID),
      destroyMatchBots: (matchID) => botManager.destroyMatchBots(matchID),
    },
    options?.roomGcOptions
  );

  return { server, botManager, roomGc };
}

if (!process.env.VITEST) {
  const PORT = Number(process.env.PORT) || 8000;
  const { server, botManager, roomGc } = createLorenzoServer(PORT);

  server.run(PORT, () => {
    roomGc.start();
    console.log(
      `[Lorenzo Server] boardgame.io 伺服器已啟動於 http://localhost:${PORT}（已啟用電腦玩家系統與閒置房間自動清理）`
    );
  });

  const shutdown = () => {
    roomGc.stop();
    botManager.destroyAll();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}
