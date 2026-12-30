import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { mount } from "@vue/test-utils";
import GameBoard from "./GameBoard.vue";
import { BOARD_SIZE, type PublicGameState } from "../../shared/game";
import { resetSoundStateForTest } from "../composables/useSound";
import {
  DOUBLE_OPEN_WINDOW_MS,
  resetSettingsForTest,
  useSettings,
} from "../composables/useSettings";

describe("GameBoard Component", () => {
  beforeEach(() => {
    localStorage.clear();
    resetSettingsForTest();
  });
  const createMockGameState = (): PublicGameState => ({
    board: Array.from({ length: BOARD_SIZE }, (_, r) =>
      Array.from({ length: BOARD_SIZE }, (_, c) => ({
        row: r,
        col: c,
        isOpen: false,
        isFlagged: false,
      })),
    ),
    players: [
      { id: "p1", name: "Player 1", score: 5, lives: 3 },
      { id: "p2", name: "Player 2", score: 2, lives: 2 },
    ],
    currentTurnPlayerId: "p1",
    winnerId: null,
    status: "playing",
    yourPlayerId: "p1",
    turnStartedAt: Date.now(),
    turnDurationMs: 10000,
  });

  it("should render 13x13 (169) cells", () => {
    const gameState = createMockGameState();
    const wrapper = mount(GameBoard, {
      props: { gameState },
    });

    const cells = wrapper.findAll('[data-testid^="cell-"]');
    expect(cells.length).toBe(169);
    expect(cells.length).toBe(BOARD_SIZE * BOARD_SIZE);
  });

  it("should emit open event on cell left-click", async () => {
    const gameState = createMockGameState();
    const wrapper = mount(GameBoard, {
      props: { gameState },
    });

    const targetCell = wrapper.find('[data-testid="cell-2-3"]');
    await targetCell.trigger("click");

    expect(wrapper.emitted("open")).toBeTruthy();
    expect(wrapper.emitted("open")![0]).toEqual([{ row: 2, col: 3 }]);
  });

  it("should emit flag event on cell right-click (contextmenu)", async () => {
    const gameState = createMockGameState();
    const wrapper = mount(GameBoard, {
      props: { gameState },
    });

    const targetCell = wrapper.find('[data-testid="cell-4-5"]');
    await targetCell.trigger("contextmenu");

    expect(wrapper.emitted("flag")).toBeTruthy();
    expect(wrapper.emitted("flag")![0]).toEqual([{ row: 4, col: 5 }]);
  });

  it("should display player scores, lives, and turn indicator", () => {
    const gameState = createMockGameState();
    const wrapper = mount(GameBoard, {
      props: { gameState },
    });

    // プレイヤー1と2の情報が表示されているか
    expect(wrapper.text()).toContain("Player 1");
    expect(wrapper.text()).toContain("Player 2");
    // スコア表示
    expect(wrapper.text()).toContain("5");
    expect(wrapper.text()).toContain("2");
    // ターン表示
    expect(wrapper.text()).toContain("YOUR TURN");
  });

  it("should render open cell with neighbor bomb count", () => {
    const gameState = createMockGameState();
    // (1,1) を開封状態、隣接数 2 にする
    gameState.board[1][1].isOpen = true;
    gameState.board[1][1].neighborBombs = 2;

    const wrapper = mount(GameBoard, {
      props: { gameState },
    });

    const cell = wrapper.find('[data-testid="cell-1-1"]');
    expect(cell.text()).toContain("2");
  });

  it("should render flagged cell", () => {
    const gameState = createMockGameState();
    gameState.board[3][3].isFlagged = true;

    const wrapper = mount(GameBoard, {
      props: { gameState },
    });

    const cell = wrapper.find('[data-testid="cell-3-3"]');
    expect(cell.classes()).toContain("is-flagged");
  });

  it("should render multiple opened cells from cascade open", () => {
    const gameState = createMockGameState();
    gameState.board[0][0].isOpen = true;
    gameState.board[0][0].neighborBombs = 0;
    gameState.board[0][1].isOpen = true;
    gameState.board[0][1].neighborBombs = 1;
    gameState.board[1][0].isOpen = true;
    gameState.board[1][0].neighborBombs = 1;

    const wrapper = mount(GameBoard, {
      props: { gameState },
    });

    expect(wrapper.find('[data-testid="cell-0-0"]').attributes("disabled")).toBeDefined();
    expect(wrapper.find('[data-testid="cell-0-1"]').text()).toContain("1");
    expect(wrapper.find('[data-testid="cell-1-0"]').text()).toContain("1");
  });

  it("should show victory status when game is finished", () => {
    const gameState = createMockGameState();
    gameState.status = "finished";
    gameState.winnerId = "p1";

    const wrapper = mount(GameBoard, {
      props: { gameState },
    });

    expect(wrapper.text()).toContain("VICTORY");
  });

  describe("Authority Turn Timer UI", () => {
    it("should render countdown timer during active play", () => {
      const now = Date.now();
      const gameState = createMockGameState();
      gameState.turnStartedAt = now - 2000; // 2秒経過 -> 残り8秒
      gameState.turnDurationMs = 10000;

      const wrapper = mount(GameBoard, {
        props: { gameState },
      });

      const timerEl = wrapper.find('[data-testid="turn-timer"]');
      expect(timerEl.exists()).toBe(true);
      expect(timerEl.text()).toContain("8");
    });

    it("should show warning style when remaining time is 3 seconds or less", () => {
      const now = Date.now();
      const gameState = createMockGameState();
      gameState.turnStartedAt = now - 8000; // 8秒経過 -> 残り2秒
      gameState.turnDurationMs = 10000;

      const wrapper = mount(GameBoard, {
        props: { gameState },
      });

      const timerEl = wrapper.find('[data-testid="turn-timer"]');
      expect(timerEl.classes()).toContain("timer-warning");
      expect(timerEl.classes()).toContain("animate-pulse");
      expect(timerEl.classes()).toContain("text-[#E74C3C]");
    });

    it("should keep timer paused at 10s without warning when turnStartedAt is 0", async () => {
      vi.useFakeTimers();
      try {
        const gameState = createMockGameState();
        gameState.turnStartedAt = 0;
        gameState.turnDurationMs = 10000;

        const wrapper = mount(GameBoard, {
          props: { gameState },
        });

        vi.advanceTimersByTime(8000);
        await wrapper.vm.$nextTick();

        const timerEl = wrapper.find('[data-testid="turn-timer"]');
        expect(timerEl.exists()).toBe(true);
        expect(timerEl.text()).toContain("10s");
        expect(timerEl.classes()).not.toContain("timer-warning");
      } finally {
        vi.useRealTimers();
      }
    });

    it("should keep timer paused at 10s while YOUR TURN banner is shown (future turnStartedAt), then start counting down", async () => {
      vi.useFakeTimers();
      try {
        const now = Date.now();
        const gameState = createMockGameState();
        gameState.currentTurnPlayerId = "p2";
        gameState.turnStartedAt = now;
        gameState.turnDurationMs = 10000;

        const wrapper = mount(GameBoard, {
          props: { gameState },
        });

        // p1 へターン交代（バナー1秒分だけ turnStartedAt が未来）
        const switchTime = Date.now();
        await wrapper.setProps({
          gameState: {
            ...gameState,
            currentTurnPlayerId: "p1",
            turnStartedAt: switchTime + 1000,
          },
        });

        expect(wrapper.find('[data-testid="turn-banner"]').exists()).toBe(true);
        expect(wrapper.find('[data-testid="turn-timer"]').text()).toContain("10s");

        // 900ms 経過（まだバナー表示中） -> 時計は 10s のまま、バーも 100%
        vi.advanceTimersByTime(900);
        await wrapper.vm.$nextTick();
        expect(wrapper.find('[data-testid="turn-banner"]').exists()).toBe(true);
        expect(wrapper.find('[data-testid="turn-timer"]').text()).toContain("10s");
        expect(wrapper.find('[data-testid="turn-timer-bar"] > div').attributes("style")).toContain(
          "width: 100%",
        );

        // さらに 100ms 経過（計 1000ms） -> バナーが消え、ここからカウントダウン開始
        vi.advanceTimersByTime(100);
        await wrapper.vm.$nextTick();
        expect(wrapper.find('[data-testid="turn-banner"]').exists()).toBe(false);
        expect(wrapper.find('[data-testid="turn-timer"]').text()).toContain("10s");

        // さらに 2000ms 経過 -> 残り 8s
        vi.advanceTimersByTime(2000);
        await wrapper.vm.$nextTick();
        expect(wrapper.find('[data-testid="turn-timer"]').text()).toContain("8s");
      } finally {
        vi.useRealTimers();
      }
    });

    it("should dismiss initial YOUR TURN banner immediately when first cell opens and timer starts", async () => {
      vi.useFakeTimers();
      try {
        const gameState = createMockGameState();
        gameState.turnStartedAt = 0;

        const wrapper = mount(GameBoard, {
          props: { gameState },
        });
        await wrapper.vm.$nextTick();

        expect(wrapper.find('[data-testid="turn-banner"]').exists()).toBe(true);

        // 300ms 時点で初手を開封 -> turnStartedAt が開始時刻になりバナーも即座に閉じる
        vi.advanceTimersByTime(300);
        await wrapper.setProps({
          gameState: {
            ...gameState,
            turnStartedAt: Date.now(),
          },
        });

        expect(wrapper.find('[data-testid="turn-banner"]').exists()).toBe(false);
      } finally {
        vi.useRealTimers();
      }
    });

    it("should hide timer or show 0s when game is finished", () => {
      const gameState = createMockGameState();
      gameState.status = "finished";
      gameState.winnerId = "p1";

      const wrapper = mount(GameBoard, {
        props: { gameState },
      });

      const timerEl = wrapper.find('[data-testid="turn-timer"]');
      // ゲーム終了時はタイマー非表示、もしくはFINISHED表示
      expect(timerEl.exists()).toBe(false);
    });

    it("should compensate when client clock is ahead of server clock so turn starts at full 10s", async () => {
      vi.useFakeTimers();
      try {
        vi.setSystemTime(new Date(1_000_000));
        const clientNow = Date.now(); // 1,000,000
        // サーバー時計がクライアントより 4 秒遅れている（＝クライアント時計が 4 秒進んでいる）
        const serverNow = clientNow - 4000; // 996,000
        const gameState = createMockGameState();
        gameState.currentTurnPlayerId = "p2";
        gameState.turnStartedAt = serverNow + 1000; // バナー 1 秒後開始 (997,000)
        gameState.turnDurationMs = 10000;
        gameState.serverNow = serverNow;

        const wrapper = mount(GameBoard, {
          props: { gameState },
        });

        // 補正なしだと clientNow(1,000,000) - turnStartedAt(997,000) = 3秒経過(=7s)になってしまうが、
        // serverNow 補正により 10s 表示・警告なしであること
        const timerEl = wrapper.find('[data-testid="turn-timer"]');
        expect(timerEl.text()).toContain("10s");
        expect(timerEl.classes()).not.toContain("timer-warning");

        // バナー 1 秒経過時点でも 10s
        vi.advanceTimersByTime(1000);
        await wrapper.vm.$nextTick();
        expect(timerEl.text()).toContain("10s");

        // さらに 2 秒経過（計 3 秒）で 8s になる
        vi.advanceTimersByTime(2000);
        await wrapper.vm.$nextTick();
        expect(timerEl.text()).toContain("8s");
      } finally {
        vi.useRealTimers();
      }
    });

    it("should compensate when client clock is behind server clock", () => {
      vi.useFakeTimers();
      try {
        vi.setSystemTime(new Date(1_000_000));
        const clientNow = Date.now();
        // サーバー時計がクライアントより 5 秒進んでいる
        const serverNow = clientNow + 5000;
        const gameState = createMockGameState();
        gameState.turnStartedAt = serverNow - 2000; // サーバー基準で 2 秒経過 -> 残り 8s
        gameState.turnDurationMs = 10000;
        gameState.serverNow = serverNow;

        const wrapper = mount(GameBoard, {
          props: { gameState },
        });

        expect(wrapper.find('[data-testid="turn-timer"]').text()).toContain("8s");
      } finally {
        vi.useRealTimers();
      }
    });

    it("should resync clock offset and reset warning immediately when turn switches with skewed serverNow", async () => {
      vi.useFakeTimers();
      try {
        vi.setSystemTime(new Date(1_000_000));
        const clientNow = Date.now();
        const serverNow = clientNow - 6000; // クライアント時計が 6 秒進んでいる
        const gameState = createMockGameState();
        gameState.currentTurnPlayerId = "p1";
        gameState.turnStartedAt = serverNow - 8000; // 残り 2 秒（警告中）
        gameState.turnDurationMs = 10000;
        gameState.serverNow = serverNow;

        const wrapper = mount(GameBoard, {
          props: { gameState },
        });

        expect(wrapper.find('[data-testid="turn-timer"]').text()).toContain("2s");
        expect(wrapper.find('[data-testid="turn-timer"]').classes()).toContain("timer-warning");

        // 相手ターンへ交代（サーバー基準でバナー 1 秒後に 10 秒開始）
        const nextServerNow = Date.now() - 6000;
        await wrapper.setProps({
          gameState: {
            ...gameState,
            currentTurnPlayerId: "p2",
            turnStartedAt: nextServerNow + 1000,
            serverNow: nextServerNow,
          },
        });

        const timerEl = wrapper.find('[data-testid="turn-timer"]');
        expect(timerEl.text()).toContain("10s");
        expect(timerEl.classes()).not.toContain("timer-warning");
        const boardFrame = wrapper.find('[data-testid="board-frame"]');
        expect(boardFrame.classes()).toContain("board-frame-opponent-turn");
        expect(boardFrame.classes()).not.toContain("board-frame-pulse-red");
      } finally {
        vi.useRealTimers();
      }
    });
  });

  describe("Visual Effects & Sound Feedback", () => {
    beforeEach(() => {
      vi.useFakeTimers();
      localStorage.clear();
      resetSoundStateForTest();
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it("applies green border pulse, chromatic-aberration, and renders timer progress bar when <= 3s on my turn", () => {
      const now = Date.now();
      const gameState = createMockGameState();
      gameState.turnStartedAt = now - 8000; // 残り2秒
      gameState.turnDurationMs = 10000;

      const wrapper = mount(GameBoard, {
        props: { gameState },
      });

      const root = wrapper.find('[data-testid="game-board-root"]');
      expect(root.classes()).toContain("chromatic-aberration");
      const boardFrame = wrapper.find('[data-testid="board-frame"]');
      expect(boardFrame.classes()).toContain("border-[#3FB950]");
      expect(boardFrame.classes()).toContain("board-frame-pulse-green");
      expect(boardFrame.classes()).not.toContain("board-frame-pulse-red");
      const timerBar = wrapper.find('[data-testid="turn-timer-bar"]');
      expect(timerBar.exists()).toBe(true);
    });

    it("triggers screen shake and explosion overlay when a player loses a life, then clears", async () => {
      const gameState = createMockGameState();
      const wrapper = mount(GameBoard, {
        props: { gameState },
      });

      expect(wrapper.find('[data-testid="explosion-overlay"]').exists()).toBe(false);

      const damagedState: PublicGameState = {
        ...gameState,
        players: [{ ...gameState.players[0], lives: 2 }, { ...gameState.players[1] }],
      };

      await wrapper.setProps({ gameState: damagedState });

      expect(wrapper.find('[data-testid="game-board-root"]').classes()).toContain("screen-shake");
      expect(wrapper.find('[data-testid="explosion-overlay"]').exists()).toBe(true);

      vi.advanceTimersByTime(600);
      await wrapper.vm.$nextTick();

      expect(wrapper.find('[data-testid="game-board-root"]').classes()).not.toContain(
        "screen-shake",
      );
      expect(wrapper.find('[data-testid="explosion-overlay"]').exists()).toBe(false);
    });

    it("renders sound toggle button and toggles mute state", async () => {
      const gameState = createMockGameState();
      const wrapper = mount(GameBoard, {
        props: { gameState },
      });

      const soundBtn = wrapper.find('[data-testid="sound-toggle-btn"]');
      expect(soundBtn.exists()).toBe(true);
      expect(soundBtn.attributes("aria-pressed")).toBe("false");

      await soundBtn.trigger("click");
      expect(soundBtn.attributes("aria-pressed")).toBe("true");
    });

    it("shows large turn transition banner for ~1s when turn switches, then hides", async () => {
      const gameState = createMockGameState();
      const wrapper = mount(GameBoard, {
        props: { gameState },
      });

      // Switch turn to opponent (p2)
      await wrapper.setProps({
        gameState: {
          ...gameState,
          currentTurnPlayerId: "p2",
        },
      });

      const banner = wrapper.find('[data-testid="turn-banner"]');
      expect(banner.exists()).toBe(true);
      expect(banner.text()).toContain("OPPONENT TURN");

      // After 1000ms banner disappears
      vi.advanceTimersByTime(1000);
      await wrapper.vm.$nextTick();
      expect(wrapper.find('[data-testid="turn-banner"]').exists()).toBe(false);

      // Switch turn back to player (p1)
      await wrapper.setProps({
        gameState: {
          ...gameState,
          currentTurnPlayerId: "p1",
        },
      });

      const yourBanner = wrapper.find('[data-testid="turn-banner"]');
      expect(yourBanner.exists()).toBe(true);
      expect(yourBanner.text()).toContain("YOUR TURN");

      vi.advanceTimersByTime(1000);
      await wrapper.vm.$nextTick();
      expect(wrapper.find('[data-testid="turn-banner"]').exists()).toBe(false);
    });
  });

  describe("Turn Border Color & Countdown Pulse", () => {
    beforeEach(() => {
      vi.useFakeTimers();
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it("renders green border without pulse during my turn when > 3s remaining", () => {
      const now = Date.now();
      const gameState = createMockGameState();
      gameState.currentTurnPlayerId = "p1";
      gameState.turnStartedAt = now - 2000; // 残り8秒

      const wrapper = mount(GameBoard, {
        props: { gameState },
      });

      const boardFrame = wrapper.find('[data-testid="board-frame"]');
      expect(boardFrame.classes()).toContain("border-[#3FB950]");
      expect(boardFrame.classes()).toContain("board-frame-my-turn");
      expect(boardFrame.classes()).not.toContain("border-[#E74C3C]");
      expect(boardFrame.classes()).not.toContain("board-frame-pulse-green");
      expect(boardFrame.classes()).not.toContain("board-frame-pulse-red");
    });

    it("renders red border without pulse during opponent turn when > 3s remaining", () => {
      const now = Date.now();
      const gameState = createMockGameState();
      gameState.currentTurnPlayerId = "p2";
      gameState.turnStartedAt = now - 2000; // 残り8秒

      const wrapper = mount(GameBoard, {
        props: { gameState },
      });

      const boardFrame = wrapper.find('[data-testid="board-frame"]');
      expect(boardFrame.classes()).toContain("border-[#E74C3C]");
      expect(boardFrame.classes()).toContain("board-frame-opponent-turn");
      expect(boardFrame.classes()).not.toContain("border-[#3FB950]");
      expect(boardFrame.classes()).not.toContain("board-frame-pulse-red");
      expect(boardFrame.classes()).not.toContain("board-frame-pulse-green");
    });

    it("pulses green when <= 3s on my turn and pulses red when <= 3s on opponent turn", async () => {
      const now = Date.now();
      const gameState = createMockGameState();
      gameState.currentTurnPlayerId = "p1";
      gameState.turnStartedAt = now - 7000; // 残り3秒

      const wrapper = mount(GameBoard, {
        props: { gameState },
      });

      const boardFrame = wrapper.find('[data-testid="board-frame"]');
      expect(boardFrame.classes()).toContain("border-[#3FB950]");
      expect(boardFrame.classes()).toContain("board-frame-pulse-green");
      expect(boardFrame.classes()).not.toContain("board-frame-pulse-red");

      // 相手ターン・残り2秒
      await wrapper.setProps({
        gameState: {
          ...gameState,
          currentTurnPlayerId: "p2",
          turnStartedAt: now - 8000,
        },
      });

      expect(boardFrame.classes()).toContain("border-[#E74C3C]");
      expect(boardFrame.classes()).toContain("board-frame-pulse-red");
      expect(boardFrame.classes()).not.toContain("board-frame-pulse-green");
      expect(boardFrame.classes()).not.toContain("border-[#3FB950]");
    });

    it("immediately switches border color and clears pulse when turn changes", async () => {
      const now = Date.now();
      const gameState = createMockGameState();
      gameState.currentTurnPlayerId = "p1";
      gameState.turnStartedAt = now - 8000; // 残り2秒（緑・点滅中）

      const wrapper = mount(GameBoard, {
        props: { gameState },
      });

      const boardFrame = wrapper.find('[data-testid="board-frame"]');
      expect(boardFrame.classes()).toContain("border-[#3FB950]");
      expect(boardFrame.classes()).toContain("board-frame-pulse-green");

      // ターンが相手へ切り替わり、残り時間が10秒にリセットされる
      await wrapper.setProps({
        gameState: {
          ...gameState,
          currentTurnPlayerId: "p2",
          turnStartedAt: Date.now() + 1000,
        },
      });

      expect(boardFrame.classes()).toContain("border-[#E74C3C]");
      expect(boardFrame.classes()).toContain("board-frame-opponent-turn");
      expect(boardFrame.classes()).not.toContain("border-[#3FB950]");
      expect(boardFrame.classes()).not.toContain("board-frame-pulse-green");
      expect(boardFrame.classes()).not.toContain("board-frame-pulse-red");

      // さらに時間が経過して相手ターン残り3秒になると赤のまま点滅開始
      vi.advanceTimersByTime(8000);
      await wrapper.vm.$nextTick();

      expect(boardFrame.classes()).toContain("border-[#E74C3C]");
      expect(boardFrame.classes()).toContain("board-frame-pulse-red");

      // 自分のターンに切り替わったら即座に緑・点滅なしに戻る
      await wrapper.setProps({
        gameState: {
          ...gameState,
          currentTurnPlayerId: "p1",
          turnStartedAt: Date.now() + 1000,
        },
      });

      expect(boardFrame.classes()).toContain("border-[#3FB950]");
      expect(boardFrame.classes()).toContain("board-frame-my-turn");
      expect(boardFrame.classes()).not.toContain("border-[#E74C3C]");
      expect(boardFrame.classes()).not.toContain("board-frame-pulse-red");
      expect(boardFrame.classes()).not.toContain("board-frame-pulse-green");
    });

    it("uses neutral border without pulse when game is finished", () => {
      const gameState = createMockGameState();
      gameState.status = "finished";
      gameState.winnerId = "p1";

      const wrapper = mount(GameBoard, {
        props: { gameState },
      });

      const boardFrame = wrapper.find('[data-testid="board-frame"]');
      expect(boardFrame.classes()).toContain("border-[#30363D]");
      expect(boardFrame.classes()).not.toContain("board-frame-pulse-green");
      expect(boardFrame.classes()).not.toContain("board-frame-pulse-red");
    });
  });

  describe("Mobile Responsive Layout & Tap Action Mode", () => {
    it("renders responsive full-width board frame and touch-friendly square cells", () => {
      const gameState = createMockGameState();
      const wrapper = mount(GameBoard, {
        props: { gameState },
      });

      const boardFrame = wrapper.find('[data-testid="board-frame"]');
      expect(boardFrame.classes()).toContain("w-full");

      const firstCell = wrapper.find('[data-testid="cell-0-0"]');
      expect(firstCell.classes()).toContain("aspect-square");
      expect(firstCell.classes()).toContain("touch-manipulation");
      expect(firstCell.classes()).toContain("md:w-8");
      expect(firstCell.classes()).toContain("md:h-8");
    });

    it("toggles between OPEN and FLAG tap modes so mobile users can flag and open cells by tapping", async () => {
      const gameState = createMockGameState();
      const wrapper = mount(GameBoard, {
        props: { gameState },
      });

      const openModeBtn = wrapper.find('[data-testid="action-mode-open-btn"]');
      const flagModeBtn = wrapper.find('[data-testid="action-mode-flag-btn"]');
      expect(openModeBtn.exists()).toBe(true);
      expect(flagModeBtn.exists()).toBe(true);
      expect(openModeBtn.attributes("aria-pressed")).toBe("true");
      expect(flagModeBtn.attributes("aria-pressed")).toBe("false");

      // FLAG モードに切替 -> タップ (click) で flag を emit し open は emit しない
      await flagModeBtn.trigger("click");
      expect(openModeBtn.attributes("aria-pressed")).toBe("false");
      expect(flagModeBtn.attributes("aria-pressed")).toBe("true");

      await wrapper.find('[data-testid="cell-3-4"]').trigger("click");
      expect(wrapper.emitted("flag")).toBeTruthy();
      expect(wrapper.emitted("flag")![0]).toEqual([{ row: 3, col: 4 }]);
      expect(wrapper.emitted("open")).toBeFalsy();

      // OPEN モードに戻す -> タップ (click) で open を emit
      await openModeBtn.trigger("click");
      expect(openModeBtn.attributes("aria-pressed")).toBe("true");
      await wrapper.find('[data-testid="cell-5-6"]').trigger("click");
      expect(wrapper.emitted("open")).toBeTruthy();
      expect(wrapper.emitted("open")![0]).toEqual([{ row: 5, col: 6 }]);
    });

    it("keeps right-click flagging functional regardless of active tap mode", async () => {
      const gameState = createMockGameState();
      const wrapper = mount(GameBoard, {
        props: { gameState },
      });

      // OPEN モード中の右クリックで flag
      await wrapper.find('[data-testid="cell-1-2"]').trigger("contextmenu");
      expect(wrapper.emitted("flag")?.[0]).toEqual([{ row: 1, col: 2 }]);

      // FLAG モード中の右クリックでも flag
      await wrapper.find('[data-testid="action-mode-flag-btn"]').trigger("click");
      await wrapper.find('[data-testid="cell-2-1"]').trigger("contextmenu");
      expect(wrapper.emitted("flag")?.[1]).toEqual([{ row: 2, col: 1 }]);
    });
  });

  describe("Open Cell Click/Tap Mode Setting (Single vs Double)", () => {
    beforeEach(() => {
      vi.useFakeTimers();
      localStorage.clear();
      resetSettingsForTest();
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it("opens cell on single click/tap when mode is single", async () => {
      const { setOpenCellMode } = useSettings();
      setOpenCellMode("single");

      const gameState = createMockGameState();
      const wrapper = mount(GameBoard, {
        props: { gameState },
      });

      await wrapper.find('[data-testid="cell-2-3"]').trigger("click");
      expect(wrapper.emitted("open")).toHaveLength(1);
      expect(wrapper.emitted("open")![0]).toEqual([{ row: 2, col: 3 }]);
    });

    it("requires two clicks/taps on the same cell within the window when mode is double", async () => {
      const { setOpenCellMode } = useSettings();
      setOpenCellMode("double");

      const gameState = createMockGameState();
      const wrapper = mount(GameBoard, {
        props: { gameState },
      });

      const targetCell = wrapper.find('[data-testid="cell-2-3"]');

      // 1回目のクリック／タップでは開かず、待機状態ハイライトになる
      await targetCell.trigger("click");
      expect(wrapper.emitted("open")).toBeFalsy();
      expect(targetCell.classes()).toContain("is-pending-open");

      // 2回目のクリック／タップ（時間内）で開封される
      vi.advanceTimersByTime(150);
      await targetCell.trigger("click");
      expect(wrapper.emitted("open")).toHaveLength(1);
      expect(wrapper.emitted("open")![0]).toEqual([{ row: 2, col: 3 }]);
      expect(targetCell.classes()).not.toContain("is-pending-open");
    });

    it("does not open if second click is on a different cell or after timeout in double mode", async () => {
      const { setOpenCellMode } = useSettings();
      setOpenCellMode("double");

      const gameState = createMockGameState();
      const wrapper = mount(GameBoard, {
        props: { gameState },
      });

      const cellA = wrapper.find('[data-testid="cell-1-1"]');
      const cellB = wrapper.find('[data-testid="cell-1-2"]');

      // セル A -> セル B と別セルを押しても開かない
      await cellA.trigger("click");
      await cellB.trigger("click");
      expect(wrapper.emitted("open")).toBeFalsy();
      expect(cellA.classes()).not.toContain("is-pending-open");
      expect(cellB.classes()).toContain("is-pending-open");

      // タイムアウト経過後にセル B をもう一度押しても 1 回目扱いとなり開かない
      vi.advanceTimersByTime(DOUBLE_OPEN_WINDOW_MS + 50);
      await wrapper.vm.$nextTick();
      expect(cellB.classes()).not.toContain("is-pending-open");

      await cellB.trigger("click");
      expect(wrapper.emitted("open")).toBeFalsy();

      // すぐにもう1回押すと開く
      await cellB.trigger("click");
      expect(wrapper.emitted("open")).toHaveLength(1);
      expect(wrapper.emitted("open")![0]).toEqual([{ row: 1, col: 2 }]);
    });

    it("allows toggling single/double mode directly from GameBoard footer", async () => {
      const gameState = createMockGameState();
      const wrapper = mount(GameBoard, {
        props: { gameState },
      });

      const toggleBtn = wrapper.find('[data-testid="board-open-mode-toggle-btn"]');
      expect(toggleBtn.exists()).toBe(true);
      expect(toggleBtn.text()).toContain("SINGLE");

      await toggleBtn.trigger("click");
      expect(toggleBtn.text()).toContain("DOUBLE");
      expect(useSettings().openCellMode.value).toBe("double");

      // ダブルモードに切り替わったので1回クリックでは開かない
      await wrapper.find('[data-testid="cell-0-0"]').trigger("click");
      expect(wrapper.emitted("open")).toBeFalsy();
    });
  });
});
