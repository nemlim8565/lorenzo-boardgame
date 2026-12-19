import type { GameState } from '../../engine/types';
import { extractStateFeatures, FEATURE_DIM } from './features';

export interface StateEvaluator {
  readonly name: string;
  evaluateState(state: GameState, playerId: string): number;
}

export interface MlpLayerJson {
  inDim: number;
  outDim: number;
  weight: number[];
  bias: number[];
}

export interface MlpModelJson {
  version: number;
  profileId: string;
  featureDim: number;
  vpScale: number;
  layers: MlpLayerJson[];
}

interface CompiledLayer {
  inDim: number;
  outDim: number;
  weight: Float32Array;
  bias: Float32Array;
}

function sigmoid(x: number): number {
  if (x >= 0) {
    const z = Math.exp(-x);
    return 1 / (1 + z);
  }
  const z = Math.exp(x);
  return z / (1 + z);
}

/**
 * Zero-dependency pure TypeScript MLP evaluator (< 0.15ms per forward pass).
 * Supports both 92-dim (adv4) and 114-dim (hor4/hor5) models seamlessly.
 */
export class MlpCoreEvaluator implements StateEvaluator {
  readonly name: string;
  readonly model: MlpModelJson;
  private readonly layers: CompiledLayer[];
  private readonly winWeight: number;

  constructor(
    model: MlpModelJson,
    options?: { name?: string; winWeight?: number }
  ) {
    if (model.featureDim > FEATURE_DIM) {
      throw new Error(
        `Model featureDim=${model.featureDim} exceeds FEATURE_DIM=${FEATURE_DIM}`
      );
    }
    this.model = model;
    this.name = options?.name ?? `mlp:${model.profileId}:v${model.version}`;
    this.winWeight = options?.winWeight ?? 22.0;
    this.layers = model.layers.map((l) => ({
      inDim: l.inDim,
      outDim: l.outDim,
      weight: Float32Array.from(l.weight),
      bias: Float32Array.from(l.bias),
    }));
  }

  predict(features: Float32Array): { predVp: number; winProb: number } {
    let act =
      this.model.featureDim < features.length
        ? features.subarray(0, this.model.featureDim)
        : features;
    const lastIdx = this.layers.length - 1;

    for (let li = 0; li < this.layers.length; li++) {
      const layer = this.layers[li];
      const out = new Float32Array(layer.outDim);
      const { inDim, outDim, weight, bias } = layer;
      const applyRelu = li < lastIdx;

      for (let o = 0; o < outDim; o++) {
        let sum = bias[o];
        const rowOffset = o * inDim;
        for (let i = 0; i < inDim; i++) {
          sum += weight[rowOffset + i] * act[i];
        }
        out[o] = applyRelu && sum < 0 ? 0 : sum;
      }
      act = out;
    }

    const predVp = act[0] * this.model.vpScale;
    const winProb = sigmoid(act[1]);
    return { predVp, winProb };
  }

  predictState(
    state: GameState,
    playerId: string
  ): { predVp: number; winProb: number } {
    if (state.phase === 'GAME_OVER' && state.finalScores) {
      const myEntry = state.finalScores.find((s) => s.playerId === playerId);
      const myVp = myEntry?.totalVp ?? 0;
      const isWin = state.winnerId === playerId ? 1 : 0;
      return { predVp: myVp, winProb: isWin };
    }
    const features = extractStateFeatures(state, playerId);
    return this.predict(features);
  }

  evaluateState(state: GameState, playerId: string): number {
    const { predVp, winProb } = this.predictState(state, playerId);
    return predVp + this.winWeight * winProb;
  }
}
