import { defineConfig } from "vite-plus";

export default defineConfig({
  lint: { options: { typeAware: true, typeCheck: true } },
  pack: { entry: { index: "src/index.ts" }, platform: "neutral", dts: true },
});
