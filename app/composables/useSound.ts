import { ref } from "vue";

export type BgmTrack = "home" | "battle";

export const BGM_TRACK_URLS: Record<BgmTrack, string> = {
  home: "/audio/Ten_Seconds_Left.mp3",
  battle: "/audio/Terminal_Hardline.mp3",
};

const STORAGE_KEY = "mine-imposer:muted";
const BGM_VOLUME = 0.35;

let sharedAudioContext: AudioContext | null = null;
const isMuted = ref<boolean>(false);
const currentBgm = ref<BgmTrack | null>(null);
let isInitialized = false;

let activeBgmAudio: HTMLAudioElement | null = null;
let activeBgmTrack: BgmTrack | null = null;
let pendingUnlockCleanup: (() => void) | null = null;

function clearUnlockListeners() {
  if (pendingUnlockCleanup) {
    pendingUnlockCleanup();
    pendingUnlockCleanup = null;
  }
}

function registerAutoplayUnlock() {
  if (typeof window === "undefined" || pendingUnlockCleanup) return;

  const retryPlay = () => {
    clearUnlockListeners();
    if (!isMuted.value && currentBgm.value && activeBgmAudio && activeBgmAudio.paused) {
      activeBgmAudio.play().catch(() => {});
    }
  };

  window.addEventListener("pointerdown", retryPlay, { once: true });
  window.addEventListener("keydown", retryPlay, { once: true });
  pendingUnlockCleanup = () => {
    window.removeEventListener("pointerdown", retryPlay);
    window.removeEventListener("keydown", retryPlay);
  };
}

function initMuteState() {
  if (isInitialized) return;
  isInitialized = true;
  if (typeof window !== "undefined" && typeof localStorage !== "undefined") {
    try {
      isMuted.value = localStorage.getItem(STORAGE_KEY) === "true";
    } catch {
      isMuted.value = false;
    }
  }
}

function getAudioContext(): AudioContext | null {
  if (isMuted.value) return null;
  if (sharedAudioContext) {
    if (sharedAudioContext.state === "suspended") {
      sharedAudioContext.resume().catch(() => {});
    }
    return sharedAudioContext;
  }

  const AudioCtx =
    (typeof globalThis !== "undefined" && (globalThis as any).AudioContext) ||
    (typeof globalThis !== "undefined" && (globalThis as any).webkitAudioContext);

  if (!AudioCtx) return null;

  try {
    sharedAudioContext = new AudioCtx();
    return sharedAudioContext;
  } catch {
    return null;
  }
}

function playTone(
  frequency: number,
  durationSec: number,
  options: {
    type?: OscillatorType;
    volume?: number;
    endFrequency?: number;
    delaySec?: number;
  } = {},
) {
  const ctx = getAudioContext();
  if (!ctx) return;

  const { type = "sine", volume = 0.12, endFrequency, delaySec = 0 } = options;
  const startTime = ctx.currentTime + delaySec;
  const endTime = startTime + durationSec;

  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(frequency, startTime);
  if (endFrequency !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFrequency), endTime);
  }

  gain.gain.setValueAtTime(volume, startTime);
  gain.gain.exponentialRampToValueAtTime(0.0001, endTime);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(startTime);
  osc.stop(endTime);
}

export function resetSoundStateForTest() {
  clearUnlockListeners();
  if (activeBgmAudio) {
    try {
      activeBgmAudio.pause();
    } catch {
      // ignore
    }
  }
  activeBgmAudio = null;
  activeBgmTrack = null;
  currentBgm.value = null;
  sharedAudioContext = null;
  isMuted.value = false;
  isInitialized = false;
}

