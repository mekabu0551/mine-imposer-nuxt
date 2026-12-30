<script setup lang="ts">
import { ref, computed, watch, onMounted, onUnmounted } from "vue";
import { Volume2 as Volume2Icon, VolumeX as VolumeXIcon } from "@lucide/vue";
import {
  BOARD_SIZE,
  TURN_DURATION_MS,
  TURN_BANNER_DURATION_MS,
  type PublicGameState,
  type PublicCell,
} from "../../shared/game";
import { useSound } from "../composables/useSound";
import { DOUBLE_OPEN_WINDOW_MS, useSettings } from "../composables/useSettings";

const { gameState } = defineProps<{
  gameState: PublicGameState;
}>();

const emit = defineEmits<{
  (e: "open", payload: { row: number; col: number }): void;
  (e: "flag", payload: { row: number; col: number }): void;
}>();

const {
  isMuted,
  toggleMute,
  playTick,
  playAlert,
  playExplosion,
  playOpen,
  playFlag,
  playVictory,
  playDefeat,
} = useSound();
const { openCellMode, toggleOpenCellMode } = useSettings();

const currentTime = ref(Date.now());
const clockOffsetMs = ref(0);
const tapActionMode = ref<"open" | "flag">("open");
const isExploding = ref(false);
const p1ScorePop = ref(false);
const p2ScorePop = ref(false);
const showTurnBanner = ref(false);
const turnBannerIsMine = ref(true);
const turnBannerKey = ref(0);
const pendingOpenCell = ref<{ row: number; col: number } | null>(null);

let timerInterval: ReturnType<typeof setInterval> | null = null;
let explosionTimeout: ReturnType<typeof setTimeout> | null = null;
let p1PopTimeout: ReturnType<typeof setTimeout> | null = null;
let p2PopTimeout: ReturnType<typeof setTimeout> | null = null;
let turnBannerTimeout: ReturnType<typeof setTimeout> | null = null;
let pendingOpenTimeout: ReturnType<typeof setTimeout> | null = null;

const clearPendingOpen = () => {
  if (pendingOpenTimeout) {
    clearTimeout(pendingOpenTimeout);
    pendingOpenTimeout = null;
  }
  pendingOpenCell.value = null;
};

const triggerTurnBanner = (isMine: boolean) => {
  turnBannerIsMine.value = isMine;
  turnBannerKey.value += 1;
  showTurnBanner.value = true;
  if (turnBannerTimeout) clearTimeout(turnBannerTimeout);
  turnBannerTimeout = setTimeout(() => {
    showTurnBanner.value = false;
  }, TURN_BANNER_DURATION_MS);
};

onMounted(() => {
  timerInterval = setInterval(() => {
    currentTime.value = Date.now();
  }, 100);
  if (gameState.status === "playing") {
    triggerTurnBanner(gameState.currentTurnPlayerId === gameState.yourPlayerId);
  }
});

onUnmounted(() => {
  if (timerInterval) clearInterval(timerInterval);
  if (explosionTimeout) clearTimeout(explosionTimeout);
  if (p1PopTimeout) clearTimeout(p1PopTimeout);
  if (p2PopTimeout) clearTimeout(p2PopTimeout);
  if (turnBannerTimeout) clearTimeout(turnBannerTimeout);
  clearPendingOpen();
});

const syncClockOffset = (state: PublicGameState) => {
  const now = Date.now();
  currentTime.value = now;
  if (typeof state.serverNow === "number") {
    clockOffsetMs.value = state.serverNow - now;
  } else {
    clockOffsetMs.value = 0;
  }
};

watch(
  () => [gameState, gameState.serverNow] as const,
  ([state]) => {
    syncClockOffset(state);
  },
  { immediate: true },
);

const remainingMs = computed(() => {
  if (!gameState.turnStartedAt || !gameState.turnDurationMs) {
    return TURN_DURATION_MS;
  }
  const estimatedServerNow = currentTime.value + clockOffsetMs.value;
  const elapsed = Math.max(0, estimatedServerNow - gameState.turnStartedAt);
  return Math.max(0, gameState.turnDurationMs - elapsed);
});

const remainingSeconds = computed(() => {
  if (!gameState.turnStartedAt || !gameState.turnDurationMs) {
    return TURN_DURATION_MS / 1000;
  }
  return Math.ceil(remainingMs.value / 1000);
});

