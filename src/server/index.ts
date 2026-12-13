import { Origins, Server } from 'boardgame.io/server';
import { LorenzoGame } from '../game/lorenzoGame';

const PORT = Number(process.env.PORT) || 8000;

const server = Server({
  games: [LorenzoGame],
  origins: [
    Origins.LOCALHOST,
    Origins.LOCALHOST_IN_DEVELOPMENT,
    /^http:\/\/127\.0\.0\.1(:\d+)?$/,
    /^http:\/\/192\.168\.\d+\.\d+(:\d+)?$/,
  ],
});

server.run(PORT, () => {
  console.log(`[Lorenzo Server] boardgame.io 伺服器已啟動於 http://localhost:${PORT}`);
});
