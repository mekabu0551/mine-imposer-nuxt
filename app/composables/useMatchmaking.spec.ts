import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { useMatchmaking } from "./useMatchmaking";

class MockClientWebSocket {
  static instances: MockClientWebSocket[] = [];
  url: string;
  readyState = 0;
  sent: string[] = [];
  onopen: ((ev?: any) => void) | null = null;
  onmessage: ((ev: { data: string }) => void) | null = null;
  onclose: ((ev?: any) => void) | null = null;
  onerror: ((ev?: any) => void) | null = null;
  closed = false;

  constructor(url: string) {
    this.url = url;
    MockClientWebSocket.instances.push(this);
  }

  send(data: string) {
    this.sent.push(data);
  }

  close() {
    this.closed = true;
    this.readyState = 3;
    this.onclose?.();
  }

  triggerOpen() {
    this.readyState = 1;
    this.onopen?.();
  }

  triggerMessage(payload: unknown) {
    this.onmessage?.({ data: JSON.stringify(payload) });
  }

  triggerError() {
    this.onerror?.(new Error("ws error"));
  }
}

describe("useMatchmaking composable", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    MockClientWebSocket.instances = [];
    vi.stubGlobal("WebSocket", MockClientWebSocket);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("connects to /api/matchmaking/ws, sends enqueue, and increments elapsedSeconds", () => {
    const mm = useMatchmaking();
    mm.startRandomMatch({ id: "u1", name: "Operator1" }, "ws://localhost:8787");

    expect(mm.status.value).toBe("connecting");
    expect(MockClientWebSocket.instances).toHaveLength(1);
    const ws = MockClientWebSocket.instances[0];
    expect(ws.url).toBe("ws://localhost:8787/api/matchmaking/ws");

    ws.triggerOpen();
    expect(ws.sent).toEqual([
      JSON.stringify({ type: "enqueue", playerId: "u1", playerName: "Operator1" }),
    ]);

    ws.triggerMessage({ type: "queued", position: 1 });
    expect(mm.status.value).toBe("searching");

    vi.advanceTimersByTime(3000);
    expect(mm.elapsedSeconds.value).toBe(3);
  });

  it("transitions to matched state and sets roomId and opponent when matched message arrives", () => {
    const mm = useMatchmaking();
    mm.startRandomMatch({ id: "u1", name: "Operator1" }, "ws://localhost:8787");
    const ws = MockClientWebSocket.instances[0];
    ws.triggerOpen();
    ws.triggerMessage({ type: "queued", position: 1 });

    vi.advanceTimersByTime(2000);
    ws.triggerMessage({
      type: "matched",
      roomId: "random-abc-123",
      opponent: { id: "u2", name: "Rival" },
    });

    expect(mm.status.value).toBe("matched");
    expect(mm.matchedRoomId.value).toBe("random-abc-123");
    expect(mm.opponent.value).toEqual({ id: "u2", name: "Rival" });
    expect(ws.closed).toBe(true);

    // Timer should stop after matched
    vi.advanceTimersByTime(5000);
    expect(mm.elapsedSeconds.value).toBe(2);
  });

  it("sends cancel, closes socket, stops timer, and resets state on cancelMatch", () => {
    const mm = useMatchmaking();
    mm.startRandomMatch({ id: "u1", name: "Operator1" }, "ws://localhost:8787");
    const ws = MockClientWebSocket.instances[0];
    ws.triggerOpen();
    ws.triggerMessage({ type: "queued", position: 1 });

    vi.advanceTimersByTime(4000);
    expect(mm.elapsedSeconds.value).toBe(4);

    mm.cancelMatch();

    expect(ws.sent[ws.sent.length - 1]).toBe(JSON.stringify({ type: "cancel" }));
    expect(ws.closed).toBe(true);
    expect(mm.status.value).toBe("idle");
    expect(mm.elapsedSeconds.value).toBe(0);
    expect(mm.matchedRoomId.value).toBeNull();
  });

  it("sets error state on server error message or websocket error", () => {
    const mm = useMatchmaking();
    mm.startRandomMatch({ id: "u1", name: "Operator1" }, "ws://localhost:8787");
    const ws = MockClientWebSocket.instances[0];
    ws.triggerOpen();
    ws.triggerMessage({ type: "error", message: "Queue unavailable" });

    expect(mm.status.value).toBe("error");
    expect(mm.error.value).toBe("Queue unavailable");
  });
});
