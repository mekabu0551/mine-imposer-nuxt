<script setup lang="ts">
import { computed } from "vue";
import { formatElapsedTime } from "../../shared/matchmaking";

const props = withDefaults(
  defineProps<{
    mode: "random" | "private";
    status: "connecting" | "searching" | "matched" | "waiting" | "error";
    elapsedSeconds: number;
    roomId?: string | null;
    passphrase?: string | null;
    opponentName?: string | null;
    error?: string | null;
  }>(),
  {
    roomId: null,
    passphrase: null,
    opponentName: null,
    error: null,
  },
);

defineEmits<{
  (e: "cancel"): void;
}>();

const formattedTime = computed(() => formatElapsedTime(props.elapsedSeconds));

const statusMessage = computed(() => {
  switch (props.status) {
    case "connecting":
      return "CONNECTING TO TACTICAL SERVER...";
    case "searching":
      return "SEARCHING FOR OPPONENT...";
    case "matched":
      return "OPPONENT FOUND! INITIALIZING ROOM...";
    case "waiting":
      return "WAITING FOR OPPONENT...";
    case "error":
      return "SIGNAL INTERRUPTED";
    default:
      return "CONNECTING TO TACTICAL SERVER...";
  }
});
</script>

<template>
  <div
    class="bg-[#161B22] border border-[#30363D] p-8 rounded-lg max-w-md w-full text-center cell-inset"
    data-testid="matching-screen"
  >
    <h2 class="text-xl font-bold text-[#F1C40F] crt-glow-amber mb-4 uppercase font-mono-crt">
      [ MATCH PROTOCOL: {{ mode.toUpperCase() }} ]
    </h2>

    <div class="my-6 flex flex-col items-center">
      <!-- ローディング / 状態インジケーター -->
      <div
        v-if="status !== 'error'"
        class="w-14 h-14 border-4 rounded-full mb-4 transition-colors"
        :class="status === 'matched'
          ? 'border-[#3FB950] bg-[#3FB950]/10 animate-pulse'
          : 'border-[#58A6FF]/20 border-t-[#58A6FF] animate-spin'"
      ></div>
      <div
        v-else
        class="w-14 h-14 border-4 border-[#E74C3C] rounded-full mb-4 flex items-center justify-center text-[#E74C3C] font-mono-crt font-bold text-xl"
      >
        !
      </div>

      <!-- ステータスメッセージ -->
      <p
        class="text-sm font-mono-crt tracking-wide"
        :class="status === 'matched'
          ? 'text-[#3FB950]'
          : status === 'error'
            ? 'text-[#E74C3C]'
            : 'text-gray-300'"
      >
        {{ statusMessage }}
      </p>

      <!-- 経過時間カウントアップ -->
      <div class="mt-3 px-4 py-1.5 bg-[#0D1117] border border-[#30363D] rounded">
        <span class="text-[10px] font-mono-crt text-gray-500 uppercase tracking-widest mr-2">
          ELAPSED
        </span>
        <span
          class="text-lg font-mono-crt font-bold text-[#58A6FF] crt-glow"
          data-testid="matching-timer"
        >
          {{ formattedTime }}
        </span>
      </div>

      <!-- 対戦相手情報（マッチ成立時） -->
      <p v-if="opponentName" class="mt-3 text-xs font-mono-crt text-[#3FB950]">
        TARGET: {{ opponentName }}
      </p>

      <!-- 合言葉・ルームID -->
      <div v-if="passphrase" class="mt-3 text-xs font-mono-crt text-[#F1C40F]">
        PASSPHRASE: <span class="font-bold">{{ passphrase }}</span>
      </div>
      <p v-if="roomId" class="text-xs text-gray-500 font-mono-crt mt-1">
        ROOM: {{ roomId }}
      </p>

      <!-- エラー詳細 -->
      <p v-if="error" class="mt-3 text-xs font-mono-crt text-[#E74C3C]">
        {{ error }}
      </p>
    </div>

    <button
      type="button"
      class="px-6 py-2 bg-gray-800 hover:bg-gray-700 border border-gray-600 rounded text-sm transition duration-200 font-mono-crt text-gray-300"
      data-testid="return-home-btn"
      @click="$emit('cancel')"
    >
      Cancel & Return to Terminal
    </button>
  </div>
</template>
