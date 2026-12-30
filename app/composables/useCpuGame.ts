import { ref, getCurrentScope, onScopeDispose } from "vue";
import {
  DEFAULT_BOMB_COUNT,
  TURN_BANNER_DURATION_MS,
  Game,
  type PublicGameState,
  type ActionLogItem,
} from "../../shared/game";
import {
  chooseCpuMove,
  getCpuThinkDelayMs,
  resolveCpuTurnOrder,
  CPU_PROFILES,
  type CpuDifficulty,
  type CpuTurnOrder,
} from "../../shared/cpuPlayer";
import type { GamePlayerInfo } from "./useGameSocket";

const CPU_PLAYER_ID = "cpu-ai";

export function useCpuGame(
  player: GamePlayerInfo,
  difficulty: CpuDifficulty = "normal",
  turnOrder: CpuTurnOrder = "first",
  rng: () => number = Math.random,
) {
  const gameState = ref<PublicGameState | null>(null);
  const isConnected = ref(false);
  const isReconnecting = ref(false);
  const reconnectAttempts = ref(0);
  const opponentDisconnected = ref(false);
  const opponentLeft = ref(false);
  const error = ref<string | null>(null);

  let game: Game | null = null;
  let turnTimer: ReturnType<typeof setTimeout> | null = null;
  let cpuMoveTimer: ReturnType<typeof setTimeout> | null = null;

  const clearTimers = () => {
    if (turnTimer) {
      clearTimeout(turnTimer);
      turnTimer = null;
    }
    if (cpuMoveTimer) {
      clearTimeout(cpuMoveTimer);
      cpuMoveTimer = null;
    }
  };

  const syncState = () => {
    if (!game) return;
    gameState.value = game.getPublicState(player.id);
  };

  const scheduleTurnTimer = (now: number = Date.now()) => {
    if (turnTimer) {
      clearTimeout(turnTimer);
      turnTimer = null;
    }
    if (!game) return;
    const state = game.getState();
    if (state.status !== "playing") return;

    const bannerDelayMs = Math.max(0, state.turnStartedAt - now);
    turnTimer = setTimeout(() => {
      if (!game || game.getState().status !== "playing") return;
      const timeoutNow = Date.now();
      game.handleTimeout(timeoutNow);
      syncState();
      if (game.getState().status === "playing") {
        scheduleTurnTimer(timeoutNow);
        maybeScheduleCpuTurn();
      } else {
        clearTimers();
      }
    }, bannerDelayMs + state.turnDurationMs);
  };

  const maybeScheduleCpuTurn = () => {
    if (cpuMoveTimer) {
      clearTimeout(cpuMoveTimer);
      cpuMoveTimer = null;
    }
    if (!game) return;
    const state = game.getState();
    if (state.status !== "playing" || state.currentTurnPlayerId !== CPU_PLAYER_ID) {
      return;
    }

    const bannerWaitMs =
      state.turnStartedAt === 0
        ? TURN_BANNER_DURATION_MS
        : Math.max(0, state.turnStartedAt - Date.now());
    const delay = bannerWaitMs + getCpuThinkDelayMs(difficulty, rng);
    cpuMoveTimer = setTimeout(() => {
      if (!game) return;
      const current = game.getState();
      if (current.status !== "playing" || current.currentTurnPlayerId !== CPU_PLAYER_ID) {
        return;
      }

      // 公正に CPU 視点の公開盤面のみを参照して手を決定
      const prevTurnPlayerId = current.currentTurnPlayerId;
      const prevTurnStartedAt = current.turnStartedAt;
      const cpuPublicState = game.getPublicState(CPU_PLAYER_ID);
      const move = chooseCpuMove(cpuPublicState.board, difficulty, rng);
      const actionNow = Date.now();
      if (move) {
        game.openCell(CPU_PLAYER_ID, move.row, move.col, actionNow);
      } else {
        game.handleTimeout(actionNow);
      }

      syncState();
      const nextState = game.getState();
      if (nextState.status === "playing") {
        if (nextState.currentTurnPlayerId !== prevTurnPlayerId) {
          // 爆弾等でターン交代した場合のみタイマーをリセット（バナー1秒＋10秒）
          scheduleTurnTimer(actionNow);
        } else if (prevTurnStartedAt === 0 && nextState.turnStartedAt > 0) {
          // CPU先攻の1ターン目最初のマスを開けた瞬間に 10 秒タイマーを開始
          scheduleTurnTimer(actionNow);
        }
        maybeScheduleCpuTurn();
      } else {
        clearTimers();
      }
    }, delay);
  };

  const connect = () => {
    clearTimers();
    const cpuProfile = CPU_PROFILES[difficulty];
    const resolvedOrder = resolveCpuTurnOrder(turnOrder, rng);
    game =
      resolvedOrder === "second"
        ? new Game(CPU_PLAYER_ID, cpuProfile.name, player.id, player.name, DEFAULT_BOMB_COUNT)
        : new Game(player.id, player.name, CPU_PLAYER_ID, cpuProfile.name, DEFAULT_BOMB_COUNT);
    isConnected.value = true;
    error.value = null;
    syncState();
    // 1ターン目の最初のマスが開けられるまでタイマーは開始しない
    maybeScheduleCpuTurn();
  };

  const openCell = (row: number, col: number) => {
    if (!game || !isConnected.value) return;
    const state = game.getState();
    if (state.status !== "playing" || state.currentTurnPlayerId !== player.id) return;

    const prevTurnPlayerId = state.currentTurnPlayerId;
    const prevTurnStartedAt = state.turnStartedAt;
    const now = Date.now();
    const result = game.openCell(player.id, row, col, now);
    if (!result.success) return;

    syncState();
    const nextState = game.getState();
    if (nextState.status === "playing") {
      if (nextState.currentTurnPlayerId !== prevTurnPlayerId) {
        // 爆弾等でターン交代した場合のみタイマーをリセットして CPU 行動を予約
        scheduleTurnTimer(now);
        maybeScheduleCpuTurn();
      } else if (prevTurnStartedAt === 0 && nextState.turnStartedAt > 0) {
        // 1ターン目最初のマスを開けた瞬間に 10 秒タイマーを開始
        scheduleTurnTimer(now);
      }
    } else {
      clearTimers();
    }
  };

  const toggleFlag = (row: number, col: number) => {
    if (!game || !isConnected.value) return;
    game.toggleFlag(player.id, row, col);
    syncState();
  };

  const commit = (_actions: ActionLogItem[]) => {
    // ローカル対戦では即時 openCell / toggleFlag で反映
  };

  const disconnect = () => {
    clearTimers();
    isConnected.value = false;
  };

  if (getCurrentScope()) {
    onScopeDispose(() => {
      disconnect();
    });
  }

  return {
    gameState,
    isConnected,
    isReconnecting,
    reconnectAttempts,
    opponentDisconnected,
    opponentLeft,
    error,
    connect,
    openCell,
    toggleFlag,
    commit,
    disconnect,
  };
}
