import {getJson,requestJson} from './http';
import {hotelPath} from './session';
import type {CollectionResponse,ItemResponse} from './types';

export type HousekeepingType='checkout_clean'|'stayover'|'inspection';
export type HousekeepingStatus='todo'|'in_progress'|'done';
export interface CleaningChecklistItem{key:string;label:string;checkedBy:string|null;checkedAt:string|null}
export interface LiveHousekeepingTask{
 id:string;hotelId:string;roomId:string;roomNumber:string;type:HousekeepingType;
 status:HousekeepingStatus;assignedTo:string|null;assignedUserId:string|null;dueAt:string|null;completedAt:string|null;
 roomType?:string|null;floor?:number|null;assignedName?:string|null;assignedUserIds?:string[];assignedStaff?:{id:string;name:string}[];
 revision:number;createdAt:string;arrivalToday?:boolean;overdue?:boolean;pendingInspection?:boolean;
 checklist?:CleaningChecklistItem[];completedBy?:string|null;
}
export interface HousekeepingEvent{
 id:string;actorId:string;actorName?:string|null;action:string;
 before:Record<string,unknown>|null;after:Record<string,unknown>;note:string|null;createdAt:string;
}
export type HousekeepingSummary={
 active:number;urgent:number;todo:number;inProgress:number;inspectionDue:number;completedToday:number;overdue:number;
};
export type HousekeepingList=CollectionResponse<LiveHousekeepingTask>&{
 meta:CollectionResponse<LiveHousekeepingTask>['meta']&{determinesRoomReadiness:false;pastDueCount?:number;pendingInspectionCount?:number;summary?:HousekeepingSummary;floors?:number[];assignees?:{id:string;name:string}[]};
};
export interface CreateHousekeepingInput{
 roomId:string;type:HousekeepingType;assignedTo:string|null;assignedUserId?:string|null;assignedUserIds?:string[];dueAt:string|null;note?:string|null;roomQuickRequest?:boolean;
}
export interface UpdateHousekeepingInput{
 expectedRevision:number;status?:HousekeepingStatus;checkedItems?:string[];
 assignedTo?:string|null;assignedUserId?:string|null;assignedUserIds?:string[];dueAt?:string|null;note?:string|null;
}
export const listHousekeepingTasks=(page=1,perPage=50,filter:TaskFilter={})=>getJson<HousekeepingList>(
 hotelPath('/housekeeping-tasks'),{page,per_page:perPage,status:filter.status,type:filter.type,q:filter.q,mine:filter.mine,queue:filter.queue,sort:filter.sort,assignee:filter.assignee,floor:filter.floor,room:filter.room,due_date:filter.dueDate,overview:filter.overview });
export const createHousekeepingTask=(body:CreateHousekeepingInput)=>requestJson<ItemResponse<LiveHousekeepingTask>>(
 hotelPath('/housekeeping-tasks'),{method:'POST',body});
export const updateHousekeepingTask=(id:string,body:UpdateHousekeepingInput)=>
 requestJson<ItemResponse<LiveHousekeepingTask>>(
 hotelPath('/housekeeping-tasks/'+encodeURIComponent(id)),{method:'PATCH',body});
export const completeHousekeepingInspection=(id:string,expectedRevision:number,note:string)=>requestJson<ItemResponse<LiveHousekeepingTask>>(
 hotelPath('/housekeeping-tasks/'+encodeURIComponent(id)+'/final-inspection'),{
  method:'POST',body:{expectedRevision,cleaningVerified:true,safetyVerified:true,amenitiesVerified:true,note},
 });
export const getHousekeepingHistory=(id:string,page=1)=>getJson<unknown>(
 hotelPath('/housekeeping-tasks/'+encodeURIComponent(id)+'/history'),{page,per_page:20}).then(parseHousekeepingHistory);


// Phase 33 validated queries and cautious revisioned transitions.
import {useQuery} from '@tanstack/react-query';
import {z} from 'zod';
import {readSession} from './session';

const idSchema=z.string().regex(/^[1-9]\d*$/);
const checklistItemSchema=z.object({key:z.string().min(1),label:z.string().min(1),checkedBy:idSchema.nullable(),checkedAt:z.string().nullable()})
 .refine(item=>(item.checkedBy===null)===(item.checkedAt===null),'Incomplete checklist evidence');
