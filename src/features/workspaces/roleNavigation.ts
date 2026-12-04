import {hasSettingsAccess} from '../settings/settingsNavigation';
import {hasAnyReportAccess} from '../reports/reportAccess';
import {cashierShiftsEnabled} from '../../lib/cashierFeature';
import type {StaffHotel} from '../../api/auth';

export type HotelRole='admin'|'front_desk'|'housekeeping'|'maintenance';
export type WorkspacePath='/messages'|'/'|'/front-desk'|'/reservations'|'/room-calendar'|
 '/rooms'|'/group-reservations'|'/guests'|'/housekeeping'|'/lost-found'|'/maintenance'|'/billing'|'/transactions'|'/cashier-shifts'|
 '/rate-calendar'|'/my-expense-claims'|'/expenses'|'/reports'|'/operational-exceptions'|'/manager-approvals'|'/settings'|'/staff'|
 '/occupancy-verification'|'/occupancy-coverage'|'/night-audit'|'/tax-policies'|'/tax-reports'|'/folio-night-accounting'|'/change-password'|'/reservation-demand'|'/reservation-policy'|'/reservation-simulation';

const allDaily:WorkspacePath[]=['/','/front-desk','/reservations','/group-reservations','/room-calendar','/rooms','/guests','/housekeeping','/lost-found','/maintenance','/billing','/cashier-shifts','/occupancy-verification','/occupancy-coverage'];
const allManagement:WorkspacePath[]=['/transactions','/rate-calendar','/expenses','/night-audit','/tax-policies','/tax-reports','/folio-night-accounting','/reports','/operational-exceptions','/manager-approvals','/settings','/staff','/change-password'];
const allAdvanced:WorkspacePath[]=['/reservation-demand','/reservation-policy','/reservation-simulation'];
const roleNav:Record<HotelRole,{daily:WorkspacePath[];management:WorkspacePath[];advanced:WorkspacePath[];label:string}>={
 admin:{daily:[...allDaily,'/messages'],management:allManagement,advanced:allAdvanced,label:'Admin'},
 front_desk:{daily:['/','/messages','/front-desk','/reservations','/room-calendar','/rooms','/guests','/billing','/cashier-shifts','/occupancy-coverage'],
  management:['/rate-calendar','/reports','/tax-reports','/settings','/my-expense-claims','/change-password'],advanced:[],label:'Reception'},
 housekeeping:{daily:['/','/messages','/housekeeping','/rooms','/maintenance','/lost-found','/occupancy-verification','/occupancy-coverage'],
  management:['/reports','/tax-reports','/rate-calendar','/my-expense-claims','/change-password'],advanced:[],label:'Housekeeping'},
 maintenance:{daily:['/','/messages','/maintenance','/rooms','/housekeeping','/occupancy-coverage'],
  management:['/reports','/tax-reports','/rate-calendar','/my-expense-claims','/change-password'],advanced:[],label:'Maintenance'},
};
export function selectedRole(hotels:StaffHotel[]|undefined,hotelId:string|null):HotelRole|null{
 const role=hotels?.find(hotel=>hotel.id===hotelId)?.role;
 return role==='admin'||role==='front_desk'||role==='housekeeping'||role==='maintenance'?role:null;
}
export function navigationForRole(role:HotelRole|null,permissions?:readonly string[]):{daily:WorkspacePath[];management:WorkspacePath[];advanced:WorkspacePath[];label:string}{
 if(role){const nav=roleNav[role];const management=[...nav.management];if(role==='front_desk'){if(permissions?.includes('finance.transactions')&&permissions.includes('finance.read'))management.push('/transactions');if(permissions?.includes('settings.audit'))management.push('/operational-exceptions');}return {...nav,management,daily:cashierShiftsEnabled?nav.daily:nav.daily.filter(path=>path!=='/cashier-shifts')};}
 return {daily:['/' as WorkspacePath],management:['/change-password' as WorkspacePath],advanced:[],label:'Staff'};
}
/**
 * Page-level guard shared with the visible navigation. Nested guest stays
 * inherit the guests page permission. Unknown workspace paths fail closed.
 * API authorization still protects data and mutations independently.
 */
export function canViewWorkspacePath(role:HotelRole|null,pathname:string,permissions?:readonly string[]):boolean{
 if(pathname==='/change-password')return true;
 const path=pathname.replace(/\/+$/,'')||'/';
 const normalized=/^\/expenses\/[^/]+$/.test(path)?'/expenses':/^\/guests\/[^/]+\/stays$/.test(path)?'/guests':path;
 const workspace=navigationForRole(role,permissions);
 if(![...workspace.daily,...workspace.management,...workspace.advanced].some(allowed=>allowed===normalized))
  return false;
 if(normalized==='/settings')return hasSettingsAccess(role==='admin',permissions);
 if(normalized==='/reports')return hasAnyReportAccess(role,permissions);
 if(normalized==='/tax-reports'&&role!=='admin')return permissions?.includes('reports.tax')===true;
 if(normalized==='/occupancy-coverage'&&role!=='admin')return permissions?.includes('reports.physical_occupancy')===true;
 if(normalized==='/rate-calendar'&&role!=='admin')return !!role&&permissions?.includes('rates.calendar')===true&&permissions.includes('rates.read')&&permissions.includes('availability.read');
 if(normalized==='/my-expense-claims')return permissions?.includes('reimbursement.read_own')===true;
 if(role==='admin'||!permissions)return true;
 const requirement:Partial<Record<WorkspacePath,string>>={
  '/front-desk':'reservation.read','/reservations':'reservation.read',
  '/group-reservations':'reservation.read','/room-calendar':'calendar.read',
  '/rooms':'rooms.read','/housekeeping':'housekeeping.read','/maintenance':'maintenance.read','/lost-found':'lost_found.read',
  '/guests':'guest.read','/billing':'finance.read',
  '/cashier-shifts':'cashier.read','/occupancy-verification':'occupancy.read',
 };
 const required=requirement[normalized as WorkspacePath];
 if((normalized==='/room-calendar'||(role==='front_desk'&&normalized==='/rooms'))&&!permissions.includes('reservation.read'))return false;
 return !required||permissions.includes(required);
}
/** This controls presentation only. Laravel authorization remains authoritative. */
export function canDisplayAction(role:HotelRole|null,action:'new_reservation'|'assign_room'|'manage_staff'|'update_assigned_housekeeping'){
 if(action==='update_assigned_housekeeping')return role==='housekeeping'||role==='admin';
 if(action==='new_reservation'||action==='assign_room')return role==='front_desk'||role==='admin';
 return role==='admin';
}

/** Decide redirects only after session restoration and password-change checks.
 * The backend remains the authority for every protected request.
 */
export function restrictedRouteRedirect({pathname,apiMode,platformAdmin,hotelId,role,permissions}:{
 pathname:string;apiMode:boolean;platformAdmin:boolean;hotelId:string|null;role:HotelRole|null;permissions?:readonly string[];
}):'/'|'/super-admin'|null{
 const path=pathname.replace(/\/+$/,'')||'/';
 if(path==='/super-admin')return apiMode&&platformAdmin?null:'/';
 if(!apiMode)return null;
 if(path==='/change-password')return null;
 if(platformAdmin&&!hotelId)return '/super-admin';
 if(!hotelId)return path==='/'?null:'/';
 return canViewWorkspacePath(role,path,permissions)?null:'/';
}
