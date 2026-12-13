<script setup lang="ts">
import { ref } from "vue";
import { Lock as LockIcon, Dices as DicesIcon, X as XIcon } from "@lucide/vue";
import { validatePassphrase, createPrivateRoomId } from "../../shared/matchmaking";

const emit = defineEmits<{
  (e: "submit", roomId: string, passphrase: string): void;
  (e: "close"): void;
}>();

const passphrase = ref("");
const errorMessage = ref<string | null>(null);

const generatePassphrase = () => {
  const words = ["alpha", "bravo", "delta", "echo", "nova", "viper", "pulse", "cyber"];
  const word = words[Math.floor(Math.random() * words.length)];
  const num = Math.floor(100 + Math.random() * 900);
  passphrase.value = `${word}-${num}`;
  errorMessage.value = null;
};

const handleSubmit = () => {
  const result = validatePassphrase(passphrase.value);
  if (!result.valid) {
    errorMessage.value = result.error ?? "合言葉が不正です";
    return;
  }

  errorMessage.value = null;
  const trimmed = passphrase.value.trim();
  const roomId = createPrivateRoomId(trimmed);
  emit("submit", roomId, trimmed);
};
</script>

<template>
  <div
    class="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
    data-testid="private-match-modal"
  >
    <div
      class="bg-[#161B22] border border-[#F1C40F]/50 rounded-lg max-w-md w-full p-6 cell-inset shadow-2xl"
    >
      <!-- ヘッダー -->
      <div class="flex items-center justify-between border-b border-[#30363D] pb-4 mb-5">
        <div class="flex items-center gap-2.5">
          <LockIcon class="w-5 h-5 text-[#F1C40F] crt-glow-amber" />
          <h2 class="text-base font-mono-crt uppercase text-[#F1C40F] tracking-wider">
            PRIVATE MATCH // PASSPHRASE
          </h2>
        </div>
        <button
          class="text-gray-400 hover:text-white transition"
          data-testid="close-private-modal-x"
          type="button"
          @click='$emit("close")'
        >
          <XIcon class="w-5 h-5" />
        </button>
      </div>

      <p class="text-xs text-gray-400 font-sans mb-4 leading-relaxed">
        対戦相手と共有する合言葉を入力してください。同じ合言葉を入力したプレイヤー同士で対戦ルームが確立されます。
      </p>

      <!-- 合言葉入力フィールド -->
      <div class="mb-4">
        <label class="block text-xs font-mono-crt text-gray-400 uppercase tracking-widest mb-2">
          Room Passphrase
        </label>
        <div class="flex items-center gap-2">
          <input
            v-model="passphrase"
            class="flex-grow bg-[#0D1117] border border-[#30363D] focus:border-[#F1C40F] rounded px-3 py-2 text-base font-mono-crt text-[#F0F6FC] focus:outline-none focus:ring-1 focus:ring-[#F1C40F]"
            data-testid="passphrase-input"
            maxlength="24"
            placeholder="例: alpha-01"
            type="text"
            @input="errorMessage = null"
            @keyup.enter="handleSubmit"
          />
          <button
            class="p-2.5 bg-[#0D1117] hover:bg-[#30363D] border border-[#30363D] hover:border-[#F1C40F] rounded text-gray-300 hover:text-[#F1C40F] transition"
            data-testid="generate-passphrase-btn"
            title="ランダムな合言葉を生成"
            type="button"
            @click="generatePassphrase"
          >
            <DicesIcon class="w-4 h-4" />
          </button>
        </div>
        <p
          v-if="errorMessage"
          class="mt-2 text-xs font-mono-crt text-[#E74C3C]"
          data-testid="passphrase-error"
        >
          [ERROR] {{ errorMessage }}
        </p>
        <p class="mt-1.5 text-[11px] font-mono-crt text-gray-500">
          3〜24文字（英数字・ハイフン・アンダースコア）
        </p>
      </div>

      <!-- アクションボタン -->
      <div class="flex items-center justify-end gap-3 mt-6 pt-4 border-t border-[#30363D]">
        <button
          class="px-4 py-2 bg-gray-800 hover:bg-gray-700 border border-gray-600 rounded text-xs font-mono-crt text-gray-300 transition"
          data-testid="cancel-private-modal-btn"
          type="button"
          @click='$emit("close")'
        >
          CANCEL
        </button>
        <button
          class="px-5 py-2 bg-[#F1C40F]/20 hover:bg-[#F1C40F]/30 border border-[#F1C40F] rounded text-xs font-mono-crt font-bold text-[#F1C40F] transition crt-glow-amber"
          data-testid="join-private-room-btn"
          type="button"
          @click="handleSubmit"
        >
          部屋を作る / 参加する
        </button>
      </div>
    </div>
  </div>
</template>
