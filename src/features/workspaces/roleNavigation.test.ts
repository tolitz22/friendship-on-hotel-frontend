import {describe,expect,it} from 'vitest';
import {canDisplayAction,canViewWorkspacePath,navigationForRole,selectedRole,restrictedRouteRedirect} from './roleNavigation';

const hotels=[
 {id:'1',name:'Manager Property',role:'admin'},
 {id:'2',name:'Reception Property',role:'front_desk'},
 {id:'3',name:'Cleaning Property',role:'housekeeping'},
 {id:'4',name:'Maintenance Property',role:'maintenance'},
];
describe('Phase 49 hotel role workspaces',()=>{
 it('uses only the role from the selected hotel',()=>{
  expect(selectedRole(hotels,'1')).toBe('admin');
  expect(selectedRole(hotels,'2')).toBe('front_desk');
  expect(selectedRole(hotels,'3')).toBe('housekeeping');
  expect(selectedRole(hotels,'4')).toBe('maintenance');
  expect(selectedRole(hotels,'99')).toBeNull();
 });
 it('keeps management, audit and advanced tools out of staff navigation',()=>{
  for(const role of ['front_desk','housekeeping','maintenance'] as const){
   const nav=navigationForRole(role);
   expect(nav.daily).toContain('/');
   expect(nav.management).not.toContain('/staff');
   expect(nav.management).not.toContain('/operational-exceptions');
   expect(nav.advanced).toHaveLength(0);
  }
  expect(navigationForRole('admin').management).toContain('/operational-exceptions');
  expect(navigationForRole('admin').management).toContain('/manager-approvals');
  expect(navigationForRole('admin').daily).not.toContain('/cashier-shifts');
  expect(canViewWorkspacePath('admin','/cashier-shifts')).toBe(false);
  expect(navigationForRole('admin').daily).toContain('/occupancy-verification');
  expect(navigationForRole('admin').daily).toContain('/occupancy-coverage');
  expect(canViewWorkspacePath('front_desk','/occupancy-coverage',[])).toBe(false);
  expect(canViewWorkspacePath('housekeeping','/occupancy-coverage',[])).toBe(false);
  expect(canViewWorkspacePath('maintenance','/occupancy-coverage',[])).toBe(false);
  expect(navigationForRole('housekeeping').daily).toContain('/occupancy-verification');
  expect(navigationForRole('front_desk').daily).not.toContain('/occupancy-verification');
  expect(navigationForRole('maintenance').daily).not.toContain('/occupancy-verification');
  expect(navigationForRole('front_desk').daily).not.toContain('/cashier-shifts');
  expect(navigationForRole('housekeeping').daily).not.toContain('/cashier-shifts');
  expect(navigationForRole('maintenance').daily).not.toContain('/cashier-shifts');
  expect(navigationForRole('front_desk').management).not.toContain('/manager-approvals');
 });
 it('shows only supported administrative actions',()=>{
  expect(canDisplayAction('front_desk','new_reservation')).toBe(true);
  expect(canDisplayAction('front_desk','assign_room')).toBe(true);
  expect(canDisplayAction('housekeeping','assign_room')).toBe(false);
  expect(canDisplayAction('maintenance','manage_staff')).toBe(false);
  expect(canDisplayAction('housekeeping','update_assigned_housekeeping')).toBe(true);
  expect(canDisplayAction('admin','assign_room')).toBe(true);
 });
 it('blocks direct URLs for pages outside the selected hotel role',()=>{
  expect(canViewWorkspacePath('housekeeping','/housekeeping')).toBe(true);
  expect(canViewWorkspacePath('housekeeping','/billing')).toBe(false);
  expect(canViewWorkspacePath('maintenance','/staff')).toBe(false);
  expect(canViewWorkspacePath('front_desk','/staff')).toBe(false);
  expect(canViewWorkspacePath('front_desk','/billing')).toBe(true);
  expect(canViewWorkspacePath('front_desk','/guests/42/stays')).toBe(true);
  expect(canViewWorkspacePath('housekeeping','/guests/42/stays')).toBe(false);
  expect(canViewWorkspacePath('admin','/staff')).toBe(true);
  expect(canViewWorkspacePath(null,'/staff')).toBe(false);
  expect(canViewWorkspacePath(null,'/change-password')).toBe(true);
  expect(canViewWorkspacePath('admin','/unknown-page')).toBe(false);
 });
 it('uses employee-specific effective permissions to hide sensitive pages',()=>{
  const restricted=['reservation.read','booking.create','booking.check_in'];
  expect(canViewWorkspacePath('front_desk','/reservations',restricted)).toBe(true);
  expect(canViewWorkspacePath('front_desk','/guests',restricted)).toBe(false);
  expect(canViewWorkspacePath('front_desk','/guests/12/stays',restricted)).toBe(false);
  expect(canViewWorkspacePath('front_desk','/billing',restricted)).toBe(false);
  expect(canViewWorkspacePath('front_desk','/cashier-shifts',restricted)).toBe(false);
  expect(canViewWorkspacePath('front_desk','/room-calendar',restricted)).toBe(false);
  expect(canViewWorkspacePath('front_desk','/room-calendar',[...restricted,'calendar.read'])).toBe(true);
  expect(canViewWorkspacePath('housekeeping','/occupancy-verification',[])).toBe(false);
  expect(canViewWorkspacePath('housekeeping','/housekeeping',[])).toBe(false);
  expect(canViewWorkspacePath('housekeeping','/housekeeping',['housekeeping.read'])).toBe(true);
  expect(canViewWorkspacePath('housekeeping','/lost-found',['housekeeping.read'])).toBe(false);
  expect(canViewWorkspacePath('maintenance','/maintenance',['maintenance.read'])).toBe(true);
  expect(canViewWorkspacePath('admin','/staff',[])).toBe(true);
 });
 it('does not infer privileges from an unsupported role',()=>{
  expect(selectedRole([{id:'1',name:'Hotel',role:'unknown'}],'1')).toBeNull();
  expect(navigationForRole(null).daily).toEqual(['/']);
 });
});

