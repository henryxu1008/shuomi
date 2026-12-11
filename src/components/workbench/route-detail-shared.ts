export type DetailState = {
  active: string; setActive: (value: string) => void;
  query: string; setQuery: (value: string) => void;
  submit: (label: string) => void;
  filters: Record<string,string>;
  setFilter: (name: string, value: string) => void;
  resetFilters: () => void;
};
export function downloadDemoCsv(name:string,rows:string[][]) {
  const escape = (value:string) => {
    const safe=/^[=+\-@\t\r]/.test(value)?"'"+value:value;
    return '"' + safe.replaceAll('"','""') + '"';
  };
  const csv="\uFEFF"+rows.map(row=>row.map(escape).join(",")).join("\r\n");
  const url=URL.createObjectURL(new Blob([csv],{type:"text/csv;charset=utf-8"}));
  const anchor=document.createElement("a");anchor.href=url;anchor.download=name;
  document.body.appendChild(anchor);anchor.click();anchor.remove();
  window.setTimeout(()=>URL.revokeObjectURL(url),1000);
}


