import { getCardById } from '../../engine/cards';
import {
  checkLeaderRequirement,
  getEffectiveLeaderDefinition,
  getLeaderById,
} from '../../engine/leaders';
import {
  getEffectiveBaseDieValue,
  getPlayerExcommunicationTiles,
  hasImmuneExcommunication,
} from '../../engine/modifiers';
import { getEffectivePersonalBonusTile } from '../../engine/personalBonusTiles';
import {
  calculateFinalScores,
  VATICAN_FAITH_REQUIREMENT,
} from '../../engine/reducers';
import { getSpecialTokenById } from '../../engine/specialTokens';
import type {
  ColoredDie,
  FamilyTileId,
  GameState,
  LeaderRequirement,
  PlayerState,
  ResourceBundle,
  ResourceType,
} from '../../engine/types';

export const FEATURE_VERSION = 2;
export const FEATURE_DIM = 114;
export const MAX_MILITARY = 25;
export const MAX_FAITH = 15;

const FAMILY_TILE_ORDER: readonly FamilyTileId[] = [
  'da_montefeltro',
  'aragonesi',
  'malatesta',
  'este',
  'medici',
  'sforza',
  'gonzaga',
  'orsini',
  'colonna',
  'della_rovere',
];

function quickBundleValue(
  bundle: ResourceBundle | undefined,
  curMil = 0,
  curFaith = 0
): number {
  if (!bundle) return 0;
  const rawMilGain = bundle.military ?? 0;
  const effMilGain =
    rawMilGain > 0
      ? Math.max(0, Math.min(MAX_MILITARY, curMil + rawMilGain) - Math.min(MAX_MILITARY, curMil))
      : rawMilGain;
  const rawFaithGain = bundle.faith ?? 0;
  const effFaithGain =
    rawFaithGain > 0
      ? Math.max(0, Math.min(MAX_FAITH, curFaith + rawFaithGain) - Math.min(MAX_FAITH, curFaith))
      : rawFaithGain;
  return (
    (bundle.wood ?? 0) * 0.9 +
    (bundle.stone ?? 0) * 0.9 +
    (bundle.coin ?? 0) * 0.75 +
    (bundle.servant ?? 0) * 1.0 +
    effMilGain * 0.7 +
    effFaithGain * 1.3 +
    (bundle.vp ?? 0) * 1.0
  );
}

/**
 * Classifies a special token's intrinsic redeem value & role:
 * - 'fuel': low-value tokens best saved for 5th-tower costs, slotting, or Beatrice
 * - 'action': free harvest/production/tower action tokens (very high tempo value)
 * - 'high': high direct VP/resource tokens (3 VP, 3 coins, 3 servants, etc.)
 */
export function classifySpecialToken(tokenId: string): {
  kind: 'fuel' | 'action' | 'high';
  intrinsicValue: number;
} {
  const def = getSpecialTokenById(tokenId);
  if (!def) return { kind: 'fuel', intrinsicValue: 1.5 };

  const eff = def.effect;
  if (
    eff.kind === 'bonus_harvest' ||
    eff.kind === 'bonus_production' ||
    eff.kind === 'bonus_tower_action'
  ) {
    return { kind: 'action', intrinsicValue: 4.0 };
  }
  if (eff.kind === 'choice_resources') {
    return { kind: 'fuel', intrinsicValue: 1.2 };
  }
  if (eff.kind === 'gain_resources') {
    const val = quickBundleValue(eff.resources);
    if (val <= 1.5) return { kind: 'fuel', intrinsicValue: val };
    return { kind: 'high', intrinsicValue: val };
  }
  return { kind: 'fuel', intrinsicValue: 1.5 };
}

