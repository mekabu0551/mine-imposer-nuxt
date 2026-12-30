export const BOARD_SIZE = 13;
export const DEFAULT_BOMB_COUNT = 26;
export const TURN_DURATION_MS = 10000;
export const TURN_BANNER_DURATION_MS = 1000;

export interface Cell {
  row: number;
  col: number;
  isBomb: boolean;
  isOpen: boolean;
  neighborBombs: number;
}

export interface PublicCell {
  row: number;
  col: number;
  isOpen: boolean;
  isBomb?: boolean;
  neighborBombs?: number;
  isFlagged: boolean;
}

export interface Player {
  id: string;
  name: string;
  score: number;
  lives: number;
}

export interface GameState {
  board: Cell[][];
  players: [Player, Player];
  currentTurnPlayerId: string;
  winnerId: string | null;
  status: "waiting" | "playing" | "finished";
  flags: { [playerId: string]: string[] };
  turnStartedAt: number;
  turnDurationMs: number;
  endReason?: "score" | "death" | "timeout" | "surrender" | null;
}

export interface PublicGameState {
  board: PublicCell[][];
  players: [Player, Player];
  currentTurnPlayerId: string;
  winnerId: string | null;
  status: "waiting" | "playing" | "finished";
  yourPlayerId: string;
  turnStartedAt: number;
  turnDurationMs: number;
  serverNow?: number;
  endReason?: "score" | "death" | "timeout" | "surrender" | null;
  matchResult?: any;
}

export interface ActionLogItem {
  type: "open" | "flag";
  row: number;
  col: number;
  timestamp: number;
}

export interface CommitPayload {
  playerId: string;
  actions: ActionLogItem[];
}

export interface CommitResult {
  success: boolean;
  hitBomb: boolean;
  error?: string;
}

export class Game {
  private board: Cell[][] = [];
  private players: [Player, Player];
  private currentTurnPlayerId: string;
  private winnerId: string | null = null;
  private status: "waiting" | "playing" | "finished" = "playing";
  private flags: { [playerId: string]: string[] } = {};
  private turnStartedAt: number;
  private turnDurationMs: number = TURN_DURATION_MS;
  private hasOpenedInTurn: boolean = false;
  private hasAnyCellOpened: boolean = false;
  private allowFirstMoveBomb: boolean = false;
  private endReason: "score" | "death" | "timeout" | "surrender" | null = null;

  constructor(
    p1Id: string,
    p1Name: string,
    p2Id: string,
    p2Name: string,
    private bombCount: number = DEFAULT_BOMB_COUNT,
    startTime: number = 0,
  ) {
    this.players = [
      { id: p1Id, name: p1Name, score: 0, lives: 3 },
      { id: p2Id, name: p2Name, score: 0, lives: 3 },
    ];
    this.currentTurnPlayerId = p1Id;
    this.turnStartedAt = startTime;
    this.flags[p1Id] = [];
    this.flags[p2Id] = [];
    this.initializeBoard();
  }

  private initializeBoard() {
    // 1. 空の盤面作成
    this.board = Array.from({ length: BOARD_SIZE }, (_, r) =>
      Array.from({ length: BOARD_SIZE }, (_, c) => ({
        row: r,
        col: c,
        isBomb: false,
        isOpen: false,
        neighborBombs: 0,
      })),
    );

    // 2. 爆弾の配置
    let placed = 0;
    while (placed < this.bombCount) {
      const r = Math.floor(Math.random() * BOARD_SIZE);
      const c = Math.floor(Math.random() * BOARD_SIZE);
      if (!this.board[r][c].isBomb) {
        this.board[r][c].isBomb = true;
        placed++;
      }
    }

    // 3. 周辺爆弾数の計算
    this.recalculateNeighborBombs();
  }

