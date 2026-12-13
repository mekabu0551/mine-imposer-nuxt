import { defineConfig } from "void/config";

export default defineConfig({
  cloudflare: {
    name: "mine-imposer-nuxt",
    compatibility_date: "2026-02-24",
    compatibility_flags: ["nodejs_compat", "nodejs_als"],
  },
});
