import {defineConfig,devices} from "@playwright/test";
export default defineConfig({
 testDir:"./e2e",testMatch:"listing-transaction-repository.spec.ts",
 timeout:30000,retries:0,reporter:"line",use:{...devices["Desktop Chrome"],trace:"retain-on-failure"}
});
