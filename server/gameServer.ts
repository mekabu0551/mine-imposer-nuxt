import {
  BOARD_SIZE,
  DEFAULT_BOMB_COUNT,
  Game,
  TURN_DURATION_MS,
  type PublicGameState,
} from "../shared/game";
import { saveMatchResult, type SavedMatchResult } from "./db/matchRepository";

interface SessionMeta {
  playerId?: string;
  playerName?: string;
}

function isValidCoordinate(row: unknown, col: unknown): row is number {
  return (
    typeof row === "number" &&
    typeof col === "number" &&
    Number.isInteger(row) &&
    Number.isInteger(col) &&
    row >= 0 &&
    row < BOARD_SIZE &&
    col >= 0 &&
    col < BOARD_SIZE
  );
}

export class MineImposerGame {
  private sessions: Map<WebSocket, SessionMeta> = new Map();
  private joinedPlayers: { id: string; name: string }[] = [];
  private game: Game | null = null;
  private turnStartTime: number = 0;
  private turnTimer: any = null;
  private matchId: string = "match_" + Math.random().toString(36).substring(2, 10);
  private isPersisted: boolean = false;
  private isRanked: boolean = true;
  private matchResult: SavedMatchResult | null = null;

  constructor(
    private state?: any,
    private env?: any,
  ) {}

  async fetch(request: Request): Promise<Response> {
    const upgradeHeader = request.headers.get("Upgrade");
    if (!upgradeHeader || upgradeHeader !== "websocket") {
      return new Response("Expected Upgrade: websocket", { status: 426 });
    }

    const url = new URL(request.url);
    if (
      url.pathname.includes("/private-") ||
      url.searchParams.get("roomId")?.startsWith("private-")
    ) {
      this.isRanked = false;
    }

    // @ts-ignore Cloudflare Workers runtime provides WebSocketPair
    const webSocketPair = new WebSocketPair();
    const [client, server] = Object.values(webSocketPair) as [WebSocket, WebSocket];

    // @ts-ignore
    server.accept();
    this.handleSession(server);

    return new Response(null, {
      status: 101,
      // @ts-ignore
      webSocket: client,
    });
  }

  handleSession(ws: WebSocket) {
    const meta: SessionMeta = {};
    this.sessions.set(ws, meta);

    ws.addEventListener("message", (event: any) => {
      try {
        const data = typeof event.data === "string" ? JSON.parse(event.data) : null;
        if (!data) return;

        switch (data.type) {
          case "join":
            this.handleJoin(ws, meta, data.playerId, data.playerName);
            break;
          case "open":
            this.handleOpen(ws, meta, data.row, data.col);
            break;
          case "flag":
            this.handleFlag(ws, meta, data.row, data.col);
            break;
          case "commit":
            this.handleCommit(ws, meta, data.actions);
            break;
        }
      } catch (err) {
        console.error("Error handling message:", err);
      }
    });

    ws.addEventListener("close", () => {
      const disconnectedPlayerId = meta.playerId;
      this.sessions.delete(ws);

      if (disconnectedPlayerId) {
        if (!this.game) {
          // 待機中に切断したプレイヤーをクリーンアップ
          this.joinedPlayers = this.joinedPlayers.filter((p) => p.id !== disconnectedPlayerId);
        } else {
          const status = this.game.getState().status;
          if (status === "finished") {
            this.notifyOpponents(disconnectedPlayerId, {
              type: "opponent_left",
              playerId: disconnectedPlayerId,
            });
          } else if (status === "playing") {
            this.notifyOpponents(disconnectedPlayerId, {
              type: "opponent_disconnected",
              playerId: disconnectedPlayerId,
            });
          }
        }
      }

      if (this.sessions.size === 0) {
        this.clearTurnTimer();
      }
    });
  }

