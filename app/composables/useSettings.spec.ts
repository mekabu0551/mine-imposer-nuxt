import { describe, it, expect, beforeEach } from "vitest";
import { useSettings, OPEN_CELL_MODE_STORAGE_KEY, resetSettingsForTest } from "./useSettings";

describe("useSettings composable", () => {
  beforeEach(() => {
    localStorage.clear();
    resetSettingsForTest();
  });

  it("defaults to single click/tap open mode when storage is empty", () => {
    const { openCellMode } = useSettings();
    expect(openCellMode.value).toBe("single");
  });

  it("updates openCellMode and persists selection to localStorage", () => {
    const { openCellMode, setOpenCellMode } = useSettings();

    setOpenCellMode("double");
    expect(openCellMode.value).toBe("double");
    expect(localStorage.getItem(OPEN_CELL_MODE_STORAGE_KEY)).toBe("double");

    setOpenCellMode("single");
    expect(openCellMode.value).toBe("single");
    expect(localStorage.getItem(OPEN_CELL_MODE_STORAGE_KEY)).toBe("single");
  });

  it("restores saved mode from localStorage on reload", () => {
    localStorage.setItem(OPEN_CELL_MODE_STORAGE_KEY, "double");
    resetSettingsForTest();

    const { openCellMode } = useSettings();
    expect(openCellMode.value).toBe("double");
  });

  it("falls back to single when localStorage contains an invalid value", () => {
    localStorage.setItem(OPEN_CELL_MODE_STORAGE_KEY, "invalid-mode");
    resetSettingsForTest();

    const { openCellMode } = useSettings();
    expect(openCellMode.value).toBe("single");
  });

  it("toggles between single and double modes and shares state across instances", () => {
    const first = useSettings();
    const second = useSettings();

    first.toggleOpenCellMode();
    expect(first.openCellMode.value).toBe("double");
    expect(second.openCellMode.value).toBe("double");
    expect(localStorage.getItem(OPEN_CELL_MODE_STORAGE_KEY)).toBe("double");

    second.toggleOpenCellMode();
    expect(first.openCellMode.value).toBe("single");
    expect(second.openCellMode.value).toBe("single");
    expect(localStorage.getItem(OPEN_CELL_MODE_STORAGE_KEY)).toBe("single");
  });
});
