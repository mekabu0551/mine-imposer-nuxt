import { describe, it, expect } from "vitest";
import {
  normalizePassphrase,
  validatePassphrase,
  createPrivateRoomId,
  createRandomRoomId,
  formatElapsedTime,
} from "./matchmaking";

describe("matchmaking shared utilities", () => {
  describe("normalizePassphrase", () => {
    it("trims whitespace and lowercases ASCII characters", () => {
      expect(normalizePassphrase("  Alpha-123  ")).toBe("alpha-123");
    });

    it("collapses internal spaces into hyphens", () => {
      expect(normalizePassphrase("my   secret room")).toBe("my-secret-room");
    });
  });

  describe("validatePassphrase", () => {
    it("rejects empty or whitespace-only passphrases", () => {
      expect(validatePassphrase("")).toEqual({
        valid: false,
        error: "合言葉を入力してください",
      });
      expect(validatePassphrase("   ")).toEqual({
        valid: false,
        error: "合言葉を入力してください",
      });
    });

    it("rejects passphrases shorter than 3 characters after trim", () => {
      expect(validatePassphrase("ab")).toEqual({
        valid: false,
        error: "合言葉は3文字以上で入力してください",
      });
    });

    it("rejects passphrases longer than 24 characters after trim", () => {
      expect(validatePassphrase("a".repeat(25))).toEqual({
        valid: false,
        error: "合言葉は24文字以内で入力してください",
      });
    });

    it("rejects passphrases containing disallowed characters", () => {
      expect(validatePassphrase("room/123")).toEqual({
        valid: false,
        error: "英数字・ハイフン・アンダースコアのみ使用できます",
      });
      expect(validatePassphrase("test?foo=bar")).toEqual({
        valid: false,
        error: "英数字・ハイフン・アンダースコアのみ使用できます",
      });
    });

    it("accepts valid alphanumeric, hyphen, and underscore passphrases", () => {
      expect(validatePassphrase("ALPHA_01")).toEqual({ valid: true });
      expect(validatePassphrase("team-delta-9")).toEqual({ valid: true });
    });
  });

  describe("createPrivateRoomId", () => {
    it("creates deterministic room ID prefixed with private-", () => {
      expect(createPrivateRoomId("  Team_Alpha  ")).toBe("private-team_alpha");
      expect(createPrivateRoomId("team_alpha")).toBe("private-team_alpha");
    });

    it("throws an error for invalid passphrase", () => {
      expect(() => createPrivateRoomId("a")).toThrow();
    });
  });

  describe("createRandomRoomId", () => {
    it("generates unique room IDs prefixed with random-", () => {
      const id1 = createRandomRoomId();
      const id2 = createRandomRoomId();
      expect(id1.startsWith("random-")).toBe(true);
      expect(id2.startsWith("random-")).toBe(true);
      expect(id1).not.toBe(id2);
    });
  });

  describe("formatElapsedTime", () => {
    it("formats seconds into MM:SS", () => {
      expect(formatElapsedTime(0)).toBe("00:00");
      expect(formatElapsedTime(9)).toBe("00:09");
      expect(formatElapsedTime(65)).toBe("01:05");
      expect(formatElapsedTime(600)).toBe("10:00");
    });

    it("clamps negative values to 00:00", () => {
      expect(formatElapsedTime(-5)).toBe("00:00");
    });
  });
});