  private recalculateNeighborBombs() {
    for (let r = 0; r < BOARD_SIZE; r++) {
      for (let c = 0; c < BOARD_SIZE; c++) {
        if (this.board[r][c].isBomb) continue;
        let count = 0;
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            const nr = r + dr;
            const nc = c + dc;
            if (nr >= 0 && nr < BOARD_SIZE && nc >= 0 && nc < BOARD_SIZE) {
              if (this.board[nr][nc].isBomb) count++;
            }
          }
        }
        this.board[r][c].neighborBombs = count;
      }
    }
  }

  // テスト用のモック盤面設定
  public setMockBoard(board: Cell[][]) {
    this.board = board;
    this.allowFirstMoveBomb = true;
    this.recalculateNeighborBombs();
  }

  private ensureFirstMoveCascadeSafe(row: number, col: number) {
    const isProtected = (r: number, c: number) => Math.abs(r - row) <= 1 && Math.abs(c - col) <= 1;

    const bombsToRelocate: [number, number][] = [];
    const freeCellsOutside: [number, number][] = [];

    for (let r = 0; r < BOARD_SIZE; r++) {
      for (let c = 0; c < BOARD_SIZE; c++) {
        if (isProtected(r, c)) {
          if (this.board[r][c].isBomb) {
            bombsToRelocate.push([r, c]);
          }
        } else if (!this.board[r][c].isBomb) {
          freeCellsOutside.push([r, c]);
        }
      }
    }

    if (bombsToRelocate.length === 0) return;

    for (const [br, bc] of bombsToRelocate) {
      if (freeCellsOutside.length === 0) break;
      const pickIdx = Math.floor(Math.random() * freeCellsOutside.length);
      const [targetR, targetC] = freeCellsOutside.splice(pickIdx, 1)[0];
      this.board[br][bc].isBomb = false;
      this.board[targetR][targetC].isBomb = true;
    }

    this.recalculateNeighborBombs();
  }

  public getState(): GameState {
    return {
      board: this.board,
      players: this.players,
      currentTurnPlayerId: this.currentTurnPlayerId,
      winnerId: this.winnerId,
      status: this.status,
      flags: this.flags,
      turnStartedAt: this.turnStartedAt,
      turnDurationMs: this.turnDurationMs,
      endReason: this.endReason,
    };
  }

  public getPublicState(playerId: string, now: number = Date.now()): PublicGameState {
    const playerFlags = new Set(this.flags[playerId] || []);
    const publicBoard: PublicCell[][] = this.board.map((row) =>
      row.map((cell) => {
        if (cell.isOpen) {
          return {
            row: cell.row,
            col: cell.col,
            isOpen: true,
            isBomb: cell.isBomb,
            neighborBombs: cell.neighborBombs,
            isFlagged: false,
          };
        }
        return {
          row: cell.row,
          col: cell.col,
          isOpen: false,
          isFlagged: playerFlags.has(`${cell.row},${cell.col}`),
        };
      }),
    );

    return {
      board: publicBoard,
      players: this.players,
      currentTurnPlayerId: this.currentTurnPlayerId,
      winnerId: this.winnerId,
      status: this.status,
      yourPlayerId: playerId,
      turnStartedAt: this.turnStartedAt,
      turnDurationMs: this.turnDurationMs,
      serverNow: now,
      endReason: this.endReason,
    };
  }

  public openCell(
    playerId: string,
    row: number,
    col: number,
    timestamp: number = Date.now(),
  ): { success: boolean; hitBomb: boolean } {
    if (this.status !== "playing") return { success: false, hitBomb: false };
    if (playerId !== this.currentTurnPlayerId) return { success: false, hitBomb: false };
    if (row < 0 || row >= BOARD_SIZE || col < 0 || col >= BOARD_SIZE) {
      return { success: false, hitBomb: false };
    }

    const cell = this.board[row][col];
    if (cell.isOpen) return { success: false, hitBomb: false };

    const isFirstOpen = !this.hasAnyCellOpened;
    // 初手は必ず複数マスが開くよう、3x3 周囲の爆弾をすべて安全圏外へ退避
    if (isFirstOpen && !this.allowFirstMoveBomb) {
      this.ensureFirstMoveCascadeSafe(row, col);
    }
    this.hasAnyCellOpened = true;
    // 1ターン目の最初のマスを開けた瞬間にタイマーを開始
    if (isFirstOpen && this.turnStartedAt === 0) {
      this.turnStartedAt = timestamp;
    }

    const activePlayer = this.players.find((p) => p.id === playerId)!;
    const opponentPlayer = this.players.find((p) => p.id !== playerId)!;

    if (cell.isBomb) {
      // 爆弾を踏んだ場合
      cell.isOpen = true;
      activePlayer.lives -= 1;

      if (activePlayer.lives <= 0) {
        this.status = "finished";
        this.winnerId = opponentPlayer.id;
        this.endReason = "death";
      } else {
        this.switchTurn(timestamp);
      }
      return { success: true, hitBomb: true };
    } else {
      // 安全なマスの開封
      let openedCount = 0;
      const queue: [number, number][] = [[row, col]];
      cell.isOpen = true;
      openedCount++;

      // Cascade open
      if (cell.neighborBombs === 0) {
        const visited = new Set<string>();
        visited.add(`${row},${col}`);

        while (queue.length > 0) {
          const [r, c] = queue.shift()!;
          if (this.board[r][c].neighborBombs > 0) continue;

          for (let dr = -1; dr <= 1; dr++) {
            for (let dc = -1; dc <= 1; dc++) {
              const nr = r + dr;
              const nc = c + dc;
              if (nr >= 0 && nr < BOARD_SIZE && nc >= 0 && nc < BOARD_SIZE) {
                const neighbor = this.board[nr][nc];
                const key = `${nr},${nc}`;
                if (!neighbor.isOpen && !neighbor.isBomb && !visited.has(key)) {
                  neighbor.isOpen = true;
                  openedCount++;
                  visited.add(key);
                  if (neighbor.neighborBombs === 0) {
                    queue.push([nr, nc]);
                  }
                }
              }
            }
          }
        }
      }

      // 直接クリックした安全なマスに対して+1点（オートオープン連鎖は0点）
      activePlayer.score += 1;
      this.hasOpenedInTurn = true;

      // ゲーム終了判定（すべての安全なマスが開かれたか）
      if (this.checkAllSafeOpened()) {
        this.status = "finished";
        this.endReason = "score";
        if (this.players[0].score > this.players[1].score) {
          this.winnerId = this.players[0].id;
        } else if (this.players[1].score > this.players[0].score) {
          this.winnerId = this.players[1].id;
        } else {
          this.winnerId = null; // 引き分け
        }
      }
      // 安全マス開封時はターンを維持し、10秒間の間に何個でも連続開封可能

      return { success: true, hitBomb: false };
    }
  }

  public applyCommit(
    payload: CommitPayload,
    serverTurnStartTime: number,
    timeLimitMs: number = TURN_DURATION_MS,
    marginMs: number = 2000,
  ): CommitResult {
    if (this.status !== "playing") {
      return { success: false, hitBomb: false, error: "GAME_NOT_PLAYING" };
    }
    if (payload.playerId !== this.currentTurnPlayerId) {
      return { success: false, hitBomb: false, error: "INVALID_TURN_PLAYER" };
    }

    const maxAllowedTime = serverTurnStartTime + timeLimitMs + marginMs;

    // 遅延検証: アクションのタイムスタンプが制限時間を超過しているか事前にチェック
    for (const action of payload.actions) {
      if (action.timestamp > maxAllowedTime) {
        return { success: false, hitBomb: false, error: "TURN_TIMEOUT_EXCEEDED" };
      }
    }

    // 順次アクションを適用
    for (const action of payload.actions) {
      if (action.type === "flag") {
        this.toggleFlag(payload.playerId, action.row, action.col);
      } else if (action.type === "open") {
        const result = this.openCell(payload.playerId, action.row, action.col, action.timestamp);
        if (!result.success) {
          continue;
        }
        if (result.hitBomb) {
          // 爆弾を踏んだ場合は即時中断
          return { success: true, hitBomb: true };
        }
      }
    }

    // コミット完了時にゲームが継続中であればターンを交代
    if (this.status === "playing") {
      const lastTimestamp =
        payload.actions.length > 0
          ? payload.actions[payload.actions.length - 1].timestamp
          : Date.now();
      this.switchTurn(lastTimestamp);
    }

    return { success: true, hitBomb: false };
  }

  public handleTimeout(timestamp: number = Date.now()): {
    winnerId: string | null;
    knockout: boolean;
  } {
    if (this.status !== "playing" || !this.hasAnyCellOpened) {
      return { winnerId: this.winnerId, knockout: false };
    }

    const activePlayer = this.players.find((p) => p.id === this.currentTurnPlayerId)!;
    const opponentPlayer = this.players.find((p) => p.id !== this.currentTurnPlayerId)!;

    // 停滞ペナルティ: 10秒以内に一度もオープンを行わなかった場合のみライフ -1
    if (!this.hasOpenedInTurn) {
      activePlayer.lives -= 1;

      if (activePlayer.lives <= 0) {
        this.status = "finished";
        this.winnerId = opponentPlayer.id;
        this.endReason = "timeout";
        return { winnerId: opponentPlayer.id, knockout: true };
      }
    }

    this.switchTurn(timestamp);
    return { winnerId: null, knockout: false };
  }

  public toggleFlag(playerId: string, row: number, col: number) {
    if (this.status !== "playing") return;
    if (row < 0 || row >= BOARD_SIZE || col < 0 || col >= BOARD_SIZE) return;

    const cell = this.board[row][col];
    if (cell.isOpen) return;

    const key = `${row},${col}`;
    const pFlags = this.flags[playerId] || [];
    const index = pFlags.indexOf(key);

    if (index >= 0) {
      pFlags.splice(index, 1);
    } else {
      pFlags.push(key);
    }
    this.flags[playerId] = pFlags;
  }

  private switchTurn(timestamp: number = Date.now()) {
    this.currentTurnPlayerId =
      this.currentTurnPlayerId === this.players[0].id ? this.players[1].id : this.players[0].id;
    // ターン切替バナー表示中は時計を進めないため、表示時間分だけ開始時刻を先送りする
    this.turnStartedAt = timestamp + TURN_BANNER_DURATION_MS;
    this.hasOpenedInTurn = false;
  }

  private checkAllSafeOpened(): boolean {
    for (let r = 0; r < BOARD_SIZE; r++) {
      for (let c = 0; c < BOARD_SIZE; c++) {
        const cell = this.board[r][c];
        if (!cell.isBomb && !cell.isOpen) {
          return false;
        }
      }
    }
    return true;
  }
}
