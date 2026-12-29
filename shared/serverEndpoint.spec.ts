import { describe, it, expect, afterEach } from "vitest";
import {
  DEFAULT_PROD_GAME_SERVER_URL,
  resolveHttpServerUrl,
  resolveWsServerUrl,
} from "./serverEndpoint";

describe("serverEndpoint URL resolution", () => {
  afterEach(() => {
    delete (globalThis as any).__NUXT__;
  });

  it("uses explicit overrideUrl and strips trailing slashes", () => {
    expect(resolveHttpServerUrl({ overrideUrl: "https://custom.example.com/" })).toBe(
      "https://custom.example.com",
    );
    expect(resolveWsServerUrl({ overrideUrl: "wss://custom.example.com///" })).toBe(
      "wss://custom.example.com",
    );
  });

  it("resolves localhost and 127.0.0.1 to port 8787 for local development", () => {
    const localhostLoc = {
      protocol: "http:",
      hostname: "localhost",
      host: "localhost:3000",
      origin: "http://localhost:3000",
    };
    expect(resolveHttpServerUrl({ location: localhostLoc })).toBe("http://localhost:8787");
    expect(resolveWsServerUrl({ location: localhostLoc })).toBe("ws://localhost:8787");

    const loopbackLoc = {
      protocol: "http:",
      hostname: "127.0.0.1",
      host: "127.0.0.1:3000",
      origin: "http://127.0.0.1:3000",
    };
    expect(resolveHttpServerUrl({ location: loopbackLoc })).toBe("http://127.0.0.1:8787");
    expect(resolveWsServerUrl({ location: loopbackLoc })).toBe("ws://127.0.0.1:8787");
  });

  it("uses configured game server URL on production host and converts protocol for WebSocket", () => {
    const prodLoc = {
      protocol: "https:",
      hostname: "mine-imposer-nuxt.yohfrid04.workers.dev",
      host: "mine-imposer-nuxt.yohfrid04.workers.dev",
      origin: "https://mine-imposer-nuxt.yohfrid04.workers.dev",
    };

    expect(
      resolveHttpServerUrl({
        location: prodLoc,
        configuredUrl: "https://game.example.com/",
      }),
    ).toBe("https://game.example.com");
    expect(
      resolveWsServerUrl({
        location: prodLoc,
        configuredUrl: "https://game.example.com/",
      }),
    ).toBe("wss://game.example.com");

    expect(
      resolveWsServerUrl({
        location: prodLoc,
        configuredUrl: "http://game.example.com",
      }),
    ).toBe("ws://game.example.com");
  });

  it("falls back to DEFAULT_PROD_GAME_SERVER_URL on production host when runtimeConfig is unset", () => {
    const prodLoc = {
      protocol: "https:",
      hostname: "mine-imposer-nuxt.yohfrid04.workers.dev",
      host: "mine-imposer-nuxt.yohfrid04.workers.dev",
      origin: "https://mine-imposer-nuxt.yohfrid04.workers.dev",
    };

    expect(resolveHttpServerUrl({ location: prodLoc })).toBe(DEFAULT_PROD_GAME_SERVER_URL);
    expect(resolveWsServerUrl({ location: prodLoc })).toBe(
      DEFAULT_PROD_GAME_SERVER_URL.replace(/^https:/, "wss:"),
    );
  });

  it("reads gameServerUrl from Nuxt runtime config on globalThis.__NUXT__", () => {
    (globalThis as any).__NUXT__ = {
      config: {
        public: {
          gameServerUrl: "https://custom-server.workers.dev/",
        },
      },
    };
    const prodLoc = {
      protocol: "https:",
      hostname: "mine-imposer-nuxt.yohfrid04.workers.dev",
      host: "mine-imposer-nuxt.yohfrid04.workers.dev",
      origin: "https://mine-imposer-nuxt.yohfrid04.workers.dev",
    };

    expect(resolveHttpServerUrl({ location: prodLoc })).toBe("https://custom-server.workers.dev");
    expect(resolveWsServerUrl({ location: prodLoc })).toBe("wss://custom-server.workers.dev");
  });

  it("falls back to localhost:8787 when location is unavailable", () => {
    expect(resolveHttpServerUrl({ location: null })).toBe("http://localhost:8787");
    expect(resolveWsServerUrl({ location: null })).toBe("ws://localhost:8787");
  });
});
