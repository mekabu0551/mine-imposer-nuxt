export interface PassphraseValidationResult {
  valid: boolean;
  error?: string;
}

export interface MatchmakingPlayer {
  id: string;
  name: string;
}

export type MatchmakingClientMessage =
  | { type: "enqueue"; playerId: string; playerName: string }
  | { type: "cancel" };

export type MatchmakingServerMessage =
  | { type: "queued"; position: number }
  | { type: "matched"; roomId: string; opponent: MatchmakingPlayer }
  | { type: "cancelled" }
  | { type: "error"; message: string };

const PASSPHRASE_PATTERN = /^[a-z0-9_-]+$/;

export function normalizePassphrase(raw: string): string {
  return raw.trim().replace(/\s+/g, "-").toLowerCase();
}

export function validatePassphrase(raw: string): PassphraseValidationResult {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { valid: false, error: "合言葉を入力してください" };
  }
  if (trimmed.length < 3) {
    return { valid: false, error: "合言葉は3文字以上で入力してください" };
  }
  if (trimmed.length > 24) {
    return { valid: false, error: "合言葉は24文字以内で入力してください" };
  }
  const normalized = normalizePassphrase(trimmed);
  if (!PASSPHRASE_PATTERN.test(normalized)) {
    return {
      valid: false,
      error: "英数字・ハイフン・アンダースコアのみ使用できます",
    };
  }
  return { valid: true };
}

export function createPrivateRoomId(raw: string): string {
  const validation = validatePassphrase(raw);
  if (!validation.valid) {
    throw new Error(validation.error ?? "Invalid passphrase");
  }
  return `private-${normalizePassphrase(raw)}`;
}

export function createRandomRoomId(): string {
  const rand = Math.random().toString(36).substring(2, 10);
  const ts = Date.now().toString(36);
  return `random-${ts}-${rand}`;
}

export function formatElapsedTime(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}
