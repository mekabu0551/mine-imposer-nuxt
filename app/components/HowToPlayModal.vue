<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted } from "vue";
import {
  CircleHelp as CircleHelpIcon,
  ChevronLeft as ChevronLeftIcon,
  ChevronRight as ChevronRightIcon,
  X as XIcon,
  Check as CheckIcon,
  BookOpen as BookOpenIcon,
} from "@lucide/vue";
import { BOARD_SIZE, DEFAULT_BOMB_COUNT, TURN_DURATION_MS } from "../../shared/game";

interface GuidePoint {
  badge: string;
  badgeColorClass: string;
  text: string;
}

interface GuideStep {
  id: string;
  tabLabel: string;
  title: string;
  subtitle: string;
  image: string;
  imageAlt: string;
  caption: string;
  points: GuidePoint[];
}

const emit = defineEmits<{
  (e: "close"): void;
}>();

const turnSeconds = TURN_DURATION_MS / 1000;

const steps: GuideStep[] = [
  {
    id: "overview",
    tabLabel: "01 基本ルール",
    title: "共有盤面の見方と基本ルール",
    subtitle: `${BOARD_SIZE}×${BOARD_SIZE} の共有フィールドに潜む ${DEFAULT_BOMB_COUNT} 個の爆弾を見極める`,
    image: "/images/how-to-play/step1-overview.png",
    imageAlt: "対戦画面の全体構成（上部HUD・13×13盤面・下部操作バー）",
    caption: "上部HUDでライフ・スコア・残り時間を確認し、中央の共有盤面を開け合います。",
    points: [
      {
        badge: "盤面",
        badgeColorClass: "bg-[#58A6FF]/15 text-[#58A6FF] border-[#58A6FF]/40",
        text: `共有の ${BOARD_SIZE}×${BOARD_SIZE} 盤面（爆弾 ${DEFAULT_BOMB_COUNT} 個）を2人のプレイヤーが交互にターン制で開け合います。`,
      },
      {
        badge: "ライフ",
        badgeColorClass: "bg-[#E74C3C]/15 text-[#E74C3C] border-[#E74C3C]/40",
        text: "初期ライフは各自 ❤️×3。上部の HUD で自分（YOU）と相手（RIVAL）の残ライフ・スコアを確認できます。",
      },
      {
        badge: "初手安全",
        badgeColorClass: "bg-[#3FB950]/15 text-[#3FB950] border-[#3FB950]/40",
        text: "試合の最初の1マス目は周囲3×3に爆弾が配置されない安全保証があり、必ず複数マスが連鎖オープンします。",
      },
    ],
  },
  {
    id: "turn-score",
    tabLabel: "02 ターンと得点",
    title: `${turnSeconds}秒ターンと連続スコア加算`,
    subtitle: "制限時間内に安全なマスを素早く連続開封してリードを広げよう",
    image: "/images/how-to-play/step2-turn-score.png",
    imageAlt: "自分のターン（緑枠）で複数マスを連続開封してスコアが加算された画面",
    caption: "自分のターンは盤面枠が緑に点灯。残り時間が3秒以下になると警告演出が入ります。",
    points: [
      {
        badge: "連続開封",
        badgeColorClass: "bg-[#3FB950]/15 text-[#3FB950] border-[#3FB950]/40",
        text: `1ターンの制限時間は ${turnSeconds}秒。安全なマスを開けた後もターンは続き、時間内なら何個でも連続で開けられます。`,
      },
      {
        badge: "+1 PTS",
        badgeColorClass: "bg-[#58A6FF]/15 text-[#58A6FF] border-[#58A6FF]/40",
        text: "直接クリック／タップして開けた安全マス1つにつき +1 PTS（空白連鎖で自動開封されたマスは0点）。",
      },
      {
        badge: "時間切れ",
        badgeColorClass: "bg-[#F1C40F]/15 text-[#F1C40F] border-[#F1C40F]/40",
        text: `1マス以上開けていれば時間切れでそのままターン交代。1ターン中に1度も開けずに時間切れになるとライフ -1 のペナルティ！`,
      },
    ],
  },
  {
    id: "flag-bomb",
    tabLabel: "03 フラッグと爆弾",
    title: "秘密のフラッグ設置と爆弾ダメージ",
    subtitle: "数字から爆弾の位置を推理し、🚩 でマーキングして誤爆を防ごう",
    image: "/images/how-to-play/step3-flag-bomb.png",
    imageAlt: "盤面にフラッグが設置され、爆弾被弾でライフが減少し相手ターンに移行した画面",
    caption:
      "🚩 フラッグは自分専用。爆弾 💥 を踏むとライフが減り、即座に相手のターン（赤枠）へ交代します。",
    points: [
      {
        badge: "🚩 非公開",
        badgeColorClass: "bg-[#F1C40F]/15 text-[#F1C40F] border-[#F1C40F]/40",
        text: "数字は周囲8マスの爆弾数。右クリック（スマホは画面下部の「🚩 FLAG」切替タップ）でフラッグを設置でき、フラッグは自分だけに見えて相手には表示されません。",
      },
      {
        badge: "💥 被弾",
        badgeColorClass: "bg-[#E74C3C]/15 text-[#E74C3C] border-[#E74C3C]/40",
        text: "爆弾マスを開けてしまうと爆発し、ライフ -1 ＆その場でターンが強制終了します。",
      },
      {
        badge: "誤爆防止",
        badgeColorClass: "bg-[#58A6FF]/15 text-[#58A6FF] border-[#58A6FF]/40",
        text: "画面下部の「OPEN: SINGLE / DOUBLE」で、1回タップ開封と2回タップ（確認付き）開封をいつでも切り替えられます。",
      },
    ],
  },
  {
    id: "victory-modes",
    tabLabel: "04 勝利条件とモード",
    title: "勝利条件と3つの対戦モード",
    subtitle: "ノックアウトかスコア勝負で勝利を掴もう。まずは CPU 戦での練習もおすすめ",
    image: "/images/how-to-play/step4-modes.png",
    imageAlt: "ホーム画面の操作設定（SINGLE/DOUBLE）と3つの対戦モード選択パネル",
    caption: "ホーム画面から操作方法の設定と、3種類の対戦モードを選択できます。",
    points: [
      {
        badge: "勝利条件",
        badgeColorClass: "bg-[#3FB950]/15 text-[#3FB950] border-[#3FB950]/40",
        text: "①相手のライフを 0 にする（ノックアウト勝利）\n②すべての安全マスが開かれた時点でスコアが相手より高い",
      },
      {
        badge: "対人戦",
        badgeColorClass: "bg-[#58A6FF]/15 text-[#58A6FF] border-[#58A6FF]/40",
        text: "Random Match はオンラインの相手とレート戦、Private Match は合言葉を共有して特定の相手と対戦できます。",
      },
      {
        badge: "CPU Match",
        badgeColorClass: "bg-[#F1C40F]/15 text-[#F1C40F] border-[#F1C40F]/40",
        text: "3段階の AI とオフラインで練習可能。操作設定（SINGLE / DOUBLE）も左パネルから変更できます。",
      },
    ],
  },
];

