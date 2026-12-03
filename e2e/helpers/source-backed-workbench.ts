import {expect,type Page} from "@playwright/test";

/** Initialize only the isolated Playwright browser session. The normal
 * admin-demo bootstrap now creates eight source-backed projects AFTER saving
 * a recoverable snapshot, so E2E must not bypass the production migration. */
export async function seedSourceBackedWorkbench(page:Page){
 const scope="SM-ENT-000001:admin";
 await page.goto("/shuomi/#/workbench/ai/projects/mine");
 await expect(page.locator('[data-project-showcase="true"]')).toBeVisible();
 await expect.poll(()=>page.evaluate(scope=>{
  const read=(key:string)=>JSON.parse(sessionStorage.getItem(key)||"null");
  return {reset:sessionStorage.getItem("shuomi:admin-eight-project-reset-v11:"+scope),
   projects:read("shuomi-preview-projects-clean-v1:"+scope)?.length??0,
   tasks:read("shuomi-task-center-clean-v1:"+scope)?.length??0,
   knowledge:read("shuomi-showcase-knowledge-groups-clean-v1:"+scope)?.items?.length??0,
   skills:read("shuomi-preview-personal-skills-clean-v1")?.length??0,
   reports:read("shuomi-reports-clean-v1:"+scope)?.reports?.length??0};
 },scope)).toEqual({reset:"done",projects:8,tasks:23,knowledge:5,skills:5,reports:4});
}
