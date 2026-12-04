export const reportPermissions=["reports.occupancy_rates","reports.revenue_source","reports.arrivals_departures","reports.room_type","reports.channels","reports.website_conversion","reports.complimentary","reports.physical_occupancy","reports.tax","reports.forecast","reports.reconciliation"] as const;
export function hasReportAccess(role:string|null|undefined,permissions:readonly string[]|undefined,key:string):boolean{
 return role==='admin'||permissions?.includes(key)===true;
}
export function hasAnyReportAccess(role:string|null|undefined,permissions:readonly string[]|undefined):boolean{
 return role==='admin'||reportPermissions.some(key=>permissions?.includes(key)===true);
}
