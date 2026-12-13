import { describe, expect, it } from 'vitest';
import { Client } from 'boardgame.io/client';
import { LorenzoGame } from './lorenzoGame';

describe('LorenzoGame boardgame.io 整合測試（含 Immer Proxy 與連鎖動作）', () => {
  it('透過 boardgame.io Client 執行 syncPlayerName、placeWorker 與 chooseCouncilPrivilege 不應拋錯', () => {
    const client = Client({
      game: LorenzoGame,
      numPlayers: 2,
      playerID: '0',
    });
    client.start();

    const initial = client.getState();
    expect(initial).not.toBeNull();
    expect(initial!.G.phase).toBe('ACTION');
    expect(initial!.G.excommunicationTiles).toHaveLength(3);

    client.moves.syncPlayerName('羅倫佐');
    expect(client.getState()!.G.players['0'].name).toBe('羅倫佐');

    client.moves.placeWorker({
      workerColor: 'black',
      target: { type: 'council' },
      servantsSpent: 0,
    });
    const afterCouncil = client.getState()!.G;
    expect(afterCouncil.pendingActions).toHaveLength(1);
    expect(afterCouncil.pendingActions[0].type).toBe('COUNCIL_PRIVILEGE');

    client.moves.chooseCouncilPrivilege(['faith']);
    const afterChoice = client.getState()!.G;
    expect(afterChoice.pendingActions).toHaveLength(0);
    expect(afterChoice.players['0'].resources.faith).toBe(1);
    expect(afterChoice.currentPlayerIndex).toBe(1);

    client.stop();
  });
});
