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

const currentTime = ref(Date.now());
const isExploding = ref(false);
const p1ScorePop = ref(false);
const p2ScorePop = ref(false);
const showTurnBanner = ref(false);
const turnBannerIsMine = ref(true);
const turnBannerKey = ref(0);

let timerInterval: ReturnType<typeof setInterval> | null = null;
let explosionTimeout: ReturnType<typeof setTimeout> | null = null;
let p1PopTimeout: ReturnType<typeof setTimeout> | null = null;
let p2PopTimeout: ReturnType<typeof setTimeout> | null = null;
let turnBannerTimeout: ReturnType<typeof setTimeout> | null = null;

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
});

const remainingMs = computed(() => {
  if (!gameState.turnStartedAt || !gameState.turnDurationMs) {
    return TURN_DURATION_MS;
  }
  const elapsed = Math.max(0, currentTime.value - gameState.turnStartedAt);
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

const handleCellClick = (row: number, col: number) => {
  playOpen();
  emit("open", { row, col });
};

const handleCellContextMenu = (row: number, col: number) => {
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
  if (cell.isFlagged) {
    return `${base} is-flagged bg-[#F1C40F]/10 border-[#F1C40F]/60`;
  }
  return base;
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
    class="relative flex flex-col items-center justify-center p-4 max-w-4xl mx-auto crt-screen font-sans"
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
        class="turn-banner-anim w-full max-w-xl py-6 px-8 rounded-xl border-2 bg-[#0D1117]/90 backdrop-blur-md text-center shadow-2xl"
        :class="turnBannerIsMine
          ? 'border-[#3FB950] shadow-[#3FB950]/30'
          : 'border-[#F1C40F] shadow-[#F1C40F]/30'"
      >
        <p
          class="text-xs font-mono-crt tracking-[0.35em] uppercase mb-1"
          :class="turnBannerIsMine ? 'text-[#3FB950]/80' : 'text-[#F1C40F]/80'"
        >
          {{ turnBannerIsMine ? "CONTROL ACQUIRED" : "INCOMING ACTION" }}
        </p>
        <p
          class="text-4xl md:text-5xl font-black font-mono-crt tracking-widest uppercase"
          :class="
            turnBannerIsMine ? 'text-[#3FB950] crt-glow-green' : 'text-[#F1C40F] crt-glow-amber'
          "
        >
          {{ turnBannerIsMine ? "YOUR TURN" : "OPPONENT TURN" }}
        </p>
        <p class="mt-2 text-xs font-mono-crt text-gray-300 tracking-wider">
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
      class="w-full bg-[#161B22] border border-[#30363D] rounded-lg p-4 mb-4 cell-inset transition-colors duration-200"
      :class="{ 'border-[#E74C3C]/70': isWarning }"
    >
      <div class="flex items-center justify-between">
        <!-- あなたの情報 (Player 1) -->
        <div class="flex flex-col items-start min-w-[140px]">
          <div class="flex items-center gap-2 mb-1">
            <span class="text-xs uppercase font-mono-crt text-gray-400">
              YOU:
            </span>
            <span class="text-sm font-bold font-mono-crt text-[#58A6FF] truncate max-w-[120px]">
              {{ player1.name }}
            </span>
          </div>
          <div class="flex items-center gap-3">
            <div class="flex items-center gap-1 text-[#E74C3C]">
              <span v-for="i in 3" :key="'p1-life-' + i" class="text-sm">
                {{ i <= player1.lives ? "❤️" : "🖤" }}
              </span>
            </div>
            <span
              class="text-lg font-bold font-mono-crt text-[#F0F6FC] inline-block"
              :class="{ 'score-pop': p1ScorePop }"
            >
              {{ player1.score }}
              <span class="text-xs text-gray-500">
                PTS
              </span>
            </span>
          </div>
        </div>
        <!-- ターン／勝敗インジケーター & タイマー -->
        <div class="flex flex-col items-center px-4 gap-1.5 min-w-[170px]">
          <div
            class="px-4 py-1.5 rounded-full border text-xs font-mono-crt font-bold tracking-wider uppercase transition-all duration-300"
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
            class="w-36 h-1.5 bg-[#0D1117] border border-[#30363D] rounded-full overflow-hidden"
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
        <div class="flex flex-col items-end min-w-[140px]">
          <div class="flex items-center gap-2 mb-1">
            <span class="text-sm font-bold font-mono-crt text-[#F1C40F] truncate max-w-[120px]">
              {{ player2.name }}
            </span>
            <span class="text-xs uppercase font-mono-crt text-gray-400">
              :RIVAL
            </span>
          </div>
          <div class="flex items-center gap-3">
            <span
              class="text-lg font-bold font-mono-crt text-[#F0F6FC] inline-block"
              :class="{ 'score-pop': p2ScorePop }"
            >
              {{ player2.score }}
              <span class="text-xs text-gray-500">
                PTS
              </span>
            </span>
            <div class="flex items-center gap-1 text-[#E74C3C]">
              <span v-for="i in 3" :key="'p2-life-' + i" class="text-sm">
                {{ i <= player2.lives ? "❤️" : "🖤" }}
              </span>
            </div>
          </div>
        </div>
      </div>
    </header>
    <!-- 15x15 盤面グリッド -->
    <main
      class="bg-[#161B22] border-2 p-3 rounded-lg shadow-2xl cell-inset select-none"
      data-testid="board-frame"
      :class="boardFrameClass"
    >
      <div
        class="grid gap-[2px] bg-[#0D1117] p-1 border border-[#30363D]/50 rounded"
        :style="{ gridTemplateColumns: `repeat(${boardCols}, minmax(0, 1fr))` }"
      >
        <button
          v-for="cell in flatCells"
          :key="'cell-' + cell.row + '-' + cell.col"
          type="button"
          class="w-7 h-7 md:w-8 md:h-8 flex items-center justify-center font-mono-crt text-xs md:text-sm font-bold transition-all duration-100 rounded-[2px]"
          :class="getCellClasses(cell)"
          :data-testid="'cell-' + cell.row + '-' + cell.col"
          :disabled="cell.isOpen || gameState.status !== 'playing'"
          @click="handleCellClick(cell.row, cell.col)"
          @contextmenu.prevent="handleCellContextMenu(cell.row, cell.col)"
        >
          <!-- 開封済み: 地雷または数字 -->
          <template v-if="cell.isOpen">
            <span v-if="cell.isBomb" class="text-[#E74C3C] text-sm md:text-base animate-pulse">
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
            <span class="text-[#F1C40F] text-xs">
              🚩
            </span>
          </template>
        </button>
      </div>
    </main>
    <!-- 下部 操作ガイド & サウンドトグル -->
    <footer
      class="mt-3 w-full text-[11px] font-mono-crt text-gray-500 tracking-wider flex items-center justify-between gap-4"
    >
      <div class="flex items-center gap-6">
        <span>
          [L-CLICK]: OPEN MINE CELL
        </span>
        <span>
          [R-CLICK]: TOGGLE DEFUSE FLAG
        </span>
      </div>
      <button
        type="button"
        class="flex items-center gap-1.5 px-2.5 py-1 bg-[#161B22] hover:bg-[#30363D] border border-[#30363D] rounded text-xs font-mono-crt transition"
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
    </footer>
  </div>
</template>
