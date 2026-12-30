import type { PublicCell } from "./game";

export type CpuDifficulty = "easy" | "normal" | "hard";
export type CpuTurnOrder = "first" | "second" | "random";
export type ResolvedCpuTurnOrder = "first" | "second";

export function resolveCpuTurnOrder(
  turnOrder: CpuTurnOrder,
  rng: () => number = Math.random,
): ResolvedCpuTurnOrder {
  if (turnOrder === "first" || turnOrder === "second") {
    return turnOrder;
  }
  return rng() < 0.5 ? "first" : "second";
}

export interface CpuProfile {
  difficulty: CpuDifficulty;
  name: string;
  label: string;
  description: string;
  minDelayMs: number;
  maxDelayMs: number;
  /** 論理推論を適用する確率 (0..1)。残りは勘で開封するため人間らしいミスが起きる */
  deduceRate: number;
}

export const CPU_PROFILES: Record<CpuDifficulty, CpuProfile> = {
  easy: {
    difficulty: "easy",
    name: "CPU [RECRUIT]",
    label: "EASY",
    description: "ゆっくりランダムに探索する入門AI（思考 2.8〜4.5秒）",
    minDelayMs: 2800,
    maxDelayMs: 4500,
    deduceRate: 0,
  },
  normal: {
    difficulty: "normal",
    name: "CPU [TACTICIAN]",
    label: "NORMAL",
    description: "適度に推論しつつ時々ミスもする標準AI（思考 2.2〜3.8秒）",
    minDelayMs: 2200,
    maxDelayMs: 3800,
    deduceRate: 0.65,
  },
  hard: {
    difficulty: "hard",
    name: "CPU [EXPERT]",
    label: "HARD",
    description: "高精度な推論＋確率推定で攻める上級AI（思考 1.6〜2.8秒）",
    minDelayMs: 1600,
    maxDelayMs: 2800,
    deduceRate: 0.9,
  },
};

export interface CellCoord {
  row: number;
  col: number;
}

function coordKey(row: number, col: number): string {
  return `${row},${col}`;
}

function getNeighbors(board: PublicCell[][], row: number, col: number): PublicCell[] {
  const rows = board.length;
  const cols = board[0]?.length ?? 0;
  const result: PublicCell[] = [];
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (dr === 0 && dc === 0) continue;
      const nr = row + dr;
      const nc = col + dc;
      if (nr >= 0 && nr < rows && nc >= 0 && nc < cols) {
        result.push(board[nr][nc]);
      }
    }
  }
  return result;
}

function pickRandom<T>(items: T[], rng: () => number): T {
  const index = Math.min(items.length - 1, Math.floor(rng() * items.length));
  return items[index];
}

function deduceBoard(board: PublicCell[][]): {
  knownBombs: Set<string>;
  safeCells: CellCoord[];
} {
  const knownBombs = new Set<string>();
  const safeKeys = new Set<string>();

  // 既に開封済みの地雷も既知地雷として扱う
  for (const row of board) {
    for (const cell of row) {
      if (cell.isOpen && cell.isBomb) {
        knownBombs.add(coordKey(cell.row, cell.col));
      }
    }
  }

  // 確定地雷と確定安全マスを収束するまで推論
  let changed = true;
  let iterations = 0;
  while (changed && iterations < 16) {
    changed = false;
    iterations++;

    for (const row of board) {
      for (const cell of row) {
        if (!cell.isOpen || cell.isBomb || !cell.neighborBombs) continue;

        const neighbors = getNeighbors(board, cell.row, cell.col);
        let flaggedOrKnownBombs = 0;
        const unknownNeighbors: PublicCell[] = [];

        for (const n of neighbors) {
          const key = coordKey(n.row, n.col);
          if (knownBombs.has(key)) {
            flaggedOrKnownBombs++;
          } else if (!n.isOpen) {
            unknownNeighbors.push(n);
          }
        }

        const remainingBombs = cell.neighborBombs - flaggedOrKnownBombs;

        if (remainingBombs > 0 && remainingBombs === unknownNeighbors.length) {
          for (const n of unknownNeighbors) {
            const key = coordKey(n.row, n.col);
            if (!knownBombs.has(key)) {
              knownBombs.add(key);
              changed = true;
            }
          }
        } else if (remainingBombs === 0 && unknownNeighbors.length > 0) {
          for (const n of unknownNeighbors) {
            const key = coordKey(n.row, n.col);
            if (!safeKeys.has(key)) {
              safeKeys.add(key);
              changed = true;
            }
          }
        }
      }
    }
  }

  const safeCells: CellCoord[] = [];
  for (const key of safeKeys) {
    if (knownBombs.has(key)) continue;
    const [r, c] = key.split(",").map(Number);
    safeCells.push({ row: r, col: c });
  }

  return { knownBombs, safeCells };
}

