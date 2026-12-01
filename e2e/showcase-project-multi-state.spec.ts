import {expect,test} from "@playwright/test";

const base="/shuomi/#/workbench";
const scope="SM-ENT-000001:admin";

test("project, task, knowledge, skill and report showcase data starts empty after requested reset",async({page})=>{
 await page.goto(base+"/ai/projects/mine");
 await expect(page.locator('[data-project-showcase="true"]')).toBeVisible();
 const data=await page.evaluate((scope)=>{
  const projects=JSON.parse(sessionStorage.getItem("shuomi-preview-projects-clean-v1:"+scope)||"null");
  const tasks=JSON.parse(sessionStorage.getItem("shuomi-task-center-clean-v1:"+scope)||"null");
  const knowledge=JSON.parse(sessionStorage.getItem("shuomi-showcase-knowledge-groups-clean-v1:"+scope)||"null");
  const skills=JSON.parse(sessionStorage.getItem("shuomi-preview-personal-skills-clean-v1")||"null");
  const reports=JSON.parse(sessionStorage.getItem("shuomi-reports-clean-v1:"+scope)||"null");
  return {projects,tasks,knowledge,skills,reports};
 },scope);
 expect(data.projects).toEqual([]);
 expect(data.tasks).toEqual([]);
 expect(data.knowledge).toEqual({groups:[],items:[]});
 expect(data.skills).toEqual([]);
 expect(data.reports).toEqual({groups:[],reports:[]});
 await expect(page.locator('tr[data-project-id]')).toHaveCount(0);
});

test("reopening five modules does not automatically recreate old examples",async({page})=>{
 const paths=["/ai/projects/mine","/ai/tasks/pending","/ai/knowledge/mine","/agents/skills/mine","/ai/reports/all"];
 for(const path of paths){
  await page.goto(base+path);
  await expect(page.locator('[data-invalid-showcase-route]')).toHaveCount(0);
 }
 const counts=await page.evaluate((scope)=>({
  projects:JSON.parse(sessionStorage.getItem("shuomi-preview-projects-clean-v1:"+scope)||"[]").length,
  tasks:JSON.parse(sessionStorage.getItem("shuomi-task-center-clean-v1:"+scope)||"[]").length,
  knowledge:JSON.parse(sessionStorage.getItem("shuomi-showcase-knowledge-groups-clean-v1:"+scope)||'{"items":[]}').items.length,
  skills:JSON.parse(sessionStorage.getItem("shuomi-preview-personal-skills-clean-v1")||"[]").length,
  reports:JSON.parse(sessionStorage.getItem("shuomi-reports-clean-v1:"+scope)||'{"reports":[]}').reports.length
 }),scope);
 expect(counts).toEqual({projects:0,tasks:0,knowledge:0,skills:0,reports:0});
});
