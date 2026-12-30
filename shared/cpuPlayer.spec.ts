import { describe, it, expect } from "vitest";
import { BOARD_SIZE, type PublicCell } from "./game";
import { chooseCpuMove, getCpuThinkDelayMs, resolveCpuTurnOrder, CPU_PROFILES } from "./cpuPlayer";

function createEmptyPublicBoard(): PublicCell[][] {
  return Array.from({ length: BOARD_SIZE }, (_, r) =>
    Array.from({ length: BOARD_SIZE }, (_, c) => ({
      row: r,
      col: c,
      isOpen: false,
      isFlagged: false,
    })),
  );
}

describe("cpuPlayer AI logic", () => {
  it("returns null when all cells are already opened", () => {
    const board = createEmptyPublicBoard().map((row) =>
      row.map((cell) => ({ ...cell, isOpen: true, isBomb: false, neighborBombs: 0 })),
    );
    expect(chooseCpuMove(board, "normal")).toBeNull();
  });

  it("easy mode selects a valid unopened cell", () => {
    const board = createEmptyPublicBoard();
    board[0][0] = {
      row: 0,
      col: 0,
      isOpen: true,
      isBomb: false,
      neighborBombs: 1,
      isFlagged: false,
    };
    const move = chooseCpuMove(board, "easy", () => 0);
    expect(move).not.toBeNull();
    expect(board[move!.row][move!.col].isOpen).toBe(false);
  });

  it("normal mode deduces certain bombs and opens guaranteed safe cells", () => {
    // 2x2 corner scenario:
    // (0,0) is open with neighborBombs = 1
    // (0,1) is open with neighborBombs = 1
    // (1,0) is unopened (only unopened neighbor of (0,0) besides (1,1)? Let's make (0,0) have ONLY (0,1) unopened -> certain bomb!)
    const board = createEmptyPublicBoard();
    // (0,0) opened = 1, neighbors are (0,1), (1,0), (1,1).
    // Open (1,0) = 1 and (1,1) = 1 so (0,1) is the ONLY unopened neighbor of (0,0) => (0,1) is a certain bomb!
    // Then (1,0) has neighborBombs = 1 and already touches certain bomb (0,1),
    // so (2,0) and (2,1) are guaranteed safe!
    board[0][0] = {
      row: 0,
      col: 0,
      isOpen: true,
      isBomb: false,
      neighborBombs: 1,
      isFlagged: false,
    };
    board[1][0] = {
      row: 1,
      col: 0,
      isOpen: true,
      isBomb: false,
      neighborBombs: 1,
      isFlagged: false,
    };
    board[1][1] = {
      row: 1,
      col: 1,
      isOpen: true,
      isBomb: false,
      neighborBombs: 1,
      isFlagged: false,
    };

    const move = chooseCpuMove(board, "normal", () => 0);
    expect(move).not.toBeNull();
    // Must NOT pick certain bomb (0,1), and MUST pick one of the deduced safe neighbors of (1,0) or (1,1)
    expect(move).not.toEqual({ row: 0, col: 1 });
    const safeCandidates = ["2,0", "2,1", "0,2", "1,2", "2,2"];
    expect(safeCandidates).toContain(`${move!.row},${move!.col}`);
  });

  it("normal mode avoids known bombs even when no guaranteed safe cell exists", () => {
    // Open everything except (0,1) [certain bomb] and (12,12) [unknown]
    const board: PublicCell[][] = createEmptyPublicBoard().map((row) =>
      row.map((cell) => ({ ...cell, isOpen: true, isBomb: false, neighborBombs: 0 })),
    );
    board[0][0] = {
      row: 0,
      col: 0,
      isOpen: true,
      isBomb: false,
      neighborBombs: 1,
      isFlagged: false,
    };
    board[0][1] = { row: 0, col: 1, isOpen: false, isFlagged: false };
    board[BOARD_SIZE - 1][BOARD_SIZE - 1] = {
      row: BOARD_SIZE - 1,
      col: BOARD_SIZE - 1,
      isOpen: false,
      isFlagged: false,
    };

    const move = chooseCpuMove(board, "normal", () => 0);
    expect(move).toEqual({ row: BOARD_SIZE - 1, col: BOARD_SIZE - 1 });
  });

  it("hard mode prefers cells with lower estimated bomb probability when guessing", () => {
    // Open everything except 3 cells:
    // (0,1) & (1,0) surround (0,0) which has neighborBombs = 1 (50% risk each)
    // (10,10) is next to (9,10) which has neighborBombs = 1 and 4 unopened neighbors (25% risk)
    const board: PublicCell[][] = createEmptyPublicBoard().map((row) =>
      row.map((cell) => ({ ...cell, isOpen: true, isBomb: false, neighborBombs: 0 })),
    );

    // High risk pair (50% each)
    board[0][0] = {
      row: 0,
      col: 0,
      isOpen: true,
      isBomb: false,
      neighborBombs: 1,
      isFlagged: false,
    };
    board[0][1] = { row: 0, col: 1, isOpen: false, isFlagged: false };
    board[1][0] = { row: 1, col: 0, isOpen: false, isFlagged: false };

    // Lower risk cluster (1 bomb among 4 cells = 25% each)
    board[10][10] = {
      row: 10,
      col: 10,
      isOpen: true,
      isBomb: false,
      neighborBombs: 1,
      isFlagged: false,
    };
    board[9][10] = { row: 9, col: 10, isOpen: false, isFlagged: false };
    board[11][10] = { row: 11, col: 10, isOpen: false, isFlagged: false };
    board[10][9] = { row: 10, col: 9, isOpen: false, isFlagged: false };
    board[10][11] = { row: 10, col: 11, isOpen: false, isFlagged: false };

    const move = chooseCpuMove(board, "hard", () => 0);
    expect(move).not.toBeNull();
    const lowerRiskSet = ["9,10", "11,10", "10,9", "10,11"];
    expect(lowerRiskSet).toContain(`${move!.row},${move!.col}`);
  });

  it("returns think delay within configured difficulty range", () => {
    for (const diff of ["easy", "normal", "hard"] as const) {
      const profile = CPU_PROFILES[diff];
      const minDelay = getCpuThinkDelayMs(diff, () => 0);
      const maxDelay = getCpuThinkDelayMs(diff, () => 0.9999);
      expect(minDelay).toBeGreaterThanOrEqual(profile.minDelayMs);
      expect(maxDelay).toBeLessThanOrEqual(profile.maxDelayMs);
    }
  });

  describe("resolveCpuTurnOrder", () => {
    it("returns 'first' when turnOrder is 'first' regardless of rng", () => {
      expect(resolveCpuTurnOrder("first", () => 0)).toBe("first");
      expect(resolveCpuTurnOrder("first", () => 0.99)).toBe("first");
    });

    it("returns 'second' when turnOrder is 'second' regardless of rng", () => {
      expect(resolveCpuTurnOrder("second", () => 0)).toBe("second");
      expect(resolveCpuTurnOrder("second", () => 0.99)).toBe("second");
    });

    it("resolves 'random' to 'first' when rng < 0.5 and 'second' when rng >= 0.5", () => {
      expect(resolveCpuTurnOrder("random", () => 0)).toBe("first");
      expect(resolveCpuTurnOrder("random", () => 0.4999)).toBe("first");
      expect(resolveCpuTurnOrder("random", () => 0.5)).toBe("second");
      expect(resolveCpuTurnOrder("random", () => 0.9999)).toBe("second");
    });
  });
});
