import { defineConfig } from "vite";

export default defineConfig({
  publicDir: false,
  build: {
    target: "es2023", outDir: "dist-lib", minify: false,
    lib: { entry: "src/lib.ts", formats: ["es"], fileName: () => "heatmap.js" },
    rolldownOptions: { output: { postBanner: "// Built from https://github.com/kalebtkim/resume-heatmap with `npm run build:lib`. Change it there." } },
  },
});
