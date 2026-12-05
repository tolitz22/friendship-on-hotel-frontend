export const auditActorName=(id:string,name?:string|null,currentId?:string|null,currentName?:string|null)=>{
 if(name?.trim())return name.trim();
 if(currentId&&id===currentId)return currentName?.trim()||'You';
 return 'Employee name unavailable';
};
