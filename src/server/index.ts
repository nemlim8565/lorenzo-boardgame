import { Origins, Server, SocketIO } from 'boardgame.io/server';
import { LorenzoGame } from '../game/lorenzoGame';

const PORT = Number(process.env.PORT) || 8000;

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
}

// 透過環境變數 ALLOWED_ORIGINS 設定正式網域（逗號分隔，例如 https://lorenzo.example.com；未設定時保留本機與區網）
const extraOrigins = (process.env.ALLOWED_ORIGINS ?? '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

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
    let body = (ctx.request as unknown as { body?: Record<string, unknown> })
      .body;
    if (!body || typeof body !== 'object' || Object.keys(body).length === 0) {
      const raw = await new Promise<string>((resolve) => {
        let data = '';
        ctx.req.on('data', (chunk) => {
          data += chunk;
        });
        ctx.req.on('end', () => resolve(data));
      });
      body = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
    }

    const matchID = String(body.matchID ?? '');
    const hostPlayerID = String(body.hostPlayerID ?? '');
    const hostCredentials = String(body.hostCredentials ?? '');
    const targetPlayerID = String(body.targetPlayerID ?? '');

    if (!matchID || hostPlayerID !== '0' || !hostCredentials || !targetPlayerID) {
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

server.run(PORT, () => {
  console.log(`[Lorenzo Server] boardgame.io 伺服器已啟動於 http://localhost:${PORT}`);
});
