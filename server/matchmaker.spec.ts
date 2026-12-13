import { describe, it, expect, beforeEach } from "vitest";
import { Matchmaker } from "./matchmaker";

class MockWebSocket {
  public readyState: number = 1;
  public sentMessages: string[] = [];
  public listeners: { [event: string]: Function[] } = {};
  public peer?: MockWebSocket;

  addEventListener(event: string, callback: Function) {
    if (!this.listeners[event]) this.listeners[event] = [];
    this.listeners[event].push(callback);
  }

  send(data: string) {
    this.sentMessages.push(data);
    if (this.peer) {
      const listeners = this.peer.listeners["message"] || [];
      listeners.forEach((cb) => cb({ data }));
    }
  }

  accept() {
    this.readyState = 1;
  }

  close() {
    this.readyState = 3;
    const listeners = this.listeners["close"] || [];
    listeners.forEach((cb) => cb());
    if (this.peer) {
      this.peer.readyState = 3;
      const peerListeners = this.peer.listeners["close"] || [];
      peerListeners.forEach((cb) => cb());
    }
  }

  getMessages(): any[] {
    return this.sentMessages.map((m) => JSON.parse(m));
  }

  getLastMessage(): any {
    if (this.sentMessages.length === 0) return null;
    return JSON.parse(this.sentMessages[this.sentMessages.length - 1]);
  }
}

function createMockWebSocketPair(): [MockWebSocket, MockWebSocket] {
  const client = new MockWebSocket();
  const server = new MockWebSocket();
  client.peer = server;
  server.peer = client;
  return [client, server];
}

describe("Matchmaker Durable Object", () => {
  let matchmaker: Matchmaker;

  beforeEach(() => {
    matchmaker = new Matchmaker();
  });

  it("returns 426 when Upgrade header is not websocket", async () => {
    const req = new Request("http://localhost/api/matchmaking/ws");
    const res = await matchmaker.fetch(req);
    expect(res.status).toBe(426);
  });

  it("enqueues the first player and notifies queued position", () => {
    const [client1, server1] = createMockWebSocketPair();
    matchmaker.handleSession(server1 as any);

    client1.send(JSON.stringify({ type: "enqueue", playerId: "p1", playerName: "Alpha" }));

    expect(matchmaker.getQueueLength()).toBe(1);
    expect(server1.getLastMessage()).toEqual({ type: "queued", position: 1 });
  });

  it("pairs two distinct players with the same random roomId and opponent metadata", () => {
    const [client1, server1] = createMockWebSocketPair();
    const [client2, server2] = createMockWebSocketPair();
    matchmaker.handleSession(server1 as any);
    matchmaker.handleSession(server2 as any);

    client1.send(JSON.stringify({ type: "enqueue", playerId: "p1", playerName: "Alpha" }));
    client2.send(JSON.stringify({ type: "enqueue", playerId: "p2", playerName: "Bravo" }));

    expect(matchmaker.getQueueLength()).toBe(0);

    const msg1 = server1.getLastMessage();
    const msg2 = server2.getLastMessage();

    expect(msg1.type).toBe("matched");
    expect(msg2.type).toBe("matched");
    expect(msg1.roomId).toBe(msg2.roomId);
    expect(msg1.roomId.startsWith("random-")).toBe(true);
    expect(msg1.opponent).toEqual({ id: "p2", name: "Bravo" });
    expect(msg2.opponent).toEqual({ id: "p1", name: "Alpha" });
  });

  it("does not match a player with themselves on duplicate enqueue", () => {
    const [client1, server1] = createMockWebSocketPair();
    const [client2, server2] = createMockWebSocketPair();
    matchmaker.handleSession(server1 as any);
    matchmaker.handleSession(server2 as any);

    client1.send(JSON.stringify({ type: "enqueue", playerId: "p1", playerName: "Alpha" }));
    client2.send(JSON.stringify({ type: "enqueue", playerId: "p1", playerName: "AlphaUpdated" }));

    expect(matchmaker.getQueueLength()).toBe(1);
    expect(server2.getLastMessage()).toEqual({ type: "queued", position: 1 });
  });

  it("removes player from queue when cancel message is received", () => {
    const [client1, server1] = createMockWebSocketPair();
    const [client2, server2] = createMockWebSocketPair();
    matchmaker.handleSession(server1 as any);
    matchmaker.handleSession(server2 as any);

    client1.send(JSON.stringify({ type: "enqueue", playerId: "p1", playerName: "Alpha" }));
    client1.send(JSON.stringify({ type: "cancel" }));

    expect(matchmaker.getQueueLength()).toBe(0);
    expect(server1.getLastMessage()).toEqual({ type: "cancelled" });

    // Next player should be queued, not matched with cancelled player
    client2.send(JSON.stringify({ type: "enqueue", playerId: "p2", playerName: "Bravo" }));
    expect(matchmaker.getQueueLength()).toBe(1);
    expect(server2.getLastMessage()).toEqual({ type: "queued", position: 1 });
  });

  it("removes player from queue when WebSocket disconnects", () => {
    const [client1, server1] = createMockWebSocketPair();
    const [client2, server2] = createMockWebSocketPair();
    matchmaker.handleSession(server1 as any);
    matchmaker.handleSession(server2 as any);

    client1.send(JSON.stringify({ type: "enqueue", playerId: "p1", playerName: "Alpha" }));
    expect(matchmaker.getQueueLength()).toBe(1);

    client1.close();
    expect(matchmaker.getQueueLength()).toBe(0);

    client2.send(JSON.stringify({ type: "enqueue", playerId: "p2", playerName: "Bravo" }));
    expect(matchmaker.getQueueLength()).toBe(1);
    expect(server2.getLastMessage()).toEqual({ type: "queued", position: 1 });
  });

  it("pairs first two players and queues the third player", () => {
    const [c1, s1] = createMockWebSocketPair();
    const [c2, s2] = createMockWebSocketPair();
    const [c3, s3] = createMockWebSocketPair();
    matchmaker.handleSession(s1 as any);
    matchmaker.handleSession(s2 as any);
    matchmaker.handleSession(s3 as any);

    c1.send(JSON.stringify({ type: "enqueue", playerId: "p1", playerName: "Alpha" }));
    c2.send(JSON.stringify({ type: "enqueue", playerId: "p2", playerName: "Bravo" }));
    c3.send(JSON.stringify({ type: "enqueue", playerId: "p3", playerName: "Charlie" }));

    expect(s1.getLastMessage().type).toBe("matched");
    expect(s2.getLastMessage().type).toBe("matched");
    expect(s3.getLastMessage()).toEqual({ type: "queued", position: 1 });
    expect(matchmaker.getQueueLength()).toBe(1);
  });
});
