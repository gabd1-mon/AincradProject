import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["testes/**/*.test.ts"],
    globalSetup: ["testes/preparar.ts"],
    testTimeout: 120_000,
    hookTimeout: 300_000,
  },
});
