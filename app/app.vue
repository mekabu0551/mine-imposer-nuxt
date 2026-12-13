<script setup lang="ts">
import { ref, shallowRef, computed, watch, onMounted, onUnmounted } from "vue";
import HomeScreen from "./components/HomeScreen.vue";
import GameBoard from "./components/GameBoard.vue";
import ResultScreen from "./components/ResultScreen.vue";
import ProfileModal from "./components/ProfileModal.vue";
import LeaderboardModal from "./components/LeaderboardModal.vue";
import PrivateMatchModal from "./components/PrivateMatchModal.vue";
import MatchingScreen from "./components/MatchingScreen.vue";
import { useUser } from "./composables/useUser";
import { useLeaderboard } from "./composables/useLeaderboard";
import { useGameSocket } from "./composables/useGameSocket";
import { useMatchmaking } from "./composables/useMatchmaking";

const { user, fetchStats } = useUser();
const {
  leaderboard,
  loading: leaderboardLoading,
  error: leaderboardError,
  fetchLeaderboard,
} = useLeaderboard();
const matchmaking = useMatchmaking();

const currentPage = ref<"home" | "random" | "private">("home");
const currentRoomId = ref<string>("");
const currentPassphrase = ref<string | null>(null);
const activeSocket = shallowRef<ReturnType<typeof useGameSocket> | null>(null);
const showProfileModal = ref<boolean>(false);
const showLeaderboardModal = ref<boolean>(false);
const showPrivateMatchModal = ref<boolean>(false);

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

// ゲーム開始時はプライベート待機タイマーを停止
watch(isPlaying, (playing) => {
  if (playing) {
    stopPrivateTimer();
  }
});

onMounted(() => {
  fetchStats();
});

onUnmounted(() => {
  stopPrivateTimer();
  matchmaking.cancelMatch();
  activeSocket.value?.disconnect();
});

const handleSelectMode = (mode: "random" | "private") => {
  if (mode === "private") {
    showPrivateMatchModal.value = true;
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

const handleSubmitPrivateMatch = (roomId: string, passphrase: string) => {
  showPrivateMatchModal.value = false;
  matchmaking.cancelMatch();
  currentPage.value = "private";
  currentPassphrase.value = passphrase;
  startPrivateTimer();
  connectToRoom(roomId);
};

const handleRematch = () => {
  const mode = currentPage.value === "private" ? "private" : "random";
  activeSocket.value?.disconnect();
  activeSocket.value = null;
  stopPrivateTimer();
  if (mode === "private") {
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
      @open-leaderboard="handleOpenLeaderboard"
      @open-profile="handleOpenProfile"
      @select-mode="handleSelectMode"
    />
    <div
      v-else
      class="min-h-screen flex flex-col justify-center items-center crt-screen p-4 font-sans"
    >
      <!-- ゲームが開始されている場合は GameBoard を表示 -->
      <template v-if="isPlaying && currentGameState">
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
      </template>
      <!-- マッチング待機・接続中の画面 -->
      <MatchingScreen
        v-else-if="!isGameFinished"
        :elapsed-seconds="matchingElapsedSeconds"
        :error="matchmaking.error.value"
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
    <!-- 決着時のリザルト画面 -->
    <ResultScreen
      v-if="isGameFinished && currentGameState"
      :game-state="currentGameState"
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
  </div>
</template>