  private handleJoin(ws: WebSocket, meta: SessionMeta, playerId: string, playerName: string) {
    if (!playerId || typeof playerId !== "string") {
      this.sendError(ws, "INVALID_PLAYER", "Valid playerId is required");
      return;
    }

    const existingIndex = this.joinedPlayers.findIndex((p) => p.id === playerId);
    if (existingIndex < 0 && (this.joinedPlayers.length >= 2 || this.game)) {
      this.sendError(ws, "ROOM_FULL", "Room is already full");
      return;
    }

    // 同一 playerId の古いセッションがあれば差し替え
    for (const [oldWs, oldMeta] of this.sessions.entries()) {
      if (oldWs !== ws && oldMeta.playerId === playerId) {
        this.sessions.delete(oldWs);
      }
    }

    const isRejoining = existingIndex >= 0 && this.game !== null;
    meta.playerId = playerId;
    meta.playerName = playerName || `Guest_${playerId.substring(0, 4)}`;

    if (existingIndex >= 0) {
      this.joinedPlayers[existingIndex] = { id: playerId, name: meta.playerName };
    } else {
      this.joinedPlayers.push({ id: playerId, name: meta.playerName });
    }

    if (this.joinedPlayers.length === 2 && !this.game) {
      const [p1, p2] = this.joinedPlayers;
      this.game = new Game(p1.id, p1.name, p2.id, p2.name, DEFAULT_BOMB_COUNT);
      this.turnStartTime = 0;
      this.broadcastState();
    } else if (this.game) {
      // 既にゲーム開始済み（再接続含む）
      this.sendStateToSession(ws, meta);
      if (isRejoining) {
        this.notifyOpponents(playerId, {
          type: "opponent_reconnected",
          playerId,
        });
      }
    } else {
      // 1人目: 待機状態
      const waitingState: PublicGameState = {
        board: Array.from({ length: BOARD_SIZE }, (_, r) =>
          Array.from({ length: BOARD_SIZE }, (_, c) => ({
            row: r,
            col: c,
            isOpen: false,
            isFlagged: false,
          })),
        ),
        players: [
          { id: playerId, name: meta.playerName, score: 0, lives: 3 },
          { id: "pending", name: "Waiting...", score: 0, lives: 3 },
        ],
        currentTurnPlayerId: playerId,
        winnerId: null,
        status: "waiting",
        yourPlayerId: playerId,
        turnStartedAt: 0,
        turnDurationMs: TURN_DURATION_MS,
        serverNow: Date.now(),
      };

      ws.send(JSON.stringify({ type: "state", state: waitingState }));
    }
  }

  private async handleOpen(ws: WebSocket, meta: SessionMeta, row: unknown, col: unknown) {
    if (!this.game || !meta.playerId) return;
    if (!isValidCoordinate(row, col)) {
      this.sendError(
        ws,
        "INVALID_COORDINATES",
        `Cell coordinates must be integers between 0 and ${BOARD_SIZE - 1}`,
      );
      return;
    }
    const prevState = this.game.getState();
    const prevTurnPlayerId = prevState.currentTurnPlayerId;
    const prevTurnStartedAt = prevState.turnStartedAt;
    const now = Date.now();
    const result = this.game.openCell(meta.playerId, row, col as number, now);
    if (!result.success) return;
    const nextState = this.game.getState();
    this.broadcastState(now);

    if (nextState.status === "finished") {
      await this.checkGameFinish();
    } else if (
      nextState.currentTurnPlayerId !== prevTurnPlayerId ||
      (prevTurnStartedAt === 0 && nextState.turnStartedAt > 0)
    ) {
      // 1ターン目初手開封でのタイマー開始、または爆弾被弾等でターンが切り替わった場合にタイマーを開始・リセット
      this.scheduleTurnTimerFromState(now);
    }
  }

  private handleFlag(ws: WebSocket, meta: SessionMeta, row: unknown, col: unknown) {
    if (!this.game || !meta.playerId) return;
    if (!isValidCoordinate(row, col)) {
      this.sendError(
        ws,
        "INVALID_COORDINATES",
        `Cell coordinates must be integers between 0 and ${BOARD_SIZE - 1}`,
      );
      return;
    }
    this.game.toggleFlag(meta.playerId, row, col as number);
    this.broadcastState();
  }

