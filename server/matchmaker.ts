import {
  createRandomRoomId,
  type MatchmakingClientMessage,
  type MatchmakingServerMessage,
} from "../shared/matchmaking";

interface QueueEntry {
  ws: WebSocket;
  playerId: string;
  playerName: string;
}

const presenceCorsHeaders = {
  "Content-Type": "application/json",
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

export class Matchmaker {
  private queue: QueueEntry[] = [];
  private presenceSessions: Map<WebSocket, string> = new Map();
  private nextAnonymousId = 0;

  constructor(
    private state?: any,
    private env?: any,
  ) {}

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === "/api/presence") {
      return new Response(
        JSON.stringify({
          onlineCount: this.getOnlineCount(),
          searchingCount: this.getQueueLength(),
        }),
        { status: 200, headers: presenceCorsHeaders },
      );
    }

    const upgradeHeader = request.headers.get("Upgrade");
    if (!upgradeHeader || upgradeHeader !== "websocket") {
      return new Response("Expected Upgrade: websocket", { status: 426 });
    }

    // @ts-ignore Cloudflare Workers runtime provides WebSocketPair
    const webSocketPair = new WebSocketPair();
    const [client, server] = Object.values(webSocketPair) as [WebSocket, WebSocket];

    // @ts-ignore
    server.accept();
    if (url.pathname === "/api/presence/ws") {
      const playerId = url.searchParams.get("playerId") || undefined;
      this.handlePresenceSession(server, playerId);
    } else {
      this.handleSession(server);
    }

    return new Response(null, {
      status: 101,
      // @ts-ignore
      webSocket: client,
    });
  }

  handlePresenceSession(ws: WebSocket, initialPlayerId?: string) {
    const assignedId = initialPlayerId || `anon_${++this.nextAnonymousId}`;
    this.presenceSessions.set(ws, assignedId);
    this.broadcastPresence();

    ws.addEventListener("message", (event: any) => {
      try {
        const data = typeof event.data === "string" ? JSON.parse(event.data) : null;
        if (data?.type === "hello" && typeof data.playerId === "string" && data.playerId) {
          this.presenceSessions.set(ws, data.playerId);
          this.broadcastPresence();
        }
      } catch {
        // ignore malformed presence messages
      }
    });

    ws.addEventListener("close", () => {
      if (this.presenceSessions.delete(ws)) {
        this.broadcastPresence();
      }
    });
  }

  handleSession(ws: WebSocket) {
    ws.addEventListener("message", (event: any) => {
      try {
        const data: MatchmakingClientMessage | null =
          typeof event.data === "string" ? JSON.parse(event.data) : null;
        if (!data) return;

        switch (data.type) {
          case "enqueue":
            this.handleEnqueue(ws, data.playerId, data.playerName);
            break;
          case "cancel":
            this.handleCancel(ws);
            break;
        }
      } catch (err) {
        console.error("Matchmaker message error:", err);
      }
    });

    ws.addEventListener("close", () => {
      this.removeBySocket(ws);
    });
  }

  private handleEnqueue(ws: WebSocket, playerId: string, playerName: string) {
    if (!playerId) {
      this.send(ws, { type: "error", message: "Missing playerId" });
      return;
    }

    // 既に同じ playerId がキューに存在する場合はエントリを最新化（自分自身とのマッチを防止）
    const existingIdx = this.queue.findIndex((entry) => entry.playerId === playerId);
    if (existingIdx >= 0) {
      this.queue[existingIdx] = { ws, playerId, playerName };
      this.send(ws, { type: "queued", position: existingIdx + 1 });
      return;
    }

    // 待機中の別プレイヤーがいれば先頭とペアリング
    const opponentIdx = this.queue.findIndex((entry) => entry.playerId !== playerId);
    if (opponentIdx >= 0) {
      const [opponent] = this.queue.splice(opponentIdx, 1);
      const roomId = createRandomRoomId();

      this.send(opponent.ws, {
        type: "matched",
        roomId,
        opponent: { id: playerId, name: playerName },
      });
      this.send(ws, {
        type: "matched",
        roomId,
        opponent: { id: opponent.playerId, name: opponent.playerName },
      });
      this.broadcastPresence();
      return;
    }

    this.queue.push({ ws, playerId, playerName });
    this.send(ws, { type: "queued", position: this.queue.length });
    this.broadcastPresence();
  }

  private handleCancel(ws: WebSocket) {
    this.removeBySocket(ws);
    this.send(ws, { type: "cancelled" });
  }

  private removeBySocket(ws: WebSocket) {
    const prevLength = this.queue.length;
    this.queue = this.queue.filter((entry) => entry.ws !== ws);
    if (this.queue.length !== prevLength) {
      this.broadcastPresence();
    }
  }

  private broadcastPresence() {
    if (this.presenceSessions.size === 0) return;
    const payload = JSON.stringify({
      type: "presence",
      onlineCount: this.getOnlineCount(),
      searchingCount: this.getQueueLength(),
    });
    for (const ws of this.presenceSessions.keys()) {
      try {
        ws.send(payload);
      } catch {
        this.presenceSessions.delete(ws);
      }
    }
  }

  private send(ws: WebSocket, message: MatchmakingServerMessage) {
    try {
      ws.send(JSON.stringify(message));
    } catch (err) {
      console.error("Failed to send matchmaker message:", err);
    }
  }

  public getQueueLength(): number {
    return this.queue.length;
  }

  public getOnlineCount(): number {
    return new Set(this.presenceSessions.values()).size;
  }
}
