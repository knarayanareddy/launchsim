import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react-swc";
import tailwindcss from "@tailwindcss/vite";
import path from "node:path";
import { componentTagger } from "lovable-tagger";

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const devHost = env.DEV_HOST || process.env.DEV_HOST || "127.0.0.1";

  return {
  server: {
    // Bind loopback by default. Set DEV_HOST=0.0.0.0 only when a proxied
    // preview host must reach the dev server.
    host: devHost,
    port: 8080,
    strictPort: true,
    hmr: {
      overlay: false,
    },
    // Vite 5.4.12+ rejects requests whose Host header isn't allowlisted, which
    // breaks proxied preview environments. Allow localhost plus the hosted
    // preview domains; never use "*" in production builds (this is dev-only).
    allowedHosts: [
      "localhost",
      "127.0.0.1",
      ".e2b.app",
      ".lovable.app",
      ".lovableproject.com",
    ],
  },
  preview: {
    host: devHost,
    port: 8080,
    allowedHosts: [".e2b.app", ".lovable.app", "localhost"],
  },
  plugins: [react(), tailwindcss(), mode === "development" && componentTagger()].filter(Boolean),
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "./src"),
    },
    dedupe: [
      "react",
      "react-dom",
      "react/jsx-runtime",
      "react/jsx-dev-runtime",
      "@tanstack/react-query",
      "@tanstack/query-core",
    ],
  },
  build: {
    // Split the heavy, route-specific vendors out of the entry chunk. The entry
    // was 655 kB before code-splitting because jspdf + recharts were pulled in
    // eagerly.
    // Vite 8 / Rolldown require the function form of manualChunks; the object
    // form is no longer accepted. Keep the same three vendor buckets.
    rollupOptions: {
      output: {
        manualChunks(id: string) {
          if (!id.includes("node_modules")) return;
          if (
            id.includes("jspdf") ||
            id.includes("html2canvas") ||
            id.includes("dompurify")
          ) {
            return "pdf";
          }
          if (id.includes("recharts") || id.includes("d3-")) return "charts";
          if (
            /node_modules\/(react|react-dom|scheduler|react-router|react-router-dom)\//.test(
              id,
            )
          ) {
            return "react-vendor";
          }
          return;
        },
      },
    },
    // The pdf/charts chunks are legitimately large; keep the warning meaningful.
    chunkSizeWarningLimit: 700,
  },
  };
});
