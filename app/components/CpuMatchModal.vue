<script setup lang="ts">
import { Cpu as CpuIcon, X as XIcon } from "@lucide/vue";
import { CPU_PROFILES, type CpuDifficulty } from "../../shared/cpuPlayer";

const emit = defineEmits<{
  (e: "select", difficulty: CpuDifficulty): void;
  (e: "close"): void;
}>();

const difficulties: CpuDifficulty[] = ["easy", "normal", "hard"];

const badgeColor = (difficulty: CpuDifficulty) => {
  switch (difficulty) {
    case "easy":
      return "text-[#3FB950] border-[#3FB950]/50 hover:border-[#3FB950]";
    case "normal":
      return "text-[#58A6FF] border-[#58A6FF]/50 hover:border-[#58A6FF]";
    case "hard":
      return "text-[#E74C3C] border-[#E74C3C]/50 hover:border-[#E74C3C]";
  }
};
</script>

<template>
  <div
    class="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
    data-testid="cpu-match-modal"
  >
    <div
      class="bg-[#161B22] border border-[#3FB950]/50 rounded-lg max-w-md w-full p-6 cell-inset shadow-2xl"
    >
      <!-- ヘッダー -->
      <div class="flex items-center justify-between border-b border-[#30363D] pb-4 mb-5">
        <div class="flex items-center gap-2.5">
          <CpuIcon class="w-5 h-5 text-[#3FB950] crt-glow-green" />
          <h2 class="text-base font-mono-crt uppercase text-[#3FB950] tracking-wider">
            CPU SIMULATION // SELECT AI
          </h2>
        </div>
        <button
          type="button"
          class="text-gray-400 hover:text-white transition"
          data-testid="close-cpu-modal-x"
          @click="emit('close')"
        >
          <XIcon class="w-5 h-5" />
        </button>
      </div>

      <p class="text-xs text-gray-400 font-sans mb-4 leading-relaxed">
        対戦する AI オペレーターの難易度を選択してください。オフライン・非ランク戦で即座に訓練を開始できます。
      </p>

      <!-- 難易度選択ボタン -->
      <div class="flex flex-col gap-3">
        <button
          v-for="diff in difficulties"
          :key="diff"
          type="button"
          class="w-full flex items-center justify-between p-3.5 bg-[#0D1117] hover:bg-[#30363D] border rounded-lg transition duration-200 text-left cell-outset"
          :class="badgeColor(diff)"
          :data-testid="`cpu-diff-${diff}`"
          @click="emit('select', diff)"
        >
          <span class="block">
            <span class="block text-sm font-bold font-mono-crt uppercase">
              {{ CPU_PROFILES[diff].label }} — {{ CPU_PROFILES[diff].name }}
            </span>
            <span class="block text-xs text-gray-400 font-sans mt-0.5">
              {{ CPU_PROFILES[diff].description }}
            </span>
          </span>
          <span class="text-sm font-mono-crt ml-2">
            ▶
          </span>
        </button>
      </div>

      <!-- キャンセル -->
      <div class="flex justify-end mt-6 pt-4 border-t border-[#30363D]">
        <button
          type="button"
          class="px-4 py-2 bg-gray-800 hover:bg-gray-700 border border-gray-600 rounded text-xs font-mono-crt text-gray-300 transition"
          data-testid="cancel-cpu-modal-btn"
          @click="emit('close')"
        >
          CANCEL
        </button>
      </div>
    </div>
  </div>
</template>
