import { existsSync } from "node:fs";
import { defineConfig } from "vitest/config";
import { coverage } from "./vitest.coverage.mjs";

// ローカル環境では、.env.local の値(ローカルの Supabase の URL と API キー)を読む。
// CI には .env.local がなく、ワークフローが環境変数を渡す。
if (existsSync(".env.local")) {
  process.loadEnvFile(".env.local");
}

export default defineConfig({
  resolve: {
    // tsconfig.json の paths(@/*)を、テストでも使う
    tsconfigPaths: true,
  },
  test: {
    environment: "node",
    // 単体テストと結合テストの結果をまとめるとき(--merge-reports)も、この設定を使う
    coverage,
    // 単体テストは、テストするファイルの隣に置く。データベースは、ローカルの Supabase を使う(TST-004)
    projects: [
      {
        extends: true,
        test: {
          name: "unit",
          include: [
            "src/**/*.test.ts",
            "src/**/*.test.tsx",
            "scripts/**/*.test.ts",
          ],
          exclude: ["src/**/*.serial.test.ts"],
          sequence: { groupOrder: 0 },
        },
      },
      {
        // すべてのデータを扱う処理(定期実行の処理の Route Handler など)のテスト。
        // ほかのテストが終わってから、1ファイルずつ動かす(TST-023)
        extends: true,
        test: {
          name: "unit-serial",
          include: ["src/**/*.serial.test.ts"],
          fileParallelism: false,
          sequence: { groupOrder: 1 },
        },
      },
    ],
  },
});
