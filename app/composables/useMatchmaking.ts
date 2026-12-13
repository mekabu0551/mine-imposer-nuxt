import { ref, getCurrentScope, onScopeDispose } from "vue";
import type { MatchmakingPlayer, MatchmakingServerMessage } from "../../shared/matchmaking";

export type MatchmakingStatus = "idle" | "connecting" | "searching" | "matched" | "error";

export function useMatchmaking() {
  const status = ref<MatchmakingStatus>("idle");
  const matchedRoomId = ref<string | null>(null);
  const opponent = ref<MatchmakingPlayer | null>(null);
  const elapsedSeconds = ref<number>(0);
  const error = ref<string | null>(null);

  let socket: WebSocket | null = null;
  let timer: ReturnType<typeof setInterval> | null = null;

  const stopTimer = () => {
    if (timer) {
      clearInterval(timer);
      timer = null;
    }
  };

  const startTimer = () => {
    stopTimer();
    elapsedSeconds.value = 0;
    timer = setInterval(() => {
      elapsedSeconds.value += 1;
    }, 1000);
  };

  const resolveBaseWsUrl = (serverUrl?: string): string => {
    if (serverUrl) return serverUrl;
    if (typeof window !== "undefined") {
      if (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1") {
        return `ws://${window.location.hostname}:8787`;
      }
      const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
      return `${protocol}//${window.location.host}`;
    }
    return "ws://localhost:8787";
  };

  const startRandomMatch = (player: MatchmakingPlayer, serverUrl?: string) => {
    if (socket) {
      socket.close();
      socket = null;
    }

    status.value = "connecting";
    matchedRoomId.value = null;
    opponent.value = null;
    error.value = null;
    startTimer();

    try {
      const wsUrl = `${resolveBaseWsUrl(serverUrl)}/api/matchmaking/ws`;
      const ws = new WebSocket(wsUrl);
      socket = ws;

      ws.onopen = () => {
        ws.send(
          JSON.stringify({
            type: "enqueue",
            playerId: player.id,
            playerName: player.name,
          }),
        );
      };

      ws.onmessage = (event: MessageEvent) => {
        try {
          const data: MatchmakingServerMessage = JSON.parse(event.data);
          if (data.type === "queued") {
            status.value = "searching";
          } else if (data.type === "matched") {
            matchedRoomId.value = data.roomId;
            opponent.value = data.opponent;
            status.value = "matched";
            stopTimer();
            ws.close();
            if (socket === ws) {
              socket = null;
            }
          } else if (data.type === "error") {
            error.value = data.message;
            status.value = "error";
            stopTimer();
          }
        } catch (err) {
          console.error("Failed to parse matchmaking message:", err);
        }
      };

      ws.onerror = () => {
        if (status.value !== "matched" && status.value !== "idle") {
          error.value = "マッチングサーバーへの接続に失敗しました";
          status.value = "error";
          stopTimer();
        }
      };

      ws.onclose = () => {
        if (socket === ws) {
          socket = null;
        }
      };
    } catch (err: any) {
      error.value = err?.message ?? "Matchmaking connection failed";
      status.value = "error";
      stopTimer();
    }
  };

  const cancelMatch = () => {
    stopTimer();
    if (socket) {
      try {
        if (socket.readyState === 1) {
          socket.send(JSON.stringify({ type: "cancel" }));
        }
      } catch {
        // ignore send errors during cancel
      }
      socket.close();
      socket = null;
    }
    status.value = "idle";
    matchedRoomId.value = null;
    opponent.value = null;
    elapsedSeconds.value = 0;
    error.value = null;
  };

  if (getCurrentScope()) {
    onScopeDispose(() => {
      cancelMatch();
    });
  }

  return {
    status,
    matchedRoomId,
    opponent,
    elapsedSeconds,
    error,
    startRandomMatch,
    cancelMatch,
  };
}