const remainingPercent = computed(() => {
  const duration = gameState.turnDurationMs || TURN_DURATION_MS;
  return Math.max(0, Math.min(100, (remainingMs.value / duration) * 100));
});

const isWarning = computed(() => {
  return gameState.status === "playing" && remainingSeconds.value <= 3;
});

const player1 = computed(() => {
  return gameState.players.find((p) => p.id === gameState.yourPlayerId) || gameState.players[0];
});

const player2 = computed(() => {
  return gameState.players.find((p) => p.id !== gameState.yourPlayerId) || gameState.players[1];
});

const totalLives = computed(() => {
  return gameState.players.reduce((sum, p) => sum + p.lives, 0);
});

const triggerExplosionEffect = () => {
  isExploding.value = true;
  playExplosion();
  if (explosionTimeout) clearTimeout(explosionTimeout);
  explosionTimeout = setTimeout(() => {
    isExploding.value = false;
  }, 500);
};

// ライフ減少（地雷被弾・タイムアウトダメージ）を検知して爆発・画面シェイクを発火
watch(totalLives, (newLives, oldLives) => {
  if (oldLives !== undefined && newLives < oldLives) {
    triggerExplosionEffect();
  }
});

// スコア加算ポップ演出
watch(
  () => player1.value?.score,
  (newScore, oldScore) => {
    if (oldScore !== undefined && newScore !== undefined && newScore > oldScore) {
      p1ScorePop.value = true;
      if (p1PopTimeout) clearTimeout(p1PopTimeout);
      p1PopTimeout = setTimeout(() => {
        p1ScorePop.value = false;
      }, 350);
    }
  },
);

watch(
  () => player2.value?.score,
  (newScore, oldScore) => {
    if (oldScore !== undefined && newScore !== undefined && newScore > oldScore) {
      p2ScorePop.value = true;
      if (p2PopTimeout) clearTimeout(p2PopTimeout);
      p2PopTimeout = setTimeout(() => {
        p2ScorePop.value = false;
      }, 350);
    }
  },
);

// カウントダウン音（10〜4秒: カチッ、3〜1秒: ピッ！）
watch(remainingSeconds, (newSec, oldSec) => {
  if (gameState.status !== "playing") return;
  if (oldSec !== undefined && newSec < oldSec && newSec > 0) {
    if (newSec <= 3) {
      playAlert();
    } else {
      playTick();
    }
  }
});

// 勝敗決着ジングル
watch(
  () => gameState.status,
  (newStatus, oldStatus) => {
    if (oldStatus !== "finished" && newStatus === "finished") {
      showTurnBanner.value = false;
      if (turnBannerTimeout) clearTimeout(turnBannerTimeout);
      if (gameState.winnerId === gameState.yourPlayerId) {
        playVictory();
      } else if (gameState.winnerId) {
        playDefeat();
      }
    }
  },
);

// ターン切替時に1秒間の大きなカットインバナーを表示（1ターン目の初手開封時はバナーを即座に閉じる）
watch(
  () => [gameState.currentTurnPlayerId, gameState.turnStartedAt] as const,
  ([newPlayerId, newTurnStartedAt], [oldPlayerId, oldTurnStartedAt]) => {
    if (gameState.status !== "playing") return;
    currentTime.value = Date.now();
    if (oldPlayerId !== undefined && newPlayerId !== oldPlayerId) {
      clearPendingOpen();
      triggerTurnBanner(newPlayerId === gameState.yourPlayerId);
    } else if (oldTurnStartedAt === 0 && newTurnStartedAt > 0 && showTurnBanner.value) {
      showTurnBanner.value = false;
      if (turnBannerTimeout) {
        clearTimeout(turnBannerTimeout);
        turnBannerTimeout = null;
      }
    }
  },
);

watch([openCellMode, tapActionMode], () => {
  clearPendingOpen();
});

const isMyTurn = computed(() => {
  return gameState.currentTurnPlayerId === gameState.yourPlayerId;
});

const isFinished = computed(() => gameState.status === "finished");

const boardFrameClass = computed(() => {
  if (gameState.status !== "playing") {
    return "border-[#30363D]";
  }
  if (isMyTurn.value) {
    return isWarning.value
      ? "border-[#3FB950] board-frame-my-turn board-frame-pulse-green"
      : "border-[#3FB950] board-frame-my-turn";
  }
  return isWarning.value
    ? "border-[#E74C3C] board-frame-opponent-turn board-frame-pulse-red"
    : "border-[#E74C3C] board-frame-opponent-turn";
});

