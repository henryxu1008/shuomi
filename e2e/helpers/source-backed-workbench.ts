import {expect,type Page} from "@playwright/test";

/** Populate only a fresh Playwright browser context, after the normal empty
 * workspace migration has run. Never enable fixture reseeding in application code. */
export async function seedSourceBackedWorkbench(page:Page){
 const scope="SM-ENT-000001:admin";
 await page.goto("/shuomi/#/workbench/ai/projects/mine");
 await expect(page.locator('[data-project-showcase="true"]')).toBeVisible();
 await expect.poll(()=>page.evaluate(scope=>sessionStorage.getItem("shuomi-ai-showcase-empty-v10:"+scope),scope)).toBe("done");
 await page.evaluate(scope=>sessionStorage.removeItem("shuomi:traceable-six-project-v8:"+scope),scope);
 await page.reload();
 await expect.poll(()=>page.evaluate(scope=>{
  const read=(key:string)=>JSON.parse(sessionStorage.getItem(key)||"null");
  return {projects:read("shuomi-preview-projects-clean-v1:"+scope)?.length??0,
   tasks:read("shuomi-task-center-clean-v1:"+scope)?.length??0,
   knowledge:read("shuomi-showcase-knowledge-groups-clean-v1:"+scope)?.items?.length??0,
   skills:read("shuomi-preview-personal-skills-clean-v1")?.length??0,
   reports:read("shuomi-reports-clean-v1:"+scope)?.reports?.length??0};
 },scope)).toEqual({projects:6,tasks:19,knowledge:4,skills:4,reports:3});
}
