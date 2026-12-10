# 硕米原型回归基线与整改顺序

基线：`f7b79074d18e0c9a4e84e74f34a56e72641dfcd6`。此文档记录验收要求，不表示已运行或通过。业务闭环参考正式项目 [#1945 的整改清单](https://github.com/henryxu1008/shuomi-ai-commerce/issues/1945#issuecomment-7594129026)，已有 [PR #1](https://github.com/henryxu1008/shuomi/pull/1) 负责 Chat 到任务的准确关联，不重复实现。

## 运行现有验证

在仓库根目录，Node 24、pnpm 11.19.0，使用既有 lockfile：

```sh
pnpm install --frozen-lockfile
pnpm run build:pages
pnpm exec playwright install chromium
pnpm exec playwright test --config playwright.sidebar.config.ts
pnpm exec playwright test --config playwright.showcase-interactions.config.ts --shard=1/2
pnpm exec playwright test --config playwright.showcase-interactions.config.ts --shard=2/2
```

单测和资源完整性检查沿用 [Pages 工作流](../.github/workflows/pages-showcase.yml) 中两个 Vitest 测试组和资产检查。日常小 PR 可先运行受影响用例，合并前需核对完整相关回归。正式 Next.js 路径受到影响时补 `pnpm typecheck`、`pnpm lint`、`pnpm test`、`pnpm build` 或相关 E2E，并记录选择理由。依赖安装或浏览器不可用时记录 NOT_RUN，不将静态检查代替运行证据。

## 行为验收矩阵

| 场景 | 通过标准 |
| --- | --- |
| 导航、主题、响应式 | URL、侧栏与实际页面一致；直接访问、刷新、返回正常；现有桌面/小屏布局、明暗主题无非预期变化 |
| Chat、任务、项目 | 普通需求不强制变成项目；长任务可追踪；以精确 ID 连接原会话、任务、项目和成果；刷新仍可回读 |
| 业务闭环 | 明确选择商品 → 资料检查 → 内容审核采用 → 合格图片/SKU → 刊登资料检查 → 模拟提交记录/回读；缺前置结果时不能误完成 |
| 通用性 | 换一个非默认合成商品/批次/模板仍可执行同一合法流程；不依赖固定名称或 ID 触发业务 |
| 任务恢复 | 缺信息、失败、部分成功、取消、重试均有明确状态；不重复已成功工作、不伪造结果 |
| 数据存储 | 刷新、重开、作用域切换符合既有持久化契约；损坏或写失败不伪称成功；迁移不丢已有数据 |
| 企业隔离 | A/B 企业及需要成员隔离的偏好互不覆盖；返回 A 恢复 A 的配置；未配置有明确默认值 |
| 安全边界 | 不进行真实模型调用、扣费、平台提交、生产数据变更或未经授权的发布 |

每个行为改动应有可复现步骤、受影响文件和对应自动化断言；记录实际命令、退出结果和未验证项。

## 整改顺序及并行约束

1. P0：工程约束和 PR 回归基线；保留已有发布门禁，不弱化测试。
2. P0：按 #1945 完成 Chat/任务/项目业务闭环。先成果引用、目标完成条件、必要确认与任务归属；与 PR #1 协调共享文件，不开第二条 Chat Writer。
3. P1：去掉固定 fixture 分支、修复企业配置作用域与存储一致性。先复现、补测试、再小步迁移，不更改现有界面和正式路径契约。
4. P1：统一导航的事实来源，验证浏览器历史、刷新与深链接。
5. P2：按职责渐进拆分巨型组件及公共样式；清理冗余代码前证明不可达并完成回归。

业务闭环优先于大型架构重构；不要求一次性统一所有存储、重新设计 UI 或迁移框架。原型不承担生产领域事实、真实权限、计费及平台执行。

## 当前落地清单（未合并）

Fork 的 Issues 功能已启用，整改拆单为 [#8](https://github.com/henryxu1008/shuomi/issues/8)、[#10](https://github.com/henryxu1008/shuomi/issues/10)、[#12](https://github.com/henryxu1008/shuomi/issues/12)、[#14](https://github.com/henryxu1008/shuomi/issues/14)、[#16](https://github.com/henryxu1008/shuomi/issues/16)、[#18](https://github.com/henryxu1008/shuomi/issues/18)。以 Issue 和最新 PR HEAD 为准，避免重复。以下 PR 已提交但不得当作已验收或已合并。

| 已提交 PR | 范围 | 验收状态 |
| --- | --- | --- |
| [#1](https://github.com/henryxu1008/shuomi/pull/1) | Chat/任务/项目、商品资料到标题采用及图片策划的本地闭环 | Ready；PR 最新说明报告定向单测、构建和浏览器验证，尚未独立复现；到刊登的同项目交接仍未完成 |
| [#2](https://github.com/henryxu1008/shuomi/pull/2) | 工程规范、回归基线及 PR CI | Ready；等待 CI/评审 |
| [#3](https://github.com/henryxu1008/shuomi/pull/3) | 智能体模型偏好作用域与写入失败 | Ready；新增单测未运行 |
| [#4](https://github.com/henryxu1008/shuomi/pull/4) | 刊登账本恢复与存储读取错误 | Ready；新增单测未运行 |
| [#5](https://github.com/henryxu1008/shuomi/pull/5) | 分离普通刊登与预制演示；保留选择及 mode | Ready；新增 Chromium 用例未运行 |
| [#6](https://github.com/henryxu1008/shuomi/pull/6) | 暂停/停止/完成项目启动守卫 | Ready；最新 #1 已包含同类启动守卫，合并时去重 |
| [#20](https://github.com/henryxu1008/shuomi/pull/20) | Pages 原型使用 shell route、导航与历史一致 | Ready；新增 Chromium 测试未运行 |

### 待实施（不是完成声明）

- [ ] **P0 Chat、任务、项目职责及必要确认**：`project-evaluation-gate.ts` 强制店铺、`showcase-project-plan.ts` 固定方案、`chat-new-preview.tsx` 模式分流。用明确业务依赖表达是否需要店铺；未知依赖需确认，不能默认为安全。调研、选品、独立内容可无店铺；刊登/经营/履约保留已绑定可访问店铺校验。简单需求不强制项目；仅必要信息、风险、授权处请求确认。与 #1 协调唯一 Writer。验收无店铺调研可推进、缺店铺刊登阻断、原 ID 回读。
- [ ] **P0 成果传递与目标达成**：`project-execution-plan.ts`、`showcase-project-data.ts`、`showcase-task-center.tsx`。复用原业务记录及 milestone 以准确 ID/版本连接阶段输出和后续输入；交付物缺失不得称目标达成；区分执行结束/部分成功/目标达成。测试至少两个不同商品的资料→内容审核→图片/SKU→刊登资料→本地模拟回执→汇总；缺前置成果阻断，刷新可回读。不得增加虚假成功、生产副作用或第二事实源。
- [ ] **P0 计划修订与恢复**：复用 `project-plan-revision.ts` 和原生命周期。区分计划任务、参考记录、补救任务；已完成/执行历史保持不变，失败仅重试未完成项。#6 仅处理启动入口，仍需检查任务详情、恢复、暂停/停止跨入口。不为此引入 DAG 引擎。
- [ ] **P1 隔离固定场景**：`listing/showcase-listing-stages.tsx` 预制 Amazon 初始化及提交分支；保留已存在的明确模拟场景，但普通业务提交只根据用户精确选择、版本、模板 ID、店铺、规则和模式。初始化幂等、不得覆盖筛选或已处理状态。#5 已分离普通提交与预制分支，新增改名模板和 mode 用例；仍需验证两个非默认批次、预制初始化幂等性及定时未接通。
- [ ] **P1 账本事实源与并发**：`listing/showcase-upload-tasks.ts` 等。先盘点所有读写者、旧 fixture/reset/migration 与事件，逐账本收敛唯一权威源及版本/冲突语义；必要时利用现有 IndexedDB 事务。不丢存量数据、不静默覆盖；#4 的恢复修复不等于跨标签页一致性。验收两标签页先后/并发写入、刷新、重开、配额失败、损坏与身份切换。
- [ ] **P1 路由唯一事实源**：`demo-workbench-preview.tsx` 的 currentPath、SectionPageTabs、navigateInline 及 Pages Hash shim。与 #3 有共享文件，待合并后从新 main 修改；不迁移框架，不破坏正式 Next.js 路由。验收组内页签、跨模块、深链接、精确 taskId/storeId、前进后退、刷新及桌面/移动菜单。
- [ ] **P2 Chat 等巨型组件渐进拆分及异步处理**：消息/资源选择/任务创建/项目规划/轮询按职责拆分；轮询串行或取消、失败可见、稳定消息 ID，验证切换会话不串写。与 #1 和 P0 唯一 Writer 协调；不一次性重写。
- [ ] **P2 刊登/壳组件及公共样式收敛**：配置、字段编辑、审核；App Shell 导航/主题；复用现有公共组件、设计令牌，保留响应式布局和暗色主题。每个小 PR 有前后交互及截图、单测与 Pages 构建。
- [ ] **P3 冗余路径及 CI 性能**：审计 Next/Vite 入口、不可达依赖；证明不可达且回归通过才删除。优化测试调度/重复构建而非删除或跳过断言；保持发布门禁。

执行阻塞：当前 Fork 的 PR HEAD 尚无 Actions 运行记录，未证明 Actions 已启用；本会话不能运行完整依赖构建和 Chromium。不得把静态评审当作 CI 成功。Issues 已启用；Actions 用户报告已启用，但 API 尚未返回工作流运行。以实际 HEAD 证据完成评审/CI；不得为解除阻塞放宽测试或直接合并。