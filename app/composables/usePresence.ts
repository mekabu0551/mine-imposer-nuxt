import { ref, getCurrentScope, onScopeDispose } from "vue";
import { resolveWsServerUrl } from "../../shared/serverEndpoint";

const MAX_RECONNECT_ATTEMPTS = 3;
const BASE_RECONNECT_DELAY_MS = 2000;

export function usePresence() {
  const onlineCount = ref<number | null>(null);
  const searchingCount = ref<number>(0);
  const isConnected = ref<boolean>(false);

  let socket: WebSocket | null = null;
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  let reconnectAttempts = 0;
  let manualDisconnect = false;
  let activePlayerId = "";
  let activeServerUrl: string | undefined;

  const clearReconnectTimer = () => {
    if (reconnectTimer) {
      clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
  };

  const scheduleReconnect = () => {
    if (manualDisconnect || reconnectAttempts >= MAX_RECONNECT_ATTEMPTS) {
      return;
    }
    const delayMs = BASE_RECONNECT_DELAY_MS * Math.pow(2, reconnectAttempts);
    reconnectAttempts += 1;
    clearReconnectTimer();
    reconnectTimer = setTimeout(() => {
      if (!manualDisconnect) {
        openSocket();
      }
    }, delayMs);
  };

  const openSocket = () => {
    if (typeof WebSocket === "undefined") return;
    try {
      const baseUrl = resolveWsServerUrl({ overrideUrl: activeServerUrl });
      const query = activePlayerId ? `?playerId=${encodeURIComponent(activePlayerId)}` : "";
      const ws = new WebSocket(`${baseUrl}/api/presence/ws${query}`);
      socket = ws;

      ws.onopen = () => {
        if (socket !== ws) return;
        isConnected.value = true;
        reconnectAttempts = 0;
      };

      ws.onmessage = (event: MessageEvent) => {
        try {
          const data = JSON.parse(event.data);
          if (data?.type === "presence") {
            if (typeof data.onlineCount === "number") {
              onlineCount.value = data.onlineCount;
            }
            if (typeof data.searchingCount === "number") {
              searchingCount.value = data.searchingCount;
            }
          }
        } catch {
          // ignore malformed messages
        }
      };

      ws.onerror = () => {
        // 接続エラー時はサイレントにフォールバック
      };

      ws.onclose = () => {
        if (socket !== ws) return;
        socket = null;
        isConnected.value = false;
        if (!manualDisconnect) {
          scheduleReconnect();
        }
      };
    } catch {
      // ignore connection initialization errors
    }
  };

  const connect = (playerId: string, serverUrl?: string) => {
    disconnect();
    manualDisconnect = false;
    reconnectAttempts = 0;
    activePlayerId = playerId;
    activeServerUrl = serverUrl;
    openSocket();
  };

  const disconnect = () => {
    manualDisconnect = true;
    clearReconnectTimer();
    if (socket) {
      const target = socket;
      socket = null;
      try {
        target.close();
      } catch {
        // ignore close errors
      }
    }
    isConnected.value = false;
  };

  if (getCurrentScope()) {
    onScopeDispose(() => {
      disconnect();
    });
  }

  return {
    onlineCount,
    searchingCount,
    isConnected,
    connect,
    disconnect,
  };
}