it('restricts the management expense register to administrators',()=>{
 expect(navigationForRole('admin').management).toContain('/expenses');
 expect(canViewWorkspacePath('admin','/expenses')).toBe(true);
 expect(canViewWorkspacePath('admin','/expenses/7')).toBe(true);
 for(const role of ['front_desk','housekeeping','maintenance'] as const){
  expect(navigationForRole(role).management).not.toContain('/expenses');
  expect(canViewWorkspacePath(role,'/expenses',['expense.record'])).toBe(false);
  expect(canViewWorkspacePath(role,'/expenses/7',['expense.record'])).toBe(false);
 }
});

it('only exposes personal claims to staff with the selected hotel permission',()=>{
 for(const role of ['front_desk','housekeeping','maintenance'] as const){
  expect(navigationForRole(role).management).toContain('/my-expense-claims');
  expect(canViewWorkspacePath(role,'/my-expense-claims',['reimbursement.read_own'])).toBe(true);
  expect(canViewWorkspacePath(role,'/my-expense-claims',[])).toBe(false);
  expect(canViewWorkspacePath(role,'/my-expense-claims')).toBe(false);
 }
});

 it('keeps the housekeeping workspace focused and blocks sensitive direct routes',()=>{
  const nav=navigationForRole('housekeeping');
  for(const path of ['/','/housekeeping','/rooms','/maintenance','/messages'] as const){
   expect(nav.daily).toContain(path);
   expect(canViewWorkspacePath('housekeeping',path)).toBe(true);
  }
  for(const path of ['/reservations','/room-calendar','/guests','/billing','/cashier-shifts','/reports','/settings','/staff','/rate-calendar']){
   expect(canViewWorkspacePath('housekeeping',path)).toBe(false);
  }
 });

it('restricts lost and found to housekeeping and administrators',()=>{
 for(const role of ['admin','housekeeping'] as const)expect(canViewWorkspacePath(role,'/lost-found')).toBe(true);
 for(const role of ['front_desk','maintenance'] as const)expect(canViewWorkspacePath(role,'/lost-found')).toBe(false);
});

