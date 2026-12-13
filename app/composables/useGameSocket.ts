import { ref, getCurrentScope, onScopeDispose } from "vue";
import type { PublicGameState, ActionLogItem } from "../../shared/game";

export interface GamePlayerInfo {
  id: string;
  name: string;
}

const MAX_RECONNECT_ATTEMPTS = 5;
const BASE_RECONNECT_DELAY_MS = 500;

export function useGameSocket(roomId: string, player: GamePlayerInfo) {
  const gameState = ref<PublicGameState | null>(null);
  const isConnected = ref(false);
  const isReconnecting = ref(false);
  const reconnectAttempts = ref(0);
  const opponentDisconnected = ref(false);
  const opponentLeft = ref(false);
  const error = ref<string | null>(null);

  let socket: WebSocket | null = null;
  let lastServerUrl: string | undefined;
  let manualDisconnect = false;
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

  const clearReconnectTimer = () => {
    if (reconnectTimer) {
      clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
  };

  const scheduleReconnect = () => {
    if (manualDisconnect) return;
    if (reconnectAttempts.value >= MAX_RECONNECT_ATTEMPTS) {
      isReconnecting.value = false;
      error.value = "サーバーとの接続が切断されました。ホームに戻って再試行してください。";
      return;
    }

    const attempt = reconnectAttempts.value;
    reconnectAttempts.value = attempt + 1;
    isReconnecting.value = true;
    const delayMs = BASE_RECONNECT_DELAY_MS * Math.pow(2, attempt);

    clearReconnectTimer();
    reconnectTimer = setTimeout(() => {
      if (!manualDisconnect) {
        openSocket(lastServerUrl);
      }
    }, delayMs);
  };

  const openSocket = (serverUrl?: string) => {
    try {
      let baseUrl = serverUrl;
      if (!baseUrl && typeof window !== "undefined") {
        if (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1") {
          baseUrl = `ws://${window.location.hostname}:8787`;
        } else {
          const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
          baseUrl = `${protocol}//${window.location.host}`;
        }
      }

      if (!baseUrl) {
        baseUrl = "ws://localhost:8787";
      }

      const wsUrl = `${baseUrl}/api/room/${roomId}/ws`;
      const ws = new WebSocket(wsUrl);
      socket = ws;

      ws.onopen = () => {
        if (socket !== ws) return;
        isConnected.value = true;
        isReconnecting.value = false;
        reconnectAttempts.value = 0;
        error.value = null;
        ws.send(
          JSON.stringify({
            type: "join",
            playerId: player.id,
            playerName: player.name,
          }),
        );
      };

      ws.onmessage = (event: MessageEvent) => {
        try {
          const data = JSON.parse(event.data);
          if (data.type === "state") {
            gameState.value = data.state;
          } else if (data.type === "error") {
            error.value = `${data.code}: ${data.message}`;
            if (data.code === "ROOM_FULL") {
              manualDisconnect = true;
              clearReconnectTimer();
              isReconnecting.value = false;
            }
          } else if (data.type === "opponent_disconnected") {
            opponentDisconnected.value = true;
          } else if (data.type === "opponent_reconnected") {
            opponentDisconnected.value = false;
          } else if (data.type === "opponent_left") {
            opponentLeft.value = true;
            opponentDisconnected.value = false;
          }
        } catch (e) {
          console.error("Failed to parse websocket message:", e);
        }
      };

      ws.onclose = () => {
        if (socket !== ws) return;
        socket = null;
        isConnected.value = false;
        if (!manualDisconnect) {
          scheduleReconnect();
        }
      };

      ws.onerror = (err) => {
        error.value = "Connection error";
        console.error("WebSocket error:", err);
      };
    } catch (e: any) {
      error.value = e.message;
    }
  };

  const connect = (serverUrl?: string) => {
    manualDisconnect = false;
    lastServerUrl = serverUrl;
    clearReconnectTimer();
    openSocket(serverUrl);
  };

  const openCell = (row: number, col: number) => {
    if (socket && isConnected.value) {
      socket.send(
        JSON.stringify({
          type: "open",
          row,
          col,
        }),
      );
    }
  };

  const toggleFlag = (row: number, col: number) => {
    if (socket && isConnected.value) {
      socket.send(
        JSON.stringify({
          type: "flag",
          row,
          col,
        }),
      );
    }
  };

  const commit = (actions: ActionLogItem[]) => {
    if (socket && isConnected.value) {
      socket.send(
        JSON.stringify({
          type: "commit",
          actions,
        }),
      );
    }
  };

  const disconnect = () => {
    manualDisconnect = true;
    clearReconnectTimer();
    isReconnecting.value = false;
    reconnectAttempts.value = 0;
    if (socket) {
      const target = socket;
      socket = null;
      target.close();
      isConnected.value = false;
    }
  };

  if (getCurrentScope()) {
    onScopeDispose(() => {
      disconnect();
    });
  }

  return {
    gameState,
    isConnected,
    isReconnecting,
    reconnectAttempts,
    opponentDisconnected,
    opponentLeft,
    error,
    connect,
    openCell,
    toggleFlag,
    commit,
    disconnect,
  };
}
