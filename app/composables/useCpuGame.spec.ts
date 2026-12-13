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

  it("triggers CPU move automatically after player opens a cell", () => {
    const cpuGame = useCpuGame({ id: "u1", name: "Operator" }, "hard", () => 0);
    cpuGame.connect();

    // Player opens (0, 0)
    cpuGame.openCell(0, 0);
    expect(cpuGame.gameState.value?.board[0][0].isOpen).toBe(true);

    // If game is still playing, turn passed to CPU
    if (cpuGame.gameState.value?.status === "playing") {
      expect(cpuGame.gameState.value?.currentTurnPlayerId).toBe("cpu-ai");

      // Advance past HARD think delay (800ms)
      vi.advanceTimersByTime(900);

      // CPU should have acted and passed turn back to player (or finished game)
      if (cpuGame.gameState.value?.status === "playing") {
        expect(cpuGame.gameState.value?.currentTurnPlayerId).toBe("u1");
      }
      const openCount = cpuGame.gameState.value!.board.flat().filter((c) => c.isOpen).length;
      expect(openCount).toBeGreaterThanOrEqual(2);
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