describe('restricted route redirects',()=>{
 const defaults={apiMode:true,platformAdmin:false,hotelId:'1',role:'front_desk' as const};
 it('returns hotel staff to home instead of mounting platform routes',()=>{
  expect(restrictedRouteRedirect({...defaults,pathname:'/super-admin'})).toBe('/');
  expect(restrictedRouteRedirect({...defaults,pathname:'/super-admin/'})).toBe('/');
  expect(restrictedRouteRedirect({...defaults,role:'admin',pathname:'/super-admin'})).toBe('/');
 });
 it('allows a dedicated platform operator with no hotel to enter their dashboard',()=>{
  const operator={...defaults,platformAdmin:true,hotelId:null,role:null};
  expect(restrictedRouteRedirect({...operator,pathname:'/super-admin'})).toBeNull();
  expect(restrictedRouteRedirect({...operator,pathname:'/'})).toBe('/super-admin');
  expect(restrictedRouteRedirect({...operator,pathname:'/billing'})).toBe('/super-admin');
  expect(restrictedRouteRedirect({...operator,pathname:'/change-password'})).toBeNull();
 });
 it('redirects restricted role pages and preserves authorized routes and property selection',()=>{
  expect(restrictedRouteRedirect({...defaults,pathname:'/staff'})).toBe('/');
  expect(restrictedRouteRedirect({...defaults,pathname:'/billing',permissions:[]})).toBe('/');
  expect(restrictedRouteRedirect({...defaults,pathname:'/reservations',permissions:['reservation.read']})).toBeNull();
  expect(restrictedRouteRedirect({...defaults,pathname:'/'})).toBeNull();
  expect(restrictedRouteRedirect({...defaults,hotelId:null,role:null,pathname:'/billing'})).toBe('/');
  expect(restrictedRouteRedirect({...defaults,hotelId:null,role:null,pathname:'/'})).toBeNull();
  expect(restrictedRouteRedirect({...defaults,apiMode:false,pathname:'/super-admin'})).toBe('/');
  expect(restrictedRouteRedirect({...defaults,apiMode:false,pathname:'/billing'})).toBeNull();
 });
});

it('opens only individually granted report workspaces',()=>{
 expect(canViewWorkspacePath('front_desk','/reports',[])).toBe(false);
 expect(canViewWorkspacePath('front_desk','/reports',['reports.occupancy_rates'])).toBe(true);
 expect(canViewWorkspacePath('front_desk','/tax-reports',['reports.occupancy_rates'])).toBe(false);
 expect(canViewWorkspacePath('front_desk','/tax-reports',['reports.tax'])).toBe(true);
 expect(canViewWorkspacePath('front_desk','/occupancy-coverage',['reports.physical_occupancy'])).toBe(true);
});

it('permits only explicit delegated settings access',()=>{
 expect(canViewWorkspacePath('front_desk','/settings',[])).toBe(false);
 expect(canViewWorkspacePath('front_desk','/settings',['settings.branding'])).toBe(true);
 expect(canViewWorkspacePath('front_desk','/staff',['settings.branding'])).toBe(false);
 expect(canViewWorkspacePath('front_desk','/tax-policies',['settings.branding'])).toBe(false);
});

it('allows selected reporting workspaces across non-admin bases without granting staff administration',()=>{
 for(const role of ['housekeeping','maintenance'] as const){
  expect(canViewWorkspacePath(role,'/reports',[])).toBe(false);
  expect(canViewWorkspacePath(role,'/reports',['reports.occupancy_rates'])).toBe(true);
  expect(canViewWorkspacePath(role,'/staff',['reports.occupancy_rates'])).toBe(false);
  expect(canViewWorkspacePath(role,'/tax-reports',['reports.tax'])).toBe(true);
 }
});

it('allows explicitly granted manager read pages without opening administrator pages',()=>{
 const permissions=['finance.read','finance.transactions','settings.audit'];
 expect(canViewWorkspacePath('front_desk','/transactions',permissions)).toBe(true);
 expect(canViewWorkspacePath('front_desk','/operational-exceptions',permissions)).toBe(true);
 expect(navigationForRole('front_desk',permissions).management).toContain('/transactions');
 expect(canViewWorkspacePath('front_desk','/staff',permissions)).toBe(false);
 expect(canViewWorkspacePath('front_desk','/manager-approvals',permissions)).toBe(false);
 expect(canViewWorkspacePath('front_desk','/transactions',['finance.transactions'])).toBe(false);
 expect(canViewWorkspacePath('front_desk','/operational-exceptions',[])).toBe(false);
});
