import {defineConfig,devices} from "@playwright/test";
export default defineConfig({
 testDir:"./e2e",testMatch:["showcase-admin-v5-review.spec.ts","showcase-goal-actions.spec.ts","showcase-cross-module-actions.spec.ts","showcase-light-library-theme.spec.ts","showcase-theme-persistence.spec.ts","showcase-light-supply-submenus.spec.ts","showcase-figma-intelligent-market.spec.ts","showcase-account-profile-figma-vuexy.spec.ts","showcase-account-suite-lifecycle.spec.ts","showcase-chat-collections.spec.ts","showcase-chat-natural-intent.spec.ts","showcase-task-local-artifact.spec.ts","showcase-resource-edit-chat.spec.ts","showcase-project-multi-state.spec.ts","showcase-knowledge-more-menu.spec.ts","showcase-skill-report-more-menu.spec.ts","showcase-task-center-visual.spec.ts","showcase-theme-surface-audit.spec.ts","showcase-dark-surface-parity.spec.ts","showcase-dark-vuexy-token-regression.spec.ts","showcase-all-dialog-theme-audit.spec.ts","showcase-store-center-empty.spec.ts","showcase-route-integrity.spec.ts","showcase-figma-withdrawal-actions.spec.ts","showcase-amazon-us-collection.spec.ts","showcase-selected-catalog-flow.spec.ts","showcase-pod-archived-print-assets.spec.ts"],
 // CI uses isolated Playwright contexts; distribute independent cases across the existing two shards.
 // Keep local scheduling unchanged and keep the existing worker budget, assertions and retries.
 fullyParallel:process.env.CI==="true",
 timeout:90000,expect:{timeout:12000},retries:0,reporter:"line",
 // Existing regression scenarios deliberately start with an already-initialized empty demo workspace.
 // The fresh-browser automatic initialization tests explicitly override this storage state.
 use:{storageState:{cookies:[],origins:[{origin:"http://127.0.0.1:4173",localStorage:[{name:"shuomi:workbench-test-fixtures-v12",value:"done"},{name:"shuomi-assessment-demo-v11-durable:SM-ENT-000001:admin",value:JSON.stringify({version:1,collections:{projects:[],tasks:[],knowledge:[],skills:[],reports:[]}})}]}]},baseURL:"http://127.0.0.1:4173",screenshot:"only-on-failure",trace:"retain-on-failure",...devices["Desktop Chrome"]},
 webServer:{command:"pnpm exec vite preview --config vite.pages.config.ts --host 127.0.0.1 --port 4173",url:"http://127.0.0.1:4173/shuomi/",reuseExistingServer:false,timeout:45000},
});