interface MiniCell {
  label: string;
  cellClass: string;
}

interface BasicsLesson {
  id: string;
  stepTag: string;
  title: string;
  description: string;
  cells: MiniCell[];
}

const basicsLessons: BasicsLesson[] = [
  {
    id: "numbers",
    stepTag: "BASIC 01",
    title: "数字 ＝ 周囲8マスの爆弾の数",
    description:
      "開けたマスの数字は、上下左右とななめの「周囲8マス」に隠れている爆弾の合計数です。数字がない空白マスは周囲に爆弾が 0 個で、自動で広がります。",
    cells: [
      { label: "", cellClass: "bg-[#21262D] border-[#58A6FF]/50" },
      { label: "", cellClass: "bg-[#21262D] border-[#58A6FF]/50" },
      { label: "💥", cellClass: "bg-[#E74C3C]/25 border-[#E74C3C] text-[#E74C3C]" },
      { label: "", cellClass: "bg-[#21262D] border-[#58A6FF]/50" },
      {
        label: "1",
        cellClass: "bg-[#0D1117] border-[#58A6FF] text-[#58A6FF] ring-1 ring-[#58A6FF]",
      },
      { label: "", cellClass: "bg-[#21262D] border-[#58A6FF]/50" },
      { label: "", cellClass: "bg-[#21262D] border-[#58A6FF]/50" },
      { label: "", cellClass: "bg-[#21262D] border-[#58A6FF]/50" },
      { label: "", cellClass: "bg-[#21262D] border-[#58A6FF]/50" },
    ],
  },
  {
    id: "deduce-bomb",
    stepTag: "BASIC 02",
    title: "残りマス数 ＝ 数字 なら爆弾確定",
    description:
      "「1」のまわりに未開封マスが 1 つだけ残っているなら、そのマスは確実に爆弾です！🚩フラッグを立てて間違えて開けないよう目印をつけましょう。",
    cells: [
      { label: "", cellClass: "bg-[#0D1117] border-[#21262D]" },
      { label: "", cellClass: "bg-[#0D1117] border-[#21262D]" },
      { label: "", cellClass: "bg-[#0D1117] border-[#21262D]" },
      { label: "", cellClass: "bg-[#0D1117] border-[#21262D]" },
      { label: "1", cellClass: "bg-[#0D1117] border-[#58A6FF]/60 text-[#58A6FF]" },
      { label: "1", cellClass: "bg-[#0D1117] border-[#21262D] text-[#58A6FF]" },
      { label: "", cellClass: "bg-[#0D1117] border-[#21262D]" },
      { label: "1", cellClass: "bg-[#0D1117] border-[#21262D] text-[#58A6FF]" },
      {
        label: "🚩",
        cellClass: "bg-[#F1C40F]/20 border-[#F1C40F] text-[#F1C40F] ring-1 ring-[#F1C40F]",
      },
    ],
  },
  {
    id: "deduce-safe",
    stepTag: "BASIC 03",
    title: "爆弾の数だけ 🚩 が揃えば残りは安全",
    description:
      "「1」の周囲にすでに爆弾（🚩）が 1 つ見つかっているなら、その「1」に隣接する残りの未開封マス（✓）はすべて安全！どんどん開けてスコアを稼ぎましょう。",
    cells: [
      { label: "🚩", cellClass: "bg-[#F1C40F]/20 border-[#F1C40F] text-[#F1C40F]" },
      { label: "1", cellClass: "bg-[#0D1117] border-[#21262D] text-[#58A6FF]" },
      { label: "✓", cellClass: "bg-[#3FB950]/20 border-[#3FB950] text-[#3FB950]" },
      { label: "1", cellClass: "bg-[#0D1117] border-[#21262D] text-[#58A6FF]" },
      { label: "1", cellClass: "bg-[#0D1117] border-[#58A6FF]/60 text-[#58A6FF]" },
      { label: "✓", cellClass: "bg-[#3FB950]/20 border-[#3FB950] text-[#3FB950]" },
      { label: "", cellClass: "bg-[#0D1117] border-[#21262D]" },
      { label: "", cellClass: "bg-[#0D1117] border-[#21262D]" },
      { label: "", cellClass: "bg-[#0D1117] border-[#21262D]" },
    ],
  },
];

