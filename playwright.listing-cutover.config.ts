import {defineConfig,devices} from "@playwright/test";
export default defineConfig({
 testDir:"./e2e",testMatch:"showcase-listing-cutover.spec.ts",
 timeout:120000,expect:{timeout:15000},retries:0,reporter:"line",
 use:{...devices["Desktop Chrome"],baseURL:"http://127.0.0.1:4173",trace:"retain-on-failure",screenshot:"only-on-failure"},
 webServer:{command:"pnpm exec vite preview --config vite.pages.config.ts --host 127.0.0.1 --port 4173",url:"http://127.0.0.1:4173/shuomi/",reuseExistingServer:false,timeout:45000}
});
