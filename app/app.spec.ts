import { describe, expect, it, vi } from "vitest";
import { mount } from "@vue/test-utils";
import App from "./app.vue";

describe("App.vue integration", () => {
  it("renders HomeScreen by default", () => {
    const wrapper = mount(App);
    expect(wrapper.findComponent({ name: "HomeScreen" }).exists()).toBe(true);
  });

  it("opens LeaderboardModal when open-leaderboard event is emitted from HomeScreen", async () => {
    const wrapper = mount(App);
    expect(wrapper.findComponent({ name: "LeaderboardModal" }).exists()).toBe(false);

    const homeScreen = wrapper.findComponent({ name: "HomeScreen" });
    await homeScreen.vm.$emit("open-leaderboard");

    expect(wrapper.findComponent({ name: "LeaderboardModal" }).exists()).toBe(true);

    // Close button
    const leaderboardModal = wrapper.findComponent({ name: "LeaderboardModal" });
    await leaderboardModal.vm.$emit("close");

    expect(wrapper.findComponent({ name: "LeaderboardModal" }).exists()).toBe(false);
  });

  it("opens ProfileModal when open-profile event is emitted from HomeScreen", async () => {
    const wrapper = mount(App);
    expect(wrapper.findComponent({ name: "ProfileModal" }).exists()).toBe(false);

    const homeScreen = wrapper.findComponent({ name: "HomeScreen" });
    await homeScreen.vm.$emit("open-profile");

    expect(wrapper.findComponent({ name: "ProfileModal" }).exists()).toBe(true);

    const profileModal = wrapper.findComponent({ name: "ProfileModal" });
    await profileModal.vm.$emit("close");

    expect(wrapper.findComponent({ name: "ProfileModal" }).exists()).toBe(false);
  });

  it("opens PrivateMatchModal when private mode is selected and enters MatchingScreen on submit", async () => {
    const createdSockets: string[] = [];
    vi.stubGlobal(
      "WebSocket",
      class {
        url: string;
        readyState = 1;
        onopen: any = null;
        onmessage: any = null;
        onclose: any = null;
        onerror: any = null;
        send = vi.fn();
        close = vi.fn();
        constructor(url: string) {
          this.url = url;
          createdSockets.push(url);
        }
      },
    );

    const wrapper = mount(App);
    const homeScreen = wrapper.findComponent({ name: "HomeScreen" });
    await homeScreen.vm.$emit("select-mode", "private");

    expect(wrapper.findComponent({ name: "PrivateMatchModal" }).exists()).toBe(true);

    const modal = wrapper.findComponent({ name: "PrivateMatchModal" });
    await modal.vm.$emit("submit", "private-alpha-1", "alpha-1");

    expect(wrapper.findComponent({ name: "PrivateMatchModal" }).exists()).toBe(false);
    expect(wrapper.findComponent({ name: "MatchingScreen" }).exists()).toBe(true);
    expect(wrapper.text()).toContain("ROOM: private-alpha-1");
    expect(createdSockets.some((u) => u.endsWith("/api/room/private-alpha-1/ws"))).toBe(true);

    vi.unstubAllGlobals();
  });

  it("connects to matchmaking queue on random match and auto-transitions to matched room", async () => {
    const sockets: any[] = [];
    vi.stubGlobal(
      "WebSocket",
      class {
        url: string;
        readyState = 1;
        onopen: any = null;
        onmessage: any = null;
        onclose: any = null;
        onerror: any = null;
        send = vi.fn();
        close = vi.fn();
        constructor(url: string) {
          this.url = url;
          sockets.push(this);
        }
      },
    );

    const wrapper = mount(App);
    const homeScreen = wrapper.findComponent({ name: "HomeScreen" });
    await homeScreen.vm.$emit("select-mode", "random");

    expect(wrapper.findComponent({ name: "MatchingScreen" }).exists()).toBe(true);
    expect(sockets).toHaveLength(1);
    expect(sockets[0].url).toContain("/api/matchmaking/ws");

    // Simulate match found from Matchmaker
    sockets[0].onopen?.();
    sockets[0].onmessage?.({
      data: JSON.stringify({
        type: "matched",
        roomId: "random-match-999",
        opponent: { id: "rival-1", name: "RivalAgent" },
      }),
    });
    await wrapper.vm.$nextTick();

    expect(sockets).toHaveLength(2);
    expect(sockets[1].url).toContain("/api/room/random-match-999/ws");
    expect(wrapper.text()).toContain("ROOM: random-match-999");

    vi.unstubAllGlobals();
  });

  it("displays reconnecting overlay when game socket drops unexpectedly during play", async () => {
    vi.useFakeTimers();
    const sockets: any[] = [];
    vi.stubGlobal(
      "WebSocket",
      class {
        url: string;
        readyState = 1;
        onopen: any = null;
        onmessage: any = null;
        onclose: any = null;
        onerror: any = null;
        send = vi.fn();
        close = vi.fn(() => {
          this.readyState = 3;
          this.onclose?.();
        });
        constructor(url: string) {
          this.url = url;
          sockets.push(this);
        }
      },
    );

    const wrapper = mount(App);
    const homeScreen = wrapper.findComponent({ name: "HomeScreen" });
    await homeScreen.vm.$emit("select-mode", "private");
    await wrapper
      .findComponent({ name: "PrivateMatchModal" })
      .vm.$emit("submit", "private-reconn", "reconn");

    const gameWs = sockets[0];
    gameWs.onopen?.();
    gameWs.onmessage?.({
      data: JSON.stringify({
        type: "state",
        state: {
          board: Array.from({ length: 16 }, (_, r) =>
            Array.from({ length: 16 }, (_, c) => ({
              row: r,
              col: c,
              isOpen: false,
              isFlagged: false,
            })),
          ),
          players: [
            { id: "u1", name: "Alpha", score: 0, lives: 3 },
            { id: "u2", name: "Bravo", score: 0, lives: 3 },
          ],
          currentTurnPlayerId: "u1",
          winnerId: null,
          status: "playing",
          yourPlayerId: "u1",
          turnStartedAt: Date.now(),
          turnDurationMs: 10000,
        },
      }),
    });
    await wrapper.vm.$nextTick();

    // Simulate unexpected drop during gameplay
    gameWs.onclose?.();
    await wrapper.vm.$nextTick();

    const overlay = wrapper.find('[data-testid="reconnecting-overlay"]');
    expect(overlay.exists()).toBe(true);
    expect(overlay.text()).toContain("再接続中");

    wrapper.unmount();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("opens CpuMatchModal and starts local CPU match immediately on difficulty selection", async () => {
    const wrapper = mount(App);
    const homeScreen = wrapper.findComponent({ name: "HomeScreen" });
    await homeScreen.vm.$emit("select-mode", "cpu");

    expect(wrapper.findComponent({ name: "CpuMatchModal" }).exists()).toBe(true);

    const cpuModal = wrapper.findComponent({ name: "CpuMatchModal" });
    await cpuModal.vm.$emit("select", "normal");

    expect(wrapper.findComponent({ name: "CpuMatchModal" }).exists()).toBe(false);
    expect(wrapper.findComponent({ name: "GameBoard" }).exists()).toBe(true);
    expect(wrapper.text()).toContain("CPU [TACTICIAN]");

    wrapper.unmount();
  });
});
