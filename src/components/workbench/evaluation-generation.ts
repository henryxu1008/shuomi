/** The configured generation service is optional in the static preview.
 * Never turn a local placeholder into a claimed automatic AI result. */
export function configuredEvaluationOutcomeApi(){
 return (process.env.NEXT_PUBLIC_SHUOMI_OUTCOME_API||(typeof document!=="undefined"?document.querySelector<HTMLMetaElement>('meta[name="shuomi-outcome-api"]')?.content:"")||"").replace(/\/$/,"");
}
export type EvaluationGenerationTarget={owner:"task"|"project";id:string;needKey:string};
export function evaluationAutoPath(path:string|undefined){return path?path+"&evaluationAuto=1":undefined;}
export function evaluationGenerationMode(kind:string){return kind==="knowledge"?3:kind==="skill"?4:kind==="report"?5:null;}
export function evaluationCanGenerate(api:string,kind:string){return Boolean(api)&&evaluationGenerationMode(kind)!==null;}
