<script setup lang="ts">
import { ref, shallowRef, computed, watch, onMounted, onUnmounted } from "vue";
import HomeScreen from "./components/HomeScreen.vue";
import GameBoard from "./components/GameBoard.vue";
import ResultScreen from "./components/ResultScreen.vue";
import ProfileModal from "./components/ProfileModal.vue";
import LeaderboardModal from "./components/LeaderboardModal.vue";
import PrivateMatchModal from "./components/PrivateMatchModal.vue";
import CpuMatchModal from "./components/CpuMatchModal.vue";
import HowToPlayModal from "./components/HowToPlayModal.vue";
import MatchingScreen from "./components/MatchingScreen.vue";
import { useUser } from "./composables/useUser";
import { useLeaderboard } from "./composables/useLeaderboard";
import { useGameSocket } from "./composables/useGameSocket";
import { useCpuGame } from "./composables/useCpuGame";
import { useMatchmaking } from "./composables/useMatchmaking";
import { usePresence } from "./composables/usePresence";
import { useSound } from "./composables/useSound";
import type { CpuDifficulty, CpuTurnOrder } from "../shared/cpuPlayer";

const { user, fetchStats } = useUser();
const {
  leaderboard,
  loading: leaderboardLoading,
  error: leaderboardError,
  fetchLeaderboard,
} = useLeaderboard();
const matchmaking = useMatchmaking();
const {
  onlineCount,
  searchingCount,
  connect: connectPresence,
  disconnect: disconnectPresence,
} = usePresence();
const { playBgm, stopBgm } = useSound();

const currentPage = ref<"home" | "random" | "private" | "cpu">("home");
const currentRoomId = ref<string>("");
const currentPassphrase = ref<string | null>(null);
const currentCpuDifficulty = ref<CpuDifficulty>("normal");
const currentCpuTurnOrder = ref<CpuTurnOrder>("first");
const activeSocket = shallowRef<
  ReturnType<typeof useGameSocket> | ReturnType<typeof useCpuGame> | null
>(null);
const showProfileModal = ref<boolean>(false);
const showLeaderboardModal = ref<boolean>(false);
const showPrivateMatchModal = ref<boolean>(false);
const showCpuMatchModal = ref<boolean>(false);
const showHowToPlayModal = ref<boolean>(false);

const privateElapsedSeconds = ref<number>(0);
let privateTimer: ReturnType<typeof setInterval> | null = null;

const stopPrivateTimer = () => {
  if (privateTimer) {
    clearInterval(privateTimer);
    privateTimer = null;
  }
};

const startPrivateTimer = () => {
  stopPrivateTimer();
  privateElapsedSeconds.value = 0;
  privateTimer = setInterval(() => {
    privateElapsedSeconds.value += 1;
  }, 1000);
};

const isPlaying = computed(() => activeSocket.value?.gameState.value?.status === "playing");
const isGameFinished = computed(() => activeSocket.value?.gameState.value?.status === "finished");
const currentGameState = computed(() => activeSocket.value?.gameState.value ?? null);
const isSocketConnected = computed(() => activeSocket.value?.isConnected.value ?? false);
const isSocketReconnecting = computed(() => activeSocket.value?.isReconnecting.value ?? false);
const socketReconnectAttempts = computed(() => activeSocket.value?.reconnectAttempts.value ?? 0);
const isOpponentDisconnected = computed(
  () => activeSocket.value?.opponentDisconnected.value ?? false,
);
const isOpponentLeft = computed(() => activeSocket.value?.opponentLeft.value ?? false);
const socketError = computed(() => activeSocket.value?.error.value ?? null);

const matchingStatus = computed<"connecting" | "searching" | "matched" | "waiting" | "error">(
  () => {
    if (currentPage.value === "random") {
      if (matchmaking.status.value === "matched") return "matched";
      if (matchmaking.status.value === "searching") return "searching";
      if (matchmaking.status.value === "error") return "error";
      return "connecting";
    }
    return isSocketConnected.value ? "waiting" : "connecting";
  },
);

const matchingElapsedSeconds = computed(() =>
  currentPage.value === "random" ? matchmaking.elapsedSeconds.value : privateElapsedSeconds.value,
);

