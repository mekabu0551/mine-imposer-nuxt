import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { useCpuGame } from "./useCpuGame";

describe("useCpuGame composable", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("initializes a playing game immediately on connect with player and CPU", () => {
    const cpuGame = useCpuGame({ id: "u1", name: "Operator" }, "normal");
    cpuGame.connect();

    expect(cpuGame.isConnected.value).toBe(true);
    expect(cpuGame.gameState.value).not.toBeNull();
    expect(cpuGame.gameState.value?.status).toBe("playing");
    expect(cpuGame.gameState.value?.currentTurnPlayerId).toBe("u1");
    expect(cpuGame.gameState.value?.players[1].name).toBe("CPU [TACTICIAN]");

    cpuGame.disconnect();
  });

  it("allows opening multiple safe cells within 10s, then switches to CPU with no penalty on timeout", () => {
    const cpuGame = useCpuGame({ id: "u1", name: "Operator" }, "hard", () => 0);
    cpuGame.connect();

    // Find at least one safe cell to open (if first happens to be bomb, turn switches immediately)
    cpuGame.openCell(0, 0);
    expect(cpuGame.gameState.value?.board[0][0].isOpen).toBe(true);

    if (
      cpuGame.gameState.value?.status === "playing" &&
      cpuGame.gameState.value?.currentTurnPlayerId === "u1"
    ) {
      // Safe open: still player's turn and can open another cell
      const livesBefore = cpuGame.gameState.value.players[0].lives;
      // Advance 10s -> turn switches to CPU with NO life penalty because player opened a cell
      vi.advanceTimersByTime(10000);
      expect(cpuGame.gameState.value?.players[0].lives).toBe(livesBefore);
      expect(cpuGame.gameState.value?.currentTurnPlayerId).toBe("cpu-ai");
    }

    // Now it's CPU's turn: advance past HARD think delay (1600ms) -> CPU opens a cell
    if (
      cpuGame.gameState.value?.status === "playing" &&
      cpuGame.gameState.value?.currentTurnPlayerId === "cpu-ai"
    ) {
      const openBeforeCpu = cpuGame.gameState.value.board.flat().filter((c) => c.isOpen).length;
      vi.advanceTimersByTime(1700);
      const openAfterCpu = cpuGame.gameState.value!.board.flat().filter((c) => c.isOpen).length;
      expect(openAfterCpu).toBeGreaterThan(openBeforeCpu);
    }

    cpuGame.disconnect();
  });

  it("toggles player flag without ending turn", () => {
    const cpuGame = useCpuGame({ id: "u1", name: "Operator" }, "easy");
    cpuGame.connect();

    cpuGame.toggleFlag(2, 3);
    expect(cpuGame.gameState.value?.board[2][3].isFlagged).toBe(true);
    expect(cpuGame.gameState.value?.currentTurnPlayerId).toBe("u1");

    cpuGame.toggleFlag(2, 3);
    expect(cpuGame.gameState.value?.board[2][3].isFlagged).toBe(false);

    cpuGame.disconnect();
  });

  it("handles 10-second turn timeout by deducting a life and switching turn to CPU", () => {
    const cpuGame = useCpuGame({ id: "u1", name: "Operator" }, "normal", () => 0);
    cpuGame.connect();

    expect(cpuGame.gameState.value?.players[0].lives).toBe(3);

    // Advance 10 seconds -> timeout penalty
    vi.advanceTimersByTime(10000);
    expect(cpuGame.gameState.value?.players[0].lives).toBe(2);
    expect(cpuGame.gameState.value?.currentTurnPlayerId).toBe("cpu-ai");

    cpuGame.disconnect();
  });

  it("stops all timers on disconnect", () => {
    const cpuGame = useCpuGame({ id: "u1", name: "Operator" }, "easy");
    cpuGame.connect();
    cpuGame.disconnect();

    expect(cpuGame.isConnected.value).toBe(false);
    const livesBefore = cpuGame.gameState.value?.players[0].lives;
    vi.advanceTimersByTime(15000);
    expect(cpuGame.gameState.value?.players[0].lives).toBe(livesBefore);
  });
});
