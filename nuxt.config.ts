import { voidPlugin } from "void";

// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  compatibilityDate: "2025-07-15",
  devtools: { enabled: true },
  telemetry: false,
  modules: ["@vizejs/nuxt", "@nuxtjs/tailwindcss"],
  vize: {
    compiler: true,
  },
  typescript: {
    tsConfig: {
      compilerOptions: {
        noUncheckedIndexedAccess: false,
      },
    },
    sharedTsConfig: {
      compilerOptions: {
        noUncheckedIndexedAccess: false,
      },
    },
    nodeTsConfig: {
      compilerOptions: {
        noUncheckedIndexedAccess: false,
      },
    },
  },
  nitro: {
    preset: "cloudflare-module",
    modules: ["void/nitro"],
    cloudflare: { dev: { configPath: "./.void-wrangler.jsonc" } },
    typescript: {
      tsConfig: {
        compilerOptions: {
          noUncheckedIndexedAccess: false,
        },
      },
    },
  },
  vite: {
    plugins: [voidPlugin()],
  },
  runtimeConfig: {
    public: {
      gameServerUrl:
        process.env.NUXT_PUBLIC_GAME_SERVER_URL ||
        "https://mine-imposer-server.yohfrid04.workers.dev",
    },
  },
  app: {
    head: {
      title: "マインインポーザー (Mine Imposer)",
      meta: [
        { name: "description", content: "「論理」×「速度」×「心理戦」の対戦型マインスイーパー" },
      ],
      link: [
        { rel: "icon", type: "image/svg+xml", href: "/favicon.svg" },
        { rel: "preconnect", href: "https://fonts.googleapis.com" },
        { rel: "preconnect", href: "https://fonts.gstatic.com", crossorigin: "" },
        {
          rel: "stylesheet",
          href: "https://fonts.googleapis.com/css2?family=Inter:wght@400;600;800&family=JetBrains+Mono:wght@400;700&display=swap",
        },
      ],
    },
  },
  css: ["~/assets/css/main.css"],
});