const connectToRoom = (roomId: string) => {
  activeSocket.value?.disconnect();
  currentRoomId.value = roomId;

  const socket = useGameSocket(roomId, {
    id: user.value.id,
    name: user.value.username,
  });

  activeSocket.value = socket;
  socket.connect();
};

// ランダムマッチでルームIDが確定したら自動的に対戦ルームへ接続
watch(matchmaking.matchedRoomId, (roomId) => {
  if (roomId && currentPage.value === "random") {
    connectToRoom(roomId);
  }
});

// ゲーム開始時はプライベート待機タイマーを停止し、BGM をホーム用／対戦用で自動切替
watch([currentPage, isPlaying], ([page, playing]) => {
  if (playing) {
    stopPrivateTimer();
    playBgm("battle");
  } else if (page === "home") {
    playBgm("home");
  }
});

onMounted(() => {
  document.documentElement.dataset.hydrated = "true";
  fetchStats();
  connectPresence(user.value.id);
  playBgm("home");
});

onUnmounted(() => {
  stopPrivateTimer();
  stopBgm();
  disconnectPresence();
  matchmaking.cancelMatch();
  activeSocket.value?.disconnect();
});

const handleSelectMode = (mode: "random" | "private" | "cpu") => {
  if (mode === "private") {
    showPrivateMatchModal.value = true;
    return;
  }
  if (mode === "cpu") {
    showCpuMatchModal.value = true;
    return;
  }

  stopPrivateTimer();
  activeSocket.value?.disconnect();
  activeSocket.value = null;
  currentPage.value = "random";
  currentRoomId.value = "";
  currentPassphrase.value = null;

  matchmaking.startRandomMatch({
    id: user.value.id,
    name: user.value.username,
  });
};

const handleStartCpuMatch = (difficulty: CpuDifficulty, turnOrder: CpuTurnOrder = "first") => {
  showCpuMatchModal.value = false;
  stopPrivateTimer();
  matchmaking.cancelMatch();
  activeSocket.value?.disconnect();

  currentCpuDifficulty.value = difficulty;
  currentCpuTurnOrder.value = turnOrder;
  currentPage.value = "cpu";
  currentRoomId.value = `cpu-${difficulty}`;
  currentPassphrase.value = null;

  const cpuGame = useCpuGame(
    {
      id: user.value.id,
      name: user.value.username,
    },
    difficulty,
    turnOrder,
  );
  activeSocket.value = cpuGame;
  cpuGame.connect();
};

const handleSubmitPrivateMatch = (roomId: string, passphrase: string) => {
  showPrivateMatchModal.value = false;
  matchmaking.cancelMatch();
  currentPage.value = "private";
  currentPassphrase.value = passphrase;
  startPrivateTimer();
  connectToRoom(roomId);
};

const handleRematch = () => {
  const mode = currentPage.value;
  activeSocket.value?.disconnect();
  activeSocket.value = null;
  stopPrivateTimer();
  if (mode === "cpu") {
    handleStartCpuMatch(currentCpuDifficulty.value, currentCpuTurnOrder.value);
  } else if (mode === "private") {
    currentPage.value = "home";
    showPrivateMatchModal.value = true;
  } else {
    handleSelectMode("random");
  }
};

const backToHome = () => {
  stopPrivateTimer();
  matchmaking.cancelMatch();
  activeSocket.value?.disconnect();
  activeSocket.value = null;
  currentPage.value = "home";
  currentRoomId.value = "";
  currentPassphrase.value = null;
  fetchStats();
};

const handleOpenProfile = () => {
  fetchStats();
  showProfileModal.value = true;
};

const handleOpenLeaderboard = () => {
  fetchLeaderboard();
  showLeaderboardModal.value = true;
};

const handleOpen = (payload: { row: number; col: number }) => {
  activeSocket.value?.openCell(payload.row, payload.col);
};

const handleFlag = (payload: { row: number; col: number }) => {
  activeSocket.value?.toggleFlag(payload.row, payload.col);
};
</script>