function estimateLeaderRequirementProgress(
  player: PlayerState,
  req: LeaderRequirement
): number {
  switch (req.kind) {
    case 'resources': {
      const entries = Object.entries(req.resources).filter(
        ([, v]) => typeof v === 'number' && v > 0
      );
      if (entries.length === 0) return 1;
      let sum = 0;
      for (const [k, v] of entries) {
        sum += Math.min(1, player.resources[k as ResourceType] / (v as number));
      }
      return sum / entries.length;
    }
    case 'card_count':
      return Math.min(1, player.cards[req.color].length / Math.max(1, req.count));
    case 'any_color_card_count': {
      const maxC = Math.max(
        player.cards.territory.length,
        player.cards.character.length,
        player.cards.building.length,
        player.cards.venture.length
      );
      return Math.min(1, maxC / Math.max(1, req.count));
    }
    case 'all_colors_card_count': {
      const target = Math.max(1, req.countPerColor);
      return (
        (Math.min(1, player.cards.territory.length / target) +
          Math.min(1, player.cards.character.length / target) +
          Math.min(1, player.cards.building.length / target) +
          Math.min(1, player.cards.venture.length / target)) /
        4
      );
    }
    case 'total_cards': {
      const total =
        player.cards.territory.length +
        player.cards.character.length +
        player.cards.building.length +
        player.cards.venture.length;
      return Math.min(1, total / Math.max(1, req.count));
    }
    case 'special_token_count':
      return Math.min(
        1,
        (player.specialTokens?.length ?? 0) / Math.max(1, req.count)
      );
    case 'combined': {
      if (req.items.length === 0) return 1;
      let sum = 0;
      for (const item of req.items) {
        sum += estimateLeaderRequirementProgress(player, item);
      }
      return sum / req.items.length;
    }
    default:
      return checkLeaderRequirement(player, req) ? 1 : 0.4;
  }
}

function computeHarvestStrength(player: PlayerState, actionValue: number): number {
  let total = 0;
  const curMil = clamp(player.resources.military, 0, MAX_MILITARY);
  const curFaith = clamp(player.resources.faith, 0, MAX_FAITH);
  for (const cid of player.cards.territory) {
    const card = getCardById(cid);
    if (!card?.permanentEffects?.length) continue;
    if (card.activationValue !== undefined && card.activationValue > actionValue) {
      continue;
    }
    for (const eff of card.permanentEffects) {
      if (eff.kind === 'gain_resources') {
        total += quickBundleValue(eff.resources, curMil, curFaith);
      } else if (eff.kind === 'council_privilege') {
        total += eff.count * 2.2;
      }
    }
  }
  return total;
}

