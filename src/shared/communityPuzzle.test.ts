import { describe, expect, it } from 'vitest';
import { sanitizePuzzleTitle, solveCommunityPuzzle, validateCommunityDraft } from './communityPuzzle';
import { replayLaunches } from './launchRules';

describe('communityPuzzle', () => {
  it('sanitizes titles', () => {
    expect(sanitizePuzzleTitle('  My\n  First   Level!  ')).toBe('My First Level!');
    expect(sanitizePuzzleTitle('a'.repeat(60)).length).toBe(24);
  });

  it('rejects non-9x9 boards, missing matching ports, or already-solved starts', () => {
    expect(
      validateCommunityDraft({
        width: 6,
        height: 6,
        walls: [],
        blocks: [{ color: 'blue', x: 0, y: 0 }],
        targets: [{ color: 'blue', x: 1, y: 0 }],
      })
    ).toEqual({ ok: false, reason: 'Must be 9x9' });

    expect(
      validateCommunityDraft({
        width: 9,
        height: 9,
        walls: [],
        blocks: [{ color: 'blue', x: 0, y: 0 }],
        targets: [],
      })
    ).toEqual({ ok: false, reason: 'Need cyan port' });

    expect(
      validateCommunityDraft({
        width: 9,
        height: 9,
        walls: [],
        blocks: [{ color: 'blue', x: 2, y: 2 }],
        targets: [{ color: 'blue', x: 2, y: 2 }],
      })
    ).toEqual({ ok: false, reason: 'Already solved' });
  });

  it('rejects 1-launch trivial puzzles and solves valid 2+ launch puzzles', () => {
    const oneMove = solveCommunityPuzzle({
      width: 9,
      height: 9,
      walls: [],
      blocks: [{ color: 'blue', x: 0, y: 2 }],
      targets: [{ color: 'blue', x: 3, y: 2 }],
    });
    expect(oneMove.ok).toBe(false);

    const twoMoves = solveCommunityPuzzle({
      width: 9,
      height: 9,
      walls: [{ x: 4, y: 0 }],
      blocks: [{ color: 'blue', x: 0, y: 0 }],
      targets: [{ color: 'blue', x: 3, y: 3 }],
    });
    expect(twoMoves.ok).toBe(true);
    if (twoMoves.ok) {
      expect(twoMoves.par).toBe(2);
      const replay = replayLaunches(
        {
          edges: 'void',
          ports: 'catch',
          width: 9,
          height: 9,
          walls: [{ x: 4, y: 0 }],
          blocks: [{ color: 'blue', x: 0, y: 0 }],
          targets: [{ color: 'blue', x: 3, y: 3 }],
        },
        twoMoves.solution
      );
      expect(replay.solved).toBe(true);
    }
  });
});