export function useSound() {
  initMuteState();

  const startActiveBgm = () => {
    if (isMuted.value || !activeBgmAudio) return;
    try {
      const playPromise = activeBgmAudio.play();
      if (playPromise && typeof playPromise.catch === "function") {
        playPromise.catch(() => {
          // ブラウザの Autoplay 制限に引っかかった場合、最初のユーザー操作で自動再開
          registerAutoplayUnlock();
        });
      }
    } catch {
      registerAutoplayUnlock();
    }
  };

  const playBgm = (track: BgmTrack) => {
    currentBgm.value = track;

    if (typeof globalThis === "undefined" || typeof (globalThis as any).Audio === "undefined") {
      return;
    }

    if (activeBgmTrack === track && activeBgmAudio) {
      if (!isMuted.value && activeBgmAudio.paused) {
        startActiveBgm();
      }
      return;
    }

    if (activeBgmAudio) {
      try {
        activeBgmAudio.pause();
        activeBgmAudio.currentTime = 0;
      } catch {
        // ignore
      }
      activeBgmAudio = null;
      activeBgmTrack = null;
    }

    if (isMuted.value) {
      return;
    }

    const AudioCtor = (globalThis as any).Audio;
    const audio: HTMLAudioElement = new AudioCtor(BGM_TRACK_URLS[track]);
    audio.loop = true;
    audio.volume = BGM_VOLUME;
    audio.preload = "none";

    activeBgmAudio = audio;
    activeBgmTrack = track;

    startActiveBgm();
  };

  const stopBgm = () => {
    clearUnlockListeners();
    if (activeBgmAudio) {
      try {
        activeBgmAudio.pause();
        activeBgmAudio.currentTime = 0;
      } catch {
        // ignore
      }
    }
    activeBgmAudio = null;
    activeBgmTrack = null;
    currentBgm.value = null;
  };

  const toggleMute = () => {
    isMuted.value = !isMuted.value;
    if (typeof localStorage !== "undefined") {
      try {
        localStorage.setItem(STORAGE_KEY, String(isMuted.value));
      } catch {
        // ignore storage errors
      }
    }

    if (isMuted.value) {
      clearUnlockListeners();
      if (activeBgmAudio && !activeBgmAudio.paused) {
        try {
          activeBgmAudio.pause();
        } catch {
          // ignore
        }
      }
    } else if (currentBgm.value) {
      playBgm(currentBgm.value);
    }
  };

  /** 10秒〜4秒: カチッという一定間隔の秒針音 */
  const playTick = () => {
    playTone(520, 0.04, { type: "triangle", volume: 0.08, endFrequency: 260 });
  };

  /** 3秒〜0秒: ピッ！という高音アラート音 */
  const playAlert = () => {
    playTone(1040, 0.11, { type: "square", volume: 0.14, endFrequency: 880 });
  };

  /** 地雷被弾・ダメージ時の爆発音（ホワイトノイズ＋低音衝撃波） */
  const playExplosion = () => {
    const ctx = getAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const duration = 0.45;

    // ホワイトノイズの爆発音
    const bufferSize = Math.floor(ctx.sampleRate * duration);
    const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const output = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      output[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.35));
    }

    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;
    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.25, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    noise.connect(noiseGain);
    noiseGain.connect(ctx.destination);
    noise.start(now);
    noise.stop(now + duration);

    // サブベース衝撃音
    playTone(130, 0.35, { type: "sawtooth", volume: 0.2, endFrequency: 35 });
  };

  /** 安全マス開封音 */
  const playOpen = () => {
    playTone(680, 0.05, { type: "sine", volume: 0.09, endFrequency: 920 });
  };

  /** フラッグ設置／解除音 */
  const playFlag = () => {
    playTone(440, 0.06, { type: "square", volume: 0.07, endFrequency: 660 });
  };

  /** 勝利ジングル */
  const playVictory = () => {
    playTone(523.25, 0.12, { type: "triangle", volume: 0.12, delaySec: 0 });
    playTone(659.25, 0.12, { type: "triangle", volume: 0.12, delaySec: 0.1 });
    playTone(783.99, 0.25, { type: "triangle", volume: 0.14, delaySec: 0.2 });
  };

  /** 敗北ジングル */
  const playDefeat = () => {
    playTone(311.13, 0.18, { type: "sawtooth", volume: 0.1, delaySec: 0, endFrequency: 260 });
    playTone(233.08, 0.3, { type: "sawtooth", volume: 0.12, delaySec: 0.16, endFrequency: 140 });
  };

  return {
    isMuted,
    currentBgm,
    toggleMute,
    playBgm,
    stopBgm,
    playTick,
    playAlert,
    playExplosion,
    playOpen,
    playFlag,
    playVictory,
    playDefeat,
  };
}
