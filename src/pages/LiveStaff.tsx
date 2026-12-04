import {useEffect,useRef,useState,type FormEvent} from 'react';
import {useQuery,useQueryClient} from '@tanstack/react-query';
import {Plus,ShieldCheck,History,Mail,RefreshCcw,ShieldAlert,X,ChevronRight,UserPlus,UserRoundCog,MoreHorizontal,Search,LockKeyhole} from 'lucide-react';
import {attachHotelStaff,getHotelStaffHistory,listHotelStaff,updateHotelStaff,inviteNewStaff,listStaffInvitations,revokeStaffInvitation,type StaffRole,getHotelRolePermissions,createHotelStaffAccount,listHotelCustomRoles,createHotelCustomRole,updateHotelCustomRole,assignHotelCustomRole,deleteHotelCustomRole,getHotelRoleHistory,updateHotelRoleDefault,retireHotelRoleDefault,restoreHotelRoleDefault,getHotelDefaultRoleHistory,type HotelCustomRole,type CustomRoleBase,type RolePermissionProfile} from '../api/liveStaff';
import {ApiError} from '../api/http';
import {fetchSubscriptionCapacity,capacityBlocked} from '../api/subscriptionCapacity';
import {SubscriptionCapacityMeter} from '../components/SubscriptionCapacityMeter';
import {useHotelAuth} from '../components/AuthProvider';
import {Heading,Panel} from '../components/ui';
import {QueryFeedback} from '../components/QueryFeedback';
import {ReadableAuditEvent} from '../components/ReadableAuditEvent';
import './StaffPermissions.css';
import './StaffRoles.css';

