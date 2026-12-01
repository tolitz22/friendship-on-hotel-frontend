import {useRef,useState} from 'react';
import {StaffMultiSelect} from './StaffMultiSelect';
import {useQuery,useQueryClient} from '@tanstack/react-query';
import {ArrowRight,ClipboardCheck,Plus,Users} from 'lucide-react';
import {Link} from '@tanstack/react-router';
import {createHousekeepingTask,listHousekeepingTasks,parseLiveHousekeeping,parseUpdatedHousekeeping,patchLiveHousekeeping,housekeepingAssigneeIds,type LiveHousekeepingTask} from '../api/liveHousekeeping';
import {listHotelStaff} from '../api/liveStaff';
import {readSession} from '../api/session';
import type {RackRoom} from '../api/roomRack';
import {readableDateTime} from '../lib/format';

const labels={checkout_clean:'Checkout cleaning',stayover:'Stayover cleaning',inspection:'Inspection'} as const;
const status=(task:LiveHousekeepingTask)=>task.status==='done'?'Awaiting final inspection':task.status==='in_progress'?'Cleaning in progress':task.assignedUserId||task.assignedTo?'Assigned':'Unassigned';
async function roomTasks(hotelId:string,room:RackRoom){
 if(readSession().hotelId!==hotelId)throw new Error('Selected hotel changed.');
 const filter={room:room.roomNumber};
 const [active,pending,history]=await Promise.all([
  listHousekeepingTasks(1,100,{...filter,queue:'active'}),
  listHousekeepingTasks(1,100,{...filter,queue:'pending_inspection'}),
  listHousekeepingTasks(1,5,{...filter,queue:'completed'}),
 ]);
 const scoped=(raw:unknown)=>{const data=parseLiveHousekeeping(raw,hotelId);if(data.data.some(t=>t.roomId!==room.roomId))throw new Error('Unexpected room in housekeeping response.');return data;};
 return {active:scoped(active).data,pending:scoped(pending).data,history:scoped(history).data};
}
export function RoomHousekeepingActions({room,hotelId,onChanged}:{room:RackRoom;hotelId:string;onChanged:()=>void}){
 const client=useQueryClient();
 const queryKey=['live','room-housekeeping-actions',hotelId,room.roomId] as const;
 const tasks=useQuery({queryKey,queryFn:()=>roomTasks(hotelId,room),retry:false,refetchInterval:15000});
 const staff=useQuery({queryKey:['hotel-staff',hotelId],queryFn:listHotelStaff,retry:false});
 const eligible=(staff.data?.data??[]).filter(m=>m.isActive&&m.accountActive&&(m.role==='admin'||m.role==='housekeeping'&&m.permissions.includes('housekeeping.assigned'))).sort((a,b)=>a.name.localeCompare(b.name));
 const [mode,setMode]=useState<'view'|'create'|'assign'>('view');
 const [target,setTarget]=useState<LiveHousekeepingTask|null>(null);
 const [assignees,setAssignees]=useState<string[]>([]);
 const [note,setNote]=useState('');
 const [busy,setBusy]=useState(false);
 const lock=useRef(false);
 const [message,setMessage]=useState('');
 const [error,setError]=useState('');
 const active=tasks.data?.active??[];
 const pending=tasks.data?.pending??[];
 const occupied=room.occupancy!=='vacant';
 const waiting=occupied?[]:pending;
 const hasWork=active.length>0||waiting.length>0||!!room.openHousekeepingTaskId;
 const refresh=async()=>{
  await Promise.all([
   tasks.refetch(),
   ...[
    ['live','room-rack',hotelId],['live-housekeeping',hotelId],['live-housekeeping-status-totals',hotelId],
    ['live','housekeeping-workload',hotelId],['live','housekeeping-manager-report',hotelId],
    ['live','housekeeping-handoff',hotelId],['live','housekeeping-room-board',hotelId],
    ['live','housekeeping-direct-task',hotelId],['role-home','housekeeping',hotelId],
    ['live','room-readiness',hotelId],['live','room-inventory-status',hotelId],['live','readiness-dashboard',hotelId],
    ['live','front-desk','manifest',hotelId],
   ].map(queryKey=>client.invalidateQueries({queryKey})),
  ]);
  onChanged();
 };
 const start=(task?:LiveHousekeepingTask)=>{
  setTarget(task??null);setAssignees(task?housekeepingAssigneeIds(task):[]);setNote('');setError('');setMessage('');setMode(task?'assign':'create');
 };
 const save=async()=>{
  if(lock.current||readSession().hotelId!==hotelId||!staff.isSuccess||assignees.some(id=>!eligible.some(m=>m.userId===id)))return;
  lock.current=true;setBusy(true);setError('');setMessage('');
  try{
   const fresh=await roomTasks(hotelId,room);
   if(readSession().hotelId!==hotelId)throw new Error('Hotel changed. Reopen the room.');
   if(mode==='create'){
    if(fresh.active.length||(!occupied&&fresh.pending.length)||room.openHousekeepingTaskId)throw new Error('Existing housekeeping work found. Open the existing task instead.');
    const result=await createHousekeepingTask({roomId:room.roomId,type:occupied?'stayover':'checkout_clean',assignedTo:null,assignedUserIds:assignees,dueAt:null,note:note.trim()||null,roomQuickRequest:true});
    const created=parseUpdatedHousekeeping(result,hotelId,result.data.id);
    if(created.roomId!==room.roomId)throw new Error('Task response belongs to another room.');
    setMessage('Cleaning task created.');
   }else if(mode==='assign'&&target){
    const current=fresh.active.find(t=>t.id===target.id);
    if(!current||current.revision!==target.revision)throw new Error('Task changed. Refresh and reopen the assignment.');
    await patchLiveHousekeeping(hotelId,current,{expectedRevision:current.revision,assignedUserIds:assignees,assignedTo:null});
    setMessage('Assignment saved.');
   }
   setMode('view');await refresh();
  }catch(e){setError(e instanceof Error?e.message:'Unable to confirm the change. Refresh before retrying.');await tasks.refetch();}
  finally{lock.current=false;setBusy(false);}
 };
 const nameOf=(task:LiveHousekeepingTask)=>task.assignedName||eligible.find(m=>m.userId===task.assignedUserId)?.name||task.assignedTo||(task.assignedUserId?'Assigned employee':'Unassigned');
 return <section className="rack-detail-summary rack-housekeeping" aria-label="Room housekeeping">
  <h3>Housekeeping</h3>
  {tasks.isPending&&<p role="status" className="desk-muted">Checking cleaning tasks…</p>}
  {tasks.isError&&<p role="alert">Could not load tasks. <button type="button" className="btn-inline" onClick={()=>void tasks.refetch()}>Retry</button></p>}
  {message&&<p role="status" className="rack-hk-success">{message}</p>}
  {error&&<p role="alert" className="auth-error">{error}</p>}
  {tasks.isSuccess&&<>
   {[...active,...waiting].map(task=><article className="rack-hk-task" key={task.id}>
    <strong>{labels[task.type]}</strong><span>{status(task)} · {nameOf(task)}</span>
    <div className="rack-hk-buttons"><Link className="btn-inline" to="/housekeeping" search={{task:task.id}}>{task.status==='done'?'Complete inspection':task.status==='in_progress'?'View progress':'Open task'} <ArrowRight size={14}/></Link>
     {task.status!=='done'&&mode==='view'&&<button type="button" className="btn-inline" onClick={()=>start(task)}><Users size={14}/>{task.assignedUserId||task.assignedTo?'Reassign':'Assign'}</button>}
    </div>
   </article>)}
   {!active.length&&!waiting.length&&<p className="desk-muted">{room.openHousekeepingTaskId?'An existing task is recorded in the room rack.':'No outstanding cleaning task.'}</p>}
   {room.openHousekeepingTaskId&&!active.some(t=>t.id===room.openHousekeepingTaskId)&&<Link className="btn-inline" to="/housekeeping" search={{task:room.openHousekeepingTaskId}}>Open existing task <ArrowRight size={14}/></Link>}
   {mode==='view'&&!hasWork&&<button type="button" className="rack-hk-request" onClick={()=>start()}><Plus size={16}/>{occupied?'Request stayover cleaning':'Request cleaning'}</button>}
   {mode!=='view'&&<form className="rack-hk-form" onSubmit={e=>{e.preventDefault();void save();}}>
    <strong>{mode==='assign'?'Assign housekeeping staff':occupied?'Request stayover cleaning':'Request room cleaning'}</strong>
    {staff.isError&&<p role="alert">Staff list unavailable. <button type="button" className="btn-inline" onClick={()=>void staff.refetch()}>Retry</button></p>}
    <StaffMultiSelect label="Assign staff" value={assignees} onChange={setAssignees} disabled={busy||!staff.isSuccess}
     options={eligible.map(member=>({id:member.userId,name:member.name}))}
     selectedOptions={target?.assignedStaff??(target?.assignedUserId?[{id:target.assignedUserId,name:target.assignedName??'Current assignee'}]:[])}/>
    {mode==='create'&&<label>Instructions (optional)<textarea rows={2} maxLength={2000} disabled={busy} value={note} onChange={e=>setNote(e.target.value)}/></label>}
    <div className="rack-hk-buttons"><button type="button" className="btn-inline" disabled={busy} onClick={()=>setMode('view')}>Cancel</button><button className="btn-primary" type="submit" disabled={busy||!staff.isSuccess||mode==='create'&&hasWork}>{busy?'Saving…':mode==='assign'?'Save assignment':'Create task'}</button></div>
   </form>}
   {!!tasks.data.history.length&&<details className="rack-hk-history"><summary>Recent cleaning history</summary>{tasks.data.history.map(t=><Link key={t.id} to="/housekeeping" search={{task:t.id}}><ClipboardCheck size={15}/><span>{labels[t.type]}<small>{t.completedAt?readableDateTime(t.completedAt):'Completed'} · {nameOf(t)}</small></span><ArrowRight size={14}/></Link>)}</details>}
  </>}
 </section>;
}
