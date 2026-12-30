<script setup lang="ts">
import { ref, nextTick } from "vue";
import { useUser } from "../composables/useUser";
import { useSound } from "../composables/useSound";
import { useSettings } from "../composables/useSettings";
import { BOARD_SIZE } from "../../shared/game";
import {
  User as UserIcon,
  Edit3 as Edit3Icon,
  Save as SaveIcon,
  Trophy as TrophyIcon,
  Swords as SwordsIcon,
  ShieldAlert as ShieldAlertIcon,
  Lock as LockIcon,
  Cpu as CpuIcon,
  Volume2 as Volume2Icon,
  VolumeX as VolumeXIcon,
  CircleHelp as CircleHelpIcon,
} from "@lucide/vue";

withDefaults(
  defineProps<{
    onlineCount?: number | null;
    searchingCount?: number;
  }>(),
  {
    onlineCount: null,
    searchingCount: 0,
  },
);

defineEmits<{
  (e: "select-mode", mode: "random" | "private" | "cpu"): void;
  (e: "open-profile"): void;
  (e: "open-leaderboard"): void;
  (e: "open-how-to-play"): void;
}>();

const { user, updateUsername } = useUser();
const { isMuted, toggleMute } = useSound();
const { openCellMode, setOpenCellMode } = useSettings();

const isEditing = ref(false);
const editName = ref("");
const usernameInput = ref<HTMLInputElement | null>(null);

const startEdit = async () => {
  editName.value = user.value.username;
  isEditing.value = true;
  await nextTick();
  usernameInput.value?.focus();
};

const saveEdit = () => {
  const cleanName = editName.value.trim();
  if (cleanName) {
    updateUsername(cleanName);
    isEditing.value = false;
  }
};

const cancelEdit = () => {
  isEditing.value = false;
};
</script>

