<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { Cpu as CpuIcon, Dices as DicesIcon, X as XIcon } from "@lucide/vue";
import { CPU_PROFILES, type CpuDifficulty, type CpuTurnOrder } from "../../shared/cpuPlayer";

const { initialTurnOrder = "first" } = defineProps<{
  initialTurnOrder?: CpuTurnOrder;
}>();

const emit = defineEmits<{
  (e: "select", difficulty: CpuDifficulty, turnOrder: CpuTurnOrder): void;
  (e: "close"): void;
}>();

const selectedTurnOrder = ref<CpuTurnOrder>(initialTurnOrder);

watch(
  () => initialTurnOrder,
  (val) => {
    selectedTurnOrder.value = val;
  },
);

const difficulties: CpuDifficulty[] = ["easy", "normal", "hard"];

const turnOrderOptions: {
  value: CpuTurnOrder;
  label: string;
  sublabel: string;
  description: string;
  activeClass: string;
}[] = [
  {
    value: "first",
    label: "先攻",
    sublabel: "FIRST",
    description: "あなたが1ターン目（先攻）で開始します。",
    activeClass: "bg-[#3FB950]/20 border-[#3FB950] text-[#3FB950] crt-glow-green",
  },
  {
    value: "second",
    label: "後攻",
    sublabel: "SECOND",
    description: "CPU が1ターン目（先攻）で開始します。",
    activeClass: "bg-[#F1C40F]/20 border-[#F1C40F] text-[#F1C40F] crt-glow-amber",
  },
  {
    value: "random",
    label: "ランダム",
    sublabel: "RANDOM",
    description: "先攻・後攻をランダムに決定して開始します。",
    activeClass: "bg-[#58A6FF]/20 border-[#58A6FF] text-[#58A6FF]",
  },
];

const selectedTurnOrderDescription = computed(() => {
  return turnOrderOptions.find((opt) => opt.value === selectedTurnOrder.value)?.description ?? "";
});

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
        先攻・後攻と AI オペレーターの難易度を選択してください。オフライン・非ランク戦で即座に訓練を開始できます。
      </p>

      <!-- 先攻・後攻選択 -->
      <div class="mb-5">
        <div class="text-[11px] font-mono-crt text-gray-400 uppercase tracking-widest mb-2">
          TURN ORDER // 先攻・後攻
        </div>
        <div class="grid grid-cols-3 gap-2" data-testid="cpu-turn-order-group">
          <button
            v-for="opt in turnOrderOptions"
            :key="opt.value"
            type="button"
            class="flex flex-col items-center justify-center py-2.5 px-2 rounded-lg border font-mono-crt transition duration-200 cell-outset"
            :class="selectedTurnOrder === opt.value
              ? opt.activeClass
              : 'bg-[#0D1117] border-[#30363D] text-gray-400 hover:text-gray-200 hover:border-gray-500'"
            :aria-pressed="selectedTurnOrder === opt.value"
            :data-testid="`cpu-order-${opt.value}`"
            @click="selectedTurnOrder = opt.value"
          >
            <span class="flex items-center gap-1 text-xs font-bold">
              <DicesIcon v-if="opt.value === 'random'" class="w-3.5 h-3.5" />
              {{ opt.label }}
            </span>
            <span class="text-[10px] tracking-wider opacity-80 mt-0.5">
              {{ opt.sublabel }}
            </span>
          </button>
        </div>
        <p
          class="mt-1.5 text-[11px] text-gray-400 font-sans"
          data-testid="cpu-turn-order-description"
        >
          {{ selectedTurnOrderDescription }}
        </p>
      </div>

      <!-- 難易度選択ボタン -->
      <div class="text-[11px] font-mono-crt text-gray-400 uppercase tracking-widest mb-2">
        AI DIFFICULTY // 難易度を選択して開始
      </div>
      <div class="flex flex-col gap-3">
        <button
          v-for="diff in difficulties"
          :key="diff"
          type="button"
          class="w-full flex items-center justify-between p-3.5 bg-[#0D1117] hover:bg-[#30363D] border rounded-lg transition duration-200 text-left cell-outset"
          :class="badgeColor(diff)"
          :data-testid="`cpu-diff-${diff}`"
          @click="emit('select', diff, selectedTurnOrder)"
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
