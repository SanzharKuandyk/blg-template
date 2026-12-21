import vue from "@vitejs/plugin-vue";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [vue()],
  build: {
    target: "es2022",
    outDir: "dist/client",
    emptyOutDir: true,
  },
  server: {
    allowedHosts: true,
    fs: {
      deny: [
        ".env",
        ".env.*",
        "*.{crt,pem}",
        "**/.git/**",
        "**/data/**",
        "**/src/server/**",
        "**/scripts/**",
      ],
    },
  },
});
