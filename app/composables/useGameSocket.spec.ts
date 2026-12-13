import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { useGameSocket } from "./useGameSocket";

class MockWebSocketClient {
  static instances: MockWebSocketClient[] = [];
  public url: string;
  public readyState: number = 1;
  public sent: string[] = [];
  public onopen: (() => void) | null = null;
  public onmessage: ((event: { data: string }) => void) | null = null;
  public onclose: (() => void) | null = null;
  public onerror: ((error: any) => void) | null = null;

  constructor(url: string) {
    this.url = url;
    MockWebSocketClient.instances.push(this);
    setTimeout(() => {
      if (this.onopen) this.onopen();
    }, 0);
  }

  send(data: string) {
    this.sent.push(data);
  }

  close() {
    this.readyState = 3;
    if (this.onclose) this.onclose();
  }

  // テスト用ヘルパー
  receiveMessage(data: any) {
    if (this.onmessage) {
      this.onmessage({ data: JSON.stringify(data) });
    }
  }
}

describe("useGameSocket Composable", () => {
  beforeEach(() => {
    MockWebSocketClient.instances = [];
    vi.stubGlobal("WebSocket", MockWebSocketClient);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("should connect and send join message on mount", async () => {
    const { isConnected, gameState, connect } = useGameSocket("room-123", {
      id: "p1",
      name: "Player 1",
    });

    connect("ws://localhost:8787");

    const ws = MockWebSocketClient.instances[0];
    expect(ws).toBeDefined();
    expect(ws.url).toBe("ws://localhost:8787/api/room/room-123/ws");

    // WebSocket open が発火するのを待つ
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(isConnected.value).toBe(true);

    // join メッセージが送信されていること
    const joinMsg = JSON.parse(ws.sent[0]);
    expect(joinMsg).toEqual({
      type: "join",
      playerId: "p1",
      playerName: "Player 1",
    });

    // サーバーからの state メッセージ受信
    const mockState = {
      board: [],
      players: [
        { id: "p1", name: "Player 1", score: 0, lives: 3 },
        { id: "p2", name: "Player 2", score: 0, lives: 3 },
      ],
      currentTurnPlayerId: "p1",
      winnerId: null,
      status: "playing" as const,
      yourPlayerId: "p1",
    };

    ws.receiveMessage({ type: "state", state: mockState });
    expect(gameState.value).toEqual(mockState);
  });

  it("should connect to port 8787 by default when running on localhost without serverUrl argument", async () => {
    const { connect } = useGameSocket("room-test-dev", {
      id: "p1",
      name: "Player 1",
    });

    // happy-dom / browser environment has window.location.hostname = "localhost"
    connect();

    const ws = MockWebSocketClient.instances[0];
    expect(ws).toBeDefined();
    expect(ws.url).toBe("ws://localhost:8787/api/room/room-test-dev/ws");
  });

  it("should send open action when openCell is called", async () => {
    const { connect, openCell } = useGameSocket("room-123", {
      id: "p1",
      name: "Player 1",
    });

    connect("ws://localhost:8787");
    await new Promise((resolve) => setTimeout(resolve, 10));

    openCell(3, 4);
    const ws = MockWebSocketClient.instances[0];
    const openMsg = JSON.parse(ws.sent[ws.sent.length - 1]);
    expect(openMsg).toEqual({
      type: "open",
      row: 3,
      col: 4,
    });
  });

  it("should send flag action when toggleFlag is called", async () => {
    const { connect, toggleFlag } = useGameSocket("room-123", {
      id: "p1",
      name: "Player 1",
    });

    connect("ws://localhost:8787");
    await new Promise((resolve) => setTimeout(resolve, 10));

    toggleFlag(5, 6);
    const ws = MockWebSocketClient.instances[0];
    const flagMsg = JSON.parse(ws.sent[ws.sent.length - 1]);
    expect(flagMsg).toEqual({
      type: "flag",
      row: 5,
      col: 6,
    });
  });

  it("should send commit action with action logs", async () => {
    const { connect, commit } = useGameSocket("room-123", {
      id: "p1",
      name: "Player 1",
    });

    connect("ws://localhost:8787");
    await new Promise((resolve) => setTimeout(resolve, 10));

    const actions = [
      { type: "flag" as const, row: 1, col: 2, timestamp: 12345 },
      { type: "open" as const, row: 3, col: 4, timestamp: 12350 },
    ];
    commit(actions);

    const ws = MockWebSocketClient.instances[0];
    const commitMsg = JSON.parse(ws.sent[ws.sent.length - 1]);
    expect(commitMsg).toEqual({
      type: "commit",
      actions,
    });
  });

  it("should update error state when error message is received from server", async () => {
    const { connect, error } = useGameSocket("room-123", {
      id: "p1",
      name: "Player 1",
    });

    connect("ws://localhost:8787");
    await new Promise((resolve) => setTimeout(resolve, 10));

    const ws = MockWebSocketClient.instances[0];
    ws.receiveMessage({
      type: "error",
      code: "TURN_TIMEOUT_EXCEEDED",
      message: "Action delayed",
    });

    expect(error.value).toBe("TURN_TIMEOUT_EXCEEDED: Action delayed");
  });

  describe("Reconnection & Opponent Presence", () => {
    beforeEach(() => {
      vi.useFakeTimers();
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it("automatically reconnects with backoff after unexpected socket close and rejoins", () => {
      const { connect, isConnected, isReconnecting, reconnectAttempts } = useGameSocket(
        "room-reconn-1",
        { id: "p1", name: "Player 1" },
      );

      connect("ws://localhost:8787");
      vi.advanceTimersByTime(10);
      expect(isConnected.value).toBe(true);
      expect(MockWebSocketClient.instances).toHaveLength(1);

      // Unexpected close
      MockWebSocketClient.instances[0].close();
      expect(isConnected.value).toBe(false);
      expect(isReconnecting.value).toBe(true);
      expect(reconnectAttempts.value).toBe(1);

      // After 500ms backoff, new WebSocket is created and opened
      vi.advanceTimersByTime(500);
      expect(MockWebSocketClient.instances).toHaveLength(2);
      vi.advanceTimersByTime(10);

      expect(isConnected.value).toBe(true);
      expect(isReconnecting.value).toBe(false);
      expect(reconnectAttempts.value).toBe(0);
      expect(JSON.parse(MockWebSocketClient.instances[1].sent[0])).toEqual({
        type: "join",
        playerId: "p1",
        playerName: "Player 1",
      });
    });

    it("does not reconnect after explicit disconnect()", () => {
      const { connect, disconnect, isReconnecting } = useGameSocket("room-reconn-2", {
        id: "p1",
        name: "Player 1",
      });

      connect("ws://localhost:8787");
      vi.advanceTimersByTime(10);
      disconnect();

      expect(isReconnecting.value).toBe(false);
      vi.advanceTimersByTime(5000);
      expect(MockWebSocketClient.instances).toHaveLength(1);
    });

    it("tracks opponent_disconnected, opponent_reconnected, and opponent_left messages", () => {
      const { connect, opponentDisconnected, opponentLeft } = useGameSocket("room-presence", {
        id: "p1",
        name: "Player 1",
      });

      connect("ws://localhost:8787");
      vi.advanceTimersByTime(10);
      const ws = MockWebSocketClient.instances[0];

      expect(opponentDisconnected.value).toBe(false);
      expect(opponentLeft.value).toBe(false);

      ws.receiveMessage({ type: "opponent_disconnected", playerId: "p2" });
      expect(opponentDisconnected.value).toBe(true);

      ws.receiveMessage({ type: "opponent_reconnected", playerId: "p2" });
      expect(opponentDisconnected.value).toBe(false);

      ws.receiveMessage({ type: "opponent_left", playerId: "p2" });
      expect(opponentLeft.value).toBe(true);
    });
  });
});