<template>
  <div class="min-h-screen bg-[#0D1117] text-[#F0F6FC]">
    <HomeScreen
      v-if="currentPage === 'home'"
      :online-count="onlineCount"
      :searching-count="searchingCount"
      @open-how-to-play="showHowToPlayModal = true"
      @open-leaderboard="handleOpenLeaderboard"
      @open-profile="handleOpenProfile"
      @select-mode="handleSelectMode"
    />
    <div
      v-else
      class="min-h-screen w-full flex flex-col justify-center items-center crt-screen px-2 py-3 sm:p-4 font-sans overflow-x-hidden"
    >
      <!-- ゲームが開始されている場合は GameBoard を表示 -->
      <template v-if="isPlaying && currentGameState">
        <!-- 相手の一時切断バナー -->
        <div
          v-if="isOpponentDisconnected"
          class="mb-2 px-4 py-2 bg-[#F1C40F]/10 border border-[#F1C40F]/60 rounded text-xs font-mono-crt text-[#F1C40F]"
          data-testid="opponent-disconnected-banner"
        >
          OPPONENT SIGNAL LOST // 相手の再接続を待機中...
        </div>
        <GameBoard :game-state="currentGameState" @flag="handleFlag" @open="handleOpen" />
        <div class="mt-4">
          <button
            type="button"
            class="px-4 py-2 bg-gray-800 hover:bg-gray-700 border border-gray-600 rounded text-xs transition duration-200 font-mono-crt text-gray-400 hover:text-white"
            data-testid="return-home-btn"
            @click="backToHome"
          >
            TERMINATE & RETURN
          </button>
        </div>
        <!-- 対戦中の自動再接続オーバーレイ -->
        <div
          v-if="isSocketReconnecting"
          class="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
          data-testid="reconnecting-overlay"
        >
          <div
            class="bg-[#161B22] border border-[#F1C40F]/60 rounded-lg p-6 max-w-sm w-full text-center cell-inset"
          >
            <div
              class="w-10 h-10 border-4 border-[#F1C40F]/20 border-t-[#F1C40F] rounded-full animate-spin mx-auto mb-4"
            />
            <p class="text-base font-bold font-mono-crt text-[#F1C40F] crt-glow-amber mb-1">
              再接続中...
            </p>
            <p class="text-xs font-mono-crt text-gray-400 mb-4">
              ATTEMPT {{ socketReconnectAttempts }} / 5
            </p>
            <button
              type="button"
              class="px-4 py-2 bg-gray-800 hover:bg-gray-700 border border-gray-600 rounded text-xs font-mono-crt text-gray-300 transition"
              @click="backToHome"
            >
              ホームに戻る
            </button>
          </div>
        </div>
      </template>
      <!-- マッチング待機・接続中の画面 -->
      <MatchingScreen
        v-else-if="!isGameFinished && currentPage !== 'cpu'"
        :elapsed-seconds="matchingElapsedSeconds"
        :error="matchmaking.error.value || socketError"
        :mode="currentPage"
        :opponent-name="matchmaking.opponent.value?.name ?? null"
        :passphrase="currentPassphrase"
        :room-id="currentRoomId || null"
        :status="matchingStatus"
        @cancel="backToHome"
      />
    </div>
    <!-- 合言葉マッチ入力モーダル -->
    <PrivateMatchModal
      v-if="showPrivateMatchModal"
      @close="showPrivateMatchModal = false"
      @submit="handleSubmitPrivateMatch"
    />
    <!-- CPU対戦 難易度選択モーダル -->
    <CpuMatchModal
      v-if="showCpuMatchModal"
      :initial-turn-order="currentCpuTurnOrder"
      @close="showCpuMatchModal = false"
      @select="handleStartCpuMatch"
    />
    <!-- 決着時のリザルト画面 -->
    <ResultScreen
      v-if="isGameFinished && currentGameState"
      :game-state="currentGameState"
      :opponent-left="isOpponentLeft"
      @home="backToHome"
      @rematch="handleRematch"
      @view-profile="showProfileModal = true"
    />
    <!-- プロフィール・戦績モーダル -->
    <ProfileModal v-if="showProfileModal" :user="user" @close="showProfileModal = false" />
    <!-- グローバルランキング・リーダーボードモーダル -->
    <LeaderboardModal
      v-if="showLeaderboardModal"
      :current-user-id="user.id"
      :error="leaderboardError"
      :leaderboard="leaderboard"
      :loading="leaderboardLoading"
      @close="showLeaderboardModal = false"
      @refresh="fetchLeaderboard"
    />
    <!-- 遊び方モーダル -->
    <HowToPlayModal v-if="showHowToPlayModal" @close="showHowToPlayModal = false" />
  </div>
</template>
