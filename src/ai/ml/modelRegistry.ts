import type { GameState } from '../../engine/types';
import adv4Model from '../models/adv4.json';
import hor4Model from '../models/hor4.json';
import hor5Model from '../models/hor5.json';
import { MlpCoreEvaluator, type MlpModelJson } from './mlpCore';

export type ModelProfileId = 'adv4' | 'hor4' | 'hor5';

const EVALUATOR_CACHE: Partial<Record<ModelProfileId, MlpCoreEvaluator>> = {};

export function detectModelProfileId(state: GameState): ModelProfileId {
  if (state.settings?.useHousesOfRenaissance) {
    return state.turnOrder.length >= 5 ? 'hor5' : 'hor4';
  }
  return 'adv4';
}

export function getEvaluatorForState(state: GameState): MlpCoreEvaluator {
  const profileId = detectModelProfileId(state);
  const cached = EVALUATOR_CACHE[profileId];
  if (cached) return cached;

  const raw: MlpModelJson =
    profileId === 'hor5'
      ? (hor5Model as MlpModelJson)
      : profileId === 'hor4'
        ? (hor4Model as MlpModelJson)
        : (adv4Model as MlpModelJson);

  const evaluator = new MlpCoreEvaluator(raw);
  EVALUATOR_CACHE[profileId] = evaluator;
  return evaluator;
}
