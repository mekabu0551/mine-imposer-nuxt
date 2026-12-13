import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { useSound, resetSoundStateForTest } from "./useSound";

class MockAudioParam {
  value = 0;
  setValueAtTime = vi.fn((val: number) => {
    this.value = val;
  });
  exponentialRampToValueAtTime = vi.fn();
  linearRampToValueAtTime = vi.fn();
}

class MockOscillatorNode {
  type: OscillatorType = "sine";
  frequency = new MockAudioParam();
  connect = vi.fn();
  start = vi.fn();
  stop = vi.fn();
}

class MockGainNode {
  gain = new MockAudioParam();
  connect = vi.fn();
}

class MockBufferSourceNode {
  buffer: any = null;
  connect = vi.fn();
  start = vi.fn();
  stop = vi.fn();
}

class MockAudioContext {
  static instances: MockAudioContext[] = [];
  currentTime = 0;
  sampleRate = 44100;
  state: AudioContextState = "running";
  destination = {};
  oscillators: MockOscillatorNode[] = [];
  gains: MockGainNode[] = [];
  bufferSources: MockBufferSourceNode[] = [];

  constructor() {
    MockAudioContext.instances.push(this);
  }

  resume = vi.fn(async () => {
    this.state = "running";
  });

  createOscillator = vi.fn(() => {
    const osc = new MockOscillatorNode();
    this.oscillators.push(osc);
    return osc;
  });

  createGain = vi.fn(() => {
    const gain = new MockGainNode();
    this.gains.push(gain);
    return gain;
  });

  createBuffer = vi.fn((_channels: number, length: number, _sampleRate: number) => {
    const data = new Float32Array(length);
    return {
      getChannelData: () => data,
    };
  });

  createBufferSource = vi.fn(() => {
    const src = new MockBufferSourceNode();
    this.bufferSources.push(src);
    return src;
  });
}

describe("useSound composable", () => {
  beforeEach(() => {
    MockAudioContext.instances = [];
    localStorage.clear();
    resetSoundStateForTest();
    vi.stubGlobal("AudioContext", MockAudioContext);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("initializes unmuted by default and toggles mute state with localStorage persistence", () => {
    const { isMuted, toggleMute } = useSound();
    expect(isMuted.value).toBe(false);

    toggleMute();
    expect(isMuted.value).toBe(true);
    expect(localStorage.getItem("mine-imposer:muted")).toBe("true");

    toggleMute();
    expect(isMuted.value).toBe(false);
    expect(localStorage.getItem("mine-imposer:muted")).toBe("false");
  });

  it("plays tick sound using oscillator and gain nodes", () => {
    const { playTick } = useSound();
    playTick();

    expect(MockAudioContext.instances).toHaveLength(1);
    const ctx = MockAudioContext.instances[0];
    expect(ctx.oscillators).toHaveLength(1);
    expect(ctx.oscillators[0].start).toHaveBeenCalled();
    expect(ctx.oscillators[0].stop).toHaveBeenCalled();
  });

  it("plays alert sound with higher pitch than tick", () => {
    const { playTick, playAlert } = useSound();
    playTick();
    playAlert();

    const ctx = MockAudioContext.instances[0];
    expect(ctx.oscillators).toHaveLength(2);
    const tickFreq = ctx.oscillators[0].frequency.setValueAtTime.mock.calls[0][0];
    const alertFreq = ctx.oscillators[1].frequency.setValueAtTime.mock.calls[0][0];
    expect(alertFreq).toBeGreaterThan(tickFreq);
  });

  it("plays explosion sound using noise buffer source and low-frequency oscillator", () => {
    const { playExplosion } = useSound();
    playExplosion();

    const ctx = MockAudioContext.instances[0];
    expect(ctx.createBuffer).toHaveBeenCalled();
    expect(ctx.bufferSources).toHaveLength(1);
    expect(ctx.bufferSources[0].start).toHaveBeenCalled();
    expect(ctx.oscillators.length).toBeGreaterThanOrEqual(1);
  });

  it("plays open, flag, victory, and defeat sounds without errors", () => {
    const { playOpen, playFlag, playVictory, playDefeat } = useSound();
    expect(() => {
      playOpen();
      playFlag();
      playVictory();
      playDefeat();
    }).not.toThrow();

    const ctx = MockAudioContext.instances[0];
    expect(ctx.oscillators.length).toBeGreaterThanOrEqual(4);
  });

  it("does not emit any audio when muted", () => {
    const { toggleMute, playTick, playAlert, playExplosion, playOpen, playFlag } = useSound();
    toggleMute();

    playTick();
    playAlert();
    playExplosion();
    playOpen();
    playFlag();

    expect(MockAudioContext.instances).toHaveLength(0);
  });

  it("safely no-ops when AudioContext is unavailable", () => {
    vi.stubGlobal("AudioContext", undefined);
    vi.stubGlobal("webkitAudioContext", undefined);

    const { playTick, playExplosion } = useSound();
    expect(() => {
      playTick();
      playExplosion();
    }).not.toThrow();
  });
});
