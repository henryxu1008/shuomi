/** Canonical client-side route registry for the GitHub Pages showcase.
 * Keep the canonical page routes aligned with the actual DemoWorkbenchPreview branches.
 * Unrecognized paths must NOT fall through to an invented demonstration page.
 */
export const showcaseRouteAliases:Readonly<Record<string,string>>={
 "/workbench/stores/mine":"/workbench/stores",
 "/workbench/ai/tasks/waiting":"/workbench/ai/tasks/pending",
 "/workbench/store-center/mine":"/workbench/stores",
};
export function canonicalShowcasePath(path:string):string{
 const normalized=path.replace(/\/{2,}/g,"/").replace(/\/$/,"")||"/workbench";
 return showcaseRouteAliases[normalized]??normalized;
}
export const showcaseExplicitRoutes=new Set([
 "/workbench","/workbench/notifications",
 "/workbench/store-center","/workbench/stores","/workbench/store-products","/workbench/store-orders","/workbench/store-purchases",
 "/workbench/ai/knowledge/archived","/workbench/agents/skills/archived","/workbench/ai/chat","/workbench/ai/chat/new","/workbench/ai/chat/recent","/workbench/ai/chat/saved","/workbench/ai/chat/archived",
 "/workbench/ai/projects","/workbench/ai/projects/mine","/workbench/ai/projects/active","/workbench/ai/projects/recent","/workbench/ai/projects/templates","/workbench/ai/projects/archived",
 "/workbench/ai/tasks","/workbench/ai/tasks/evaluating","/workbench/ai/tasks/archived","/workbench/ai/tasks/pending","/workbench/ai/tasks/running","/workbench/ai/tasks/completed","/workbench/ai/tasks/errors","/workbench/ai/tasks/paused","/workbench/ai/tasks/stopped","/workbench/ai/tasks/scheduled",
 "/workbench/ai/knowledge","/workbench/ai/knowledge/mine","/workbench/ai/knowledge/official",
 "/workbench/agents/skills","/workbench/agents/skills/mine","/workbench/agents/skills/official","/workbench/agents/skills/team",
 "/workbench/ai/reports","/workbench/ai/reports/all","/workbench/ai/reports/favorites","/workbench/ai/reports/recent","/workbench/ai/reports/deleted","/workbench/ai/reports/archived",
 "/workbench/listing","/workbench/listing/waiting","/workbench/listing/missing","/workbench/listing/review","/workbench/listing/uploaded",
 "/workbench/tools","/workbench/tools/mine","/workbench/tools/official","/workbench/tools/custom",
 "/workbench/my-supply","/workbench/my-supply/preferred","/workbench/my-supply/ecology","/workbench/services","/workbench/services/market","/workbench/services/mine","/workbench/services/join",
 "/workbench/supply/selected","/workbench/supply/catalogs","/workbench/supply/official","/workbench/supply/mine/procurement",
 "/workbench/data","/workbench/data/market","/workbench/data/api","/workbench/data/mine",
 "/workbench/plans","/workbench/plans/options","/workbench/plans/entitlements","/workbench/plans/usage","/workbench/plans/top-up","/workbench/plans/orders",
 "/workbench/account","/workbench/account/profile","/workbench/account/profile/settings","/workbench/account/profile/business","/workbench/account/profile/verification",
 "/workbench/account/organization","/workbench/account/organization/members","/workbench/account/organization/resources","/workbench/account/organization/audit",
 "/workbench/account/referrals","/workbench/account/referrals/center","/workbench/account/referrals/earnings","/workbench/account/referrals/withdrawals","/workbench/account/referrals/rules",
 "/workbench/overview/goals","/workbench/overview/stores","/workbench/overview/alerts","/workbench/overview/advice",
 "/workbench/agents","/workbench/agents/market","/workbench/agents/mine","/workbench/agents/custom",
 "/workbench/supply","/workbench/supply/applications","/workbench/supply/operator","/workbench/supply/selection",
 "/workbench/settings"
]);
export const showcaseAllowedRoutePrefixes=[
 "/workbench/tools/custom/","/workbench/agents/custom/","/workbench/store-orders/","/workbench/account/organization/","/workbench/account/referrals/",
 "/workbench/supply/catalogs/","/workbench/supply/applications/","/workbench/supply/selection/","/workbench/supply/operator/",
 "/workbench/data/mine/","/workbench/data/research/","/workbench/listing/","/workbench/agents/mine/","/workbench/notifications/"
] as const;
/** Path-level validation. Feature-specific pages still control record-level permission and ID checks. */
export function recognizedShowcasePath(input:string):boolean{
 const path=canonicalShowcasePath(input.split("?")[0]);
 return showcaseExplicitRoutes.has(path)||showcaseAllowedRoutePrefixes.some(prefix=>path.startsWith(prefix)&&path.length>prefix.length);
}