const currentStepIndex = ref(0);
const showMinesweeperBasics = ref(false);
const currentStep = computed(() => steps[currentStepIndex.value]);
const isFirstStep = computed(() => currentStepIndex.value === 0);
const isLastStep = computed(() => currentStepIndex.value === steps.length - 1);

const goToStep = (index: number) => {
  if (index >= 0 && index < steps.length) {
    showMinesweeperBasics.value = false;
    currentStepIndex.value = index;
  }
};

const toggleMinesweeperBasics = () => {
  showMinesweeperBasics.value = !showMinesweeperBasics.value;
};

const prevStep = () => {
  if (!isFirstStep.value) {
    currentStepIndex.value -= 1;
  }
};

const nextStep = () => {
  if (!isLastStep.value) {
    currentStepIndex.value += 1;
  }
};

const handleKeydown = (e: KeyboardEvent) => {
  if (e.key === "Escape") {
    emit("close");
  } else if (showMinesweeperBasics.value) {
    return;
  } else if (e.key === "ArrowRight") {
    nextStep();
  } else if (e.key === "ArrowLeft") {
    prevStep();
  }
};

onMounted(() => {
  window.addEventListener("keydown", handleKeydown);
});

onUnmounted(() => {
  window.removeEventListener("keydown", handleKeydown);
});
</script>