const permissionGroups=['Dashboard','Bookings','Calendar and Availability','Finances','Reports','Settings'];
const roles:StaffRole[]=['front_desk','housekeeping','maintenance','admin'];
const roleName:Record<StaffRole,string>={front_desk:'Front Desk',housekeeping:'Housekeeping',maintenance:'Maintenance',admin:'Admin'};
type StaffChange={userId:string;name:string;previousRole:StaffRole;previousActive:boolean;role:StaffRole;isActive:boolean};
type PermissionEdit={userId:string;name:string;role:StaffRole;original:string[];selected:string[];custom?:{id:string;revision:number};defaultRole?:{revision:number}};
const permissionNeeds:Record<string,string[]>={
 'rates.calendar':['rates.read','availability.read'],
 'rates.base_update':['rates.calendar'],
 'rates.daily_update':['rates.calendar'],
 'rates.seasonal_manage':['rates.calendar'],
 'rates.restrictions_manage':['rates.calendar'],
 'inventory.block':['inventory.blocks.read','rooms.read','reservation.read'],
 'inventory.release':['inventory.blocks.read','rooms.read','reservation.read'],
 'finance.collect':['finance.read'],
 'finance.transactions':['finance.read'],
 'reimbursement.submit':['reimbursement.read_own'],
 'finance.incidental':['finance.read'],
 'cashier.open':['cashier.read'],
 'cashier.close':['cashier.read'],
 'cashier.recount':['cashier.read'],
 'expense.cash_return':['expense.record','cashier.read'],
 'reports.reconciliation':['finance.read'],
 'booking.cancel':['reservation.read'],
 'booking.add_room':['reservation.read','guest.read','availability.read','booking.create'],
 'booking.transfer_room':['reservation.read','booking.assign_room'],
 'booking.extend':['reservation.read'],
 'booking.departure_followup':['reservation.read'],
 'booking.no_show':['reservation.read'],
 'calendar.read':['reservation.read'],
 'reports.forecast':['reservation.read'],
 'lost_found.create':['lost_found.read'],
 'housekeeping.assigned':['housekeeping.read'],
 'maintenance.assigned':['maintenance.read'],
 'guest.create':['guest.read'],
 
 'booking.create':['guest.read','reservation.read','availability.read'],
 'booking.assign_room':['reservation.read'],
 'booking.check_in':['reservation.read'],
 'booking.check_out':['reservation.read','finance.read'],
 'booking.special_request':['reservation.read'],
 'cashier.write':['cashier.read','finance.read'],
 'approval.request':['approval.read','reservation.read'],
 'keycard.request':['keycard.read'],
};
function updatePermissionSet(previous:string[],key:string,checked:boolean):string[]{
 const next=new Set(previous);
 if(checked){
  const add=(item:string)=>{next.add(item);for(const need of permissionNeeds[item]??[])add(need);};
  add(key);
 }else{
  next.delete(key);
  let changed=true;
  while(changed){
   changed=false;
   for(const [action,required] of Object.entries(permissionNeeds)){
    if(next.has(action)&&required.some(need=>!next.has(need))){next.delete(action);changed=true;}
   }
  }
 }
 return [...next];
}
type RoleAction={label:string;onSelect:()=>void;disabled?:boolean;title?:string;danger?:boolean};
function RoleRowActions({name,actions,disabled}:{name:string;actions:RoleAction[];disabled?:boolean}){
 const root=useRef<HTMLDetailsElement>(null);
 useEffect(()=>{
  const dismiss=(event:PointerEvent)=>{const node=root.current;if(node?.open&&event.target instanceof Node&&!node.contains(event.target))node.open=false;};
  document.addEventListener('pointerdown',dismiss);
  return ()=>document.removeEventListener('pointerdown',dismiss);
 },[]);
 return <details ref={root} className="staff-role-actions" onKeyDown={event=>{
  if(event.key==='Escape'&&event.currentTarget.open){event.preventDefault();event.stopPropagation();event.currentTarget.open=false;event.currentTarget.querySelector('summary')?.focus();}
 }}>
  <summary aria-label={'Actions for '+name} aria-disabled={disabled||undefined} onClick={event=>{if(disabled)event.preventDefault();}}><MoreHorizontal size={18} aria-hidden="true"/></summary>
  <div className="staff-role-menu" aria-label={name+' actions'}>
   {actions.map(action=><button key={action.label} type="button" className={action.danger?'is-danger':undefined} disabled={disabled||action.disabled} title={action.title} onClick={()=>{if(root.current)root.current.open=false;action.onSelect();}}>{action.label}</button>)}
  </div>
 </details>;
}
const roleSummaryPriority:Partial<Record<StaffRole,string[]>>={
 front_desk:['reservation.read','booking.create','booking.check_in','calendar.read','finance.collect'],
 housekeeping:['housekeeping.assigned','housekeeping.read','rooms.read','dashboard.housekeeping'],
 maintenance:['maintenance.assigned','maintenance.read','rooms.read'],
};
export function LiveStaff(){
 const {hotelId,user}=useHotelAuth();
 const admin=!!user?.hotels.some(h=>h.id===hotelId&&h.role==='admin');
 const client=useQueryClient();
 const capacity=useQuery({queryKey:['subscription-capacity',hotelId],queryFn:({signal})=>fetchSubscriptionCapacity(hotelId!,signal),enabled:admin&&!!hotelId,retry:false,staleTime:0});
 const usage=capacity.isError?undefined:capacity.data?.data;
 const staffFull=capacityBlocked(usage,'staff');
 const staff=useQuery({queryKey:['hotel-staff',hotelId],queryFn:listHotelStaff,enabled:admin});
 const roleProfiles=useQuery({queryKey:['hotel-staff-role-profiles',hotelId],queryFn:getHotelRolePermissions,enabled:admin,retry:false});
 const customRoles=useQuery({queryKey:['hotel-custom-roles',hotelId],queryFn:listHotelCustomRoles,enabled:admin,retry:false});
 const invitations=useQuery({queryKey:['staff-invitations',hotelId],queryFn:listStaffInvitations,enabled:admin});
 const [manualName,setManualName]=useState('');
 const [manualEmail,setManualEmail]=useState('');
 const [manualRole,setManualRole]=useState<StaffRole>('front_desk');
 const [manualPassword,setManualPassword]=useState('');
 const [manualPasswordConfirm,setManualPasswordConfirm]=useState('');
 const [manualManagerAcknowledged,setManualManagerAcknowledged]=useState(false);
 const [showManualPassword,setShowManualPassword]=useState(false);
 const [inviteName,setInviteName]=useState('');
 const [inviteEmail,setInviteEmail]=useState('');
 const [inviteRole,setInviteRole]=useState<StaffRole>('housekeeping');
 const [inviteManagerAcknowledged,setInviteManagerAcknowledged]=useState(false);
 const [email,setEmail]=useState('');
 const [role,setRole]=useState<StaffRole>('housekeeping');
 const [attachManagerAcknowledged,setAttachManagerAcknowledged]=useState(false);
 const [viewRole,setViewRole]=useState<StaffRole|null>(null);
 const [saving,setSaving]=useState<string|null>(null);
 const [error,setError]=useState('');
 const [notice,setNotice]=useState('');
 const [historyOpen,setHistoryOpen]=useState(false);
 const [section,setSection]=useState<'team'|'roles'|'invite'|'audit'>('team');
 const [addOpen,setAddOpen]=useState(false);
 const [addMethod,setAddMethod]=useState<'manual'|'email'|'existing'>('manual');
 const [selectedStaffId,setSelectedStaffId]=useState<string|null>(null);
 const [staffSearch,setStaffSearch]=useState('');
 const [staffFilter,setStaffFilter]=useState<'all'|'active'|'inactive'>('all');
 const [proposed,setProposed]=useState<StaffChange|null>(null);
 const [permissionEdit,setPermissionEdit]=useState<PermissionEdit|null>(null);
 const [permissionSearch,setPermissionSearch]=useState('');
 const [deleteRole,setDeleteRole]=useState<HotelCustomRole|null>(null);
 const [defaultLifecycle,setDefaultLifecycle]=useState<RolePermissionProfile|null>(null);
 const [showRetired,setShowRetired]=useState(false);
 const [defaultAuditPage,setDefaultAuditPage]=useState(1);
 const [roleAuditPage,setRoleAuditPage]=useState(1);
 const [customRoleChoice,setCustomRoleChoice]=useState('');
 const roleHistory=useQuery({queryKey:['hotel-role-history',hotelId,roleAuditPage],queryFn:()=>getHotelRoleHistory(roleAuditPage),enabled:admin&&historyOpen});
 const defaultHistory=useQuery({queryKey:['hotel-default-role-history',hotelId,defaultAuditPage],queryFn:()=>getHotelDefaultRoleHistory(defaultAuditPage),enabled:admin&&historyOpen&&roleProfiles.data?.data.roles.some(item=>item.retired!==undefined)===true});
 const history=useQuery({queryKey:['hotel-staff-history',hotelId],queryFn:getHotelStaffHistory,enabled:admin&&historyOpen});
 const profile=roleProfiles.data?.data.roles.find(item=>item.key===viewRole);
 const assignableRoles=roles.filter(role=>!roleProfiles.data?.data.roles.find(item=>item.key===role)?.retired);
 const operationalRoles=assignableRoles.filter(role=>role!=='admin');
 const roleOptionsReady=roleProfiles.isSuccess&&operationalRoles.length>0;
 useEffect(()=>{
  const first=operationalRoles[0]??'admin';
  if(!assignableRoles.includes(manualRole)){setManualRole(first);setManualManagerAcknowledged(false);}
  if(!assignableRoles.includes(inviteRole)){setInviteRole(first);setInviteManagerAcknowledged(false);}
  if(!assignableRoles.includes(role)){setRole(first);setAttachManagerAcknowledged(false);}
 },[roleProfiles.data,manualRole,inviteRole,role]);
 const permissionLabels=new Map((roleProfiles.data?.data.capabilities??[]).map(item=>[item.key,item.label]));
 const permissionSummary=(keys:string[],base:StaffRole)=>{
  const priority=roleSummaryPriority[base]??[];
  const ordered=[...new Set([...priority.filter(key=>keys.includes(key)),...keys])];
  return <div className="staff-role-permission" title={ordered.map(key=>permissionLabels.get(key)??key).join(', ')}>
   <span>{ordered.length?ordered.slice(0,2).map(key=>permissionLabels.get(key)??key).join(', '):'No permissions'}</span>
   {ordered.length>2&&<small className="staff-role-more">+{ordered.length-2} more</small>}
  </div>;
 };
 useEffect(()=>{
  setEmail('');setInviteEmail('');setInviteName('');setError('');setNotice('');
  setManualName('');setManualEmail('');setManualRole('front_desk');
  setManualPassword('');setManualPasswordConfirm('');setManualManagerAcknowledged(false);setShowManualPassword(false);
  setHistoryOpen(false);setViewRole(null);setDeleteRole(null);setDefaultLifecycle(null);setShowRetired(false);setDefaultAuditPage(1);setRoleAuditPage(1);setSection('team');setStaffSearch('');setStaffFilter('all');setProposed(null);setPermissionEdit(null);
  setAddOpen(false);setAddMethod('manual');setSelectedStaffId(null);
  setInviteManagerAcknowledged(false);setAttachManagerAcknowledged(false);
 },[hotelId]);
 const visibleStaff=(staff.data?.data??[]).filter(member=>{
  const term=staffSearch.trim().toLowerCase();
  return (!term||member.name.toLowerCase().includes(term)||member.email.toLowerCase().includes(term))
   &&(staffFilter==='all'||(staffFilter==='active'?member.isActive&&member.accountActive:!member.isActive||!member.accountActive));
 });
 const selectedStaff=(staff.data?.data??[]).find(member=>member.userId===selectedStaffId)??null;
 useEffect(()=>{setCustomRoleChoice(selectedStaff?.customRoleId??'');},[selectedStaff?.userId,selectedStaff?.customRoleId,hotelId]);
 const closeAdd=()=>{if(saving)return;setAddOpen(false);setManualPassword('');setManualPasswordConfirm('');setManualManagerAcknowledged(false);setShowManualPassword(false);};
 const openAdd=()=>{setError('');setNotice('');setAddMethod('manual');setAddOpen(true);};
 const switchAddMethod=(method:'manual'|'email'|'existing')=>{
  if(saving)return;
  setError('');setManualPassword('');setManualPasswordConfirm('');setShowManualPassword(false);
  setAddMethod(method);
 };
 const pendingInvites=(invitations.data?.data??[]).filter(item=>
  !item.acceptedAt&&!item.revokedAt&&new Date(item.expiresAt).getTime()>Date.now()).length;
 const proposeChange=(member:{userId:string;name:string;role:StaffRole;isActive:boolean},patch:Partial<{role:StaffRole;isActive:boolean}>)=>{
  if(saving||member.userId===user?.id)return;
  const next={userId:member.userId,name:member.name,previousRole:member.role,previousActive:member.isActive,
   role:patch.role??member.role,isActive:patch.isActive??member.isActive};
  if(next.role!==member.role||next.isActive!==member.isActive){setSelectedStaffId(null);setProposed(next);}
 };

 const beginPermissionEdit=(member:{userId:string;name:string;role:StaffRole;permissions:string[]})=>{
  if(member.role==='admin'||member.userId===user?.id||saving)return;
  setError('');setNotice('');
  setSelectedStaffId(null);
  setPermissionSearch('');
  setPermissionEdit({userId:member.userId,name:member.name,role:member.role,
   original:[...member.permissions],selected:[...member.permissions]});
 };
 const beginDefaultRole=(item:RolePermissionProfile)=>{
  if(item.key==='admin'||item.defaultRevision===undefined||saving)return;
  setError('');setNotice('');setPermissionSearch('');
  setPermissionEdit({userId:'',name:item.label,role:item.key,original:[...item.editablePermissions],selected:[...item.editablePermissions],defaultRole:{revision:item.defaultRevision}});
 };
 const beginCustomRole=(existing?:HotelCustomRole,duplicate=false,manager=false)=>{
  setError('');setNotice('');setPermissionSearch('');
  setPermissionEdit({userId:'',name:duplicate?((existing?.name??'').slice(0,70)+' copy'):existing?.name??(manager?'Manager':''),role:existing?.baseRole??operationalRoles[0]??'front_desk',
   original:existing?.permissions??[],selected:existing?.permissions??[],
   custom:{id:duplicate?'':existing?.id??'',revision:duplicate?0:existing?.revision??0}});
 };
 async function changeDefaultLifecycle(){
  if(!defaultLifecycle||defaultLifecycle.key==='admin'||defaultLifecycle.defaultRevision===undefined||saving||!hotelId)return;
  setSaving('default-lifecycle');setError('');setNotice('');
  try{
   const action=defaultLifecycle.retired?restoreHotelRoleDefault:retireHotelRoleDefault;
   await action(defaultLifecycle.key,defaultLifecycle.defaultRevision);
   setDefaultLifecycle(null);
   setNotice(defaultLifecycle.label+(defaultLifecycle.retired?' restored.':' deleted. History retained.'));
   await Promise.all([client.invalidateQueries({queryKey:['hotel-staff-role-profiles',hotelId]}),client.invalidateQueries({queryKey:['hotel-default-role-history',hotelId]})]);
  }catch(cause){setError(cause instanceof Error?cause.message:'Unable to change role.');void client.invalidateQueries({queryKey:['hotel-staff-role-profiles',hotelId]});}
  finally{setSaving(null);}
 }
 async function removeRole(){
  if(!deleteRole||saving||!hotelId)return;
  setSaving('delete-role');setError('');setNotice('');
  try{
   await deleteHotelCustomRole(deleteRole.id,deleteRole.revision);
   setDeleteRole(null);setNotice('Custom role deleted. Audit history retained.');
   await Promise.all([client.invalidateQueries({queryKey:['hotel-custom-roles',hotelId]}),client.invalidateQueries({queryKey:['hotel-role-history',hotelId]})]);
  }catch(cause){setError(cause instanceof Error?cause.message:'Unable to delete role.');void client.invalidateQueries({queryKey:['hotel-custom-roles',hotelId]});}
  finally{setSaving(null);}
 }
 async function saveCustomAssignment(){
  if(!selectedStaff||selectedStaff.role==='admin'||saving||!hotelId)return;
  const member=selectedStaff;const role=member.role as CustomRoleBase;
  setSaving('custom-role-assignment');setError('');setNotice('');
  try{
   await assignHotelCustomRole(member.userId,{customRoleId:customRoleChoice||null,expectedCustomRoleId:member.customRoleId??null,expectedRole:role});
   await Promise.all([client.invalidateQueries({queryKey:['hotel-custom-roles',hotelId]}),
    client.invalidateQueries({queryKey:['hotel-staff',hotelId]}),client.invalidateQueries({queryKey:['hotel-staff-history',hotelId]})]);
   setNotice('Role assignment updated. Backend access changes apply immediately.');
  }catch(cause){setError(cause instanceof Error?cause.message:'Unable to assign role.');}
  finally{setSaving(null);}
 }
 const changePermissions=(keys:string[],checked:boolean)=>
  setPermissionEdit(current=>current?{...current,
   selected:keys.reduce((selected,key)=>updatePermissionSet(selected,key,checked),current.selected)}:null);
 async function savePermissions(){
  if(!permissionEdit||!admin||saving||!hotelId)return;
  const current=permissionEdit;
  const profile=roleProfiles.data?.data.roles.find(item=>item.key===current.role);
  const template=(current.defaultRole?profile?.defaultEditablePermissions:current.custom?profile?.customEditablePermissions:undefined)??profile?.editablePermissions??[];
  const selected=template.filter(key=>current.selected.includes(key));
  setSaving('permissions-'+current.userId);setError('');
  try{
   if(current.defaultRole){
    await updateHotelRoleDefault(current.role as CustomRoleBase,{permissions:selected,expectedRevision:current.defaultRole.revision});
    await Promise.all([client.invalidateQueries({queryKey:['hotel-staff-role-profiles',hotelId]}),client.invalidateQueries({queryKey:['hotel-default-role-history',hotelId]})]);
   }else if(current.custom){
    if(current.custom.id)await updateHotelCustomRole(current.custom.id,{name:current.name.trim(),permissions:selected,expectedRevision:current.custom.revision});
    else await createHotelCustomRole({name:current.name.trim(),baseRole:current.role as CustomRoleBase,permissions:selected});
    await Promise.all([client.invalidateQueries({queryKey:['hotel-custom-roles',hotelId]}),client.invalidateQueries({queryKey:['hotel-role-history',hotelId]})]);
   }else await updateHotelStaff(current.userId,{
    permissions:selected,expectedRole:current.role,expectedPermissions:current.original,
   });
   setPermissionEdit(null);
   await Promise.all([
    client.invalidateQueries({queryKey:['hotel-staff',hotelId]}),
    client.invalidateQueries({queryKey:['hotel-staff-history',hotelId]}),
   ]);
   setNotice((current.custom||current.defaultRole?'Role saved: ':'Permissions saved for ')+current.name+'. Backend access changes apply immediately.');
  }catch(cause){
   if(cause instanceof ApiError&&cause.status===409){
    setPermissionEdit(null);
    void client.invalidateQueries({queryKey:['hotel-staff',hotelId]});
    void client.invalidateQueries({queryKey:['hotel-staff-role-profiles',hotelId]});
    void client.invalidateQueries({queryKey:['hotel-custom-roles',hotelId]});
   }
   setError(cause instanceof ApiError?(cause.fieldErrors?.subscriptionLimit?.[0]??cause.message):cause instanceof Error?cause.message:'Could not save employee permissions.');
  }finally{setSaving(null);}
 }
 async function attach(e:FormEvent<HTMLFormElement>){
  e.preventDefault();if(!admin||saving||(role==='admin'&&!attachManagerAcknowledged))return;
  setSaving('attach');setError('');setNotice('');
  try{
   await attachHotelStaff(email.trim(),role);
   await client.invalidateQueries({queryKey:['hotel-staff',hotelId]});
   await client.invalidateQueries({queryKey:['hotel-staff-history',hotelId]});
   await client.invalidateQueries({queryKey:['hotel-staff-role-profiles',hotelId]});
   void capacity.refetch();
   setEmail('');setAttachManagerAcknowledged(false);setAddOpen(false);setSection('team');setNotice('Existing account added to the selected hotel.');
  }catch(e){setError(e instanceof ApiError?(e.fieldErrors?.subscriptionLimit?.[0]??e.message):e instanceof Error?e.message:'Unable to add staff.');}
  finally{setSaving(null);}
 }
 async function confirmChange(){
  if(!admin||saving||!proposed)return;
  const change=proposed;
  setSaving(change.userId);setError('');setNotice('');
  try{
   await updateHotelStaff(change.userId,{
    role:change.role,isActive:change.isActive,
    expectedRole:change.previousRole,expectedIsActive:change.previousActive,
   });
   setProposed(null);
   await Promise.all([
    client.invalidateQueries({queryKey:['hotel-staff',hotelId]}),
    client.invalidateQueries({queryKey:['hotel-staff-history',hotelId]}),
    client.invalidateQueries({queryKey:['hotel-staff-role-profiles',hotelId]}),
   ]);
   void capacity.refetch();
   setNotice('Access updated for '+change.name+'. Permissions are enforced immediately. Staff may need to sign in again to refresh the visible workspace.');
  }catch(e){
   if(e instanceof ApiError&&e.status===409){
    setProposed(null);
    void client.invalidateQueries({queryKey:['hotel-staff',hotelId]});
   }
   setError(e instanceof ApiError?(e.fieldErrors?.subscriptionLimit?.[0]??e.message):e instanceof Error?e.message:'Unable to update staff access.');
  }finally{setSaving(null);}
 }
 async function createManualAccount(e:FormEvent<HTMLFormElement>){
  e.preventDefault();
  if(!admin||saving||(manualRole==='admin'&&!manualManagerAcknowledged))return;
  if(manualPassword!==manualPasswordConfirm){
   setError('Initial password and confirmation do not match.');return;
  }
  if(manualPassword.length<12||!/[a-z]/.test(manualPassword)||!/[A-Z]/.test(manualPassword)||!/[0-9]/.test(manualPassword)){
   setError('Use at least 12 characters with uppercase, lowercase and a number.');return;
  }
  const property=hotelId;
  setSaving('create-account');setError('');setNotice('');
  try{
   const created=await createHotelStaffAccount(manualName.trim(),manualEmail.trim().toLowerCase(),
    manualRole,manualPassword,manualPasswordConfirm);
   // Never retain the administrator-known password after the request.
   setManualPassword('');setManualPasswordConfirm('');
   if(property!==hotelId)return;
   await Promise.all([
    client.invalidateQueries({queryKey:['hotel-staff',property]}),
    client.invalidateQueries({queryKey:['hotel-staff-history',property]}),
    client.invalidateQueries({queryKey:['hotel-staff-role-profiles',property]}),
   ]);
   void capacity.refetch();
   setManualName('');setManualEmail('');setManualRole('front_desk');
   setManualManagerAcknowledged(false);
   setAddOpen(false);setSection('team');setNotice(created.message);
  }catch(cause){
   setManualPassword('');setManualPasswordConfirm('');
   if(property===hotelId)setError(cause instanceof ApiError?(cause.fieldErrors?.subscriptionLimit?.[0]??cause.message):cause instanceof Error?cause.message:'Unable to create staff account.');
  }finally{setSaving(null);}
 }
 async function sendInvitation(e:FormEvent<HTMLFormElement>){
  e.preventDefault();if(!admin||saving||(inviteRole==='admin'&&!inviteManagerAcknowledged))return;
  setSaving('invite');setError('');setNotice('');
  try{
   await inviteNewStaff(inviteEmail.trim(),inviteName.trim(),inviteRole);
   await client.invalidateQueries({queryKey:['staff-invitations',hotelId]});
   setInviteEmail('');setInviteName('');setInviteManagerAcknowledged(false);
   setAddOpen(false);setSection('invite');setNotice('Invitation sent. The link expires after 48 hours.');
  }catch(e){setError(e instanceof Error?e.message:'Unable to send invitation.');}
  finally{setSaving(null);}
 }
 async function revokeInvitation(id:string){
  if(!admin||saving)return;
  setSaving('revoke-'+id);setError('');setNotice('');
  try{
   await revokeStaffInvitation(id);
   await client.invalidateQueries({queryKey:['staff-invitations',hotelId]});
   setNotice('Invitation revoked.');
  }catch(e){setError(e instanceof Error?e.message:'Unable to revoke invitation.');}
  finally{setSaving(null);}
 }
 if(!admin)return <><Heading title="Hotel staff" description="Administrator access required"/><p className="notice">Only active hotel administrators can manage staff memberships.</p></>;
 return <>
  <div className="heading staff-directory-heading"><div><h2>Staff</h2></div></div>
  <nav className="staff-page-tabs staff-directory-tabs" aria-label="Staff management sections">
   <button type="button" aria-pressed={section!=='roles'} className={section!=='roles'?'active':''}
    onClick={()=>{setSection('team');setError('');setNotice('');}}>People</button>
   <button type="button" aria-pressed={section==='roles'} className={section==='roles'?'active':''}
    onClick={()=>{setSection('roles');setError('');setNotice('');}}>Roles</button>
  </nav>
  {section!=='roles'&&<>
   <div className="staff-page-heading" style={{display:'flex',flexWrap:'wrap',gap:8,justifyContent:'space-between',alignItems:'center'}}>
    <div style={{display:'flex',flexWrap:'wrap',gap:8,alignItems:'center'}}>
     {([['team','Employees'],['invite','Invitations'],['audit','Activity']] as const).map(([id,label])=>
      <button key={id} type="button" className={section===id?'btn-primary':'btn-inline'} aria-pressed={section===id}
       onClick={()=>{setSection(id);setError('');setNotice('');if(id==='audit')setHistoryOpen(true);}}>{label}{id==='invite'&&pendingInvites>0?' ('+pendingInvites+')':''}</button>)}
    </div>
    <button type="button" className="btn-primary" disabled={staffFull} onClick={openAdd}><UserPlus size={17}/> Add employee</button>
   </div>
   {usage?.assigned&&<div className="hotel-capacity-notice"><SubscriptionCapacityMeter label="Staff seats" resource={usage.staff} enforced={usage.enforced}/>{staffFull&&<p>Contact your PMS provider to increase capacity. Existing staff access is unchanged.</p>}</div>}
  </>}
  {error&&!addOpen&&<p className="auth-error" role="alert">{error}</p>}
  {notice&&<p className="guest-info" role="status">{notice}</p>}
  {section==='roles'&&<div className="staff-roles-page">
   <div className="staff-roles-toolbar">
    <div><h3>Roles</h3><p>Manage staff permissions. Owner and Admin access is protected.</p></div>
    <button type="button" className="btn-primary staff-create-role" disabled={!roleOptionsReady||!customRoles.isSuccess||saving!==null}
     onClick={()=>beginCustomRole()}><Plus size={16}/> Create role</button>
   </div>
   {roleProfiles.data?.data.roles.some(item=>item.retired)&&<button type="button" className="staff-retired-toggle" aria-pressed={showRetired} onClick={()=>setShowRetired(value=>!value)}>{showRetired?'Hide deleted roles':'Show deleted roles'}</button>}
   <QueryFeedback loading={roleProfiles.isPending} error={roleProfiles.error} onRetry={()=>void roleProfiles.refetch()}/>
   <QueryFeedback loading={customRoles.isPending} error={customRoles.error} onRetry={()=>void customRoles.refetch()}/>
   {(roleProfiles.data||customRoles.data)&&<div className="staff-roles-card"><table className="staff-roles-table">
    <thead><tr><th scope="col">Role</th><th scope="col">Permissions</th><th scope="col" className="staff-role-count">Staff</th><th scope="col"><span className="staff-sr-only">Actions</span></th></tr></thead>
    <tbody>
     <tr>
      <td><div className="staff-role-identity"><strong>Owner</strong><span className="staff-role-tag">Built-in</span></div></td>
      <td><span className="staff-full-access"><LockKeyhole size={14} aria-hidden="true"/> Full hotel access</span></td>
      <td className="staff-role-count"><span className="staff-role-count-label">Staff </span>{staff.isSuccess?staff.data.data.filter(member=>member.isOwner).length:'—'}</td>
      <td className="staff-role-action-cell"><span className="staff-role-protected" title="Owner permissions are protected" aria-label="Protected role"><LockKeyhole size={15}/></span></td>
     </tr>
     {(roleProfiles.data?.data.roles??[]).filter(item=>!item.retired||showRetired).map(item=><tr key={'built-in-'+item.key} className={item.retired?'staff-role-retired':undefined}>
      <td><div className="staff-role-identity"><strong>{item.key==='admin'?'Admin':item.label}</strong><span className="staff-role-tag">{item.key==='admin'?'Built-in':item.retired?'Deleted':'Default'}</span></div></td>
      <td>{item.key==='admin'?<span className="staff-full-access"><LockKeyhole size={14} aria-hidden="true"/> Full hotel access</span>:permissionSummary(item.permissions,item.key)}</td>
      <td className="staff-role-count"><span className="staff-role-count-label">Staff </span>{staff.isSuccess?staff.data.data.filter(member=>member.role===item.key&&!member.customRoleId&&!member.isOwner).length:'—'}</td>
      <td className="staff-role-action-cell"><RoleRowActions name={item.key==='admin'?'Admin':item.label} disabled={saving!==null} actions={
       item.key==='admin'||item.defaultRevision===undefined?[{label:'View permissions',onSelect:()=>setViewRole(item.key)}]:
       item.retired?[{label:'Restore role',onSelect:()=>{setError('');setDefaultLifecycle(item);}}]:[
        {label:'Edit permissions',onSelect:()=>beginDefaultRole(item)},
        ...(item.retired!==undefined?[{label:'Delete role',danger:true,disabled:(item.baseStaffCount??item.activeStaff)>0,title:(item.baseStaffCount??item.activeStaff)>0?'Reassign all staff first':undefined,onSelect:()=>{setError('');setDefaultLifecycle(item);}}]:[])
       ]}/></td>
     </tr>)}
     {(customRoles.data?.data??[]).map(item=><tr key={'custom-'+item.id}>
      <td><div className="staff-role-identity"><strong>{item.name}</strong><span className="staff-role-tag">Custom</span></div><small className="staff-role-base">Based on {roleName[item.baseRole]}</small></td>
      <td>{permissionSummary(item.permissions,item.baseRole)}</td>
      <td className="staff-role-count"><span className="staff-role-count-label">Staff </span>{item.staffCount}</td>
      <td className="staff-role-action-cell"><RoleRowActions name={item.name} disabled={saving!==null} actions={[
       {label:'Edit permissions',onSelect:()=>beginCustomRole(item)},
       {label:'Duplicate role',onSelect:()=>beginCustomRole(item,true)},
       {label:'Delete role',danger:true,disabled:item.staffCount>0,title:item.staffCount>0?'Reassign all staff first':undefined,onSelect:()=>{setError('');setDeleteRole(item);}}
      ]}/></td>
     </tr>)}
    </tbody>
   </table></div>}
   {roleOptionsReady&&customRoles.isSuccess&&roleProfiles.isSuccess&&roleProfiles.data.data.roles.some(item=>item.defaultRevision!==undefined)&&!customRoles.data.data.some(item=>item.name.trim().toLowerCase()==='manager')&&<div className="staff-manager-suggestion"><div><strong>Need a Manager role?</strong><p>Create a configurable role without full administrator access.</p></div><button type="button" className="btn-inline" disabled={saving!==null} onClick={()=>beginCustomRole(undefined,false,true)}>Create Manager role</button></div>}
   {staff.isError&&<p className="guest-info">Staff counts unavailable. <button type="button" className="btn-inline" onClick={()=>void staff.refetch()}>Retry</button></p>}
  </div>}
  {defaultLifecycle&&<div className="guest-modal-backdrop" role="presentation"><section className="guest-modal" role="dialog" aria-modal="true" aria-labelledby="default-lifecycle-title"><h3 id="default-lifecycle-title">{defaultLifecycle.retired?'Restore':'Delete'} {defaultLifecycle.label}?</h3><p>{defaultLifecycle.retired?'Restore the saved permissions and make this role available for assignment.':'Only unused roles can be deleted. Pending invitations must be revoked. Permissions and audit history are retained so you can restore the role later.'}</p>{error&&<p className="auth-error" role="alert">{error}</p>}<div className="guest-modal-actions"><button type="button" className="btn-inline" disabled={!!saving} onClick={()=>setDefaultLifecycle(null)}>Cancel</button><button type="button" className="btn-primary" disabled={!!saving} onClick={()=>void changeDefaultLifecycle()}>{defaultLifecycle.retired?'Restore role':'Delete role'}</button></div></section></div>}
  {viewRole&&profile&&<div className="guest-modal-backdrop" role="presentation">
   <section className="guest-modal" style={{width:'min(680px, 94vw)',maxWidth:'94vw'}} role="dialog" aria-modal="true" aria-labelledby="built-in-role-title">
    <div className="catalog-modal-heading"><h3 id="built-in-role-title">{profile.label} permissions</h3><button type="button" className="icon-btn" aria-label="Close role details" onClick={()=>setViewRole(null)}><X size={18}/></button></div>
    <p className="guest-info">{profile.description}</p>
    <div style={{maxHeight:'50vh',overflowY:'auto',display:'grid',gap:12}}>
     {permissionGroups.map(group=>{
      const items=(roleProfiles.data?.data.capabilities??[]).filter(item=>item.group===group&&profile.permissions.includes(item.key));
      return items.length?<div key={group}><strong>{group}</strong><ul style={{margin:'6px 0',paddingLeft:20}}>{items.map(item=><li key={item.key}>{item.label}</li>)}</ul></div>:null;
     })}
    </div>
    <p className="guest-info">{roleProfiles.data?.data.note}</p>
    <div className="guest-modal-actions"><button type="button" className="btn-inline" onClick={()=>setViewRole(null)}>Close</button></div>
   </section>
  </div>}
  {addOpen&&<div className="guest-modal-backdrop" role="presentation">
   <section className="guest-modal staff-add-dialog" role="dialog" aria-modal="true" aria-labelledby="staff-add-title">
    <div className="staff-dialog-title">
     <div><h3 id="staff-add-title">Add employee</h3><p>Choose how this person will sign in.</p></div>
     <button type="button" className="icon-btn" aria-label="Close add employee" onClick={closeAdd} disabled={saving!==null}><X size={19}/></button>
    </div>
    <div className="staff-method-selector" aria-label="Account creation method">
     <button type="button" className={addMethod==='manual'?'active':''} aria-pressed={addMethod==='manual'}
      disabled={saving!==null} onClick={()=>switchAddMethod('manual')}>Create login</button>
     <button type="button" className={addMethod==='email'?'active':''} aria-pressed={addMethod==='email'}
      disabled={saving!==null} onClick={()=>switchAddMethod('email')}>Email invite</button>
     <button type="button" className={addMethod==='existing'?'active':''} aria-pressed={addMethod==='existing'}
      disabled={saving!==null} onClick={()=>switchAddMethod('existing')}>Existing login</button>
    </div>
    {error&&<div className="auth-error" role="alert">{error}</div>}
    {addMethod==='manual'&&<Panel title="Create account">
   <p className="guest-info">Create an employee account immediately and choose an initial password. They must replace that password at first sign-in before accessing hotel data. Use the invitation option below if you prefer employees to set their own password from the start.</p>
   <form className="staff-add-form" onSubmit={e=>void createManualAccount(e)}>
    <label>Full name<input required minLength={2} maxLength={120} autoComplete="off"
     disabled={saving!==null} value={manualName} onChange={e=>setManualName(e.target.value)}/></label>
    <label>Email address<input required type="email" maxLength={255} autoComplete="off"
     disabled={saving!==null} value={manualEmail} onChange={e=>setManualEmail(e.target.value)}/></label>
    <label>Hotel role<select value={manualRole} disabled={saving!==null}
     onChange={e=>{setManualRole(e.target.value as StaffRole);setManualManagerAcknowledged(false);}}>
     {assignableRoles.map(r=><option key={r} value={r}>{roleName[r]}</option>)}
    </select></label>
    <label>Initial password<input required type={showManualPassword?'text':'password'} minLength={12}
     maxLength={128} autoComplete="new-password" disabled={saving!==null}
     value={manualPassword} onChange={e=>setManualPassword(e.target.value)}/></label>
    <label>Confirm initial password<input required type={showManualPassword?'text':'password'} minLength={12}
     maxLength={128} autoComplete="new-password" disabled={saving!==null}
     value={manualPasswordConfirm} onChange={e=>setManualPasswordConfirm(e.target.value)}/></label>
    <label className="guest-info"><input type="checkbox" checked={showManualPassword}
     onChange={e=>setShowManualPassword(e.target.checked)}/> Show passwords</label>
    <p className="guest-info">At least 12 characters, uppercase and lowercase letters, and a number. Passwords are not shown in staff records or audit history.</p>
    {manualRole==='admin'&&<label className="guest-info"><input type="checkbox"
     checked={manualManagerAcknowledged} onChange={e=>setManualManagerAcknowledged(e.target.checked)}/>
     I understand this account has Administrator access to sensitive hotel operations.</label>}
    <button type="submit" className="btn-primary"
     disabled={saving!==null||(manualRole==='admin'&&!manualManagerAcknowledged)}>
     <Plus size={16}/>{saving==='create-account'?'Creating account…':'Create staff account'}
    </button>
   </form>
  </Panel>}
    {addMethod==='email'&&<Panel title="Invite by email">
   <form className="staff-add-form" onSubmit={e=>void sendInvitation(e)}>
    <label>Full name<input required minLength={2} maxLength={120} value={inviteName} onChange={e=>setInviteName(e.target.value)}/></label>
    <label>Email<input required type="email" maxLength={255} value={inviteEmail} onChange={e=>setInviteEmail(e.target.value)}/></label>
    <label>Hotel role<select value={inviteRole} onChange={e=>{setInviteRole(e.target.value as StaffRole);setInviteManagerAcknowledged(false);}}>
     {assignableRoles.map(r=><option value={r} key={r}>{roleName[r]}</option>)}
    </select></label>
    {inviteRole==='admin'&&<label className="guest-info">
     <input type="checkbox" checked={inviteManagerAcknowledged}
      onChange={event=>setInviteManagerAcknowledged(event.target.checked)}/>
     I understand this grants full manager access after the invitation is accepted.
    </label>}
    <p className="guest-info">{roleProfiles.data?.data.roles.find(item=>item.key===inviteRole)?.description}</p>
    <button className="btn-primary" disabled={saving!==null||(inviteRole==='admin'&&!inviteManagerAcknowledged)} type="submit"><Mail size={16}/> Send invitation</button>
   </form>
   <p className="guest-info">New accounts only. The recipient must use the emailed link within 48 hours. The role is granted only after acceptance.</p>
  </Panel>}
    {addMethod==='existing'&&<Panel title="Link existing account">
   <form className="staff-add-form" onSubmit={e=>void attach(e)}>
    <label>Email address<input type="email" required maxLength={255} value={email} onChange={e=>setEmail(e.target.value)} placeholder="staff@example.com"/></label>
    <label>Hotel role<select value={role} onChange={e=>{setRole(e.target.value as StaffRole);setAttachManagerAcknowledged(false);}}>
     {assignableRoles.map(r=><option key={r} value={r}>{roleName[r]}</option>)}
    </select></label>
    {role==='admin'&&<label className="guest-info">
     <input type="checkbox" checked={attachManagerAcknowledged}
      onChange={event=>setAttachManagerAcknowledged(event.target.checked)}/>
     I understand this immediately grants full administrator access in this hotel.
    </label>}
    <p className="guest-info">{roleProfiles.data?.data.roles.find(item=>item.key===role)?.description}</p>
    <button type="submit" className="btn-primary" disabled={saving!==null||(role==='admin'&&!attachManagerAcknowledged)}><Plus size={16}/> Add staff</button>
   </form>
   <p className="guest-info">Users can belong to multiple hotels. A new membership does not grant permission to another property's data.</p>
  </Panel>}
   </section>
  </div>}
  {section==='invite'&&<Panel title="Sent invitations" action={<button type="button" className="btn-inline" onClick={()=>void invitations.refetch()}><RefreshCcw size={15}/> Refresh</button>}>
   <QueryFeedback loading={invitations.isPending} error={invitations.error} empty={invitations.data?.data.length===0}/>
   {invitations.data&&<div className="table-scroll"><table><thead><tr><th>Recipient</th><th>Role</th><th>Status</th><th></th></tr></thead><tbody>
    {invitations.data.data.map(item=>{
     const pending=!item.acceptedAt&&!item.revokedAt&&new Date(item.expiresAt).getTime()>Date.now();
     const status=item.acceptedAt?'Accepted':item.revokedAt?'Revoked':pending?'Pending':'Expired';
     return <tr key={item.id}><td><strong>{item.name}</strong><div className="guest-info">{item.email}</div></td>
      <td>{item.role.replaceAll('_',' ')}</td><td>{status}</td>
      <td>{pending&&<button type="button" className="btn-inline" disabled={saving!==null} onClick={()=>void revokeInvitation(item.id)}>Revoke</button>}</td>
     </tr>;
    })}
   </tbody></table></div>}
  </Panel>}
  {section==='team'&&<Panel title="Current staff members">
   <div className="staff-add-form">
    <label>Search staff <input type="search" value={staffSearch} placeholder="Search name or email"
     onChange={event=>setStaffSearch(event.target.value)}/></label>
    <label>Status <select value={staffFilter}
     onChange={event=>setStaffFilter(event.target.value as 'all'|'active'|'inactive')}>
      <option value="all">All staff</option><option value="active">Active</option>
      <option value="inactive">Inactive</option>
     </select></label>
    <button type="button" className="btn-inline" disabled={staff.isFetching}
     onClick={()=>void staff.refetch()}><RefreshCcw size={15}/> Refresh</button>
   </div>
   <QueryFeedback loading={staff.isPending} error={staff.error} empty={staff.data?.data.length===0}/>
   {staff.data&&<div className="table-scroll staff-list-scroll"><table className="staff-directory-table">
    <thead><tr><th>Employee</th><th>Role</th><th>Status</th><th><span className="staff-sr-only">Manage access</span></th></tr></thead>
    <tbody>{visibleStaff.map(member=><tr key={member.userId}>
     <td><div className="staff-person">
      <span className="staff-initials" aria-hidden="true">{member.name.trim().slice(0,1).toUpperCase()}</span>
      <span><strong>{member.name}</strong><small>{member.email}</small>
       {member.userId===user?.id&&<small>Your account</small>}</span>
     </div></td>
     <td><span className="staff-role-pill">{member.isOwner?'Owner':customRoles.data?.data.find(item=>item.id===member.customRoleId)?.name??roleName[member.role]}</span>
      {member.customPermissions&&<small className="staff-custom-note">Custom access</small>}</td>
     <td><span className={'staff-status-pill '+(member.isActive&&member.accountActive?'is-active':'is-inactive')}>
      {member.isActive&&member.accountActive?'Active':!member.accountActive?'Account inactive':'Access disabled'}
     </span></td>
     <td><button type="button" className="staff-manage-button" disabled={saving!==null}
       aria-label={'Manage '+member.name} onClick={()=>{setError('');setNotice('');setSelectedStaffId(member.userId);}}>
       <UserRoundCog size={16}/> Manage <ChevronRight size={15}/>
     </button></td>
    </tr>)}</tbody>
   </table></div>}
   {staff.isSuccess&&visibleStaff.length===0&&<p className="guest-info" role="status">No staff match these filters.</p>}
  </Panel>}
  {section==='audit'&&<Panel title="Membership audit history" action={<button type="button" className="btn-inline" onClick={()=>setHistoryOpen(v=>!v)}><History size={16}/>{historyOpen?'Hide':'View'} history</button>}>
   {historyOpen&&<><QueryFeedback loading={history.isPending} error={history.error} empty={history.data?.data.length===0}/>
    {history.data?.data.map(event=><div key={event.id} className="staff-audit-entry">
     <p className="staff-audit-target"><strong>Employee affected:</strong> {event.targetName??staff.data?.data.find(member=>member.userId===event.targetUserId)?.name??'Employee name unavailable'}</p>
     <ReadableAuditEvent event={{
      id:event.id,actorId:event.actorId,action:event.action,
      before:event.before?{...event.before}:null,after:{...event.after},
      note:null,createdAt:event.createdAt,
     }} actorName={event.actorName??staff.data?.data.find(member=>member.userId===event.actorId)?.name}
      currentUserId={user?.id} currentUserName={user?.name}/>
    </div>)}
   </>}
  </Panel>}
  {section==='audit'&&historyOpen&&<Panel title="Custom role audit history">
   <QueryFeedback loading={roleHistory.isPending} error={roleHistory.error} empty={roleHistory.data?.data.length===0}/>
   {roleHistory.data?.data.map(event=><article key={event.id} className="staff-audit-entry"><strong>{event.roleName} · {event.action}</strong><p>{event.actorName??'Administrator'} · {event.createdAt}</p>
    <details><summary>Permission changes</summary><p>Added: {event.after?.permissions.filter(key=>!event.before?.permissions.includes(key)).join(', ')||'None'}</p><p>Removed: {event.before?.permissions.filter(key=>!event.after?.permissions.includes(key)).join(', ')||'None'}</p></details></article>)}
   <div className="bk-pager"><button type="button" className="btn-inline" disabled={roleAuditPage<=1} onClick={()=>setRoleAuditPage(p=>p-1)}>Previous</button><span>Page {roleAuditPage} / {roleHistory.data?.meta.totalPages??1}</span><button type="button" className="btn-inline" disabled={roleAuditPage>=(roleHistory.data?.meta.totalPages??1)} onClick={()=>setRoleAuditPage(p=>p+1)}>Next</button></div>
  </Panel>}
  {section==='audit'&&historyOpen&&defaultHistory.isEnabled&&<Panel title="Default role audit history">
   <QueryFeedback loading={defaultHistory.isPending} error={defaultHistory.error} empty={defaultHistory.data?.data.length===0}/>
   {defaultHistory.data?.data.map(event=><article key={event.id} className="staff-audit-entry"><strong>{roleName[event.baseRole]} · {event.action}</strong><p>{event.actorName??'Administrator'} · {event.createdAt} · Revision {event.revision}</p><details><summary>Permission changes</summary>{event.before===null?<p>Earlier permission snapshot unavailable.</p>:<><p>Added: {event.after.filter(key=>!event.before?.includes(key)).map(key=>permissionLabels.get(key)??key).join(', ')||'None'}</p><p>Removed: {event.before.filter(key=>!event.after.includes(key)).map(key=>permissionLabels.get(key)??key).join(', ')||'None'}</p></>}</details></article>)}
   <div className="bk-pager"><button type="button" className="btn-inline" disabled={defaultAuditPage<=1} onClick={()=>setDefaultAuditPage(p=>p-1)}>Previous</button><span>Page {defaultAuditPage} / {defaultHistory.data?.meta.totalPages??1}</span><button type="button" className="btn-inline" disabled={defaultAuditPage>=(defaultHistory.data?.meta.totalPages??1)} onClick={()=>setDefaultAuditPage(p=>p+1)}>Next</button></div>
  </Panel>}
  {deleteRole&&<div className="guest-modal-backdrop" role="presentation"><section className="guest-modal" role="dialog" aria-modal="true" aria-label="Delete custom role"><h3>Delete {deleteRole.name}?</h3><p>Only unused roles can be deleted. This does not delete staff or historical records.</p>{error&&<p role="alert" className="auth-error">{error}</p>}<div className="guest-modal-actions"><button type="button" className="btn-inline" disabled={!!saving} onClick={()=>setDeleteRole(null)}>Cancel</button><button type="button" className="btn-primary" disabled={!!saving} onClick={()=>void removeRole()}>Delete role</button></div></section></div>}
  {selectedStaff&&<div className="guest-modal-backdrop" role="presentation">
   <section className="guest-modal staff-manage-dialog" role="dialog" aria-modal="true" aria-labelledby="staff-manage-title">
    <div className="staff-dialog-title">
     <div><h3 id="staff-manage-title">{selectedStaff.name}</h3><p>{selectedStaff.email}</p></div>
     <button className="icon-btn" type="button" aria-label="Close staff details"
      onClick={()=>setSelectedStaffId(null)}><X size={18}/></button>
    </div>
    <div className="staff-member-summary">
     <span className={'staff-status-pill '+(selectedStaff.isActive&&selectedStaff.accountActive?'is-active':'is-inactive')}>
      {selectedStaff.isActive&&selectedStaff.accountActive?'Active':!selectedStaff.accountActive?'Account inactive':'Access disabled'}
     </span>
     <span className="staff-role-pill">{selectedStaff.isOwner?'Owner':customRoles.data?.data.find(item=>item.id===selectedStaff.customRoleId)?.name??roleName[selectedStaff.role]}</span>
     {selectedStaff.customPermissions&&<span className="staff-custom-note">Custom permissions</span>}
    </div>
    <div className="staff-manage-section">
     <h4>Role</h4><p>Choose the type of work this employee performs.</p>
     <label>Assigned role
      <select value={selectedStaff.role} aria-label={'Role for '+selectedStaff.name}
       disabled={saving!==null||selectedStaff.userId===user?.id||!!selectedStaff.customRoleId||!!selectedStaff.isOwner}
       onChange={event=>proposeChange(selectedStaff,{role:event.target.value as StaffRole})}>
       {assignableRoles.map(r=><option key={r} value={r}>{roleName[r]}</option>)}
      </select>
     </label>
     <small>{roleProfiles.data?.data.roles.find(r=>r.key===selectedStaff.role)?.description}</small>
     {selectedStaff.role!=='admin'&&<div className="staff-manage-section">
      <label>Custom role<select aria-label="Custom role" value={customRoleChoice} disabled={saving!==null||!customRoles.isSuccess} onChange={event=>setCustomRoleChoice(event.target.value)}>
       <option value="">No custom role</option>
       {(customRoles.data?.data??[]).filter(item=>item.baseRole===selectedStaff.role).map(item=><option key={item.id} value={item.id}>{item.name}</option>)}
      </select></label>
      <p className="guest-info">Assigning a custom role replaces individual permission overrides. Removing it preserves only permissions available to the built-in role; additional delegated grants are revoked.</p>
      <button type="button" className="btn-inline" disabled={saving!==null||!customRoles.isSuccess||customRoleChoice===(selectedStaff.customRoleId??'')} onClick={()=>void saveCustomAssignment()}>Save role assignment</button>
     </div>}
    </div>
    <div className="staff-manage-section">
     <h4>Individual permissions</h4>
     <p>{selectedStaff.role==='admin'
       ?'Administrator access is controlled by the role and cannot be customized here.'
       :'Customize which actions this employee can perform within their assigned role.'}</p>
     <button type="button" className="btn-inline" disabled={saving!==null||selectedStaff.role==='admin'||selectedStaff.userId===user?.id||!!selectedStaff.customRoleId}
      onClick={()=>beginPermissionEdit(selectedStaff)}>
      <ShieldCheck size={16}/> {selectedStaff.customPermissions?'Review custom permissions':'Edit permissions'}
     </button>
    </div>
    <div className="staff-manage-section staff-access-section">
     <h4>Account access</h4>
     <p>{selectedStaff.isActive?'Deactivating blocks access to this hotel immediately without deleting employee history.':'Reactivating restores the employee’s role permissions in this hotel.'}</p>
     <button type="button" className="btn-inline" disabled={saving!==null||selectedStaff.userId===user?.id||!!selectedStaff.isOwner}
      onClick={()=>proposeChange(selectedStaff,{isActive:!selectedStaff.isActive})}>
      {selectedStaff.isActive?'Deactivate hotel access':'Reactivate hotel access'}
     </button>
     {selectedStaff.userId===user?.id&&<small>For safety, you cannot remove your own administrator access.</small>}
    </div>
    <div className="guest-modal-actions"><button type="button" className="btn-inline"
      onClick={()=>setSelectedStaffId(null)}>Close</button></div>
   </section>
  </div>}
  {permissionEdit&&<div className="guest-modal-backdrop" role="presentation">
   <section className="guest-modal staff-permissions-dialog" role="dialog" aria-modal="true" aria-labelledby="staff-permissions-title">
    <div className="staff-permissions-header">
     <h3 id="staff-permissions-title">{permissionEdit.defaultRole?'Edit '+permissionEdit.name+' role':permissionEdit.custom?(permissionEdit.custom.id?'Edit role':'Create role'):'Edit employee permissions'}</h3>
     <button type="button" className="icon-btn" aria-label="Close permission editor"
      disabled={saving!==null} onClick={()=>setPermissionEdit(null)}><X size={18}/></button>
    </div>
    <div className="staff-permissions-body">
    {permissionEdit.custom?<div className="staff-permissions-fields">
     <label>Role name<input value={permissionEdit.name} maxLength={80} disabled={saving!==null} onChange={event=>setPermissionEdit(current=>current?{...current,name:event.target.value}:null)}/></label>
     <label>Base role<select value={permissionEdit.role} disabled={saving!==null||!!permissionEdit.custom.id} onChange={event=>setPermissionEdit(current=>current?{...current,role:event.target.value as StaffRole,selected:[]}:null)}>
      {roles.filter(role=>role!=='admin'&&(!!permissionEdit.custom?.id||operationalRoles.includes(role))).map(role=><option key={role} value={role}>{roleName[role]}</option>)}
     </select></label>
     <p className="guest-info">Changes apply to all staff assigned this role. Available permissions depend on its base role.</p>
    </div>:permissionEdit.defaultRole?<p className="guest-info">Changes apply to staff using this default role. Individual restrictions and custom roles remain unchanged.</p>:<><p><strong>{permissionEdit.name}</strong> · {roleName[permissionEdit.role]}</p>
    <p className="guest-info">Choose this employee’s permissions. Required related permissions are updated automatically.</p></>}
    {error&&<p className="auth-error" role="alert">{error}</p>}
    {roleProfiles.isPending&&<p role="status">Loading role permissions…</p>}
    {roleProfiles.isError&&<p role="alert">Role permissions unavailable. Close and refresh this page.</p>}
    {roleProfiles.data&&(()=>{
     const profile=roleProfiles.data.data.roles.find(item=>item.key===permissionEdit.role);
     const allowed=(permissionEdit.defaultRole?profile?.defaultEditablePermissions:permissionEdit.custom?profile?.customEditablePermissions:undefined)??profile?.editablePermissions??[];
     const labels=new Map(roleProfiles.data.data.capabilities.map(item=>[item.key,item]));
     const term=permissionSearch.trim().toLowerCase();
     const selectedCount=allowed.filter(key=>permissionEdit.selected.includes(key)).length;
     const allSelected=allowed.length>0&&selectedCount===allowed.length;
     return <>
      <div className="staff-permissions-toolbar">
       <div className="staff-permissions-selection" aria-live="polite"><strong>Permissions</strong><span>{selectedCount} of {allowed.length} selected</span></div>
       <div className="staff-permissions-search">
        <Search size={16} aria-hidden="true"/>
        <input type="search" aria-label="Search permissions" placeholder="Search permissions" value={permissionSearch} onChange={event=>setPermissionSearch(event.target.value)}/>
       </div>
       <button type="button" className="staff-permissions-link" disabled={saving!==null||!allowed.length} onClick={()=>changePermissions(allowed,!allSelected)}>{allSelected?'Clear all':'Select all'}</button>
      </div>
      <div className="staff-permissions-groups">
       {permissionGroups.map(group=>{
        const keys=allowed.filter(key=>labels.get(key)?.group===group);
        const visible=keys.filter(key=>!term||group.toLowerCase().includes(term)||key.toLowerCase().includes(term)||(labels.get(key)?.label??'').toLowerCase().includes(term));
        if(!visible.length)return null;
        const count=keys.filter(key=>permissionEdit.selected.includes(key)).length;
        const full=keys.length>0&&count===keys.length;
        return <section key={group} className="staff-permissions-group" aria-label={group}>
         <div className="staff-permissions-group-header">
          <label className="staff-permissions-group-toggle">
           <input type="checkbox" aria-label={'Select all '+group+' permissions'} checked={full} disabled={saving!==null}
            ref={node=>{if(node)node.indeterminate=count>0&&!full;}}
            onChange={()=>changePermissions(keys,!full)}/>
           <strong>{group}</strong>
          </label>
          <span className="staff-permissions-count">{count}/{keys.length}</span>
         </div>
         <div className="staff-permissions-options">
          {visible.map(key=><label key={key} className="staff-permissions-option">
           <input type="checkbox" checked={permissionEdit.selected.includes(key)} disabled={saving!==null} onChange={event=>changePermissions([key],event.target.checked)}/>
           <span>{labels.get(key)?.label??key}</span>
          </label>)}
         </div>
        </section>;
       })}
       {!allowed.length&&<p className="staff-permissions-empty">No configurable permissions for this role.</p>}
       {term&&allowed.length>0&&!allowed.some(key=>key.toLowerCase().includes(term)||(labels.get(key)?.label??'').toLowerCase().includes(term)||(labels.get(key)?.group??'').toLowerCase().includes(term))&&<p className="staff-permissions-empty">No permissions match your search.</p>}
      </div>
     </>;
    })()}
    </div>
    <div className="staff-permissions-footer">
     <button type="button" className="staff-permissions-link staff-permissions-reset" disabled={saving!==null}
      onClick={()=>setPermissionEdit(current=>{
       const profile=roleProfiles.data?.data.roles.find(item=>item.key===current?.role);
       const template=current?.defaultRole?profile?.defaultEditablePermissions:profile?.editablePermissions;
       return current&&template?{...current,selected:[...template]}:current;
      })}>{permissionEdit.defaultRole?'Restore factory defaults':'Restore role defaults'}</button>
     <div className="staff-permissions-footer-actions">
     <button type="button" className="btn-inline" disabled={saving!==null}
      onClick={()=>setPermissionEdit(null)}>Cancel</button>
     <button type="button" className="btn-primary" disabled={saving!==null||!roleProfiles.isSuccess
      ||(permissionEdit.custom?!permissionEdit.name.trim():permissionEdit.selected.length===permissionEdit.original.length
       &&permissionEdit.original.every(key=>permissionEdit.selected.includes(key)))}
      onClick={()=>void savePermissions()}>{saving?'Saving…':permissionEdit.custom||permissionEdit.defaultRole?'Save role':'Save permissions'}</button>
     </div>
    </div>
   </section>
  </div>}
  {proposed&&<div className="guest-modal-backdrop" role="presentation">
   <section className="guest-modal" role="dialog" aria-modal="true" aria-labelledby="staff-change-title">
    <div className="catalog-modal-heading">
     <h3 id="staff-change-title">Confirm staff access change</h3>
     <button type="button" className="icon-btn" aria-label="Cancel access change"
      disabled={saving!==null} onClick={()=>setProposed(null)}><X size={18}/></button>
    </div>
    <p><strong>{proposed.name}</strong> · This change affects the selected hotel only.</p>
    <p><strong>Current:</strong> {roleName[proposed.previousRole]} · {proposed.previousActive?'Active':'Inactive'}</p>
    <p><strong>New:</strong> {roleName[proposed.role]} · {proposed.isActive?'Active':'Inactive'}</p>
    {proposed.role==='admin'&&proposed.previousRole!=='admin'&&<p role="alert" className="notice">
     <ShieldAlert size={16}/> Administrator access includes staff administration and sensitive hotel operations. Grant only to trusted administrators.
    </p>}
    {!proposed.isActive&&proposed.previousActive&&<p role="alert" className="notice">
     Deactivation immediately blocks this person's hotel API access. Reassign their open tasks first.
    </p>}
    {proposed.role!==proposed.previousRole&&<p className="guest-info">
     {roleProfiles.data?.data.roles.find(item=>item.key===proposed.role)?.description??'Check Roles & permissions for details.'}
    </p>}
    <div className="guest-modal-actions">
     <button type="button" className="btn-inline" disabled={saving!==null}
      onClick={()=>setProposed(null)}>Cancel</button>
     <button type="button" className="btn-primary" disabled={saving!==null}
      onClick={()=>void confirmChange()}>{saving?'Saving access…':'Confirm change'}</button>
    </div>
   </section>
  </div>}
 </>;
}
