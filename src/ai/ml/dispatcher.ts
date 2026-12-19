import * as reducers from '../../engine/reducers';
import type { GameState, RngFn } from '../../engine/types';
import type { BotMoveCommand } from '../types';

export interface DispatchResult {
  ok: boolean;
  state: GameState;
  error?: string;
}

export function applyBotMove(
  state: GameState,
  playerId: string,
  command: BotMoveCommand,
  rng: RngFn
): DispatchResult {
  const r = reducers as unknown as Record<
    string,
    ((...args: any[]) => DispatchResult) | undefined
  >;
  const cmd = command as { move: string; args: any[] };

  switch (cmd.move) {
    case 'selectPersonalBonusTile':
      return reducers.selectPersonalBonusTile(
        state,
        playerId,
        cmd.args[0],
        cmd.args[1]
      );
    case 'pickDraftLeader':
      return reducers.pickDraftLeader(state, playerId, cmd.args[0], rng);
    case 'chooseCouncilPrivilege':
      return reducers.chooseCouncilPrivilege(state, playerId, cmd.args[0], rng);
    case 'resolveBonusTowerAction':
      return reducers.resolveBonusTowerAction(state, playerId, cmd.args[0], rng);
    case 'resolveBonusHarvest':
      return reducers.resolveBonusHarvest(state, playerId, cmd.args[0], rng);
    case 'resolveBonusProduction':
      return reducers.resolveBonusProduction(state, playerId, cmd.args[0], rng);
    case 'declinePendingAction':
      return reducers.declinePendingAction(state, playerId, rng);
    case 'vaticanDecision':
      return reducers.resolveVaticanDecision(state, playerId, cmd.args[0], rng);
    case 'playLeader':
      return reducers.playLeader(state, playerId, cmd.args[0], cmd.args[1]);
    case 'activateLeader':
      return reducers.activateLeader(state, playerId, cmd.args[0], cmd.args[1]);
    case 'discardLeader':
      return reducers.discardLeader(state, playerId, cmd.args[0]);
    case 'placeWorker':
      return reducers.placeWorker(state, playerId, cmd.args[0], rng);
    case 'passTurn':
      return reducers.passUnplayableTurn(state, playerId, rng);
    case 'endTurnAfterMainAction':
      return reducers.endTurnAfterMainAction(state, playerId, rng);
    case 'placeAuctionBid':
      return reducers.placeAuctionBid(
        state,
        playerId,
        cmd.args[0],
        cmd.args[1],
        rng
      );
    case 'redeemSpecialToken':
      return reducers.redeemSpecialToken(
        state,
        playerId,
        cmd.args[0],
        cmd.args[1] ?? 0,
        rng
      );
    case 'useEsteExchange':
      return reducers.useEsteExchange(state, playerId);
    case 'resolveFreePlayLeader':
      return reducers.resolveFreePlayLeader(
        state,
        playerId,
        cmd.args[0],
        cmd.args[1],
        rng
      );
    case 'resolveGonzagaRoundEndTake':
      return reducers.resolveGonzagaRoundEndTake(
        state,
        playerId,
        cmd.args[0],
        rng
      );
    case 'resolveHorPendingAction':
      return reducers.resolveHorPendingAction(state, playerId, cmd.args[0], rng);
    default:
      return r[cmd.move]
        ? r[cmd.move]!(state, playerId, ...cmd.args)
        : { ok: false, state, error: `Unknown move: ${cmd.move}` };
  }
}
