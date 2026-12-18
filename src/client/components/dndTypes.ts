import type {
  ActionTarget,
  DieColor,
  FloorNumber,
  TowerKey,
} from '../../engine/types';

export function targetToDropId(target: ActionTarget): string {
  switch (target.type) {
    case 'tower':
      return `tower:${target.color}:${target.floor}`;
    case 'harvest':
      return target.isMulti ? 'harvest:multi' : 'harvest:single';
    case 'production':
      return target.isMulti ? 'production:multi' : 'production:single';
    case 'market':
      return `market:${target.slotIndex}`;
    case 'council':
      return 'council';
    case 'leader_space':
      return `leader:${target.leaderId}`;
  }
}

export function dropIdToTarget(id: string): ActionTarget | null {
  if (id === 'council') return { type: 'council' };
  if (id === 'harvest:single') return { type: 'harvest', isMulti: false };
  if (id === 'harvest:multi') return { type: 'harvest', isMulti: true };
  if (id === 'production:single') return { type: 'production', isMulti: false };
  if (id === 'production:multi') return { type: 'production', isMulti: true };

  if (id.startsWith('leader:')) {
    const leaderId = id.slice(7);
    if (leaderId) return { type: 'leader_space', leaderId };
  }

  if (id.startsWith('market:')) {
    const slotIndex = Number(id.split(':')[1]);
    if (slotIndex >= 0 && slotIndex <= 3) {
      return { type: 'market', slotIndex: slotIndex as 0 | 1 | 2 | 3 };
    }
  }

  if (id.startsWith('tower:')) {
    const [, color, floorStr] = id.split(':');
    const floor = Number(floorStr);
    if (
      ['territory', 'character', 'building', 'venture', 'special'].includes(color) &&
      floor >= 1 &&
      floor <= 4
    ) {
      return {
        type: 'tower',
        color: color as TowerKey,
        floor: floor as FloorNumber,
      };
    }
  }

  return null;
}

export function pawnToDragId(color: DieColor): string {
  return `pawn:${color}`;
}

export function dragIdToPawn(id: string): DieColor | null {
  if (!id.startsWith('pawn:')) return null;
  const color = id.slice(5);
  if (['black', 'white', 'orange', 'neutral', 'brown'].includes(color)) {
    return color as DieColor;
  }
  return null;
}
