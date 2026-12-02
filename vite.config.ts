import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  build: {
    // Three.js is one ~340 kB (gzip) bundle; that's expected for the 3D scene.
    chunkSizeWarningLimit: 1600,
  },
});