export function chooseCpuMove(
  board: PublicCell[][],
  difficulty: CpuDifficulty,
  rng: () => number = Math.random,
): CellCoord | null {
  const unopened: CellCoord[] = [];
  for (const row of board) {
    for (const cell of row) {
      if (!cell.isOpen) {
        unopened.push({ row: cell.row, col: cell.col });
      }
    }
  }

  if (unopened.length === 0) return null;

  const { deduceRate } = CPU_PROFILES[difficulty];
  if (difficulty === "easy" || rng() >= deduceRate) {
    return pickRandom(unopened, rng);
  }

  const { knownBombs, safeCells } = deduceBoard(board);
  if (safeCells.length > 0) {
    return pickRandom(safeCells, rng);
  }

  const nonBombCandidates = unopened.filter((c) => !knownBombs.has(coordKey(c.row, c.col)));
  const pool = nonBombCandidates.length > 0 ? nonBombCandidates : unopened;

  if (difficulty === "normal") {
    return pickRandom(pool, rng);
  }

  // HARD: 隣接する開封済み数字セルから各候補マスの最大推定地雷確率を計算し、最小リスクを選択
  const riskByKey = new Map<string, number>();
  for (const row of board) {
    for (const cell of row) {
      if (!cell.isOpen || cell.isBomb || !cell.neighborBombs) continue;
      const neighbors = getNeighbors(board, cell.row, cell.col);
      let knownCount = 0;
      const unknownNeighbors: PublicCell[] = [];
      for (const n of neighbors) {
        if (knownBombs.has(coordKey(n.row, n.col))) {
          knownCount++;
        } else if (!n.isOpen) {
          unknownNeighbors.push(n);
        }
      }
      const remaining = Math.max(0, cell.neighborBombs - knownCount);
      if (unknownNeighbors.length > 0) {
        const localRisk = remaining / unknownNeighbors.length;
        for (const n of unknownNeighbors) {
          const key = coordKey(n.row, n.col);
          const prev = riskByKey.get(key) ?? 0;
          if (localRisk > prev) {
            riskByKey.set(key, localRisk);
          }
        }
      }
    }
  }

  const DEFAULT_UNEXPLORED_RISK = 0.2;
  let bestRisk = Infinity;
  let bestCandidates: CellCoord[] = [];

  for (const candidate of pool) {
    const key = coordKey(candidate.row, candidate.col);
    const risk = riskByKey.has(key) ? riskByKey.get(key)! : DEFAULT_UNEXPLORED_RISK;
    if (risk < bestRisk - 1e-9) {
      bestRisk = risk;
      bestCandidates = [candidate];
    } else if (Math.abs(risk - bestRisk) <= 1e-9) {
      bestCandidates.push(candidate);
    }
  }

  return pickRandom(bestCandidates, rng);
}

export function getCpuThinkDelayMs(
  difficulty: CpuDifficulty,
  rng: () => number = Math.random,
): number {
  const { minDelayMs, maxDelayMs } = CPU_PROFILES[difficulty];
  return Math.round(minDelayMs + rng() * (maxDelayMs - minDelayMs));
}
