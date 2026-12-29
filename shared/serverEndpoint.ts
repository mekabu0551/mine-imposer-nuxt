export const DEFAULT_PROD_GAME_SERVER_URL = "https://mine-imposer-server.yohfrid04.workers.dev";

export interface LocationLike {
  protocol: string;
  hostname: string;
  host: string;
  origin?: string;
}

export interface ResolveServerUrlOptions {
  overrideUrl?: string;
  configuredUrl?: string;
  location?: LocationLike | null;
}

function stripTrailingSlashes(url: string): string {
  return url.replace(/\/+$/, "");
}

function toHttpUrl(url: string): string {
  return stripTrailingSlashes(url).replace(/^wss:/i, "https:").replace(/^ws:/i, "http:");
}

function toWsUrl(url: string): string {
  return stripTrailingSlashes(url).replace(/^https:/i, "wss:").replace(/^http:/i, "ws:");
}

function getRuntimeConfiguredUrl(): string | undefined {
  const nuxtConfigUrl = (globalThis as any).__NUXT__?.config?.public?.gameServerUrl;
  if (typeof nuxtConfigUrl === "string" && nuxtConfigUrl.trim().length > 0) {
    return nuxtConfigUrl.trim();
  }
  return undefined;
}

function getCurrentLocation(locationOption?: LocationLike | null): LocationLike | null {
  if (locationOption !== undefined) {
    return locationOption;
  }
  if (typeof window !== "undefined" && window.location) {
    return window.location;
  }
  return null;
}

export function resolveHttpServerUrl(options: ResolveServerUrlOptions = {}): string {
  if (options.overrideUrl) {
    return toHttpUrl(options.overrideUrl);
  }

  const loc = getCurrentLocation(options.location);
  if (!loc) {
    return "http://localhost:8787";
  }

  if (loc.hostname === "localhost" || loc.hostname === "127.0.0.1") {
    return `http://${loc.hostname}:8787`;
  }

  const target =
    options.configuredUrl !== undefined
      ? options.configuredUrl.trim()
      : getRuntimeConfiguredUrl() || DEFAULT_PROD_GAME_SERVER_URL;

  if (target) {
    return toHttpUrl(target);
  }

  return loc.origin ? stripTrailingSlashes(loc.origin) : `${loc.protocol}//${loc.host}`;
}

export function resolveWsServerUrl(options: ResolveServerUrlOptions = {}): string {
  if (options.overrideUrl) {
    return toWsUrl(options.overrideUrl);
  }

  const loc = getCurrentLocation(options.location);
  if (!loc) {
    return "ws://localhost:8787";
  }

  if (loc.hostname === "localhost" || loc.hostname === "127.0.0.1") {
    return `ws://${loc.hostname}:8787`;
  }

  const target =
    options.configuredUrl !== undefined
      ? options.configuredUrl.trim()
      : getRuntimeConfiguredUrl() || DEFAULT_PROD_GAME_SERVER_URL;

  if (target) {
    return toWsUrl(target);
  }

  const protocol = loc.protocol === "https:" ? "wss:" : "ws:";
  return `${protocol}//${loc.host}`;
}