const taskSchema=z.object({
 id:idSchema,hotelId:idSchema,roomId:idSchema,roomNumber:z.string(),
 roomType:z.string().nullable().optional(),floor:z.number().int().nonnegative().nullable().optional(),assignedName:z.string().nullable().optional(),
 type:z.enum(['checkout_clean','stayover','inspection']),
 status:z.enum(['todo','in_progress','done']),
 assignedTo:z.string().nullable(),assignedUserId:idSchema.nullable(),
 assignedUserIds:z.array(idSchema).max(20).refine(ids=>new Set(ids).size===ids.length).optional(),assignedStaff:z.array(z.object({id:idSchema,name:z.string()})).max(20).optional(),
 dueAt:z.string().nullable(),completedAt:z.string().nullable(),
 revision:z.number().int().positive(),createdAt:z.string(),
 arrivalToday:z.boolean().optional(),overdue:z.boolean().optional(),pendingInspection:z.boolean().optional(),
 checklist:z.array(checklistItemSchema).refine(items=>new Set(items.map(item=>item.key)).size===items.length,'Duplicate checklist items').optional(),completedBy:idSchema.nullable().optional(),
});
const count=z.number().int().nonnegative();
const listSchema=z.object({
 data:z.array(taskSchema),
 meta:z.object({
  page:z.number().int().positive(),perPage:z.number().int().positive(),
  total:z.number().int().nonnegative(),totalPages:z.number().int().nonnegative(),
  determinesRoomReadiness:z.literal(false),pastDueCount:z.number().int().nonnegative().optional(),pendingInspectionCount:count.optional(),
  summary:z.object({active:count,urgent:count,todo:count,inProgress:count,inspectionDue:count,completedToday:count,overdue:count}).optional(),
  floors:z.array(count).optional(),assignees:z.array(z.object({id:idSchema,name:z.string()})).optional(),
 }),
});
const historySchema=z.object({
 data:z.array(z.object({
  id:idSchema,actorId:idSchema,actorName:z.string().nullable().optional(),action:z.string(),before:z.record(z.string(),z.unknown()).nullable(),
  after:z.record(z.string(),z.unknown()),note:z.string().nullable(),createdAt:z.string(),
 })),
 meta:z.object({
  page:z.number().int().positive(),perPage:z.number().int().positive(),
  total:z.number().int().nonnegative(),totalPages:z.number().int().nonnegative(),
 }),
});
export type HousekeepingQueue='active'|'arrival_today'|'overdue'|'unassigned'|'pending_inspection'|'completed'|'completed_today';
export type TaskFilter={q?:string;mine?:number;status?:HousekeepingStatus;type?:HousekeepingType;queue?:HousekeepingQueue;sort?:'priority';assignee?:string;floor?:string;room?:string;dueDate?:string;overview?:1};

export function parseLiveHousekeeping(value:unknown,hotelId:string){
 const result=listSchema.parse(value);
 if(result.data.some(item=>item.hotelId!==hotelId))
  throw new Error('Housekeeping response contains tasks belonging to another hotel.');
 return result;
}
export function parseUpdatedHousekeeping(value:unknown,hotelId:string,taskId:string){
 const task=taskSchema.parse(z.object({data:taskSchema}).parse(value).data);
 if(task.hotelId!==hotelId||task.id!==taskId)
  throw new Error('Housekeeping update response has a different hotel or task.');
 return task;
}
export function parseHousekeepingHistory(value:unknown){return historySchema.parse(value);}
export function nextLiveHousekeepingStatus(current:HousekeepingStatus):HousekeepingStatus|null{
 return current==='todo'?'in_progress':current==='in_progress'?'done':null;
}
export function housekeepingAssigneeIds(task:Pick<LiveHousekeepingTask,'assignedUserId'|'assignedUserIds'>):string[]{
 return task.assignedUserIds??(task.assignedUserId?[task.assignedUserId]:[]);
}
export function isAssignedHousekeeping(task:Pick<LiveHousekeepingTask,'assignedUserId'|'assignedUserIds'>,userId:string|null|undefined):boolean{
 return !!userId&&housekeepingAssigneeIds(task).includes(userId);
}
export function sameHousekeepingAssignees(a:readonly string[],b:readonly string[]):boolean{
 return a.length===b.length&&a[0]===b[0]&&a.every(id=>b.includes(id));
}
export function canProgressHousekeeping(task:LiveHousekeepingTask,admin:boolean,userId:string|null){
 return task.status!=='done'&&(admin||isAssignedHousekeeping(task,userId));
}
export function useLiveHousekeeping(page:number,filter:TaskFilter){
 const {hotelId}=readSession();
 return useQuery({
  queryKey:['live','housekeeping',hotelId,page,filter],
  enabled:!!hotelId,
  queryFn:async()=>parseLiveHousekeeping(await getJson<unknown>(
   hotelPath('/housekeeping-tasks'),{
    page,per_page:20,status:filter.status,type:filter.type,q:filter.q,mine:filter.mine,queue:filter.queue,sort:filter.sort,assignee:filter.assignee,
   }),hotelId!),
  retry:false,
 });
}
export function useLiveHousekeepingHistory(taskId:string|null,page:number){
 const {hotelId}=readSession();
 return useQuery({
  queryKey:['live','housekeeping-history',hotelId,taskId,page],
  enabled:!!hotelId&&!!taskId,
  queryFn:async()=>parseHousekeepingHistory(await getJson<unknown>(
   hotelPath('/housekeeping-tasks/'+encodeURIComponent(taskId!)+'/history'),
   {page,per_page:20}
  )),
  retry:false,
 });
}
export async function patchLiveHousekeeping(hotelId:string,task:LiveHousekeepingTask,update:UpdateHousekeepingInput){
 if(readSession().hotelId!==hotelId)throw new Error('Hotel changed. Reload housekeeping before saving.');
 if(!Number.isSafeInteger(update.expectedRevision)||update.expectedRevision!==task.revision)
  throw new Error('Invalid revision; reload the housekeeping task.');
 const result=await updateHousekeepingTask(task.id,update);
 return parseUpdatedHousekeeping(result,hotelId,task.id);
}


