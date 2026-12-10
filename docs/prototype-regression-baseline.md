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
