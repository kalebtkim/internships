import { defineConfig } from "vite";

export default defineConfig({
  publicDir: false,
  build: {
    // Writes straight into the internship site; emptyOutDir off so the rest of site/reviewer survives.
    target: "es2023", outDir: "../../site/reviewer", emptyOutDir: false, minify: false,
    lib: { entry: "src/lib.ts", formats: ["es"], fileName: () => "heatmap.js" },
    rolldownOptions: { output: { postBanner: "// Built from packages/resume-heatmap with `npm run build:lib` (in that folder). Change it there." } },
  },
});