<template>
  <div
    aria-labelledby="how-to-play-title"
    aria-modal="true"
    class="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-md"
    data-testid="how-to-play-backdrop"
    role="dialog"
    @click.self="emit('close')"
  >
    <div
      class="w-full max-w-4xl bg-[#161B22] border-2 border-[#58A6FF]/50 rounded-xl p-4 sm:p-6 shadow-2xl relative overflow-hidden font-sans cell-inset max-h-[92vh] flex flex-col"
      data-testid="how-to-play-modal"
    >
      <!-- ヘッダー -->
      <div
        class="flex items-center justify-between border-b border-[#30363D] pb-3 mb-4 font-mono-crt text-xs text-gray-400 gap-2"
      >
        <div class="flex items-center gap-2 min-w-0">
          <CircleHelpIcon class="w-4 h-4 text-[#58A6FF] crt-glow shrink-0" />
          <span class="text-[#58A6FF] font-bold tracking-wider truncate">
            HOW TO PLAY // FIELD MANUAL
          </span>
        </div>
        <button
          type="button"
          class="text-gray-400 hover:text-white px-2.5 py-1 bg-gray-800/80 hover:bg-gray-700 rounded border border-gray-600 transition flex items-center gap-1 shrink-0"
          data-testid="close-how-to-play-btn"
          @click="emit('close')"
        >
          <XIcon class="w-3.5 h-3.5" />
          <span>CLOSE</span>
        </button>
      </div>

      <!-- ステップ切替タブ -->
      <div
        aria-label="遊び方ステップ"
        class="grid grid-cols-2 sm:grid-cols-4 gap-1.5 mb-3"
        role="tablist"
      >
        <button
          v-for="(step, idx) in steps"
          :key="step.id"
          type="button"
          role="tab"
          :aria-selected="!showMinesweeperBasics && currentStepIndex === idx"
          :data-testid="`how-to-play-step-tab-${idx}`"
          class="px-2.5 py-2 rounded border text-xs font-mono-crt font-bold transition text-center truncate"
          :class="!showMinesweeperBasics && currentStepIndex === idx
            ? 'bg-[#58A6FF]/20 border-[#58A6FF] text-[#58A6FF] crt-glow'
            : 'bg-[#0D1117] border-[#30363D] text-gray-400 hover:border-gray-500 hover:text-gray-200'"
          @click="goToStep(idx)"
        >
          {{ step.tabLabel }}
        </button>
      </div>

      <!-- 初心者向け：マインスイーパー基礎ガイド切替バー（知っている人はスキップ可能） -->
      <div class="mb-4">
        <button
          type="button"
          class="w-full px-3 py-2 rounded-lg border text-xs transition flex items-center justify-between gap-2"
          :class="showMinesweeperBasics
            ? 'bg-[#F1C40F]/15 border-[#F1C40F] text-[#F1C40F]'
            : 'bg-[#0D1117]/80 hover:bg-[#0D1117] border-[#30363D] hover:border-[#F1C40F]/60 text-gray-300 hover:text-[#F1C40F]'"
          :aria-expanded="showMinesweeperBasics"
          data-testid="toggle-minesweeper-basics-btn"
          @click="toggleMinesweeperBasics"
        >
          <span class="flex items-center gap-2 min-w-0 text-left">
            <BookOpenIcon class="w-4 h-4 text-[#F1C40F] shrink-0" />
            <span class="truncate">
              <strong class="font-bold text-[#F1C40F]">マインスイーパーが初めての方へ</strong>
              <span class="text-gray-400 ml-1.5 hidden sm:inline">
                （知っている方は読まずにOK・数字の見方と推理のコツ）
              </span>
            </span>
          </span>
          <span class="font-mono-crt text-[11px] shrink-0 font-bold">
            {{ showMinesweeperBasics ? "✕ 閉じる" : "基礎を見る ▸" }}
          </span>
        </button>
      </div>

      <!-- スクロール可能なメインコンテンツ -->
      <div
        v-if="showMinesweeperBasics"
        class="overflow-y-auto pr-1 flex-1 space-y-4"
        data-testid="minesweeper-basics-panel"
      >
        <div>
          <h2
            id="how-to-play-title"
            class="text-lg sm:text-xl font-bold text-[#F1C40F] tracking-wide"
          >
            マインスイーパーの基本（3ステップ図解）
          </h2>
          <p class="text-xs sm:text-sm text-gray-400 mt-1">
            数字を手がかりに「爆弾のあるマス」を避けて、「安全なマス」だけを開けていくパズルゲームです。
          </p>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-3 gap-3">
          <article
            v-for="lesson in basicsLessons"
            :key="lesson.id"
            class="bg-[#0D1117] border border-[#30363D] rounded-lg p-3.5 flex flex-col gap-3"
          >
            <div class="flex items-center justify-between">
              <span
                class="px-2 py-0.5 rounded border border-[#F1C40F]/40 bg-[#F1C40F]/10 text-[#F1C40F] text-[10px] font-mono-crt font-bold"
              >
                {{ lesson.stepTag }}
              </span>
            </div>

            <!-- 3x3 ミニ盤面図解 -->
            <div class="flex justify-center py-1">
              <div
                aria-hidden="true"
                class="grid grid-cols-3 gap-1 p-1.5 bg-[#161B22] border border-[#30363D] rounded"
              >
                <div
                  v-for="(cell, cIdx) in lesson.cells"
                  :key="`${lesson.id}-cell-${cIdx}`"
                  class="w-9 h-9 rounded-[2px] border flex items-center justify-center font-mono-crt text-sm font-bold"
                  :class="cell.cellClass"
                >
                  {{ cell.label }}
                </div>
              </div>
            </div>

            <div>
              <h3 class="text-sm font-bold text-[#F0F6FC] mb-1">
                {{ lesson.title }}
              </h3>
              <p class="text-xs text-gray-300 leading-relaxed">
                {{ lesson.description }}
              </p>
            </div>
          </article>
        </div>

        <div
          class="bg-[#58A6FF]/10 border border-[#58A6FF]/30 rounded-lg p-3 text-xs text-gray-200 leading-relaxed"
        >
          <span class="font-mono-crt font-bold text-[#58A6FF] mr-1.5">TIP:</span>
          最初は「1」のカド（端）から探すと爆弾を見つけやすいです。分からない場所を勘で開けるより、確実に安全なマス（✓）を連続で開けてスコアを稼ぐのが勝利の近道！
        </div>
      </div>

      <div v-else class="overflow-y-auto pr-1 flex-1 space-y-4">
        <!-- ステップタイトル -->
        <div>
          <h2
            id="how-to-play-title"
            class="text-lg sm:text-xl font-bold text-[#F0F6FC] tracking-wide"
          >
            {{ currentStep.title }}
          </h2>
          <p class="text-xs sm:text-sm text-gray-400 mt-1">
            {{ currentStep.subtitle }}
          </p>
        </div>

        <!-- デスクトップは左:画像 / 右:ポイント解説の2カラム、モバイルは縦並び -->
        <div class="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
          <!-- スクリーンショットプレビュー -->
          <div
            class="md:col-span-7 bg-[#0D1117] border border-[#30363D] rounded-lg p-2 sm:p-3 flex flex-col items-center"
          >
            <img
              :src="currentStep.image"
              :alt="currentStep.imageAlt"
              class="w-full max-h-[300px] md:max-h-[420px] object-contain rounded border border-[#21262D]"
              data-testid="how-to-play-image"
            />
            <p class="mt-2 text-[11px] sm:text-xs text-gray-400 text-center leading-relaxed">
              {{ currentStep.caption }}
            </p>
          </div>

          <!-- ポイント解説リスト -->
          <ul class="md:col-span-5 space-y-2.5">
            <li
              v-for="(point, idx) in currentStep.points"
              :key="`${currentStep.id}-point-${idx}`"
              class="bg-[#0D1117]/90 border border-[#30363D] rounded-lg p-3 flex flex-col gap-1.5"
            >
              <span
                class="self-start px-2 py-0.5 rounded border text-[11px] font-mono-crt font-bold"
                :class="point.badgeColorClass"
              >
                {{ point.badge }}
              </span>
              <span
                class="text-xs sm:text-[13px] text-gray-200 leading-relaxed whitespace-pre-line"
                :data-testid="`how-to-play-point-text-${idx}`"
              >
                {{ point.text }}
              </span>
            </li>
          </ul>
        </div>
      </div>

      <!-- フッターナビゲーション -->
      <div
        v-if="showMinesweeperBasics"
        class="mt-4 pt-3 border-t border-[#30363D] flex items-center justify-between gap-2 font-mono-crt"
      >
        <button
          type="button"
          class="px-4 py-2 bg-[#58A6FF]/20 hover:bg-[#58A6FF]/30 border border-[#58A6FF] rounded text-xs font-bold text-[#58A6FF] transition flex items-center gap-1 crt-glow"
          data-testid="back-to-rules-btn"
          @click="showMinesweeperBasics = false"
        >
          <ChevronLeftIcon class="w-4 h-4" />
          <span>対戦ルールの説明に戻る</span>
        </button>
        <button
          type="button"
          class="px-4 py-2 bg-[#0D1117] hover:bg-[#30363D] border border-[#30363D] rounded text-xs font-bold text-gray-300 hover:text-white transition"
          @click="emit('close')"
        >
          閉じる
        </button>
      </div>
      <div
        v-else
        class="mt-4 pt-3 border-t border-[#30363D] flex items-center justify-between gap-2 font-mono-crt"
      >
        <button
          type="button"
          class="px-3 sm:px-4 py-2 rounded border text-xs font-bold transition flex items-center gap-1"
          :class="isFirstStep
            ? 'bg-[#0D1117] border-[#30363D] text-gray-600 cursor-not-allowed'
            : 'bg-[#0D1117] hover:bg-[#30363D] border-[#30363D] hover:border-[#58A6FF] text-gray-300 hover:text-white'"
          :disabled="isFirstStep"
          data-testid="how-to-play-prev-btn"
          @click="prevStep"
        >
          <ChevronLeftIcon class="w-4 h-4" />
          <span>前へ</span>
        </button>

        <span class="text-xs text-gray-400 tracking-widest">
          {{ currentStepIndex + 1 }} / {{ steps.length }}
        </span>

        <button
          v-if="!isLastStep"
          type="button"
          class="px-4 sm:px-5 py-2 bg-[#58A6FF]/20 hover:bg-[#58A6FF]/30 border border-[#58A6FF] rounded text-xs font-bold text-[#58A6FF] transition flex items-center gap-1 crt-glow"
          data-testid="how-to-play-next-btn"
          @click="nextStep"
        >
          <span>次へ</span>
          <ChevronRightIcon class="w-4 h-4" />
        </button>
        <button
          v-else
          type="button"
          class="px-4 sm:px-5 py-2 bg-[#3FB950]/20 hover:bg-[#3FB950]/30 border border-[#3FB950] rounded text-xs font-bold text-[#3FB950] transition flex items-center gap-1 crt-glow-green"
          data-testid="how-to-play-finish-btn"
          @click="emit('close')"
        >
          <CheckIcon class="w-4 h-4" />
          <span>理解した</span>
        </button>
      </div>
    </div>
  </div>
</template>
