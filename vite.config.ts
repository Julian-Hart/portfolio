import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  build: {
    // Three.js + post-processing is one ~380 kB (gzip) bundle; that's expected for the 3D scene.
    chunkSizeWarningLimit: 1600,
  },
});
