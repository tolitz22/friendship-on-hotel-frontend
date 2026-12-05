import {Fragment,useEffect,useMemo,useRef,useState} from 'react';
import {GroupContextBar} from '../components/GroupContextBar';
import type {CSSProperties,MouseEvent,KeyboardEvent as ReactKeyboardEvent} from 'react';
import {createPortal} from 'react-dom';
import {Link,useSearch} from '@tanstack/react-router';
import {useQueryClient} from '@tanstack/react-query';
import {CalendarDays,ChevronLeft,ChevronRight,ChevronDown,RotateCw,Search,X,ArrowUpRight,Info,BedDouble,AlertTriangle,Lock,Unlock,MoreHorizontal} from 'lucide-react';
import {useRoomCalendar,type RoomCalendarData} from '../api/liveRoomCalendar';
import {previewStayAmendment,savePricedAmendment,canSavePricedAmendment,type AmendmentPreview,type AmendmentPricingMode,previewGroupMove,saveGroupMove,canSaveGroupMove,type GroupMoveReview} from '../api/stayAmendmentPreview';
import {readSession,hotelPath} from '../api/session';
import {requestJson} from '../api/http';
import {parseAssignment} from '../api/liveReservationOperations';
import {useLiveReservationDetail} from '../api/liveReservations';
import {useLiveFolioLedger} from '../api/liveFinance';
import {useLiveRoomTypes,useLiveProperty} from '../api/liveCatalogQueries';
import {addDays,hotelToday} from '../features/reservations/calendarDate';
import {roomHasConflict,validRoomStay} from '../features/reservations/roomCalendarRange';
import {projectRackBars} from '../features/reservations/roomRackLayout';
import {Heading} from '../components/ui';
import {QueryFeedback} from '../components/QueryFeedback';
import {useHotelAuth} from '../components/AuthProvider';
import {BookingDetailsDialog} from './LiveReservations';
import {LiveReservationOperations} from './LiveReservationOperations';
import './LiveRoomCalendar.css';

type Mode='day'|'week'|'month';
type Selection={room:RoomCalendarData['rooms'][number];day:string;bookingId?:string;deskAction?:'extend'};
type RackEntry={
 id:string;roomId:string;checkIn:string;checkOut:string;
 kind:'booking'|'block';reference:string;status?:string|null;
 guestName?:string|null;reason?:string;isComplimentary?:boolean;
 groupId?:string|null;groupName?:string|null;groupReference?:string|null;
};
const parse=(day:string)=>new Date(day+'T00:00:00Z');
const format=(d:Date)=>d.toISOString().slice(0,10);
const shift=(day:string,n:number)=>{const d=parse(day);d.setUTCDate(d.getUTCDate()+n);return format(d);};
const monthStart=(day:string)=>day.slice(0,7)+'-01';
const weekStart=(day:string)=>shift(day,-parse(day).getUTCDay());
const period=(anchor:string,mode:Mode)=>{
 const start=mode==='day'?anchor:mode==='week'?weekStart(anchor):monthStart(anchor);
 const count=mode==='day'?1:mode==='week'?7:new Date(Date.UTC(Number(start.slice(0,4)),Number(start.slice(5,7)),0)).getUTCDate();
 return {start,end:shift(start,count),days:Array.from({length:count},(_,n)=>shift(start,n))};
};
const navigate=(day:string,mode:Mode,delta:number)=>{
 if(mode==='day')return shift(day,delta);
 if(mode==='week')return shift(day,delta*7);
 const d=parse(monthStart(day));d.setUTCMonth(d.getUTCMonth()+delta);
 return format(d);
};
const dayText=(day:string,options:Intl.DateTimeFormatOptions)=>
 new Intl.DateTimeFormat('en-PH',{timeZone:'UTC',...options}).format(parse(day));