function computeProductionStrength(player: PlayerState, actionValue: number): number {
  let total = 0;
  const curMil = clamp(player.resources.military, 0, MAX_MILITARY);
  const curFaith = clamp(player.resources.faith, 0, MAX_FAITH);
  for (const cid of player.cards.building) {
    const card = getCardById(cid);
    if (!card?.permanentEffects?.length) continue;
    if (card.activationValue !== undefined && card.activationValue > actionValue) {
      continue;
    }
    for (const eff of card.permanentEffects) {
      if (eff.kind === 'gain_resources') {
        total += quickBundleValue(eff.resources, curMil, curFaith);
      } else if (eff.kind === 'council_privilege') {
        total += eff.count * 2.2;
      } else if (eff.kind === 'convert') {
        let bestNet = 0;
        for (const opt of eff.options) {
          const gain =
            quickBundleValue(opt.gain, curMil, curFaith) +
            (opt.privilegeCount ?? 0) * 2.2 +
            (opt.specialTokenGain ?? 0) * 2.8;
          const cost = quickBundleValue(opt.cost);
          if (gain - cost > bestNet) bestNet = gain - cost;
        }
        total += bestNet;
      } else if (eff.kind === 'activate_another_card_ignore_value') {
        // #113 ???撌亙? / #114 蝮賜撌亙?: double-fires another building/territory ignoring activation value
        total += 4.5;
      }
    }
  }
  return total;
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

/**
 * Extracts a fixed-length Float32Array (FEATURE_DIM = 114) representing
 * the GameState from `playerId`'s perspective.
 * First 92 dims are backward-compatible with v1-v4 models; dims 92..113 add
 * Family Tile identity, family dynamic states, token quality, leader quest progress,
 * and effective personal bonus tile strength.
 */
export function extractStateFeatures(
  state: GameState,
  playerId: string
): Float32Array {
  const f = new Float32Array(FEATURE_DIM);
  const player = state.players[playerId];
  if (!player) return f;

  const numPlayers = Math.max(2, state.turnOrder.length);
  const liveScores =
    state.phase === 'GAME_OVER' && state.finalScores
      ? state.finalScores
      : calculateFinalScores(state);

  const scoreById = new Map(liveScores.map((s) => [s.playerId, s]));
  const myScore = scoreById.get(playerId);

  let idx = 0;

  // --- 1. Global & Board Context (18 features: 0..17) ---
  f[idx++] = state.round / 6;
  f[idx++] = state.period / 3;
  f[idx++] = state.round % 2 === 0 ? 1 : 0; // isVaticanRound
  f[idx++] = Math.max(0, 6 - state.round) / 6; // roundsLeft
  f[idx++] = numPlayers / 5;
  f[idx++] = state.settings.useHousesOfRenaissance ? 1 : 0;
  f[idx++] = state.dice.black / 6;
  f[idx++] = state.dice.white / 6;
  f[idx++] = state.dice.orange / 6;
  f[idx++] = (state.dice.black + state.dice.white + state.dice.orange) / 18;

  // Remaining cards in towers
  f[idx++] = state.towers.territory.filter((fl) => fl.cardId !== null).length / 4;
  f[idx++] = state.towers.character.filter((fl) => fl.cardId !== null).length / 4;
  f[idx++] = state.towers.building.filter((fl) => fl.cardId !== null).length / 4;
  f[idx++] = state.towers.venture.filter((fl) => fl.cardId !== null).length / 4;
  f[idx++] = state.specialTower
    ? state.specialTower.filter((fl) => fl.cardId !== null).length / 4
    : 0;

  // Board spaces availability
  f[idx++] = state.boardSpaces.harvestSingle === null ? 1 : 0;
  f[idx++] = state.boardSpaces.productionSingle === null ? 1 : 0;
  const maxMarket = numPlayers >= 4 ? 4 : 2;
  let freeMarket = 0;
  for (let m = 0; m < maxMarket; m++) {
    if (state.boardSpaces.market[m] === null) freeMarket++;
  }
  f[idx++] = freeMarket / 4;

  // --- 2. Self Resources & Workers (14 features: 18..31) ---
  const res = player.resources;
  const myMil = clamp(res.military, 0, MAX_MILITARY);
  const myFaith = clamp(res.faith, 0, MAX_FAITH);
  const basicResSum = res.wood + res.stone + res.servant + res.coin;
  f[idx++] = clamp(res.wood / 15, 0, 2);
  f[idx++] = clamp(res.stone / 15, 0, 2);
  f[idx++] = clamp(res.servant / 12, 0, 2);
  f[idx++] = clamp(res.coin / 20, 0, 2);
  f[idx++] = clamp(res.vp / 120, 0, 2);
  f[idx++] = myMil / MAX_MILITARY; // Hard cap 25 -> strictly [0, 1]
  f[idx++] = myFaith / MAX_FAITH;  // Hard cap 15 -> strictly [0, 1]
  f[idx++] = clamp(basicResSum / 30, 0, 2);
  f[idx++] = (basicResSum % 5) / 5;

  // Workers
  f[idx++] = player.availableWorkers.length / 4;
  f[idx++] = player.availableWorkers.includes('neutral') ? 1 : 0;
  let maxDie = 0;
  let sumDie = 0;
  let coloredCount = 0;
  for (const w of player.availableWorkers) {
    if (w === 'black' || w === 'white' || w === 'orange') {
      const val = getEffectiveBaseDieValue(state, playerId, w as ColoredDie);
      if (val > maxDie) maxDie = val;
      sumDie += val;
      coloredCount++;
    }
  }
  f[idx++] = maxDie / 6;
  f[idx++] = coloredCount > 0 ? sumDie / (coloredCount * 6) : 0;

  // Turn order & Council
  const orderIdx = state.turnOrder.indexOf(playerId);
  f[idx++] = orderIdx >= 0 ? orderIdx / Math.max(1, numPlayers - 1) : 0.5;

  // --- 3. Self Live Score Breakdown (7 features: 32..38) ---
  // De-inflate early-round militaryVp: Military 1st/2nd (5/2 VP) is only scored at R6 end,
  // so awarding a full +5 VP on Round 1 artificially biases MLP toward early military hoarding.
  const milVpProgress = state.phase === 'GAME_OVER' ? 1.0 : state.round / 6;
  const rawMyMilVp = myScore?.militaryVp ?? 0;
  const effMyMilVp = rawMyMilVp * milVpProgress;
  const effMyTotalVp = (myScore?.totalVp ?? 0) - (rawMyMilVp - effMyMilVp);

  f[idx++] = clamp(effMyTotalVp / 120, 0, 2);
  f[idx++] = (myScore?.territoryVp ?? 0) / 20;
  f[idx++] = (myScore?.characterVp ?? 0) / 21;
  f[idx++] = clamp((myScore?.ventureVp ?? 0) / 30, 0, 2);
  f[idx++] = effMyMilVp / 5;
  f[idx++] = clamp((myScore?.resourceVp ?? 0) / 15, 0, 2);
  f[idx++] = clamp((myScore?.excommunicationPenaltyVp ?? 0) / 20, -2, 0);

  // --- 4. Self Cards & Engine Strength (11 features: 39..49) ---
  const tCnt = player.cards.territory.length;
  const cCnt = player.cards.character.length;
  const bCnt = player.cards.building.length;
  const vCnt = player.cards.venture.length;
  f[idx++] = tCnt / 6;
  f[idx++] = cCnt / 6;
  f[idx++] = bCnt / 6;
  f[idx++] = vCnt / 6;
  f[idx++] = (tCnt + cCnt + bCnt + vCnt) / 20;

  // Sum permanent action-value modifiers from Character cards (e.g. +2/+3 Harvest/Production/Tower)
  let harvestPermBonus = 0;
  let prodPermBonus = 0;
  let charPermWeight = 0;
  for (const cid of player.cards.character) {
    const card = getCardById(cid);
    if (!card?.permanentEffects) continue;
    for (const eff of card.permanentEffects) {
      if (eff.kind === 'permanent_action_modifier') {
        const delta = Math.max(0, eff.delta ?? 0);
        if (eff.scope === 'harvest') harvestPermBonus += delta;
        else if (eff.scope === 'production') prodPermBonus += delta;
        charPermWeight += delta + (eff.discount ? 1.5 : 0);
      } else {
        charPermWeight += 1.0;
      }
    }
  }

  // Evaluate Harvest/Production strength WITH permanent Character action bonuses applied!
  f[idx++] = clamp(computeHarvestStrength(player, 4 + harvestPermBonus) / 20, 0, 2);
  f[idx++] = clamp(computeHarvestStrength(player, 6 + harvestPermBonus) / 25, 0, 2);
  f[idx++] = clamp(computeProductionStrength(player, 4 + prodPermBonus) / 25, 0, 2);
  f[idx++] = clamp(computeProductionStrength(player, 6 + prodPermBonus) / 30, 0, 2);

  f[idx++] = clamp(charPermWeight / 12, 0, 2);
  f[idx++] =
    state.boardSpaces.councilPalace.length > 0 &&
    state.boardSpaces.councilPalace[0].playerId === playerId
      ? 1
      : 0;

  // --- 5. Vatican & Excommunication (7 features: 50..56) ---
  const reqFaith = VATICAN_FAITH_REQUIREMENT[state.period];
  f[idx++] = Math.max(0, reqFaith - myFaith) / 5;
  f[idx++] = clamp(Math.max(0, myFaith - reqFaith) / 12, 0, 1);
  const excomms = getPlayerExcommunicationTiles(state, playerId);
  f[idx++] = excomms.length / 3;
  f[idx++] = excomms.some((t) => t.period === 1) ? 1 : 0;
  f[idx++] = excomms.some((t) => t.period === 2) ? 1 : 0;
  f[idx++] = excomms.some((t) => t.period === 3) ? 1 : 0;
  f[idx++] = hasImmuneExcommunication(state, playerId) ? 1 : 0;

  // --- 6. Leaders & HoR Expansion (9 features: 57..65) ---
  let inHand = 0;
  let played = 0;
  let discarded = 0;
  let playedPerm = 0;
  let playedOnce = 0;
  let playableNow = 0;
  let maxLeaderProg = 0;
  let sumLeaderProg = 0;

  for (const inst of player.leaders) {
    if (inst.status === 'in_hand') {
      inHand++;
      const def = getLeaderById(inst.leaderId);
      if (def) {
        if (checkLeaderRequirement(player, def.requirement)) {
          playableNow++;
          maxLeaderProg = 1;
          sumLeaderProg += 1;
        } else {
          const prog = estimateLeaderRequirementProgress(player, def.requirement);
          if (prog > maxLeaderProg) maxLeaderProg = prog;
          sumLeaderProg += prog;
        }
      }
    } else if (inst.status === 'played') {
      played++;
      const effDef = getEffectiveLeaderDefinition(inst);
      if (effDef?.timing === 'permanent') playedPerm++;
      else if (effDef?.timing === 'once_per_round') playedOnce++;
    } else if (inst.status === 'discarded') {
      discarded++;
    }
  }

  f[idx++] = inHand / 4;
  f[idx++] = played / 4;
  f[idx++] = discarded / 4;
  f[idx++] = playedPerm / 4;
  f[idx++] = playedOnce / 4;
  f[idx++] = playableNow / 4;
  f[idx++] = clamp((player.specialTokens?.length ?? 0) / 6, 0, 2);
  f[idx++] = clamp(Object.keys(player.slottedSpecialTokens ?? {}).length / 4, 0, 2);
  f[idx++] = player.familyTileId ? 1 : 0;

  // --- 7. Relative Standings & Opponent Comparison (10 features: 66..75) ---
  const opponents = state.turnOrder
    .filter((pid) => pid !== playerId)
    .map((pid) => {
      const sc = scoreById.get(pid);
      const oppMilVp = sc?.militaryVp ?? 0;
      const effOppVp = (sc?.totalVp ?? 0) - oppMilVp * (1 - milVpProgress);
      return {
        pid,
        p: state.players[pid],
        vp: effOppVp,
      };
    })
    .sort((a, b) => b.vp - a.vp);

  const myLiveVp = effMyTotalVp;
  const bestOppVp = opponents[0]?.vp ?? 0;
  const meanOppVp =
    opponents.length > 0
      ? opponents.reduce((s, o) => s + o.vp, 0) / opponents.length
      : 0;
  const myRank = opponents.filter((o) => o.vp > myLiveVp).length;

  const oppMilitaries = opponents
    .map((o) => clamp(o.p.resources.military, 0, MAX_MILITARY))
    .sort((a, b) => b - a);
  const maxOppMil = oppMilitaries[0] ?? 0;
  const secondOppMil = oppMilitaries[1] ?? 0;

  const meanOppCards =
    opponents.length > 0
      ? opponents.reduce(
          (s, o) =>
            s +
            o.p.cards.territory.length +
            o.p.cards.character.length +
            o.p.cards.building.length +
            o.p.cards.venture.length,
          0
        ) / opponents.length
      : 0;

  const meanOppRes =
    opponents.length > 0
      ? opponents.reduce(
          (s, o) =>
            s +
            o.p.resources.wood +
            o.p.resources.stone +
            o.p.resources.servant +
            o.p.resources.coin,
          0
        ) / opponents.length
      : 0;

  f[idx++] = clamp((myLiveVp - bestOppVp) / 40, -2, 2);
  f[idx++] = clamp((myLiveVp - meanOppVp) / 40, -2, 2);
  f[idx++] = myRank / Math.max(1, numPlayers - 1);
  f[idx++] = clamp((myMil - maxOppMil) / 15, -2, 2);
  f[idx++] = clamp((myMil - secondOppMil) / 15, -2, 2);
  f[idx++] = clamp((tCnt + cCnt + bCnt + vCnt - meanOppCards) / 10, -2, 2);
  f[idx++] = clamp((basicResSum - meanOppRes) / 20, -2, 2);
  f[idx++] = clamp(bestOppVp / 120, 0, 2);
  f[idx++] = clamp(meanOppVp / 120, 0, 2);
  f[idx++] = state.boardSpaces.councilPalace.length / numPlayers;

  // --- 8. Top-2 Opponents Summary (2 x 8 = 16 features: 76..91) ---
  for (let k = 0; k < 2; k++) {
    const opp = opponents[k];
    if (opp) {
      const op = opp.p;
      f[idx++] = clamp(opp.vp / 120, 0, 2);
      f[idx++] = op.cards.territory.length / 6;
      f[idx++] = op.cards.character.length / 6;
      f[idx++] = op.cards.building.length / 6;
      f[idx++] = op.cards.venture.length / 6;
      f[idx++] = clamp(op.resources.military, 0, MAX_MILITARY) / MAX_MILITARY;
      f[idx++] = clamp(op.resources.faith, 0, MAX_FAITH) / MAX_FAITH;
      f[idx++] = op.availableWorkers.length / 4;
    } else {
      idx += 8;
    }
  }

  // --- 9. v2 Synergy Features (22 features: 92..113) ---
  // 9a. Family Tile 10-dim One-Hot (92..101)
  for (const famId of FAMILY_TILE_ORDER) {
    f[idx++] = player.familyTileId === famId ? 1 : 0;
  }

  // 9b. Family-specific dynamic state (102..105)
  const bankTotal =
    (player.montefeltroBank?.wood ?? 0) + (player.montefeltroBank?.stone ?? 0);
  f[idx++] = clamp(bankTotal / 10, 0, 2);
  f[idx++] = Math.min(tCnt, cCnt, bCnt, vCnt) / 4; // Orsini 4-color sets
  f[idx++] = player.availableWorkers.includes('brown') ? 1 : 0; // Colonna 5th worker
  f[idx++] =
    player.familyTileId === 'medici' ? clamp(Math.max(0, cCnt - 4) / 4, 0, 1) : 0;

  // 9c. Special Token Quality Breakdown (106..109)
  let fuelTokens = 0;
  let actionTokens = 0;
  let highTokens = 0;
  let totalTokenVal = 0;
  for (const tid of player.specialTokens ?? []) {
    if (!tid || tid === '__hidden__') continue;
    const info = classifySpecialToken(tid);
    if (info.kind === 'fuel') fuelTokens++;
    else if (info.kind === 'action') actionTokens++;
    else highTokens++;
    totalTokenVal += info.intrinsicValue;
  }
  f[idx++] = clamp(fuelTokens / 4, 0, 2);
  f[idx++] = clamp(actionTokens / 3, 0, 2);
  f[idx++] = clamp(highTokens / 4, 0, 2);
  f[idx++] = clamp(totalTokenVal / 15, 0, 2);

  // 9d. Leader Quest Progress (110..111)
  f[idx++] = maxLeaderProg;
  f[idx++] = inHand > 0 ? sumLeaderProg / inHand : 0;

  // 9e. Effective Personal Bonus Tile Strength (112..113)
  const effTile = getEffectivePersonalBonusTile(player);
  f[idx++] = clamp(quickBundleValue(effTile?.harvestGain) / 5, 0, 2);
  f[idx++] = clamp(quickBundleValue(effTile?.productionGain) / 5, 0, 2);

  return f;
}

export type ResourceKeyList = readonly ResourceType[];

