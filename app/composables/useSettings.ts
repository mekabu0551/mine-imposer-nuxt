import { ref } from "vue";

export type OpenCellMode = "single" | "double";

export const OPEN_CELL_MODE_STORAGE_KEY = "mine-imposer:open-cell-mode";
export const DOUBLE_OPEN_WINDOW_MS = 400;

const openCellMode = ref<OpenCellMode>("single");
let isInitialized = false;

function isValidOpenCellMode(value: string | null): value is OpenCellMode {
  return value === "single" || value === "double";
}

function initSettings() {
  if (isInitialized) return;
  isInitialized = true;
  if (typeof window !== "undefined" && typeof localStorage !== "undefined") {
    try {
      const stored = localStorage.getItem(OPEN_CELL_MODE_STORAGE_KEY);
      openCellMode.value = isValidOpenCellMode(stored) ? stored : "single";
    } catch {
      openCellMode.value = "single";
    }
  }
}

export function resetSettingsForTest() {
  openCellMode.value = "single";
  isInitialized = false;
}

export function useSettings() {
  initSettings();

  const setOpenCellMode = (mode: OpenCellMode) => {
    openCellMode.value = mode;
    if (typeof localStorage !== "undefined") {
      try {
        localStorage.setItem(OPEN_CELL_MODE_STORAGE_KEY, mode);
      } catch {
        // ignore storage errors
      }
    }
  };

  const toggleOpenCellMode = () => {
    setOpenCellMode(openCellMode.value === "single" ? "double" : "single");
  };

  return {
    openCellMode,
    setOpenCellMode,
    toggleOpenCellMode,
  };
}
