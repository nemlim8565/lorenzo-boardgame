import type { IncomingMessage } from 'http';
import { Origins, Server } from 'boardgame.io/server';
import { LorenzoGame } from '../game/lorenzoGame';
import {
  type AddBotOptions,
  BotApiError,
  ServerBotManager,
  type UpdateBotOptions,
} from './botManager';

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

export function createLorenzoServer(port: number) {
  const server = Server({
    games: [LorenzoGame],
    origins: [
      Origins.LOCALHOST,
      Origins.LOCALHOST_IN_DEVELOPMENT,
      /^http:\/\/127\.0\.0\.1(:\d+)?$/,
      /^http:\/\/192\.168\.\d+\.\d+(:\d+)?$/,
    ],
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

  return { server, botManager };
}

if (!process.env.VITEST) {
  const PORT = Number(process.env.PORT) || 8000;
  const { server, botManager } = createLorenzoServer(PORT);

  server.run(PORT, () => {
    console.log(
      `[Lorenzo Server] boardgame.io 伺服器已啟動於 http://localhost:${PORT}（已啟用電腦玩家系統）`
    );
  });

  const shutdown = () => {
    botManager.destroyAll();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}