  private async handleCommit(ws: WebSocket, meta: SessionMeta, actions: any[]) {
    if (!this.game || !meta.playerId) return;

    const effectiveTurnStartTime = this.turnStartTime || Date.now();
    const result = this.game.applyCommit(
      {
        playerId: meta.playerId,
        actions: actions || [],
      },
      effectiveTurnStartTime,
    );

    if (!result.success) {
      this.sendError(
        ws,
        result.error || "COMMIT_FAILED",
        "Commit validation failed: " + result.error,
      );
      return;
    }

    const nextState = this.game.getState();
    this.turnStartTime = nextState.turnStartedAt;
    this.broadcastState();

    if (nextState.status === "finished") {
      await this.checkGameFinish();
    } else {
      this.scheduleTurnTimerFromState(Date.now());
    }
  }

  private sendError(ws: WebSocket, code: string, message: string) {
    try {
      ws.send(JSON.stringify({ type: "error", code, message }));
    } catch (err) {
      console.error("Failed to send error message:", err);
    }
  }

  private notifyOpponents(senderPlayerId: string, payload: Record<string, unknown>) {
    const serialized = JSON.stringify(payload);
    for (const [sessionWs, sessionMeta] of this.sessions.entries()) {
      if (sessionMeta.playerId && sessionMeta.playerId !== senderPlayerId) {
        try {
          sessionWs.send(serialized);
        } catch (err) {
          console.error("Failed to notify opponent:", err);
        }
      }
    }
  }

  private scheduleTurnTimerFromState(now: number = Date.now()) {
    if (!this.game) return;
    const state = this.game.getState();
    this.turnStartTime = state.turnStartedAt;
    const bannerDelayMs = Math.max(0, state.turnStartedAt - now);
    this.startTurnTimer(bannerDelayMs + state.turnDurationMs);
  }

  private startTurnTimer(durationMs: number = TURN_DURATION_MS) {
    this.clearTurnTimer();
    this.turnTimer = setTimeout(() => {
      this.handleTurnTimeout();
    }, durationMs);
  }

  private clearTurnTimer() {
    if (this.turnTimer) {
      clearTimeout(this.turnTimer);
      this.turnTimer = null;
    }
  }

  private async handleTurnTimeout() {
    if (!this.game || this.game.getState().status !== "playing") {
      this.clearTurnTimer();
      return;
    }

    const now = Date.now();
    this.game.handleTimeout(now);
    const nextState = this.game.getState();
    this.turnStartTime = nextState.turnStartedAt;
    this.broadcastState(now);

    if (nextState.status === "playing") {
      this.scheduleTurnTimerFromState(now);
    } else {
      await this.checkGameFinish();
    }
  }

  private async checkGameFinish() {
    if (!this.game) return;
    const state = this.game.getState();
    if (state.status === "finished") {
      this.clearTurnTimer();
      if (!this.isPersisted) {
        this.isPersisted = true;
        if (this.env?.DB) {
          try {
            const [p1, p2] = state.players;
            this.matchResult = await saveMatchResult(this.env.DB, {
              matchId: this.matchId,
              winnerId: state.winnerId,
              endReason: (state.endReason as any) || "death",
              isRanked: this.isRanked,
              players: [
                { id: p1.id, name: p1.name, score: p1.score },
                { id: p2.id, name: p2.name, score: p2.score },
              ],
            });
          } catch (err) {
            console.error("Failed to persist match result to D1:", err);
          }
        }
      }
      this.broadcastState();
    }
  }

  private broadcastState(now: number = Date.now()) {
    for (const [ws, meta] of this.sessions.entries()) {
      this.sendStateToSession(ws, meta, now);
    }
  }

  private sendStateToSession(ws: WebSocket, meta: SessionMeta, now: number = Date.now()) {
    if (!this.game || !meta.playerId) return;
    const publicState = this.game.getPublicState(meta.playerId, now);
    if (this.matchResult) {
      publicState.matchResult = this.matchResult;
    }
    ws.send(JSON.stringify({ type: "state", state: publicState }));
  }

  // テスト用
  public getGame(): Game | null {
    return this.game;
  }
}