const statusBadgeText = computed(() => {
  if (isFinished.value) {
    if (gameState.winnerId === gameState.yourPlayerId) {
      return "VICTORY";
    }
    if (gameState.winnerId) {
      return "DEFEAT";
    }
    return "DRAW";
  }
  return isMyTurn.value ? "YOUR TURN" : "OPPONENT TURN";
});

const statusBadgeClass = computed(() => {
  if (isFinished.value) {
    if (gameState.winnerId === gameState.yourPlayerId) {
      return "bg-[#3FB950]/30 border-[#3FB950] text-[#3FB950] crt-glow";
    }
    if (gameState.winnerId) {
      return "bg-[#E74C3C]/30 border-[#E74C3C] text-[#E74C3C]";
    }
    return "bg-[#F1C40F]/30 border-[#F1C40F] text-[#F1C40F]";
  }
  return isMyTurn.value
    ? "bg-[#3FB950]/20 border-[#3FB950] text-[#3FB950] crt-glow"
    : "bg-gray-800/50 border-gray-600 text-gray-400";
});

const flatCells = computed(() => {
  return gameState.board.flat();
});

const boardCols = computed(() => {
  return gameState.board[0]?.length || BOARD_SIZE;
});

const isPendingOpen = (cell: PublicCell) => {
  return (
    !cell.isOpen &&
    pendingOpenCell.value !== null &&
    pendingOpenCell.value.row === cell.row &&
    pendingOpenCell.value.col === cell.col
  );
};

const handleCellClick = (row: number, col: number) => {
  if (tapActionMode.value === "flag") {
    clearPendingOpen();
    playFlag();
    emit("flag", { row, col });
    return;
  }

  if (openCellMode.value === "single") {
    clearPendingOpen();
    playOpen();
    emit("open", { row, col });
    return;
  }

  if (
    pendingOpenCell.value &&
    pendingOpenCell.value.row === row &&
    pendingOpenCell.value.col === col
  ) {
    clearPendingOpen();
    playOpen();
    emit("open", { row, col });
    return;
  }

  clearPendingOpen();
  pendingOpenCell.value = { row, col };
  pendingOpenTimeout = setTimeout(() => {
    pendingOpenCell.value = null;
    pendingOpenTimeout = null;
  }, DOUBLE_OPEN_WINDOW_MS);
};

const handleCellContextMenu = (row: number, col: number) => {
  clearPendingOpen();
  playFlag();
  emit("flag", { row, col });
};

const getCellClasses = (cell: PublicCell) => {
  if (cell.isOpen) {
    if (cell.isBomb) {
      return "bg-[#E74C3C]/30 border border-[#E74C3C] text-[#E74C3C] bomb-detonate";
    }
    return "bg-[#0D1117]/80 text-gray-200 border border-[#21262D] cell-inset";
  }

  // 未開封
  const base =
    "bg-[#21262D] border border-[#30363D] hover:bg-[#30363D] hover:border-[#58A6FF]/60 cursor-pointer active:scale-95 cell-outset";
  const pendingClass = isPendingOpen(cell)
    ? " is-pending-open ring-2 ring-[#58A6FF] border-[#58A6FF] bg-[#58A6FF]/20"
    : "";
  if (cell.isFlagged) {
    return `${base} is-flagged bg-[#F1C40F]/10 border-[#F1C40F]/60${pendingClass}`;
  }
  return `${base}${pendingClass}`;
};

const getNeighborColorClass = (count: number) => {
  switch (count) {
    case 1:
      return "text-[#58A6FF]"; // 青
    case 2:
      return "text-[#3FB950]"; // 緑
    case 3:
      return "text-[#E74C3C]"; // 赤
    case 4:
      return "text-[#8957E5]"; // 紫
    case 5:
      return "text-[#F1C40F]"; // 黄
    case 6:
      return "text-[#2BA6A6]"; // シアン
    case 7:
      return "text-pink-500";
    case 8:
      return "text-gray-400";
    default:
      return "text-gray-300";
  }
};
</script>