<template>
  <div
    class="min-h-screen flex flex-col justify-between p-4 sm:p-6 bg-[#0D1117] crt-screen select-none text-[#F0F6FC] font-sans overflow-x-hidden"
  >
    <!-- ヘッダー / タイトル -->
    <header class="text-center py-4 sm:py-6 border-b border-[#30363D]">
      <h1
        class="text-3xl md:text-5xl font-extrabold tracking-wider text-[#58A6FF] crt-glow uppercase mb-2"
      >
        Mine Imposer
      </h1>
      <p class="text-xs md:text-sm font-mono-crt text-[#F1C40F] tracking-widest uppercase">
        [ SYSTEM OPERATIONAL - BOMB DISPOSAL TERMINAL ]
      </p>
      <div class="mt-3 flex items-center justify-center gap-3 flex-wrap">
        <div
          class="inline-flex items-center gap-2 px-3 py-1 bg-[#161B22] border border-[#30363D] rounded-full text-xs font-mono-crt"
          data-testid="online-players-badge"
        >
          <span
            class="w-2 h-2 rounded-full"
            :class="onlineCount !== null ? 'bg-[#3FB950] animate-pulse' : 'bg-gray-600'"
          />
          <span class="text-gray-400">
            ONLINE:
          </span>
          <span class="font-bold text-[#3FB950]" data-testid="online-players-count">
            {{ onlineCount !== null ? onlineCount : "--" }}
          </span>
        </div>
        <div
          v-if="searchingCount > 0"
          class="inline-flex items-center gap-2 px-3 py-1 bg-[#161B22] border border-[#F1C40F]/50 rounded-full text-xs font-mono-crt text-[#F1C40F]"
          data-testid="searching-players-badge"
        >
          <span class="w-2 h-2 rounded-full bg-[#F1C40F] animate-pulse" />
          <span>
            QUEUE: {{ searchingCount }}
          </span>
        </div>
        <button
          type="button"
          aria-label="遊び方を見る"
          class="inline-flex items-center gap-1.5 px-3 py-1 bg-[#161B22] hover:bg-[#58A6FF]/15 border border-[#58A6FF]/50 hover:border-[#58A6FF] rounded-full text-xs font-mono-crt text-[#58A6FF] transition duration-200 hover:crt-glow"
          data-testid="open-how-to-play-btn"
          title="遊び方 / HOW TO PLAY"
          @click="$emit('open-how-to-play')"
        >
          <CircleHelpIcon class="w-4 h-4 shrink-0" />
          <span class="font-bold">遊び方</span>
        </button>
      </div>
    </header>
    <!-- メインコンテンツ -->
    <main
      class="flex-grow flex flex-col md:flex-row justify-center items-stretch gap-5 sm:gap-8 max-w-5xl mx-auto w-full my-5 sm:my-8"
    >
      <!-- 左パネル: ユーザープロフィール -->
      <section
        class="flex-1 bg-[#161B22] border border-[#30363D] rounded-lg p-4 sm:p-6 flex flex-col justify-between cell-inset min-w-0"
      >
        <div>
          <div
            class="flex flex-wrap items-center justify-between gap-2 border-b border-[#30363D] pb-4 mb-6"
          >
            <div class="flex items-center gap-2.5 sm:gap-3">
              <UserIcon class="w-5 h-5 sm:w-6 sm:h-6 text-[#58A6FF] crt-glow shrink-0" />
              <h2
                class="text-base sm:text-lg font-mono-crt uppercase text-[#58A6FF] tracking-wider"
              >
                Operator Profile
              </h2>
            </div>
            <div class="flex flex-wrap items-center gap-1.5 sm:gap-2">
              <button
                type="button"
                class="px-2.5 py-1 bg-[#0D1117] hover:bg-[#30363D] border border-[#30363D] hover:border-[#58A6FF] rounded text-xs font-mono-crt transition flex items-center gap-1"
                :class="isMuted ? 'text-gray-500' : 'text-[#58A6FF]'"
                :aria-pressed="isMuted"
                data-testid="home-sound-toggle-btn"
                title="Toggle BGM & Sound Effects"
                @click="toggleMute"
              >
                <VolumeXIcon v-if="isMuted" class="w-3.5 h-3.5" />
                <Volume2Icon v-else class="w-3.5 h-3.5" />
                <span>
                  {{ isMuted ? "OFF" : "ON" }}
                </span>
              </button>
              <button
                type="button"
                class="px-2.5 py-1 bg-[#0D1117] hover:bg-[#30363D] border border-[#30363D] hover:border-[#F1C40F] rounded text-xs font-mono-crt text-gray-300 hover:text-[#F1C40F] transition flex items-center gap-1.5"
                data-testid="open-leaderboard-btn"
                title="View Global Rankings"
                @click="$emit('open-leaderboard')"
              >
                <span>
                  RANKINGS
                </span>
                <span class="text-[#F1C40F]">
                  ★
                </span>
              </button>
              <button
                type="button"
                class="px-2.5 py-1 bg-[#0D1117] hover:bg-[#30363D] border border-[#30363D] hover:border-[#58A6FF] rounded text-xs font-mono-crt text-gray-300 hover:text-[#58A6FF] transition flex items-center gap-1.5"
                data-testid="open-profile-btn"
                title="View Service Record"
                @click="$emit('open-profile')"
              >
                <span>
                  DOSSIER
                </span>
                <span class="text-[#58A6FF]">
                  ▶
                </span>
              </button>
            </div>
          </div>
          <!-- ユーザー名表示/編集 -->
          <div class="mb-8">
            <label class="block text-xs font-mono-crt text-gray-500 uppercase tracking-widest mb-2">
              Identifier
            </label>
            <div class="flex items-center gap-3">
              <div v-if="!isEditing" class="flex items-center gap-3 w-full">
                <span
                  class="text-2xl font-mono-crt font-bold text-[#F0F6FC] tracking-wide truncate"
                >
                  {{ user.username }}
                </span>
                <button
                  class="p-2 bg-[#0D1117] hover:bg-[#30363D] border border-[#30363D] rounded transition duration-200 text-gray-400 hover:text-[#58A6FF]"
                  data-testid="edit-username-btn"
                  title="Edit Identifier"
                  @click="startEdit"
                >
                  <Edit3Icon class="w-4 h-4" />
                </button>
              </div>
              <div v-else class="flex items-center gap-2 w-full">
                <input
                  ref="usernameInput"
                  v-model="editName"
                  class="flex-grow bg-[#0D1117] border-2 border-[#58A6FF] rounded px-3 py-1 text-xl font-mono-crt text-[#F0F6FC] focus:outline-none focus:ring-1 focus:ring-[#58A6FF] crt-glow"
                  maxlength="20"
                  @keyup.enter="saveEdit"
                  @keyup.esc="cancelEdit"
                />
                <button
                  class="p-2 bg-[#3FB950]/20 hover:bg-[#3FB950]/40 border border-[#3FB950] rounded transition duration-200 text-[#3FB950]"
                  data-testid="save-username-btn"
                  title="Save"
                  @click="saveEdit"
                >
                  <SaveIcon class="w-4 h-4" />
                </button>
                <button
                  class="p-2 bg-gray-800 hover:bg-gray-700 border border-gray-600 rounded transition duration-200 text-gray-400"
                  title="Cancel"
                  @click="cancelEdit"
                >
                  ✕
                </button>
              </div>
            </div>
          </div>
          <!-- スタッツ情報 -->
          <div class="grid grid-cols-2 gap-4">
            <!-- レート ELO -->
            <div
              class="bg-[#0D1117] border border-[#30363D] rounded p-4 flex flex-col items-center justify-center"
            >
              <TrophyIcon class="w-8 h-8 text-[#F1C40F] crt-glow-amber mb-2" />
              <span class="text-xs font-mono-crt text-gray-500 uppercase tracking-widest">
                ELO Rating
              </span>
              <span class="text-2xl font-mono-crt font-bold text-[#F0F6FC] mt-1">
                {{ user.rating }}
              </span>
            </div>
            <!-- 勝敗数 -->
            <div
              class="bg-[#0D1117] border border-[#30363D] rounded p-4 flex flex-col items-center justify-center"
            >
              <SwordsIcon class="w-8 h-8 text-[#E74C3C] crt-glow-red mb-2" />
              <span class="text-xs font-mono-crt text-gray-500 uppercase tracking-widest">
                Record
              </span>
              <span class="text-xl font-mono-crt font-bold mt-1">
                <span class="text-[#3FB950]">
                  {{ user.wins }}W
                </span>
                <span class="text-gray-600 mx-1">
                  /
                </span>
                <span class="text-[#E74C3C]">
                  {{ user.losses }}L
                </span>
              </span>
            </div>
          </div>
          <!-- 操作設定: シングル／ダブル開封切替 -->
          <div class="mt-6 pt-5 border-t border-[#30363D]" data-testid="open-mode-settings">
            <div class="flex items-center justify-between mb-2">
              <span class="text-xs font-mono-crt text-gray-400 uppercase tracking-widest">
                Cell Open Control
              </span>
              <span class="text-[11px] font-sans text-gray-500">
                マスを開ける操作
              </span>
            </div>
            <div class="grid grid-cols-2 gap-2">
              <button
                type="button"
                class="px-3 py-2 rounded border text-left transition duration-200 touch-manipulation"
                :class="openCellMode === 'single'
                  ? 'bg-[#58A6FF]/15 border-[#58A6FF] text-[#58A6FF] crt-glow'
                  : 'bg-[#0D1117] border-[#30363D] text-gray-400 hover:border-gray-500 hover:text-gray-200'"
                :aria-pressed="openCellMode === 'single'"
                data-testid="open-mode-single-btn"
                @click="setOpenCellMode('single')"
              >
                <span class="block text-xs font-mono-crt font-bold uppercase">
                  SINGLE
                </span>
                <span class="block text-[10px] font-sans opacity-80 mt-0.5">
                  シングルクリック／タップ
                </span>
              </button>
              <button
                type="button"
                class="px-3 py-2 rounded border text-left transition duration-200 touch-manipulation"
                :class="openCellMode === 'double'
                  ? 'bg-[#3FB950]/15 border-[#3FB950] text-[#3FB950] crt-glow-green'
                  : 'bg-[#0D1117] border-[#30363D] text-gray-400 hover:border-gray-500 hover:text-gray-200'"
                :aria-pressed="openCellMode === 'double'"
                data-testid="open-mode-double-btn"
                @click="setOpenCellMode('double')"
              >
                <span class="block text-xs font-mono-crt font-bold uppercase">
                  DOUBLE
                </span>
                <span class="block text-[10px] font-sans opacity-80 mt-0.5">
                  ダブルクリック／ダブルタップ
                </span>
              </button>
            </div>
          </div>
        </div>
        <div
          class="mt-8 pt-4 border-t border-[#30363D] text-[10px] font-mono-crt text-gray-500 tracking-wider"
        >
          SECURE CONNECTION ESTABLISHED. ALL TRANSACTIONS ENCRYPTED.
        </div>
      </section>
      <!-- 右パネル: 対戦モード選択 -->
      <section
        class="flex-1 bg-[#161B22] border border-[#30363D] rounded-lg p-4 sm:p-6 flex flex-col justify-between cell-inset min-w-0"
      >
        <div>
          <div class="flex items-center gap-3 border-b border-[#30363D] pb-4 mb-6">
            <ShieldAlertIcon class="w-6 h-6 text-[#F1C40F] crt-glow-amber" />
            <h2 class="text-lg font-mono-crt uppercase text-[#F1C40F] tracking-wider">
              Engagement Protocol
            </h2>
          </div>
          <p class="text-xs md:text-sm text-gray-400 font-sans leading-relaxed mb-6">
            対戦相手と共有の{{ BOARD_SIZE }}x{{ BOARD_SIZE }}爆発物フィールドへアクセスします。
            安全にマスを開放してスコアを稼ぐか、相手を誘い込んでノックアウトさせる必要があります。制限時間は1ターン10秒です。
          </p>
          <!-- モード選択ボタン -->
          <div class="flex flex-col gap-4">
            <!-- ランダムマッチ -->
            <button
              class="w-full flex items-center justify-between p-4 bg-[#0D1117] hover:bg-[#30363D] border border-[#30363D] hover:border-[#58A6FF] rounded-lg transition duration-300 group text-left cell-outset hover:crt-glow"
              data-testid="random-match-btn"
              @click="$emit('select-mode', 'random')"
            >
              <span class="flex items-center gap-4">
                <span
                  class="p-3 bg-[#58A6FF]/10 group-hover:bg-[#58A6FF]/20 rounded border border-[#58A6FF]/30 transition duration-300"
                >
                  <SwordsIcon class="w-6 h-6 text-[#58A6FF]" />
                </span>
                <span class="block">
                  <span class="block text-lg font-bold font-mono-crt text-[#58A6FF] uppercase">
                    Random Match
                  </span>
                  <span class="block text-xs text-gray-500 font-sans mt-0.5">
                    オンラインの対戦相手と対戦を行います（レート対象）
                  </span>
                </span>
              </span>
              <span
                class="text-[#58A6FF] opacity-0 group-hover:opacity-100 transition duration-300 mr-2"
              >
                ▶
              </span>
            </button>
            <!-- 合言葉マッチ -->
            <button
              class="w-full flex items-center justify-between p-4 bg-[#0D1117] hover:bg-[#30363D] border border-[#30363D] hover:border-[#F1C40F] rounded-lg transition duration-300 group text-left cell-outset hover:crt-glow-amber"
              data-testid="private-match-btn"
              @click="$emit('select-mode', 'private')"
            >
              <span class="flex items-center gap-4">
                <span
                  class="p-3 bg-[#F1C40F]/10 group-hover:bg-[#F1C40F]/20 rounded border border-[#F1C40F]/30 transition duration-300"
                >
                  <LockIcon class="w-6 h-6 text-[#F1C40F]" />
                </span>
                <span class="block">
                  <span class="block text-lg font-bold font-mono-crt text-[#F1C40F] uppercase">
                    Private Match
                  </span>
                  <span class="block text-xs text-gray-500 font-sans mt-0.5">
                    合言葉を指定して特定のプレイヤーと対戦します
                  </span>
                </span>
              </span>
              <span
                class="text-[#F1C40F] opacity-0 group-hover:opacity-100 transition duration-300 mr-2"
              >
                ▶
              </span>
            </button>
            <!-- CPU対戦 (VS AI) -->
            <button
              class="w-full flex items-center justify-between p-4 bg-[#0D1117] hover:bg-[#30363D] border border-[#30363D] hover:border-[#3FB950] rounded-lg transition duration-300 group text-left cell-outset hover:crt-glow-green"
              data-testid="cpu-match-btn"
              @click="$emit('select-mode', 'cpu')"
            >
              <span class="flex items-center gap-4">
                <span
                  class="p-3 bg-[#3FB950]/10 group-hover:bg-[#3FB950]/20 rounded border border-[#3FB950]/30 transition duration-300"
                >
                  <CpuIcon class="w-6 h-6 text-[#3FB950]" />
                </span>
                <span class="block">
                  <span class="block text-lg font-bold font-mono-crt text-[#3FB950] uppercase">
                    CPU Match
                  </span>
                  <span class="block text-xs text-gray-500 font-sans mt-0.5">
                    3段階のAIとオフラインで対戦練習を行います（非ランク）
                  </span>
                </span>
              </span>
              <span
                class="text-[#3FB950] opacity-0 group-hover:opacity-100 transition duration-300 mr-2"
              >
                ▶
              </span>
            </button>
          </div>
        </div>
        <div
          class="mt-8 pt-4 border-t border-[#30363D] text-[10px] font-mono-crt text-gray-500 tracking-wider"
        >
          SYSTEM CLASSIFICATION: CLASS 3 TACTICAL TERMINAL.
        </div>
      </section>
    </main>
    <!-- フッター -->
    <footer
      class="text-center py-4 border-t border-[#30363D] text-xs font-mono-crt text-gray-600 tracking-wide"
    >
      &copy; 2026 MINE IMPOSER INTERACTIVE SYSTEM. ALL RIGHTS RESERVED.
    </footer>
  </div>
</template>