export async function getHousekeepingTask(hotelId:string,taskId:string){
 if(readSession().hotelId!==hotelId)throw new Error('Hotel changed. Reload housekeeping before continuing.');
 return parseUpdatedHousekeeping(await getJson<unknown>(
  hotelPath('/housekeeping-tasks/'+encodeURIComponent(taskId))
 ),hotelId,taskId);
}

/** Load one housekeeping task even if it is outside the current task page. */
export function useDirectHousekeepingTask(taskId:string|null){
 const {hotelId}=readSession();
 return useQuery({
  queryKey:['live','housekeeping-direct-task',hotelId,taskId],
  enabled:!!hotelId&&!!taskId&&idSchema.safeParse(taskId).success,
  queryFn:()=>getHousekeepingTask(hotelId!,taskId!),
  retry:false,staleTime:0,
 });
}


const personalDashboardSchema=z.object({
 data:z.object({
  hotelId:idSchema,userId:idSchema,hotelDate:z.iso.date(),
  summary:z.object({todo:z.number().int().nonnegative(),inProgress:z.number().int().nonnegative(),
   urgentRooms:z.number().int().nonnegative(),completedToday:z.number().int().nonnegative()}),
  activeTotal:z.number().int().nonnegative(),
  tasks:z.array(taskSchema.extend({priority:z.enum(['arrival_today','overdue','in_progress','normal'])})).max(12),
 }),
});
export type PersonalHousekeepingDashboard=z.infer<typeof personalDashboardSchema>['data'];
export function parsePersonalHousekeepingDashboard(value:unknown,hotelId:string,userId:string){
 const {data}=personalDashboardSchema.parse(value);
 if(data.hotelId!==hotelId||data.userId!==userId||
    data.tasks.some(task=>task.hotelId!==hotelId||!isAssignedHousekeeping(task,userId)||task.status==='done')||
    data.activeTotal!==data.summary.todo+data.summary.inProgress||
    data.summary.urgentRooms>data.activeTotal||
    data.tasks.length!==Math.min(12,data.activeTotal)||
    new Set(data.tasks.map(task=>task.id)).size!==data.tasks.length)
  throw new Error('Housekeeping dashboard returned an inconsistent or different staff scope.');
 return data;
}
export async function getPersonalHousekeepingDashboard(hotelId:string,userId:string){
 if(readSession().hotelId!==hotelId)throw new Error('Hotel changed. Reload the housekeeping dashboard.');
 return parsePersonalHousekeepingDashboard(await getJson<unknown>(hotelPath('/housekeeping/dashboard')),hotelId,userId);
}

const workloadSchema=z.object({data:z.array(z.object({userId:idSchema,todo:z.number().int().nonnegative(),inProgress:z.number().int().nonnegative()})),
 meta:z.object({hotelId:idSchema})});
export function parseHousekeepingWorkload(value:unknown,hotelId:string){
 const result=workloadSchema.parse(value);
 if(result.meta.hotelId!==hotelId||new Set(result.data.map(row=>row.userId)).size!==result.data.length)
  throw new Error('Housekeeping workload belongs to a different hotel or contains duplicate staff.');
 return result.data;
}
export async function getHousekeepingWorkload(hotelId:string){
 if(readSession().hotelId!==hotelId)throw new Error('Hotel changed. Reload housekeeping.');
 return parseHousekeepingWorkload(await getJson<unknown>(hotelPath('/housekeeping/workload')),hotelId);
}

/** Old API responses lack a checklist; do not treat that as a completed checklist. */
export function canFinishCleaningChecklist(task:LiveHousekeepingTask,checkedItems:readonly string[]):boolean{
 if(task.type==='inspection'||task.status==='done')return true;
 const items=task.checklist;
 return !!items?.length&&new Set(checkedItems).size===items.length&&checkedItems.length===items.length&&items.every(item=>checkedItems.includes(item.key));
}

export async function claimHousekeepingTask(hotelId:string,task:LiveHousekeepingTask,userId:string){
 if(readSession().hotelId!==hotelId)throw new Error('Selected hotel changed.');
 const result=parseUpdatedHousekeeping(await requestJson<unknown>(hotelPath('/housekeeping-tasks/'+encodeURIComponent(task.id)+'/claim'),{method:'POST',body:{expectedRevision:task.revision}}),hotelId,task.id);
 if(result.assignedUserId!==userId)throw new Error('Assignment could not be confirmed. Reload this task.');
 return result;
}