export function LiveRoomCalendar(){
 const {hotelId,user}=useHotelAuth();
 const membership=user?.hotels.find(h=>h.id===hotelId);
 const canBlock=!!hotelId&&!user?.impersonation&&(membership?.isOwner===true||membership?.role==='admin'||membership?.permissions?.includes('inventory.block')===true);
 const canRelease=!!hotelId&&!user?.impersonation&&(membership?.isOwner===true||membership?.role==='admin'||membership?.permissions?.includes('inventory.release')===true);
 const canExtend=!!hotelId&&!user?.impersonation&&(membership?.role==='admin'||(membership?.role==='front_desk'&&(!membership.permissions||membership.permissions.includes('booking.extend'))));
 const canMoveToPast=membership?.isOwner===true||membership?.role==='admin';
 const canMoveDates=!!hotelId&&!user?.impersonation&&(canMoveToPast||['booking.extend','booking.assign_room','calendar.read','reservation.read'].every(permission=>membership?.permissions?.includes(permission)===true));
 const [draggingBooking,setDraggingBooking]=useState<{id:string;roomId:string}|null>(null);
 const [dropPreview,setDropPreview]=useState<{roomId:string;start:string;end:string;reason:string|null}|null>(null);
 const moving=useRef<{id:string;roomId:string;checkIn:string;checkOut:string;hotelId:string}|null>(null);
 const [move,setMove]=useState<{hotelId:string;id:string;roomId:string;fromRoomId:string;roomOnly:boolean;groupId?:string;groupReview?:GroupMoveReview;pricingMode?:AmendmentPricingMode;checkIn:string;checkOut:string;review:AmendmentPreview|null}|null>(null);
 const [manualMove,setManualMove]=useState<{booking:RoomCalendarData['bookings'][number];hotelId:string;roomId:string;day:string}|null>(null);
 const manualDialog=useRef<HTMLDialogElement>(null);
 const confirmDialog=useRef<HTMLDialogElement>(null);
 const manualTrigger=useRef<HTMLElement|null>(null);
 const [moveBusy,setMoveBusy]=useState(false);
 const [moveError,setMoveError]=useState('');
 const moveLock=useRef(false);
 const focus=useSearch({from:'/room-calendar'});
 const contextMatches=!focus.hotel||focus.hotel===hotelId;
 const focusGroupId=contextMatches?focus.group:undefined;
 const [mode,setMode]=useState<Mode>(()=>!focus.group&&typeof window!=='undefined'&&window.matchMedia('(max-width: 760px)').matches?'day':'week');
 const [anchor,setAnchor]=useState(()=>focus.date??hotelToday());
 const property=useLiveProperty();
 const today=hotelToday(new Date(),property.data?.data.timeZone??'Asia/Manila');
 const [page,setPage]=useState(1);
 const [floor,setFloor]=useState('all');
 const [collapsedFloors,setCollapsedFloors]=useState<Set<number|null>>(()=>new Set());
 const toggleFloor=(value:number|null)=>setCollapsedFloors(previous=>{
  const next=new Set(previous);
  if(next.has(value))next.delete(value);else next.add(value);
  return next;
 });
 const [roomTypeId,setRoomTypeId]=useState('');
 const [search,setSearch]=useState('');
 const [showCheckedOut,setShowCheckedOut]=useState(true);
 const [bookingStatus,setBookingStatus]=useState('all');
 const matchesBookingStatus=(status:string|null|undefined)=>bookingStatus==='all'||(status??'unknown')===bookingStatus;
 const changeBookingStatus=(status:string)=>{setBookingStatus(status);setPage(1);setCollapsedFloors(new Set());if(status==='checked_out')setShowCheckedOut(true);};
 const [filtersExpanded,setFiltersExpanded]=useState(()=>!!(contextMatches&&focus.room));
 const [selected,setSelected]=useState<Selection|null>(null);
 const [departure,setDeparture]=useState('');
 const [bookingTooltip,setBookingTooltip]=useState<{hotelId:string;room:Selection['room'];item:RackEntry;overlap:boolean;x:number;y:number}|null>(null);
 const [contextMenu,setContextMenu]=useState<{hotelId:string;room:Selection['room'];day:string;bookingId?:string;blockId?:string;allowMove:boolean;x:number;y:number}|null>(null);
 const contextDialog=useRef<HTMLDivElement>(null);
 const contextTrigger=useRef<HTMLButtonElement|null>(null);
 function openContextMenu(event:MouseEvent<HTMLButtonElement>|ReactKeyboardEvent<HTMLButtonElement>,room:Selection['room'],day:string,bookingId?:string,blockId?:string,allowMove=false){
  if(!hotelId)return;
  event.preventDefault();setBookingTooltip(null);
  const trigger=event.currentTarget,rect=trigger.getBoundingClientRect();
  contextTrigger.current=trigger;
  const x=event.type==='contextmenu'&&'clientX' in event&&event.clientX?event.clientX:rect.left;
  const y=event.type==='contextmenu'&&'clientY' in event&&event.clientY?event.clientY:rect.bottom;
  setContextMenu({hotelId,room,day,bookingId,blockId,allowMove,x:Math.max(8,Math.min(x,window.innerWidth-232)),y:Math.max(8,Math.min(y,window.innerHeight-180))});
 }
 function closeContextMenu(restore=true){setContextMenu(null);if(restore)contextTrigger.current?.focus();}
 useEffect(()=>{setContextMenu(null);setBookingTooltip(null);},[hotelId,mode,anchor,page,floor,roomTypeId,search,bookingStatus,collapsedFloors,showCheckedOut]);
 useEffect(()=>{
  if(!bookingTooltip)return;
  const dismiss=()=>setBookingTooltip(null);
  const key=(event:globalThis.KeyboardEvent)=>{if(event.key==='Escape')dismiss();};
  window.addEventListener('scroll',dismiss,true);window.addEventListener('resize',dismiss);window.addEventListener('keydown',key);
  return ()=>{window.removeEventListener('scroll',dismiss,true);window.removeEventListener('resize',dismiss);window.removeEventListener('keydown',key);};
 },[bookingTooltip]);
 function showBookingTooltip(trigger:HTMLButtonElement,room:Selection['room'],item:RackEntry,overlap:boolean){
  if(!hotelId||contextMenu||moving.current||window.matchMedia('(pointer: coarse)').matches)return;
  const rect=trigger.getBoundingClientRect();
  setBookingTooltip({hotelId,room,item,overlap,x:Math.max(8,Math.min(rect.left,window.innerWidth-288)),y:rect.bottom+220>window.innerHeight?Math.max(8,rect.top-220):rect.bottom+6});
 }
 useEffect(()=>{
  if(!contextMenu)return;
  contextDialog.current?.querySelector('button')?.focus();
  const dismiss=(event:PointerEvent)=>{if(!contextDialog.current?.contains(event.target as Node))setContextMenu(null);};
  const key=(event:globalThis.KeyboardEvent)=>{if(event.key==='Escape'){event.preventDefault();setContextMenu(null);contextTrigger.current?.focus();}};
  window.addEventListener('pointerdown',dismiss);window.addEventListener('keydown',key);
  return ()=>{window.removeEventListener('pointerdown',dismiss);window.removeEventListener('keydown',key);};
 },[contextMenu]);
 const [blockAction,setBlockAction]=useState<{hotelId:string;roomId:string;roomNumber:string;checkIn:string;checkOut:string;blockId?:string;reason:string}|null>(null);
 const [blockBusy,setBlockBusy]=useState(false);
 const [blockError,setBlockError]=useState('');
 const blockLock=useRef(false);
 const blockDialog=useRef<HTMLDialogElement>(null);
 useEffect(()=>{const dialog=blockDialog.current;if(blockAction&&dialog&&!dialog.open)dialog.showModal();},[blockAction]);
 useEffect(()=>{setBlockAction(null);setBlockError('');},[hotelId]);
 const [dragPreview,setDragPreview]=useState<{roomId:string;start:string;end:string}|null>(null);
 const dragOrigin=useRef<{roomId:string;day:string}|null>(null);
 const suppressNextClick=useRef(false);
 const client=useQueryClient();
 const closeRef=useRef<HTMLButtonElement>(null);
 const lastTriggerRef=useRef<HTMLButtonElement|null>(null);

 const dates=useMemo(()=>period(anchor,mode),[anchor,mode]);
 const openCell=(room:Selection['room'],day:string,end?:string,bookingId?:string,deskAction?:'extend')=>{
  setSelected({room,day,bookingId,deskAction});setDeparture(end??addDays(day,1));
 };
 const roomTypes=useLiveRoomTypes();
 const calendar=useRoomCalendar({start:dates.start,end:dates.end,page,floor,roomTypeId,search,
  groupId:focusGroupId,bookingStatus:bookingStatus==='all'?undefined:bookingStatus});
 const hasFilters=floor!=='all'||roomTypeId!==''||search.trim().length>0;
 // Reveal matching rooms when changing property, group, or room filters.
 useEffect(()=>{setCollapsedFloors(new Set());},[hotelId,focusGroupId,focus.room,floor,roomTypeId,search]);
 const clearFilters=()=>{setFloor('all');setRoomTypeId('');setSearch('');setPage(1);};
 useEffect(()=>{setPage(1);setFloor('all');setRoomTypeId('');setSearch(contextMatches?focus.room??'':'');setSelected(null);if(contextMatches&&focus.room)setFiltersExpanded(true);},
  [hotelId,focusGroupId,focus.room,contextMatches]);
 useEffect(()=>{setAnchor(contextMatches&&focus.date?focus.date:today);},
  [hotelId,property.data?.data.timeZone,focus.date,contextMatches]);
 useEffect(()=>{setSelected(null);setDragPreview(null);dragOrigin.current=null;moving.current=null;setDraggingBooking(null);setDropPreview(null);},[mode,anchor,page,floor,roomTypeId,search,focusGroupId,bookingStatus,collapsedFloors,showCheckedOut]);
 useEffect(()=>{
  if(!selected||selected.bookingId)return;
  const originalOverflow=document.body.style.overflow;
  document.body.style.overflow='hidden';
  closeRef.current?.focus();
  const close=(event:KeyboardEvent)=>{
   if(event.key==='Escape'){event.preventDefault();setSelected(null);}
   if(event.key==='Tab'){
    const root=document.getElementById('lrc-room-dialog');
    if(!root)return;
    const focusable=Array.from(root.querySelectorAll<HTMLElement>('button:not([disabled]), a[href], input:not([disabled]), select:not([disabled])'));
    if(!focusable.length)return;
    const first=focusable[0],last=focusable[focusable.length-1];
    if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}
    else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}
   }
  };
  window.addEventListener('keydown',close);
  return ()=>{
   document.body.style.overflow=originalOverflow;
   window.removeEventListener('keydown',close);
   lastTriggerRef.current?.focus();
  };
 },[selected]);
 const data=calendar.data?.data;
 const statusOptions=Array.from(new Set(['pending','confirmed','checked_in','checked_out',...((data?.bookings??[]).map(b=>b.status??'unknown'))]));
 if(bookingStatus!=='all'&&!statusOptions.includes(bookingStatus))statusOptions.push(bookingStatus);
 const statusLabel=(status:string)=>({pending:'Pending',confirmed:'Confirmed',checked_in:'Checked in',checked_out:'Checked out',needs_review:'Needs review',unknown:'Unknown status'} as Record<string,string>)[status]??status.replaceAll('_',' ').replace(/^./,c=>c.toUpperCase());
 const visibleRooms=useMemo(()=>{
  const rooms=data?.rooms??[];
  if(bookingStatus==='all')return rooms;
  const matchingRoomIds=new Set((data?.bookings??[]).filter(b=>(showCheckedOut||b.status!=='checked_out')&&(b.status??'unknown')===bookingStatus).map(b=>b.roomId));
  return rooms.filter(room=>matchingRoomIds.has(room.id));
 },[data?.rooms,data?.bookings,bookingStatus,showCheckedOut]);
 const roomFloors=useMemo(()=>{
  const groups=new Map<number|null,RoomCalendarData['rooms']>();
  for(const room of visibleRooms){
   const rooms=groups.get(room.floor)??[];
   rooms.push(room);groups.set(room.floor,rooms);
  }
  return Array.from(groups,([floor,rooms])=>({floor,rooms,label:floor===null?'Unassigned floor':'Floor '+floor}))
   .sort((a,b)=>a.floor===null?(b.floor===null?0:1):b.floor===null?-1:a.floor-b.floor);
 },[visibleRooms]);
 const selectedBookings=selected&&data?data.bookings.filter(b=>b.roomId===selected.room.id
  &&(showCheckedOut||b.status!=='checked_out'||bookingStatus!=='all')
  &&(selected.bookingId?b.id===selected.bookingId:b.checkIn<=selected.day&&selected.day<b.checkOut)):[];
 const activeBooking=selected?.bookingId&&data
  ?data.bookings.find(b=>b.id===selected.bookingId&&b.roomId===selected.room.id):undefined;
 const selectedBlocks=selected&&data?data.blocks.filter(b=>b.roomId===selected.room.id
  &&(activeBooking?b.checkIn<activeBooking.checkOut&&b.checkOut>activeBooking.checkIn
   :b.checkIn<=selected.day&&selected.day<b.checkOut)):[];
 const overlappingBookings=activeBooking&&data?data.bookings.filter(b=>
  b.roomId===activeBooking.roomId&&b.id!==activeBooking.id
  &&b.checkIn<activeBooking.checkOut&&b.checkOut>activeBooking.checkIn):[];
 const reservation=useLiveReservationDetail(selected?.bookingId??(selectedBookings.length===1?selectedBookings[0].id:null));
 const folio=useLiveFolioLedger(selectedBookings.length===1?selectedBookings[0].id:'');
 const meta=calendar.data?.meta;
 function openManualMove(booking:RoomCalendarData['bookings'][number],trigger:HTMLElement){
  if(!canMoveDates||!hotelId||booking.status!=='confirmed'||moveLock.current)return;
  manualTrigger.current=trigger;setMoveError('');setManualMove({booking,hotelId,roomId:booking.roomId,day:booking.checkIn});
 }
 useEffect(()=>{const dialog=manualDialog.current;if(manualMove&&dialog&&!dialog.open)dialog.showModal();},[manualMove]);
 useEffect(()=>{const dialog=confirmDialog.current;if(move&&dialog&&!dialog.open)dialog.showModal();},[move]);
 function closeManualMove(){setManualMove(null);manualTrigger.current?.focus();}
 async function reviewManualMove(){
  if(!manualMove||manualMove.hotelId!==hotelId||!validRoomStay(manualMove.day,addDays(manualMove.day,1)))return;
  const {booking,roomId,day}=manualMove;
  moving.current={id:booking.id,roomId:booking.roomId,checkIn:booking.checkIn,checkOut:booking.checkOut,hotelId:manualMove.hotelId};
  setManualMove(null);await reviewMove(roomId,day);
 }
 function previewDrop(roomId:string,day:string){
  const origin=moving.current;if(!origin||!data)return null;
  const end=shift(day,(parse(origin.checkOut).getTime()-parse(origin.checkIn).getTime())/86400000);
  const source=data.rooms.find(r=>r.id===origin.roomId),target=data.rooms.find(r=>r.id===roomId);
  const booking=data.bookings.find(b=>b.id===origin.id&&b.roomId===origin.roomId);
  const reason=!canMoveDates||origin.hotelId!==hotelId||moveLock.current?'Booking movement is not permitted':!booking||booking.status!=='confirmed'||booking.checkIn!==origin.checkIn||booking.checkOut!==origin.checkOut?'Booking changed; refresh the calendar':!source||!target||source.roomTypeId!==target.roomTypeId?'Different room category':day<today&&!canMoveToPast?'Past dates require owner or admin access':day===origin.checkIn&&roomId===origin.roomId?'Original position':day===origin.checkIn&&day<today?'Historical room reassignment unavailable':booking?.groupId&&day!==origin.checkIn&&roomId!==origin.roomId?'Move linked dates horizontally':roomHasConflict(roomId,day,end,data.bookings.filter(b=>b.id!==origin.id&&!['cancelled','checked_out','no_show'].includes(b.status??'')),data.blocks)?'Booking or maintenance conflict':null;
  const next={roomId,start:day,end,reason};
  setDropPreview(previous=>previous?.roomId===roomId&&previous.start===day&&previous.reason===reason?previous:next);return next;
 }
 async function reviewMove(roomId:string,day:string){
  const origin=moving.current;moving.current=null;setDraggingBooking(null);setDropPreview(null);
  if(!origin||!canMoveDates||!hotelId||origin.hotelId!==hotelId||readSession().hotelId!==hotelId||moveLock.current)return;
  if(day<today&&!canMoveToPast){setMoveError('Only hotel owners and administrators may move a reservation to a past date.');return;}
  if(origin.roomId===roomId&&origin.checkIn===day)return;
  const source=data?.rooms.find(r=>r.id===origin.roomId),target=data?.rooms.find(r=>r.id===roomId);
  if(!source||!target||source.roomTypeId!==target.roomTypeId){setMoveError('Choose a room in the same room category.');return;}
  const roomOnly=origin.checkIn===day;
  const sourceBooking=data?.bookings.find(b=>b.id===origin.id&&b.roomId===origin.roomId);
  if(!sourceBooking||sourceBooking.status!=='confirmed'||sourceBooking.checkIn!==origin.checkIn||sourceBooking.checkOut!==origin.checkOut){setMoveError('The booking changed. Refresh the calendar before moving it.');return;}
  const groupId=!roomOnly?sourceBooking.groupId??undefined:undefined;
  if(groupId&&origin.roomId!==roomId){setMoveError('Move the linked booking dates horizontally, then reassign individual rooms if needed.');return;}
  if(roomOnly&&day<today){setMoveError('Historical room-only changes are not supported.');return;}
  const checkOut=shift(day,(parse(origin.checkOut).getTime()-parse(origin.checkIn).getTime())/86400000);
  if(!data||roomHasConflict(roomId,day,checkOut,data.bookings.filter(b=>b.id!==origin.id&& !['cancelled','checked_out','no_show'].includes(b.status??'')),data.blocks)){setMoveError('The destination dates overlap another booking or room block.');return;}
  moveLock.current=true;setMoveBusy(true);setMoveError('');setMove({hotelId,id:origin.id,roomId,fromRoomId:origin.roomId,roomOnly,groupId,checkIn:day,checkOut,review:null});
  try{if(groupId){const groupReview=await previewGroupMove(hotelId,origin.id,groupId,day,checkOut);if(readSession().hotelId===hotelId)setMove({hotelId,id:origin.id,roomId,fromRoomId:origin.roomId,roomOnly,groupId,checkIn:day,checkOut,review:null,groupReview});}else if(!roomOnly){const review=await previewStayAmendment(hotelId,origin.id,day,checkOut,roomId);if(readSession().hotelId===hotelId)setMove({hotelId,id:origin.id,roomId,fromRoomId:origin.roomId,roomOnly,checkIn:day,checkOut,review});}}
  catch(error){if(readSession().hotelId===hotelId)setMoveError(error instanceof Error?error.message:'Unable to review the move.');}
  finally{moveLock.current=false;setMoveBusy(false);}
 }
 async function changeMovePricing(pricingMode:AmendmentPricingMode){
  if(!move||!canMoveDates||(move.checkIn<today&&!canMoveToPast)||move.roomOnly||move.hotelId!==hotelId||readSession().hotelId!==hotelId||moveLock.current)return;
  const pending={...move,pricingMode,review:null,groupReview:undefined};
  moveLock.current=true;setMoveBusy(true);setMoveError('');setMove(pending);
  try{if(pending.groupId){const groupReview=await previewGroupMove(pending.hotelId,pending.id,pending.groupId,pending.checkIn,pending.checkOut,pricingMode);if(readSession().hotelId===pending.hotelId)setMove({...pending,groupReview});}else{const review=await previewStayAmendment(pending.hotelId,pending.id,pending.checkIn,pending.checkOut,pending.roomId,pricingMode);if(readSession().hotelId===pending.hotelId)setMove({...pending,review});}}
  catch(error){if(readSession().hotelId===pending.hotelId)setMoveError(error instanceof Error?error.message:'Unable to review pricing.');}
  finally{moveLock.current=false;setMoveBusy(false);}
 }
 async function confirmMove(){
  if(!move||(!move.roomOnly&&(move.groupId?(!move.groupReview||!canSaveGroupMove(move.groupReview)):(!move.review||!canSavePricedAmendment(move.review))))||!canMoveDates||(move.checkIn<today&&!canMoveToPast)||move.hotelId!==hotelId||readSession().hotelId!==hotelId||moveLock.current)return;
  moveLock.current=true;setMoveBusy(true);setMoveError('');
  try{if(move.roomOnly){parseAssignment(await requestJson<unknown>(hotelPath('/bookings/'+encodeURIComponent(move.id)+'/assign-room'),{method:'PATCH',body:{roomId:move.roomId}}),{id:move.id},move.roomId);}else if(move.groupId&&move.groupReview){await saveGroupMove(move.hotelId,move.id,move.groupId,move.groupReview,move.pricingMode??'reprice');}else if(move.review){await savePricedAmendment(move.hotelId,move.id,move.checkIn,move.checkOut,move.review,move.roomId,move.pricingMode??'reprice');}if(readSession().hotelId===move.hotelId)setMove(null);}
  catch(error){setMove(null);setMoveError(error instanceof Error?error.message:'Move not confirmed. Refresh the calendar before retrying.');}
  finally{moveLock.current=false;setMoveBusy(false);await client.invalidateQueries({predicate:q=>q.queryKey[0]==='live'&&q.queryKey.includes(move.hotelId)});}
 }
 useEffect(()=>{moving.current=null;setDraggingBooking(null);setDropPreview(null);setManualMove(null);setMove(null);setMoveError('');},[hotelId]);
 const rangeValid=!!selected&&validRoomStay(selected.day,departure);
 const rangeConflict=!!selected&&rangeValid&&!!data&&roomHasConflict(
  selected.room.id,selected.day,departure,data.bookings,data.blocks
 );
 const extendsOutsideVisible=!!selected&&departure>dates.end;
 const canStartBooking=!!selected&&selected.day>=today&&selectedBookings.length===0&&selectedBlocks.length===0&&rangeValid&&!rangeConflict;
 const canStartBlock=canBlock&&canStartBooking;
 function openBlockAction(block?:RoomCalendarData['blocks'][number]){
  if(!selected||!hotelId||blockLock.current||(block?!canRelease:!canStartBlock))return;
  setBlockError('');setBlockAction({hotelId,roomId:selected.room.id,roomNumber:selected.room.number,checkIn:block?.checkIn??selected.day,checkOut:block?.checkOut??departure,blockId:block?.id,reason:block?.reason??''});setSelected(null);
 }
 async function saveBlockAction(){
  const action=blockAction;
  if(!action||action.hotelId!==hotelId||readSession().hotelId!==hotelId||blockLock.current)return;
  if(action.blockId?!canRelease:(!canBlock||action.checkIn<today||!validRoomStay(action.checkIn,action.checkOut)||action.reason.trim().length<3||action.reason.trim().length>300))return;
  blockLock.current=true;setBlockBusy(true);setBlockError('');
  try{
   const response=await requestJson<{data:{id:string;roomId?:string;active:boolean}}>(hotelPath(action.blockId?'/inventory-blocks/'+encodeURIComponent(action.blockId)+'/release':'/inventory-blocks'),{method:'POST',...(action.blockId?{}:{body:{roomId:action.roomId,checkIn:action.checkIn,checkOut:action.checkOut,reason:action.reason.trim()}})});
   if(readSession().hotelId!==action.hotelId)return;
   if(!response.data||!/^\\d+$/.test(response.data.id)||response.data.active!==!action.blockId||(action.blockId?response.data.id!==action.blockId:response.data.roomId!==action.roomId))throw new Error('The server response could not be verified. Refresh the calendar before retrying.');
   setBlockAction(null);await client.invalidateQueries({predicate:q=>q.queryKey.includes(action.hotelId)});await calendar.refetch();lastTriggerRef.current?.focus();
  }catch(error){if(readSession().hotelId===action.hotelId)setBlockError(error instanceof Error?error.message:'Unable to update room availability.');}
  finally{blockLock.current=false;setBlockBusy(false);}
 }
 const periodLabel=mode==='day'?dayText(anchor,{weekday:'short',month:'short',day:'numeric',year:'numeric'}):mode==='week'
  ?dayText(dates.start,{month:'short',day:'numeric',year:'numeric'})+' – '+dayText(shift(dates.end,-1),{month:'short',day:'numeric',year:'numeric'})
  :dayText(dates.start,{month:'long',year:'numeric'});
 const menuBooking=contextMenu?.bookingId?data?.bookings.find(b=>b.id===contextMenu.bookingId&&b.roomId===contextMenu.room.id):undefined;
 const menuBlock=contextMenu?.blockId?data?.blocks.find(b=>b.id===contextMenu.blockId&&b.roomId===contextMenu.room.id):undefined;
 const menuVacant=!!contextMenu&&!!data&&!contextMenu.bookingId&&!contextMenu.blockId&&contextMenu.day>=today&&!roomHasConflict(contextMenu.room.id,contextMenu.day,addDays(contextMenu.day,1),data.bookings,data.blocks);
 return <>
  {bookingTooltip&&bookingTooltip.hotelId===hotelId&&!contextMenu&&!draggingBooking&&!selected&&!move&&!manualMove&&!blockAction&&createPortal(<div id="lrc-booking-tooltip" role="tooltip" className="lrc-booking-tooltip" style={{position:'fixed',left:bookingTooltip.x,top:bookingTooltip.y,zIndex:1000,width:280,maxWidth:'calc(100vw - 16px)',pointerEvents:'none',background:'var(--surface)',color:'var(--text)',border:'1px solid var(--border)',borderRadius:10,padding:12,boxShadow:'0 8px 24px rgba(0,0,0,.18)',fontSize:12,display:'grid',gap:6}}>
   <strong>{bookingTooltip.item.kind==='booking'?bookingTooltip.item.guestName??bookingTooltip.item.reference:'Room block'}</strong>
   <span>{bookingTooltip.item.kind==='booking'?bookingTooltip.item.reference+' · '+statusLabel(bookingTooltip.item.status??'unknown'):bookingTooltip.item.reason??'Maintenance'}</span>
   <span>Room {bookingTooltip.room.number} · {bookingTooltip.room.roomTypeName}</span>
   <span>{dayText(bookingTooltip.item.checkIn,{month:'short',day:'numeric',year:'numeric'})} – {dayText(bookingTooltip.item.checkOut,{month:'short',day:'numeric',year:'numeric'})}</span>
   <span>{(parse(bookingTooltip.item.checkOut).getTime()-parse(bookingTooltip.item.checkIn).getTime())/86400000} night(s){bookingTooltip.item.isComplimentary?' · Complimentary':''}</span>
   {bookingTooltip.item.groupName&&<span>{bookingTooltip.item.groupName}{bookingTooltip.item.groupReference?' · '+bookingTooltip.item.groupReference:''}</span>}
   {bookingTooltip.overlap&&<strong>Overlapping records — review required</strong>}
  </div>,document.body)}
  {contextMenu&&contextMenu.hotelId===hotelId&&createPortal(<div ref={contextDialog} role="group" aria-label="Calendar actions" className="lrc-context-menu" style={{position:'fixed',left:contextMenu.x,top:contextMenu.y,zIndex:10000,width:224,maxWidth:'calc(100vw - 16px)',maxHeight:'calc(100dvh - 16px)',overflowY:'auto',background:'var(--surface)',color:'var(--text)',border:'1px solid var(--border)',borderRadius:8,padding:6,boxShadow:'0 8px 24px rgba(0,0,0,.18)',display:'grid',gap:4}} onBlur={event=>{if(!event.currentTarget.contains(event.relatedTarget))setContextMenu(null);}}>
   <div className="lrc-context-heading"><strong>Room {contextMenu.room.number}</strong><small>{dayText(contextMenu.day,{month:'short',day:'numeric',year:'numeric'})}</small></div>
   <button type="button" className="btn-inline" onClick={()=>{lastTriggerRef.current=contextTrigger.current;closeContextMenu(false);openCell(contextMenu.room,contextMenu.day,undefined,menuBooking?.id);}}>{menuBooking?'View booking':menuBlock?'View room block':'View room schedule'}</button>
   {menuVacant&&<button type="button" className="btn-inline" onClick={()=>{lastTriggerRef.current=contextTrigger.current;closeContextMenu(false);openCell(contextMenu.room,contextMenu.day);}}>Choose booking dates</button>}
   {menuVacant&&canBlock&&<button type="button" className="btn-inline" onClick={()=>{if(!hotelId||blockLock.current)return;lastTriggerRef.current=contextTrigger.current;closeContextMenu(false);setBlockError('');setBlockAction({hotelId,roomId:contextMenu.room.id,roomNumber:contextMenu.room.number,checkIn:contextMenu.day,checkOut:addDays(contextMenu.day,1),reason:''});}}>Block room</button>}
   {menuBooking&&contextMenu.allowMove&&canMoveDates&&menuBooking.status==='confirmed'&&<button type="button" className="btn-inline" onClick={()=>{const trigger=contextTrigger.current;if(!trigger)return;closeContextMenu(false);openManualMove(menuBooking,trigger);}}>Move booking</button>}
   {menuBooking&&canExtend&&menuBooking.status==='checked_in'&&<button type="button" className="btn-inline" onClick={()=>{lastTriggerRef.current=contextTrigger.current;closeContextMenu(false);openCell(contextMenu.room,contextMenu.day,undefined,menuBooking.id,'extend');}}>Extend stay</button>}
   {menuBlock&&canRelease&&<button type="button" className="btn-inline" onClick={()=>{if(!hotelId||blockLock.current)return;lastTriggerRef.current=contextTrigger.current;closeContextMenu(false);setBlockError('');setBlockAction({hotelId,roomId:contextMenu.room.id,roomNumber:contextMenu.room.number,checkIn:menuBlock.checkIn,checkOut:menuBlock.checkOut,blockId:menuBlock.id,reason:menuBlock.reason??''});}}>Release block</button>}
   <button type="button" className="btn-inline" onClick={()=>closeContextMenu()}>Close</button>
  </div>,document.body)}
  {blockAction&&blockAction.hotelId===hotelId&&createPortal(<dialog ref={blockDialog} aria-label={blockAction.blockId?'Release room block':'Block room'} className="lrc-modal lrc-move-dialog lrc-block-dialog" onCancel={event=>{event.preventDefault();if(!blockBusy){setBlockAction(null);lastTriggerRef.current?.focus();}}}><form onSubmit={event=>{event.preventDefault();void saveBlockAction();}}><header className="lrc-move-header"><h2>{blockAction.blockId?'Release room block?':'Block room'}</h2><button type="button" className="btn-inline" aria-label="Close block dialog" disabled={blockBusy} onClick={()=>{setBlockAction(null);lastTriggerRef.current?.focus();}}><X size={18}/></button></header><p>Room {blockAction.roomNumber}</p><div className="lrc-block-dates"><label>From<input type="date" required min={today} disabled={blockBusy||!!blockAction.blockId} value={blockAction.checkIn} onChange={event=>setBlockAction(p=>p?{...p,checkIn:event.target.value}:null)}/></label><label>Available again on<input type="date" required min={blockAction.checkIn||today} disabled={blockBusy||!!blockAction.blockId} value={blockAction.checkOut} onChange={event=>setBlockAction(p=>p?{...p,checkOut:event.target.value}:null)}/></label></div>{blockAction.blockId?<p>Reason: {blockAction.reason}. Releasing this block restores availability subject to existing bookings.</p>:<><label>Reason<input required minLength={3} maxLength={300} placeholder="Maintenance, renovation, or private use" value={blockAction.reason} disabled={blockBusy} onChange={event=>setBlockAction(p=>p?{...p,reason:event.target.value}:null)}/></label><p className="desk-muted">The room cannot be booked for the selected nights. The end date is exclusive.</p></>}{blockError&&<p role="alert" className="lrc-move-error">{blockError}</p>}<div className="lrc-booking-actions"><button type="button" className="btn-inline" disabled={blockBusy} onClick={()=>{setBlockAction(null);lastTriggerRef.current?.focus();}}>Cancel</button><button type="submit" className="btn-primary" disabled={blockBusy||(blockAction.blockId?!canRelease:!canBlock||blockAction.checkIn<today||!validRoomStay(blockAction.checkIn,blockAction.checkOut)||blockAction.reason.trim().length<3)}>{blockBusy?'Saving…':blockAction.blockId?'Release block':'Block room'}</button></div></form></dialog>,document.body)}
  {draggingBooking&&<div className={'lrc-drop-feedback'+(dropPreview?.reason?' is-invalid':'')} role="status">{dropPreview?<><strong>{dropPreview.reason?'Cannot move: '+dropPreview.reason:'Release to review move'}</strong><div>Room {data?.rooms.find(room=>room.id===dropPreview.roomId)?.number??dropPreview.roomId} · {dropPreview.start} – {dropPreview.end} · {(parse(dropPreview.end).getTime()-parse(dropPreview.start).getTime())/86400000} night(s)</div>{!dropPreview.reason&&<small>Availability and pricing checked on review.</small>}</>:<strong>Drag to a destination room and date.</strong>}</div>}
  {moveError&&(!move||move.hotelId!==hotelId)&&<p role="alert" className="lrc-modal-warning">{moveError} <button type="button" className="btn-inline" onClick={()=>setMoveError('')}>Dismiss</button></p>}
  {manualMove&&manualMove.hotelId===hotelId&&createPortal(<dialog ref={manualDialog} className="billing-action-modal" aria-label="Choose booking destination" style={{margin:'auto',width:'min(420px, calc(100% - 32px))',maxHeight:'calc(100dvh - 32px)',overflowY:'auto',background:'var(--surface)',color:'var(--text)'}} onCancel={event=>{event.preventDefault();closeManualMove();}}><form className="billing-payment-fields" onSubmit={event=>{event.preventDefault();void reviewManualMove();}}><h2>Move booking</h2><p>{manualMove.booking.guestName??manualMove.booking.reference}</p><label>New arrival<input type="date" className="wizard-input" required min={canMoveToPast?undefined:today} value={manualMove.day} onChange={event=>{const day=event.target.value;setManualMove(previous=>previous?{...previous,day,roomId:previous.booking.groupId&&day!==previous.booking.checkIn?previous.booking.roomId:previous.roomId}:null);}}/></label><label>Destination room<select className="wizard-input" value={manualMove.roomId} disabled={!!manualMove.booking.groupId&&manualMove.day!==manualMove.booking.checkIn} onChange={event=>{const roomId=event.target.value;setManualMove(previous=>previous?{...previous,roomId}:null);}}>{data?.rooms.filter(room=>room.roomTypeId===data.rooms.find(source=>source.id===manualMove.booking.roomId)?.roomTypeId).map(room=><option key={room.id} value={room.id}>Room {room.number}</option>)}</select></label>{manualMove.booking.groupId&&<p className="desk-muted">Date changes move every linked room. Change only the room to keep the current dates.</p>}<p className="desk-muted">Choose from the rooms currently loaded in the calendar. Stay length remains unchanged.</p><div className="lrc-booking-actions"><button type="button" className="btn-inline" onClick={closeManualMove}>Cancel</button><button type="submit" className="btn-primary" disabled={!canMoveDates||!manualMove.day||(!canMoveToPast&&manualMove.day<today)||(manualMove.day===manualMove.booking.checkIn&&manualMove.roomId===manualMove.booking.roomId)}>Review move</button></div></form></dialog>,document.body)}
  {move&&move.hotelId===hotelId&&createPortal(<div className="lrc-modal-backdrop" style={{position:'fixed',inset:0,zIndex:9999,display:'grid',placeItems:'center',background:'rgba(0,0,0,.45)'}}><dialog ref={confirmDialog} aria-label="Move booking" onCancel={event=>{event.preventDefault();if(!moveBusy){setMove(null);setMoveError('');manualTrigger.current?.focus();}}} className="lrc-modal lrc-move-dialog" style={{background:'var(--surface)',color:'var(--text)',padding:24,borderRadius:12,margin:'auto',maxHeight:'calc(100dvh - 32px)',overflowY:'auto',width:'min(420px, calc(100% - 32px))'}}><header className="lrc-move-header"><h2>{move.groupId?'Move all linked rooms?':'Move booking?'}</h2><button type="button" className="btn-inline" aria-label="Close move confirmation" disabled={moveBusy} onClick={()=>{setMove(null);setMoveError('');}}> <X size={18}/></button></header>{!move.groupId&&<p>Room {data?.rooms.find(r=>r.id===move.fromRoomId)?.number??move.fromRoomId} → Room {data?.rooms.find(r=>r.id===move.roomId)?.number??move.roomId}</p>}{move.roomOnly&&<p>Room assignment only. Stay dates and room charges remain unchanged.</p>}<div className="lrc-move-dates"><small>Proposed stay</small><strong>{dayText(move.checkIn,{month:'short',day:'numeric',year:'numeric'})} – {dayText(move.checkOut,{month:'short',day:'numeric',year:'numeric'})}</strong><small>{(parse(move.checkOut).getTime()-parse(move.checkIn).getTime())/86400000} night(s)</small></div>{moveBusy&&<p role="status">Checking booking…</p>}{!move.roomOnly&&<label>Room pricing<select className="wizard-input" value={move.pricingMode??'reprice'} disabled={moveBusy} onChange={event=>void changeMovePricing(event.target.value==='keep_original'?'keep_original':'reprice')}><option value="reprice">Apply new rate</option><option value="keep_original" disabled={!(move.groupId?move.groupReview?.rooms.every(room=>room.keepOriginalAvailable):move.review?.keepOriginalAvailable)&&(move.pricingMode??'reprice')!=='keep_original'}>Keep original price</option></select></label>}{move.review&&<><p>Original dates: {move.review.oldCheckIn} – {move.review.oldCheckOut}</p><p>Original room charges: {new Intl.NumberFormat('en-PH',{style:'currency',currency:move.review.currency}).format(move.review.originalRoomSubtotalMinor/100)}</p><p>New room charges: {new Intl.NumberFormat('en-PH',{style:'currency',currency:move.review.currency}).format(move.review.proposedRoomSubtotalMinor/100)}</p>{!canSavePricedAmendment(move.review)&&<p role="alert">This change requires a separate financial correction or is not enabled.</p>}</>}{move.groupReview&&<section aria-label="Consolidated room pricing"><p>{move.groupReview.rooms.length} linked rooms · Existing room assignments retained</p><p>Original dates: {move.groupReview.rooms[0].oldCheckIn} – {move.groupReview.rooms[0].oldCheckOut}</p><p>Original room charges: {new Intl.NumberFormat('en-PH',{style:'currency',currency:move.groupReview.rooms[0].currency}).format(move.groupReview.rooms.reduce((sum,room)=>sum+room.originalRoomSubtotalMinor,0)/100)}</p><p>New room charges: {new Intl.NumberFormat('en-PH',{style:'currency',currency:move.groupReview.rooms[0].currency}).format(move.groupReview.rooms.reduce((sum,room)=>sum+room.proposedRoomSubtotalMinor,0)/100)}</p>{!canSaveGroupMove(move.groupReview)&&<p role="alert">A linked room requires separate financial review.</p>}</section>}{move.review&&<p className="lrc-move-difference">Price difference <strong>{new Intl.NumberFormat('en-PH',{style:'currency',currency:move.review.currency,signDisplay:'exceptZero'}).format(move.review.differenceMinor/100)}</strong></p>}{move.groupReview&&<p className="lrc-move-difference">Total price difference <strong>{new Intl.NumberFormat('en-PH',{style:'currency',currency:move.groupReview.rooms[0].currency,signDisplay:'exceptZero'}).format(move.groupReview.rooms.reduce((sum,room)=>sum+room.differenceMinor,0)/100)}</strong></p>}{moveError&&<p role="alert" className="lrc-move-error">{moveError}</p>}<div className="lrc-booking-actions"><button type="button" className="btn-inline" disabled={moveBusy} onClick={()=>{setMove(null);setMoveError('');}}>Cancel</button><button type="button" className="btn-primary" disabled={moveBusy||!canMoveDates||(move.checkIn<today&&!canMoveToPast)||(!move.roomOnly&&(move.groupId?(!move.groupReview||!canSaveGroupMove(move.groupReview)):(!move.review||!canSavePricedAmendment(move.review))))} onClick={()=>void confirmMove()}>Confirm move</button></div></dialog></div>,document.body)}
  <div className="lrc-page-heading"><Heading title="Calendar" description="View and manage room bookings across nights."/></div>
  {!contextMatches&&<div className="gb-workflow-notice" role="alert">
   The saved link belongs to a different property. Select the original hotel to view its group bookings.
  </div>}
  {contextMatches&&focus.room&&<div role="status" className="lrc-focus-banner">
   <strong>Inspecting Room {focus.room} inventory restrictions</strong>
   <span>Showing the selected room and its recorded calendar blocks for this period.</span>
   <Link to="/room-calendar" search={{date:focus.date}} className="btn-inline">Show all rooms</Link>
  </div>}
  {focusGroupId&&<><GroupContextBar groupId={focusGroupId} originHotel={hotelId??undefined} selectedTab="rooms"/>
   <p className="desk-muted">Only rooms assigned to this group are displayed. Unassigned group bookings remain in the queue below.</p></>}
    <section className="live-room-calendar" aria-label="Room inventory calendar">
   <div className="lrc-toolbar">
    <div className="lrc-navigation">
     <button type="button" className="btn-inline" onClick={()=>setAnchor(today)}>Today</button>
     <button type="button" className="btn-inline" aria-label="Previous period" onClick={()=>setAnchor((d:string)=>navigate(d,mode,-1))}><ChevronLeft size={16}/></button>
     <button type="button" className="btn-inline" aria-label="Next period" onClick={()=>setAnchor((d:string)=>navigate(d,mode,1))}><ChevronRight size={16}/></button>
     <strong aria-live="polite">{periodLabel}</strong>
    </div>
    <div className="lrc-period-controls">
     <label className="lrc-jump-date">Jump to date <input type="date" aria-label="Jump to calendar date"
      value={anchor} onChange={e=>{if(e.target.value)setAnchor(e.target.value);}}/></label>
     <div className="view-switch" role="group" aria-label="Calendar period">
     <button type="button" aria-pressed={mode==='day'} className={mode==='day'?'selected':''} onClick={()=>{setMode('day');setPage(1);}}>Day</button>
     <button type="button" aria-pressed={mode==='week'} className={mode==='week'?'selected':''} onClick={()=>{setMode('week');setPage(1);}}>Week</button>
     <button type="button" aria-pressed={mode==='month'} className={mode==='month'?'selected':''} onClick={()=>{setMode('month');setPage(1);}}>Month</button>
     </div>
     <div className="lrc-toolbar-actions">
      <select aria-label="Booking status" title="Filter booking status" className={'lrc-booking-status'+(bookingStatus!=='all'?' is-active':'')} value={bookingStatus} onChange={e=>changeBookingStatus(e.target.value)}>
       <option value="all">All statuses</option>
       {statusOptions.map(status=><option key={status} value={status}>{statusLabel(status)}</option>)}
      </select>
      <button type="button" className={'btn-inline lrc-filter-toggle'+(hasFilters||!showCheckedOut?' has-active-filters':'')} aria-expanded={filtersExpanded} aria-controls="room-calendar-filters" onClick={()=>setFiltersExpanded(v=>!v)}>{filtersExpanded?'Hide filters':'Room filters'}{hasFilters||!showCheckedOut?' · Active':''}</button>
      <button type="button" className="btn-inline" aria-label="Refresh calendar" title="Refresh calendar" disabled={calendar.isFetching} onClick={()=>void Promise.all([calendar.refetch(),client.invalidateQueries({queryKey:['live','reservation-detail',hotelId]})])}><RotateCw size={16} aria-hidden="true"/></button>
     </div>
    </div>
   </div>
   <div id="room-calendar-filters" className={'lrc-filters'+(filtersExpanded?' lrc-filters-expanded':'')}>
    <label>Room type
     <select value={roomTypeId} onChange={e=>{setRoomTypeId(e.target.value);setPage(1);}}>
      <option value="">All room types</option>
      {(roomTypes.data?.data??[]).map(t=><option key={t.id} value={t.id}>{t.name}</option>)}
     </select>
    </label>
    <label>Floor
     <select value={floor} onChange={e=>{setFloor(e.target.value);setPage(1);}}>
      <option value="all">All floors</option>
      {Array.from(new Set(data?.rooms.map(r=>r.floor).filter((x):x is number=>x!==null)??[]))
       .sort((a,b)=>a-b).map(n=><option key={n} value={n}>Floor {n}</option>)}
     </select>
    </label>
    <label className="lrc-search"><Search size={16}/><input aria-label="Search room number" value={search}
     onChange={e=>{setSearch(e.target.value);setPage(1);}} placeholder="Room number"/></label>
    <label className="lrc-history-toggle"><input type="checkbox" checked={showCheckedOut}
     onChange={e=>{setShowCheckedOut(e.target.checked);if(!e.target.checked&&bookingStatus==='checked_out')changeBookingStatus('all');}}/> Show checked-out stays</label>
    {hasFilters&&<button type="button" className="btn-inline lrc-clear-filters" onClick={clearFilters}><X size={14}/> Clear filters</button>}

   </div>
   <div className="lrc-status-strip">
   {calendar.isSuccess&&data&&<div className="lrc-operations-summary" aria-label="Room schedule overview">
    <div title="Rooms on this page out of the total matching rooms"><small>Rooms</small><strong>{visibleRooms.length}/{meta?.total??visibleRooms.length}</strong></div>
    <div title="Assigned bookings matching the status filter on the current room page"><small>{bookingStatus==='all'?'Assigned':'Matching'}</small><strong>{data.bookings.filter(b=>(showCheckedOut||b.status!=='checked_out')&&matchesBookingStatus(b.status)).length}</strong></div>
    <div title="In-house reservations on the current room page"><small>In house</small><strong>{data.bookings.filter(b=>(b.roomStatus??b.status)==='checked_in').length}</strong></div>
    <div title="Maintenance blocks on the current room page"><small>Blocks</small><strong>{data.blocks.length}</strong></div>
    <div title="Unassigned bookings across the hotel or selected group for these dates" className={(focusGroupId?data.unassignedGroupTotal:data.unassignedBookings)>0?'lrc-unassigned-attention':''}>
     <small>{focusGroupId?'Group unassigned':'Unassigned'}</small>
     <strong>{focusGroupId?data.unassignedGroupTotal:data.unassignedBookings}</strong>
     {(focusGroupId?data.unassignedGroupTotal:data.unassignedBookings)>0&&
      (focusGroupId
       ?<Link to="/group-reservations" search={{group:focusGroupId,hotel:hotelId??undefined}}>Review group <ArrowUpRight size={13}/></Link>
       :<Link to="/reservations">Review bookings <ArrowUpRight size={13}/></Link>)}
    </div>
   </div>}
   <div className="lrc-legend" role="group" aria-label="Booking status legend">
    <span><i className="lrc-dot lrc-pending"/> Pending</span>
    <span><i className="lrc-dot lrc-confirmed"/> Confirmed</span>
    <span><i className="lrc-dot lrc-inhouse"/> In house</span>
    {showCheckedOut&&<span><i className="lrc-dot lrc-history"/> Checked out (historical)</span>}
    <span><i className="lrc-dot lrc-maintenance"/> Maintenance block</span>
    <span><i className="lrc-dot lrc-conflict"/> Overlap / needs review</span>
    <span><i className="lrc-dot lrc-free"/> No assigned booking</span>
    {bookingStatus!=='all'&&<span><i className="lrc-dot lrc-filtered"/> Other status</span>}
   </div>
   </div>
   {calendar.isSuccess&&data&&data.unassignedGroupTotal>0&&<section className="lrc-group-lane"
    aria-label="Unassigned group bookings">
    <div className="lrc-group-lane-head"><div><strong>Unassigned group bookings</strong>
     <p>Guest reservations awaiting a physical room assignment — not occupied rooms.</p></div>
     <span>{data.unassignedGroupTotal} awaiting assignment</span></div>
    <div className="lrc-group-items">
     {data.unassignedGroupBookings.map(booking=><div key={booking.bookingId} className="lrc-group-item">
      <div><strong>{booking.guestName??'Guest name unavailable'}</strong>
       <small>{booking.groupName} · {booking.groupReference} · {booking.reference}</small>
       <small>{dayText(booking.checkIn,{month:'short',day:'numeric',year:'numeric'})}
        {' – '}{dayText(booking.checkOut,{month:'short',day:'numeric',year:'numeric'})}</small></div>
      <Link to="/reservations" search={{booking:booking.bookingId,deskAction:'assign'}}>
       Assign room <ArrowUpRight size={15}/></Link>
     </div>)}
    </div>
    {data.unassignedGroupTruncated&&<p className="desk-muted">Only the first 50 unassigned group bookings are shown.
     Open Group Bookings or Bookings to find the remaining reservations.</p>}
   </section>}
   <QueryFeedback loading={calendar.isPending} error={calendar.error} onRetry={()=>void calendar.refetch()}
    empty={calendar.isSuccess&&visibleRooms.length===0} emptyMessage={bookingStatus!=='all'?'No rooms match the selected booking status for these dates.':focusGroupId
    ?'No rooms are physically assigned to this group yet. Its unassigned bookings remain in the queue above.'
    :hasFilters?'No rooms match these filters. Clear filters to show the full rack.'
     :'No rooms are registered yet. Add rooms in Rooms & readiness.'}/>
   {calendar.isSuccess&&visibleRooms.length===0&&bookingStatus!=='all'&&<div className="lrc-empty-action"><button type="button" className="btn-inline" onClick={()=>changeBookingStatus('all')}>Show all statuses</button></div>}
   {calendar.isSuccess&&visibleRooms.length===0&&hasFilters&&<div className="lrc-empty-action"><button type="button" className="btn-inline" onClick={clearFilters}>Clear filters</button></div>}
   {mode==='day'&&calendar.isSuccess&&data&&visibleRooms.length>0&&<section className="lrc-day-list" aria-label="Daily room schedule">
    <p className="lrc-day-help"><Info size={16}/> Tap a room to view its schedule or select a check-out date. No assignment does not mean available or ready.</p>
    {roomFloors.map(group=><Fragment key={group.floor??'unassigned'}>
     <div className="lrc-day-floor" role="heading" aria-level={3}>
      <button type="button" className="lrc-day-floor-toggle" aria-expanded={!collapsedFloors.has(group.floor)} onClick={()=>toggleFloor(group.floor)}>
       {collapsedFloors.has(group.floor)?<ChevronRight size={16} aria-hidden="true"/>:<ChevronDown size={16} aria-hidden="true"/>}
       <strong>{group.label}</strong><small>{group.rooms.length} {group.rooms.length===1?'room':'rooms'}</small>
      </button>
     </div>
     {!collapsedFloors.has(group.floor)&&group.rooms.map(room=>{
     const bookings=data.bookings.filter(b=>b.roomId===room.id&&(showCheckedOut||b.status!=='checked_out')&&b.checkIn<=anchor&&anchor<b.checkOut);
     const blocks=data.blocks.filter(b=>b.roomId===room.id&&b.checkIn<=anchor&&anchor<b.checkOut);
     const shownBookings=bookings.filter(b=>matchesBookingStatus(b.status));
     const hiddenBookings=bookings.length-shownBookings.length;
     const overlap=bookings.length+blocks.length>1;
     const state=blocks.length?'Blocked':shownBookings.length?'Assigned booking':hiddenBookings?'Other booking status':'No assigned booking';
     return <article key={room.id} className={'lrc-day-card'+(overlap?' lrc-day-overlap':'')}>
      <div className="lrc-day-card-head">
       <div><strong>{room.color&&<span className="lrc-room-color" style={{backgroundColor:room.color}} aria-hidden="true"/>}Room {room.number}</strong><small>{room.roomTypeName}</small></div>
       <span className={'lrc-day-status'+(blocks.length?' is-blocked':'')}>{state}</span>
      </div>
      {overlap&&<p className="lrc-day-warning"><AlertTriangle size={15}/> Overlapping records · review required</p>}
      {hiddenBookings>0&&<small className="lrc-filtered-note">{hiddenBookings} assigned {hiddenBookings===1?'booking':'bookings'} with other status</small>}
      {shownBookings.map(b=><div key={b.id} className="lrc-day-record">
       <strong>{b.guestName??b.reference}</strong>
       <small>{b.reference} · {statusLabel(b.status??'unknown')}</small>
       {b.groupName&&<small>Group: {b.groupName} · {b.groupReference}</small>}
       <small>{dayText(b.checkIn,{month:'short',day:'numeric'})} – {dayText(b.checkOut,{month:'short',day:'numeric'})}</small>
       <button type="button" className="btn-inline" onClick={event=>{lastTriggerRef.current=event.currentTarget;openCell(room,anchor,undefined,b.id);}}>View booking <ArrowUpRight size={14}/></button>
       {canExtend&&b.status==='checked_in'&&<button type="button" className="btn-inline" onClick={event=>{lastTriggerRef.current=event.currentTarget;openCell(room,anchor,undefined,b.id,'extend');}}>Extend stay</button>}
       {canMoveDates&&!overlap&&b.status==='confirmed'&&<button type="button" className="btn-inline" onClick={event=>openManualMove(b,event.currentTarget)}>Move booking</button>}
      </div>)}
      {blocks.map(b=><div key={b.id} className="lrc-day-record lrc-day-block"><strong>{b.reason}</strong><small>Maintenance block · {dayText(b.checkIn,{month:'short',day:'numeric'})} – {dayText(b.checkOut,{month:'short',day:'numeric'})}</small><button type="button" className="btn-inline lrc-day-action" aria-label={'Actions for room '+room.number+' block'} onClick={event=>openContextMenu(event,room,anchor,undefined,b.id)}><MoreHorizontal size={18}/> Block actions</button></div>)}
      {!bookings.length&&!blocks.length&&anchor>=today&&canBlock&&<button type="button" className="btn-inline lrc-day-action" onClick={event=>openContextMenu(event,room,anchor)}><MoreHorizontal size={18}/> Room actions</button>}
      <button type="button" className={bookings.length||blocks.length||anchor<today?'btn-inline':'btn-primary'}
       onClick={event=>{lastTriggerRef.current=event.currentTarget;openCell(room,anchor,undefined,shownBookings.length===1&&!overlap?shownBookings[0].id:undefined);}}>
       {bookings.length||blocks.length||anchor<today?'View room schedule':'Choose stay dates'} <ArrowUpRight size={16}/>
      </button>
     </article>;
    })}
    </Fragment>)}
   </section>}
   {mode!=='day'&&calendar.isSuccess&&data&&visibleRooms.length>0&&<div className="lrc-scroll rack-scroll" role="region" aria-label="Scrollable room rack" tabIndex={0}>
    <div className={'rack-timeline '+(mode==='month'?'rack-month':'rack-week')}
     style={{'--rack-days':dates.days.length,'--rack-day-width':mode==='week'?'116px':'49px'} as CSSProperties}>
     <div className="rack-header">
      <div className="rack-room-head rack-sticky">Room / type</div>
      {dates.days.map(day=><div key={day}
       className={'rack-date-head '+(day===today?'rack-today':'')+(parse(day).getUTCDay()===0||parse(day).getUTCDay()===6?' rack-weekend':'')}>
       <strong>{dayText(day,{day:'numeric'})}</strong>
       <small>{dayText(day,{weekday:'short'})}</small>
      </div>)}
     </div>
     {roomFloors.map(group=><Fragment key={group.floor??'unassigned'}>
      <div className="rack-floor-divider" role="heading" aria-level={3}>
       <button type="button" className="rack-floor-toggle" aria-expanded={!collapsedFloors.has(group.floor)} onClick={()=>toggleFloor(group.floor)}>
        <span className="rack-floor-label rack-sticky">
         {collapsedFloors.has(group.floor)?<ChevronRight size={14} aria-hidden="true"/>:<ChevronDown size={14} aria-hidden="true"/>}
         <strong>{group.label}</strong><small>{group.rooms.length} {group.rooms.length===1?'room':'rooms'}</small>
        </span>
       </button>
      </div>
      {!collapsedFloors.has(group.floor)&&group.rooms.map(room=>{
      const entries:RackEntry[]=[
       ...data.bookings.filter(b=>b.roomId===room.id&&(showCheckedOut||b.status!=='checked_out')).map(b=>({
        ...b,id:'b-'+b.id,kind:'booking' as const,
       })),
       ...data.blocks.filter(b=>b.roomId===room.id).map(b=>({
        ...b,id:'m-'+b.id,kind:'block' as const,reference:b.reason,
       })),
      ];
      const bars=projectRackBars(entries,{start:dates.start,end:dates.end});
      const lanes=Math.max(0,...bars.map(b=>b.lane))+1;
      const rowHeight='max(var(--rack-row-min, 46px), calc(10px + '+lanes+' * var(--rack-lane-height, 29px)))';
      return <div className="rack-room-row" key={room.id} aria-label={'Room '+room.number}>
       <div className="rack-room-name rack-sticky" style={{gridColumn:1,gridRow:1,minHeight:rowHeight}}>
        <strong>{room.color&&<span className="lrc-room-color" style={{backgroundColor:room.color}} aria-hidden="true"/>}Room {room.number}</strong>
        <small>{room.roomTypeName}</small>
       </div>
       {dates.days.map((day,index)=>{
        const items=data.bookings.filter(b=>b.roomId===room.id
         &&(showCheckedOut||b.status!=='checked_out')&&b.checkIn<=day&&day<b.checkOut);
        const blocks=data.blocks.filter(b=>b.roomId===room.id&&b.checkIn<=day&&day<b.checkOut);
        const occupied=items.length>0||blocks.length>0;
        const highlighted=dragPreview?.roomId===room.id&&day>=dragPreview.start&&day<=dragPreview.end;
        const proposed=dropPreview?.roomId===room.id&&day>=dropPreview.start&&day<dropPreview.end;
        return <button key={day} type="button"
         className={'rack-day '+(day===today?'rack-current-day ':'')+(highlighted?'rack-range-preview ':'')+(occupied?'rack-occupied':'rack-empty')+(proposed?(dropPreview?.reason?' rack-drop-invalid':' rack-drop-valid'):'')}
         style={{gridColumn:index+2,gridRow:1,minHeight:rowHeight}}
         title={occupied?'View room '+room.number+' schedule on '+day:'Choose room '+room.number+' on '+day}
         aria-label={'Room '+room.number+' on '+day+': '+(occupied?'assigned booking or maintenance block':'no assigned booking')+'. View details'}
         onContextMenu={event=>openContextMenu(event,room,day)}
         onKeyDown={event=>{if(event.key==='ContextMenu'||(event.shiftKey&&event.key==='F10'))openContextMenu(event,room,day);}}
         onDragOver={event=>{if(moving.current){event.preventDefault();const preview=previewDrop(room.id,day);event.dataTransfer.dropEffect=preview&&!preview.reason?'move':'none';}}}
         onDragLeave={event=>{if(!event.currentTarget.contains(event.relatedTarget as Node|null))setDropPreview(previous=>previous?.roomId===room.id&&previous.start===day?null:previous);}}
         onDrop={event=>{if(moving.current){event.preventDefault();const preview=previewDrop(room.id,day);if(!preview||preview.reason){moving.current=null;setDraggingBooking(null);setDropPreview(null);if(preview?.reason&&preview.reason!=='Original position')setMoveError(preview.reason);return;}void reviewMove(room.id,day);}}}
         onPointerDown={event=>{
          if(event.pointerType==='mouse'&&event.button===0&&day>=today&&!occupied){
           dragOrigin.current={roomId:room.id,day};setDragPreview({roomId:room.id,start:day,end:day});
          }
         }}
         onPointerEnter={event=>{
          const origin=dragOrigin.current;
          if(event.pointerType==='mouse'&&(event.buttons&1)&&origin?.roomId===room.id&&day>=today){
           setDragPreview({roomId:room.id,start:day<origin.day?day:origin.day,end:day>origin.day?day:origin.day});
          }
         }}
         onPointerUp={event=>{
          const origin=dragOrigin.current;
          dragOrigin.current=null;
          setDragPreview(null);
          if(origin?.roomId===room.id&&day!==origin.day&&day>=today){
           suppressNextClick.current=true;lastTriggerRef.current=event.currentTarget;
           const start=day<origin.day?day:origin.day;
           const end=day>origin.day?day:origin.day;
           openCell(room,start,addDays(end,1));
          }
         }}
         onPointerCancel={()=>{dragOrigin.current=null;setDragPreview(null);}}
         onClick={event=>{
          if(suppressNextClick.current){suppressNextClick.current=false;return;}
          if(window.matchMedia('(pointer: coarse)').matches){openContextMenu(event,room,day);return;}
          lastTriggerRef.current=event.currentTarget;openCell(room,day);
         }}>
         {!occupied&&<span aria-hidden="true">+</span>}
        </button>;
       })}
       {bars.map(bar=>{
        const booking=bar.item.kind==='booking';
        const filtered=booking&&!matchesBookingStatus(bar.item.status);
        const label=filtered?'Other status':(booking&&bar.item.isComplimentary?'COMP · ':'')+(booking
         ?(bar.item.groupName
          ?bar.item.groupName+' ('+(bar.item.groupReference??'group')+') · '+(bar.item.guestName||bar.item.reference)
          :(bar.item.guestName||bar.item.reference))
         :(bar.item.reason||'Maintenance'));
        const visibleDay=bar.item.checkIn<dates.start?dates.start:bar.item.checkIn;
        return <button type="button" key={bar.item.id+'-'+bar.item.checkIn+'-'+bar.item.checkOut}
         className={'rack-booking-bar '+(filtered?'rack-bar-filtered':booking?(bar.item.status==='needs_review'?'rack-bar-conflict':bar.item.status==='checked_out'?'rack-bar-history':bar.item.status==='checked_in'?'rack-bar-inhouse':bar.item.status==='pending'?'rack-bar-pending':'rack-bar-reserved'):'rack-bar-block')
          +(bar.overlap?' rack-bar-conflict':'')+(booking&&draggingBooking?.id===bar.item.id.slice(2)&&draggingBooking.roomId===room.id?' rack-drag-source':'')+(booking&&focusGroupId&&bar.item.groupId===focusGroupId?' rack-bar-group-focused':'')
          +(booking&&focusGroupId&&bar.item.groupId!==focusGroupId?' rack-bar-group-muted':'')}
         style={{gridColumn:bar.startColumn+' / span '+bar.span,gridRow:1,alignSelf:'start',marginTop:'calc(var(--rack-bar-inset, 5px) + '+bar.lane+' * var(--rack-lane-height, 29px))'}}
         draggable={canMoveDates&&!moveBusy&&booking&&!filtered&&!bar.overlap&&!bar.clippedStart&&bar.item.status==='confirmed'}
         onDragStart={event=>{if(!canMoveDates||!hotelId||moveLock.current||!booking||filtered||bar.overlap||bar.item.status!=='confirmed'||bar.clippedStart){event.preventDefault();return;}setMoveError('');setDropPreview(null);setBookingTooltip(null);setDraggingBooking({id:bar.item.id.slice(2),roomId:room.id});moving.current={id:bar.item.id.slice(2),roomId:room.id,checkIn:bar.item.checkIn,checkOut:bar.item.checkOut,hotelId};event.dataTransfer.effectAllowed='move';event.dataTransfer.setData('text/plain',bar.item.id);}}
         onDragEnd={()=>{moving.current=null;setDraggingBooking(null);setDropPreview(null);}}
         onKeyDown={event=>{if(!filtered&&(event.key==='ContextMenu'||(event.shiftKey&&event.key==='F10'))){openContextMenu(event,room,visibleDay,booking?bar.item.id.slice(2):undefined,booking?undefined:bar.item.id.slice(2),!bar.overlap);return;}if(event.key.toLowerCase()==='m'&&canMoveDates&&booking&&!filtered&&!bar.overlap&&bar.item.status==='confirmed'){const record=data.bookings.find(b=>b.id===bar.item.id.slice(2)&&b.roomId===room.id);if(record){event.preventDefault();openManualMove(record,event.currentTarget);}}}}
         onContextMenu={event=>{if(!filtered)openContextMenu(event,room,visibleDay,booking?bar.item.id.slice(2):undefined,booking?undefined:bar.item.id.slice(2),!bar.overlap);}}
         onMouseEnter={event=>{if(!filtered)showBookingTooltip(event.currentTarget,room,bar.item,bar.overlap);}}
         onMouseLeave={()=>setBookingTooltip(null)}
         onFocus={event=>{if(!filtered&&event.currentTarget.matches(':focus-visible'))showBookingTooltip(event.currentTarget,room,bar.item,bar.overlap);}}
         onBlur={()=>setBookingTooltip(null)}
         aria-describedby={!filtered&&bookingTooltip?.item.id===bar.item.id&&bookingTooltip.room.id===room.id&&!contextMenu&&!draggingBooking&&!selected&&!move&&!manualMove&&!blockAction?'lrc-booking-tooltip':undefined}
         title={filtered?'Other status':undefined}
         aria-keyshortcuts={canMoveDates&&booking&&!filtered&&!bar.overlap&&bar.item.status==='confirmed'?'M':undefined}
         aria-label={(booking?'Open booking ':'Inspect maintenance ')+label+' in room '+room.number+' from '+bar.item.checkIn+' to '+bar.item.checkOut}
         onClick={event=>{
          setBookingTooltip(null);
          if(!filtered&&window.matchMedia('(pointer: coarse)').matches){openContextMenu(event,room,visibleDay,booking?bar.item.id.slice(2):undefined,booking?undefined:bar.item.id.slice(2),!bar.overlap);return;}
          lastTriggerRef.current=event.currentTarget;
          openCell(room,visibleDay,undefined,booking?bar.item.id.slice(2):undefined);
         }}>
         <span className="rack-bar-label">{bar.clippedStart?'‹ ':''}{label}{bar.clippedEnd?' ›':''}</span>
         {bar.overlap&&<span className="rack-bar-warning" aria-label="Overlapping records">!</span>}
        </button>;
       })}
      </div>;
     })}
     </Fragment>)}
    </div>
   </div>}
   {calendar.isSuccess&&meta&&meta.totalPages>1&&<div className="lrc-pagination">
    <span>Rooms page {meta.page} of {meta.totalPages}</span>
    <button className="btn-inline" disabled={page<=1} onClick={()=>setPage(p=>p-1)}>Previous rooms</button>
    <button className="btn-inline" disabled={page>=meta.totalPages} onClick={()=>setPage(p=>p+1)}>Next rooms</button>
   </div>}
  </section>
   {selected?.bookingId&&<BookingDetailsDialog key={hotelId+'-'+selected.bookingId} loading={!reservation.data} onClose={()=>{setSelected(null);void calendar.refetch();}}>
    <QueryFeedback loading={reservation.isPending} error={reservation.error} onRetry={()=>void reservation.refetch()}/>
    {reservation.data&&<LiveReservationOperations key={hotelId+'-'+reservation.data.id} record={reservation.data} preferredRoomId={selected.room.id} preferredRoomNumber={selected.room.number} deskAction={selected.deskAction} onClose={()=>{setSelected(null);void calendar.refetch();}}/>}
   </BookingDetailsDialog>}
   {selected&&!selected.bookingId&&createPortal(
    <div className="lrc-modal-backdrop" style={{position:'fixed',inset:0,zIndex:9999,background:'rgba(8,12,22,.76)',display:'flex',alignItems:'stretch',justifyContent:'flex-end',padding:0,backdropFilter:'blur(3px)'}}
     role="presentation" onMouseDown={event=>{if(event.target===event.currentTarget)setSelected(null);}}>
     <section id="lrc-room-dialog" className="lrc-modal" role="dialog" aria-modal="true"
      aria-labelledby="lrc-details-title" aria-describedby="lrc-details-context"
      style={{width:'min(100%,460px)',height:'100%',maxHeight:'100vh',overflowY:'auto',borderRadius:0,background:'var(--surface)',color:'var(--text)',border:'1px solid var(--border)',boxShadow:'0 24px 70px rgba(0,0,0,.42)'}}>
      <header className="lrc-modal-header" style={{display:'flex',alignItems:'flex-start',justifyContent:'space-between',gap:15,padding:'22px 24px 18px',borderBottom:'1px solid var(--border)'}}>
       <div>
        <span className="lrc-modal-eyebrow">ROOM SCHEDULE · {selected.day}</span>
        <h2 id="lrc-details-title" style={{fontSize:24,margin:'6px 0'}}>Room {selected.room.number}</h2>
        <p id="lrc-details-context" style={{fontSize:12,margin:0,color:'var(--muted)',lineHeight:1.6}}>
         {selected.room.roomTypeName}{selected.room.floor===null?'':' · Floor '+selected.room.floor}<br/>
         {dayText(selected.day,{weekday:'long',month:'long',day:'numeric',year:'numeric'})}
        </p>
       </div>
       <button ref={closeRef} type="button" className="btn-inline lrc-modal-close"
        aria-label="Close room details" onClick={()=>setSelected(null)}><X size={18}/></button>
      </header>
      <div className="lrc-modal-body" style={{display:'grid',gap:16,padding:'20px 24px'}}>
       {selectedBookings.length===0&&selectedBlocks.length===0&&<div className="lrc-modal-state">
        <BedDouble size={22}/><div><strong>No assigned booking</strong>
         <p>This room has no recorded assignment for this date. Check housekeeping readiness and availability before accepting a guest.</p>
        </div>
       </div>}
       {selectedBookings.length>0&&<div className="lrc-modal-section">
        <h3>Bookings ({selectedBookings.length})</h3>
        {selectedBookings.map(booking=><div key={booking.id+'-'+booking.checkIn} className="lrc-modal-booking">
         <div className="lrc-modal-line"><strong>{booking.guestName??booking.reference}</strong>
          <span>{booking.status?.replaceAll('_',' ')??'Status unknown'}</span>
         </div>
         {booking.guestName&&<p className="lrc-modal-guest-ref">Booking: {booking.reference}</p>}
         {booking.groupId&&<p className="lrc-modal-guest-ref">
          Group: <strong>{booking.groupName} · {booking.groupReference}</strong>
         </p>}
         <p><strong>Arrival:</strong> {dayText(booking.checkIn,{month:'short',day:'numeric',year:'numeric'})}</p>
         <p><strong>Departure:</strong> {dayText(booking.checkOut,{month:'short',day:'numeric',year:'numeric'})}</p>
         <p><strong>Stay:</strong> {(Date.parse(booking.checkOut+'T00:00:00Z')-Date.parse(booking.checkIn+'T00:00:00Z'))/86400000} night(s)</p>
         <div className="lrc-booking-actions">
          <button type="button" className="lrc-modal-action" onClick={()=>openCell(selected.room,selected.day,undefined,booking.id)}>
           Manage booking <ArrowUpRight size={15}/>
          </button>
          <Link to="/billing" search={{booking:booking.id,group:booking.groupId??undefined,
           hotel:hotelId??undefined,checkIn:booking.checkIn,checkOut:booking.checkOut}} className="lrc-modal-action" onClick={()=>setSelected(null)}>
           View folio <ArrowUpRight size={15}/>
          </Link>
          {canExtend&&booking.status==='checked_in'&&<button type="button" className="lrc-modal-action" onClick={()=>openCell(selected.room,selected.day,undefined,booking.id,'extend')}>Extend stay <ArrowUpRight size={15}/></button>}
          {booking.groupId&&<Link to="/group-reservations" search={{group:booking.groupId,
           hotel:hotelId??undefined}} className="lrc-modal-action" onClick={()=>setSelected(null)}>
           Open group <ArrowUpRight size={15}/>
          </Link>}
         </div>
        </div>)}
        {selectedBookings.length===1&&<div className="lrc-modal-extra" aria-live="polite">
         {reservation.isPending&&<p>Refreshing reservation status…</p>}
         {reservation.isError&&<p>Current status could not be verified. Open the reservation for the latest details.</p>}
         {reservation.data&&<p>Verified status: <strong>{reservation.data.lifecycleState?.replaceAll('_',' ')??'Unknown'}</strong> · Room {selected.room.number}</p>}
        </div>}
        {selectedBookings.length===1&&folio.isSuccess&&<div className="lrc-folio-preview">
         <strong>Recorded billing summary</strong>
         <div><span>Staff-confirmed payment evidence</span>
          <b>{new Intl.NumberFormat('en-PH',{style:'currency',currency:folio.data.data.summary.currency}).format(folio.data.data.summary.staffConfirmedPaymentsMinor/100)}</b></div>
         <div><span>Pending payment evidence</span>
          <b>{new Intl.NumberFormat('en-PH',{style:'currency',currency:folio.data.data.summary.currency}).format(folio.data.data.summary.pendingReviewPaymentsMinor/100)}</b></div>
         <p>This is not a final bill, a settled balance, or independently verified cash. Review the folio for details.</p>
        </div>}
        {selectedBookings.length===1&&folio.isError&&<p className="lrc-modal-extra">Billing details could not be loaded for this reservation. Use View folio to investigate.</p>}
       </div>}
       {selectedBlocks.length>0&&<div className="lrc-modal-section">
        <h3>Room blocks ({selectedBlocks.length})</h3>
        {selectedBlocks.map(block=><div className="lrc-modal-block" key={block.id}>
         <strong>{block.reason}</strong>
         <p>{dayText(block.checkIn,{month:'short',day:'numeric'})} – {dayText(block.checkOut,{month:'short',day:'numeric'})}</p>
         {canRelease&&<button type="button" className="btn-inline" onClick={()=>openBlockAction(block)}><Unlock size={15}/> Release block</button>}
        </div>)}
       </div>}
       {(selectedBookings.length+selectedBlocks.length>1||overlappingBookings.length>0)&&
        <div className="lrc-modal-warning" role="alert"><AlertTriangle size={17}/>
         <div>Overlapping booking or maintenance records detected. Review before changing inventory.
          {overlappingBookings.map(b=><p key={b.id+'-'+b.checkIn}>{b.reference}: {b.checkIn} – {b.checkOut}</p>)}
         </div>
        </div>}
       {selected.day>=today&&selectedBookings.length===0&&selectedBlocks.length===0&&<div className="lrc-stay-picker">
        <label htmlFor="room-departure">Check-out date</label>
        <input id="room-departure" type="date" value={departure}
         min={addDays(selected.day,1)} max={addDays(selected.day,31)}
         onChange={event=>setDeparture(event.target.value)}/>
        <small>{rangeValid?(Date.parse(departure+'T00:00:00Z')-Date.parse(selected.day+'T00:00:00Z'))/86400000+' night(s)':'Choose 1–31 nights after arrival'}</small>
         <div className="lrc-stay-presets" role="group" aria-label="Stay length">
         {[1,2,3,7].map(n=><button type="button" className="btn-inline" key={n} aria-pressed={departure===addDays(selected.day,n)} onClick={()=>setDeparture(addDays(selected.day,n))}>{n} {n===1?'night':'nights'}</button>)}
        </div>
       {rangeConflict&&<p role="alert" className="lrc-modal-warning">This room already has a booking or maintenance block overlapping your chosen dates. Choose another range.</p>}
        {extendsOutsideVisible&&<p className="help-copy">Part of this stay is outside the displayed calendar. Final availability must be checked when booking.</p>}
       </div>}
       {canStartBlock&&<button type="button" className="lrc-block-action" onClick={()=>openBlockAction()}><Lock size={18}/><span><strong>Block room</strong><small>Make this room unavailable for the selected nights</small></span></button>}
       {canStartBooking&&<div className="lrc-modal-tip">
        <CalendarDays size={18}/><div><strong>Start a booking for this date</strong>
         <p>We'll carry this room and check-in date to the booking form. You'll choose a guest and rate before confirming.</p>
        </div>
       </div>}
       {selectedBookings.length===0&&selectedBlocks.length===0&&selected.day<today&&
        <p className="lrc-modal-warning">This date has passed. Select today or a future night to create a booking.</p>}
       <p className="lrc-modal-hint"><Info size={16}/> The schedule is informational. Empty cells do not guarantee a room is clean, unoccupied, or sellable.</p>
      </div>
      <footer className="lrc-modal-footer" style={{display:'flex',justifyContent:'flex-end',alignItems:'center',gap:10,padding:'16px 24px',borderTop:'1px solid var(--border)',flexWrap:'wrap'}}>
       <button type="button" className="btn-inline" onClick={()=>setSelected(null)}>Close</button>
       {canStartBooking
        ?<Link to="/reservations" search={{room:selected.room.id,roomNumber:selected.room.number,checkIn:selected.day,checkOut:departure}}
           className="btn-primary" onClick={()=>setSelected(null)}>New booking <ArrowUpRight size={16}/></Link>
        :<Link to="/reservations" className="btn-primary" onClick={()=>setSelected(null)}>View bookings <ArrowUpRight size={16}/></Link>}
      </footer>
     </section>
    </div>,document.body)}

 </>;
}
