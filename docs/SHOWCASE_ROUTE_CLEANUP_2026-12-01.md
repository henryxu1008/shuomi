# 硕米智能引擎｜全站路由和遗留页面专项清理（2026-12-01）

## 审计范围与结论

审查 GitHub Pages Showcase、演示主菜单、项目中心、任务中心和店铺中心。Git 树审计识别到约 158 个 src/app/workbench 下的 Next.js page.tsx 文件；它们属于正式工作台路由，不代表 158 个需要删除的遗留页面。

**明确根因：** 演示组件 DemoWorkbenchPreview 曾针对未知路由自动生成“示例项目、资料核对、最近更新”等虚构业务内容，导致错误导航看起来像可用页面。现已删除该兜底目录并将未知路由改为明确提示。

## 已修复

| 范围 | 本次操作 |
|---|---|
| 店铺旧地址 | /workbench/stores/mine 与 /workbench/store-center/mine 统一为现有 /workbench/stores；可保留具体 storeId |
| 任务旧入口 | /workbench/ai/tasks/waiting 统一为 /workbench/ai/tasks/pending |
| 正常项目入口 | 保留 /workbench/ai/projects/mine，未错误合并到进行中项目 |
| 未知演示路径 | 明确显示“当前入口未接入演示业务页面”，不再生成虚构列表/卡片 |
| 冗余旧版配置 | 清除约 47 行未再使用的 subpageCopy 与 titleFromPath |
| 项目业务跳转 | 校验操作类型、原业务来源、目标记录与允许路由；无法验证则阻止跳转 |
| 任务中心列表及弹窗 | 不再直接信任持久化业务 URL，统一复用业务操作注册表 |
| 已完成任务查看来源 | 重新解析真实来源，不使用旧业务 URL 直接跳转 |
| 测试 | 新增 Vitest 路由校验、Playwright 旧别名/未知路由/店铺深链回归，并加入 GitHub Pages 发布验收流程 |

## 重要代码

- src/components/workbench/showcase-route-registry.ts：演示路由与别名注册
- showcase/next-navigation.tsx：导航时规范化路径
- src/components/workbench/demo-workbench-preview.tsx：屏蔽未知页面生成
- src/components/workbench/project-operation-router.ts：业务操作检查
- src/components/workbench/showcase-project-center.tsx 和 showcase-task-center.tsx：跨模块跳转复用
- e2e/showcase-route-integrity.spec.ts：浏览器回归测试

## 保留与后续审计

正式 Next.js 的 stores/page.tsx、stores/[storeId]/page.tsx、授权回调及业务明细页尚未删除，原因是这些页面可能承担正式业务、权限校验、API 和测试职责。store-center-preview.tsx 等历史组件已发现，但需静态引用搜索和正式端联测后再判断是否可删，不能仅凭同名页面下结论。

仍需按实际二级菜单逐页点击验收；业务模块未真正接入的路径现会提示入口未接入而不是显示假的成功界面。项目与任务的真实 AI 执行、平台授权、业务状态回写不因本次路由清理自动完成。

**验收口径：** 只有 GitHub Actions 的 Pages 构建、路由单测、Playwright 菜单与交互检查通过，才可认定新版本部署有效。此清单只涵盖已检查并落实的源码，不表示正式站点所有页面完成验收。