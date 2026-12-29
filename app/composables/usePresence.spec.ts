import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { usePresence } from "./usePresence";

class MockPresenceWebSocket {
  static instances: MockPresenceWebSocket[] = [];
  url: string;
  readyState = 0;
  onopen: ((ev?: any) => void) | null = null;
  onmessage: ((ev: { data: string }) => void) | null = null;
  onclose: ((ev?: any) => void) | null = null;
  onerror: ((ev?: any) => void) | null = null;
  closed = false;

  constructor(url: string) {
    this.url = url;
    MockPresenceWebSocket.instances.push(this);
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
}

describe("usePresence composable", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    MockPresenceWebSocket.instances = [];
    vi.stubGlobal("WebSocket", MockPresenceWebSocket);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("connects to /api/presence/ws and updates onlineCount and searchingCount", () => {
    const presence = usePresence();
    expect(presence.onlineCount.value).toBeNull();
    expect(presence.searchingCount.value).toBe(0);

    presence.connect("u1", "ws://localhost:8787");
    expect(MockPresenceWebSocket.instances).toHaveLength(1);
    const ws = MockPresenceWebSocket.instances[0];
    expect(ws.url).toBe("ws://localhost:8787/api/presence/ws?playerId=u1");

    ws.triggerOpen();
    expect(presence.isConnected.value).toBe(true);

    ws.triggerMessage({ type: "presence", onlineCount: 5, searchingCount: 2 });
    expect(presence.onlineCount.value).toBe(5);
    expect(presence.searchingCount.value).toBe(2);

    presence.disconnect();
    expect(ws.closed).toBe(true);
    expect(presence.isConnected.value).toBe(false);
  });

  it("reconnects with backoff on unexpected close and stops after disconnect", () => {
    const presence = usePresence();
    presence.connect("u1", "ws://localhost:8787");

    const ws1 = MockPresenceWebSocket.instances[0];
    ws1.triggerOpen();
    ws1.close();

    expect(presence.isConnected.value).toBe(false);

    vi.advanceTimersByTime(2000);
    expect(MockPresenceWebSocket.instances).toHaveLength(2);

    presence.disconnect();
    vi.advanceTimersByTime(10000);
    expect(MockPresenceWebSocket.instances).toHaveLength(2);
  });
});
