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

  describe("Online Presence Tracking", () => {
    it("tracks unique online players and broadcasts count on connect and disconnect", () => {
      const [c1, s1] = createMockWebSocketPair();
      const [c2, s2] = createMockWebSocketPair();
      const [c1Dup, s1Dup] = createMockWebSocketPair();

      matchmaker.handlePresenceSession(s1 as any, "p1");
      expect(matchmaker.getOnlineCount()).toBe(1);
      expect(s1.getLastMessage()).toEqual({
        type: "presence",
        onlineCount: 1,
        searchingCount: 0,
      });

      // 同じ playerId の複数タブ接続は重複カウントしない
      matchmaker.handlePresenceSession(s1Dup as any, "p1");
      expect(matchmaker.getOnlineCount()).toBe(1);

      // 別プレイヤー接続で 2 人になる
      matchmaker.handlePresenceSession(s2 as any, "p2");
      expect(matchmaker.getOnlineCount()).toBe(2);
      expect(s1.getLastMessage()).toEqual({
        type: "presence",
        onlineCount: 2,
        searchingCount: 0,
      });
      expect(s2.getLastMessage()).toEqual({
        type: "presence",
        onlineCount: 2,
        searchingCount: 0,
      });

      // 重複タブ 1 つ閉じてもまだ p1 はオンラインなので 2 人のまま
      c1Dup.close();
      expect(matchmaker.getOnlineCount()).toBe(2);

      // p2 が切断すると 1 人に減ってブロードキャストされる
      c2.close();
      expect(matchmaker.getOnlineCount()).toBe(1);
      expect(s1.getLastMessage()).toEqual({
        type: "presence",
        onlineCount: 1,
        searchingCount: 0,
      });

      c1.close();
      expect(matchmaker.getOnlineCount()).toBe(0);
    });

    it("broadcasts searchingCount updates when matchmaking queue changes", () => {
      const [_pc1, ps1] = createMockWebSocketPair();
      const [mc1, ms1] = createMockWebSocketPair();
      const [mc2, ms2] = createMockWebSocketPair();

      matchmaker.handlePresenceSession(ps1 as any, "viewer");
      matchmaker.handleSession(ms1 as any);
      matchmaker.handleSession(ms2 as any);

      mc1.send(JSON.stringify({ type: "enqueue", playerId: "p1", playerName: "Alpha" }));
      expect(ps1.getLastMessage()).toEqual({
        type: "presence",
        onlineCount: 1,
        searchingCount: 1,
      });

      // 2人目が参加してマッチ成立すると待機人数は 0 に戻る
      mc2.send(JSON.stringify({ type: "enqueue", playerId: "p2", playerName: "Bravo" }));
      expect(ps1.getLastMessage()).toEqual({
        type: "presence",
        onlineCount: 1,
        searchingCount: 0,
      });
    });

    it("returns current presence counts for GET /api/presence", async () => {
      const [_c1, s1] = createMockWebSocketPair();
      matchmaker.handlePresenceSession(s1 as any, "p1");

      const res = await matchmaker.fetch(new Request("http://localhost/api/presence"));
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body).toEqual({ onlineCount: 1, searchingCount: 0 });
    });
  });
});