<template>
  <div
    class="relative w-full flex flex-col items-center justify-center px-1.5 py-2 sm:p-4 max-w-4xl mx-auto crt-screen font-sans"
    data-testid="game-board-root"
    :class="{
      'chromatic-aberration': isWarning,
      'screen-shake': isExploding,
    }"
  >
    <!-- 爆発フラッシュオーバーレイ -->
    <div
      v-if="isExploding"
      class="fixed inset-0 z-50 pointer-events-none explosion-flash"
      data-testid="explosion-overlay"
    />

    <!-- ターン切替カットインバナー (1秒表示) -->
    <div
      v-if="showTurnBanner && gameState.status === 'playing'"
      :key="turnBannerKey"
      class="fixed inset-0 z-40 flex items-center justify-center pointer-events-none px-4"
      data-testid="turn-banner"
    >
      <div
        class="turn-banner-anim w-full max-w-xl py-4 px-5 sm:py-6 sm:px-8 rounded-xl border-2 bg-[#0D1117]/90 backdrop-blur-md text-center shadow-2xl"
        :class="turnBannerIsMine
          ? 'border-[#3FB950] shadow-[#3FB950]/30'
          : 'border-[#F1C40F] shadow-[#F1C40F]/30'"
      >
        <p
          class="text-xs font-mono-crt tracking-[0.25em] sm:tracking-[0.35em] uppercase mb-1"
          :class="turnBannerIsMine ? 'text-[#3FB950]/80' : 'text-[#F1C40F]/80'"
        >
          {{ turnBannerIsMine ? "CONTROL ACQUIRED" : "INCOMING ACTION" }}
        </p>
        <p
          class="text-2xl sm:text-4xl md:text-5xl font-black font-mono-crt tracking-widest uppercase"
          :class="
            turnBannerIsMine ? 'text-[#3FB950] crt-glow-green' : 'text-[#F1C40F] crt-glow-amber'
          "
        >
          {{ turnBannerIsMine ? "YOUR TURN" : "OPPONENT TURN" }}
        </p>
        <p class="mt-2 text-[11px] sm:text-xs font-mono-crt text-gray-300 tracking-wider">
          {{
            turnBannerIsMine
              ? "SELECT TARGET CELL WITHIN 10 SECONDS"
              : `${player2.name} IS ANALYZING SECTOR...`
          }}
        </p>
      </div>
    </div>

    <!-- 上部 HUD: プレイヤー情報・スコア・ライフ・ターン -->
    <header
      class="w-full bg-[#161B22] border border-[#30363D] rounded-lg p-2.5 sm:p-4 mb-3 sm:mb-4 cell-inset transition-colors duration-200"
      :class="{ 'border-[#E74C3C]/70': isWarning }"
    >
      <div class="grid grid-cols-2 md:flex md:items-center md:justify-between gap-2 sm:gap-3">
        <!-- あなたの情報 (Player 1) -->
        <div class="flex flex-col items-start min-w-0 md:min-w-[140px]">
          <div class="flex items-center gap-1.5 sm:gap-2 mb-1 max-w-full">
            <span class="text-[11px] sm:text-xs uppercase font-mono-crt text-gray-400 shrink-0">
              YOU:
            </span>
            <span
              class="text-xs sm:text-sm font-bold font-mono-crt text-[#58A6FF] truncate max-w-[100px] sm:max-w-[120px]"
            >
              {{ player1.name }}
            </span>
          </div>
          <div class="flex items-center gap-2 sm:gap-3">
            <div class="flex items-center gap-0.5 sm:gap-1 text-[#E74C3C]">
              <span v-for="i in 3" :key="'p1-life-' + i" class="text-xs sm:text-sm">
                {{ i <= player1.lives ? "❤️" : "🖤" }}
              </span>
            </div>
            <span
              class="text-base sm:text-lg font-bold font-mono-crt text-[#F0F6FC] inline-block"
              :class="{ 'score-pop': p1ScorePop }"
            >
              {{ player1.score }}
              <span class="text-[10px] sm:text-xs text-gray-500">
                PTS
              </span>
            </span>
          </div>
        </div>
        <!-- ターン／勝敗インジケーター & タイマー -->
        <div
          class="col-span-2 order-first md:order-none flex flex-col items-center px-2 md:px-4 gap-1.5 md:min-w-[170px]"
        >
          <div
            class="px-3 sm:px-4 py-1 sm:py-1.5 rounded-full border text-[11px] sm:text-xs font-mono-crt font-bold tracking-wider uppercase transition-all duration-300"
            :class="statusBadgeClass"
          >
            {{ statusBadgeText }}
          </div>
          <!-- 10秒 権威タイマー -->
          <div
            v-if="gameState.status === 'playing'"
            class="flex items-center gap-1.5 font-mono-crt text-xs font-bold tracking-wider px-2.5 py-0.5 rounded border transition-colors duration-200"
            data-testid="turn-timer"
            :class="[
              isWarning
                ? 'timer-warning text-[#E74C3C] border-[#E74C3C]/60 bg-[#E74C3C]/10 animate-pulse crt-glow-red'
                : 'text-[#58A6FF] border-[#58A6FF]/40 bg-[#58A6FF]/10',
            ]"
          >
            <span class="text-[10px] text-gray-400">
              TIME:
            </span>
            <span>
              {{ remainingSeconds }}s
            </span>
          </div>
          <!-- タイマー進捗バー -->
          <div
            v-if="gameState.status === 'playing'"
            class="w-full max-w-[160px] md:w-36 h-1.5 bg-[#0D1117] border border-[#30363D] rounded-full overflow-hidden"
            data-testid="turn-timer-bar"
          >
            <div
              class="h-full transition-all duration-100 rounded-full"
              :class="isWarning ? 'bg-[#E74C3C]' : 'bg-[#58A6FF]'"
              :style="{ width: `${remainingPercent}%` }"
            />
          </div>
          <span class="text-[10px] text-gray-500 font-mono-crt tracking-widest">
            STATUS: {{ gameState.status.toUpperCase() }}
          </span>
        </div>
        <!-- 相手の情報 (Player 2) -->
        <div class="flex flex-col items-end min-w-0 md:min-w-[140px]">
          <div class="flex items-center gap-1.5 sm:gap-2 mb-1 max-w-full">
            <span
              class="text-xs sm:text-sm font-bold font-mono-crt text-[#F1C40F] truncate max-w-[100px] sm:max-w-[120px]"
            >
              {{ player2.name }}
            </span>
            <span class="text-[11px] sm:text-xs uppercase font-mono-crt text-gray-400 shrink-0">
              :RIVAL
            </span>
          </div>
          <div class="flex items-center gap-2 sm:gap-3">
            <span
              class="text-base sm:text-lg font-bold font-mono-crt text-[#F0F6FC] inline-block"
              :class="{ 'score-pop': p2ScorePop }"
            >
              {{ player2.score }}
              <span class="text-[10px] sm:text-xs text-gray-500">
                PTS
              </span>
            </span>
            <div class="flex items-center gap-0.5 sm:gap-1 text-[#E74C3C]">
              <span v-for="i in 3" :key="'p2-life-' + i" class="text-xs sm:text-sm">
                {{ i <= player2.lives ? "❤️" : "🖤" }}
              </span>
            </div>
          </div>
        </div>
      </div>
    </header>
    <!-- 13x13 盤面グリッド -->
    <main
      class="w-full max-w-[540px] md:w-auto md:max-w-none bg-[#161B22] border-2 p-1.5 sm:p-3 rounded-lg shadow-2xl cell-inset select-none"
      data-testid="board-frame"
      :class="boardFrameClass"
    >
      <div
        class="w-full grid gap-[1px] sm:gap-[2px] bg-[#0D1117] p-0.5 sm:p-1 border border-[#30363D]/50 rounded"
        :style="{ gridTemplateColumns: `repeat(${boardCols}, minmax(0, 1fr))` }"
      >
        <button
          v-for="cell in flatCells"
          :key="'cell-' + cell.row + '-' + cell.col"
          type="button"
          class="aspect-square w-full min-w-0 md:w-8 md:h-8 flex items-center justify-center font-mono-crt text-[10px] sm:text-xs md:text-sm font-bold transition-all duration-100 rounded-[2px] touch-manipulation"
          :class="getCellClasses(cell)"
          :data-testid="'cell-' + cell.row + '-' + cell.col"
          :disabled="cell.isOpen || gameState.status !== 'playing'"
          @click="handleCellClick(cell.row, cell.col)"
          @contextmenu.prevent="handleCellContextMenu(cell.row, cell.col)"
        >
          <!-- 開封済み: 地雷または数字 -->
          <template v-if="cell.isOpen">
            <span
              v-if="cell.isBomb"
              class="text-[#E74C3C] text-[10px] sm:text-sm md:text-base leading-none animate-pulse"
            >
              💥
            </span>
            <span
              v-else-if="cell.neighborBombs && cell.neighborBombs > 0"
              :class="getNeighborColorClass(cell.neighborBombs)"
            >
              {{ cell.neighborBombs }}
            </span>
          </template>
          <!-- 未開封: フラグ -->
          <template v-else-if="cell.isFlagged">
            <span class="text-[#F1C40F] text-[9px] sm:text-xs leading-none">
              🚩
            </span>
          </template>
        </button>
      </div>
    </main>
    <!-- タップ操作モード切替 (スマホ／タッチ操作用) & 操作ガイド & 設定・サウンドトグル -->
    <footer
      class="mt-3 w-full text-[11px] font-mono-crt text-gray-500 tracking-wider flex flex-wrap items-center justify-between gap-2 sm:gap-4"
    >
      <!-- タップ操作モード切替 -->
      <div
        class="inline-flex items-center rounded-md border border-[#30363D] bg-[#161B22] p-0.5 gap-1"
        data-testid="touch-action-bar"
      >
        <button
          type="button"
          class="px-3 py-1.5 min-h-[36px] rounded text-xs font-mono-crt font-bold transition touch-manipulation"
          :class="tapActionMode === 'open'
            ? 'bg-[#58A6FF]/20 text-[#58A6FF] border border-[#58A6FF]/60'
            : 'text-gray-400 hover:text-gray-200 border border-transparent'"
          :aria-pressed="tapActionMode === 'open'"
          data-testid="action-mode-open-btn"
          @click="tapActionMode = 'open'"
        >
          OPEN
        </button>
        <button
          type="button"
          class="px-3 py-1.5 min-h-[36px] rounded text-xs font-mono-crt font-bold transition touch-manipulation"
          :class="tapActionMode === 'flag'
            ? 'bg-[#F1C40F]/20 text-[#F1C40F] border border-[#F1C40F]/60'
            : 'text-gray-400 hover:text-gray-200 border border-transparent'"
          :aria-pressed="tapActionMode === 'flag'"
          data-testid="action-mode-flag-btn"
          @click="tapActionMode = 'flag'"
        >
          🚩 FLAG
        </button>
      </div>
      <div class="hidden md:flex items-center gap-6">
        <span>
          {{
            openCellMode === "double"
              ? "[DBL-CLICK/TAP]: OPEN MINE CELL"
              : "[CLICK/TAP]: OPEN MINE CELL"
          }}
        </span>
        <span>
          [R-CLICK]: TOGGLE DEFUSE FLAG
        </span>
      </div>
      <div class="flex items-center gap-2">
        <button
          type="button"
          class="flex items-center gap-1.5 px-2.5 py-1.5 min-h-[36px] bg-[#161B22] hover:bg-[#30363D] border border-[#30363D] rounded text-xs font-mono-crt transition touch-manipulation"
          :class="
            openCellMode === 'double' ? 'text-[#3FB950] border-[#3FB950]/50' : 'text-[#58A6FF]'
          "
          :aria-pressed="openCellMode === 'double'"
          data-testid="board-open-mode-toggle-btn"
          title="Toggle Single/Double Click-Tap Open Mode"
          @click="toggleOpenCellMode"
        >
          <span>
            {{ openCellMode === "double" ? "OPEN: DOUBLE" : "OPEN: SINGLE" }}
          </span>
        </button>
        <button
          type="button"
          class="flex items-center gap-1.5 px-2.5 py-1.5 min-h-[36px] bg-[#161B22] hover:bg-[#30363D] border border-[#30363D] rounded text-xs font-mono-crt transition touch-manipulation"
          :class="isMuted ? 'text-gray-500' : 'text-[#58A6FF]'"
          :aria-pressed="isMuted"
          data-testid="sound-toggle-btn"
          title="Toggle Audio Feedback"
          @click="toggleMute"
        >
          <VolumeXIcon v-if="isMuted" class="w-3.5 h-3.5" />
          <Volume2Icon v-else class="w-3.5 h-3.5" />
          <span>
            {{ isMuted ? "AUDIO: OFF" : "AUDIO: ON" }}
          </span>
        </button>
      </div>
    </footer>
  </div>
</template>
