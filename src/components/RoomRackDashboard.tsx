import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import './RoomRackDashboard.css';
import {Link} from '@tanstack/react-router';
import {
 AlertTriangle,ArrowRight,BedDouble,CalendarClock,CheckCircle2,ChevronLeft,
 ChevronRight,ClipboardCheck,DoorOpen,Grid2X2,Info,List,LockKeyhole,Menu,
 RefreshCw,Search,Settings2,ShieldAlert,Users,X,
} from 'lucide-react';
import {useRoomRack,type RackRoom} from '../api/roomRack';
import type {LiveRoom} from '../api/liveCatalog';
import {useLiveCatalogSummary,useLiveRoomTypes} from '../api/liveCatalogQueries';
import {RoomReadinessPanel} from './RoomReadinessPanel';
import {RoomTypePhoto} from './RoomTypePhoto';
import {RoomHousekeepingActions} from './RoomHousekeepingActions';
import {RoomInventoryBlockManager} from './RoomInventoryBlockManager';
import {QueryFeedback} from './QueryFeedback';
import {readableDate,readableDateTime} from '../lib/format';
import {
 matchRackQuick,matchRackSearch,roomNextAction,roomProblem,roomTone,sortRackRooms,
 type RackQuickFilter,
} from '../features/rooms/roomRackModel';

const quickFilters=[
 ['all','All rooms'],['action','Needs action'],['arrivals','Arrivals today'],
 ['departures','Departures today'],['in_house','In house'],['cleaning','Needs cleaning'],
 ['review','Redo inspection'],['blocked','Blocked'],['vacant_approved','Vacant & inspected'],
] as const satisfies ReadonlyArray<readonly [RackQuickFilter,string]>;

type Filters={floor:string;type:string;occupancy:string;readiness:string;cleaning:string;blocked:string;date:string;search:string};
const emptyFilters=():Filters=>({floor:'all',type:'all',occupancy:'all',readiness:'all',
 cleaning:'all',blocked:'all',date:'',search:''});
function matchDetails(room:RackRoom,filter:Filters,guestSearch:boolean):boolean{
 if(filter.floor!=='all'&&String(room.floor??'unassigned')!==filter.floor)return false;
 if(filter.type!=='all'&&room.roomTypeId!==filter.type)return false;
 if(filter.occupancy!=='all'&&room.occupancy!==filter.occupancy)return false;
 if(filter.readiness!=='all'&&room.readinessStatus!==filter.readiness)return false;
 if(filter.cleaning!=='all'&&room.cleaning!==filter.cleaning)return false;
 if(filter.blocked==='blocked'&&!room.blockers.activeInventoryBlockToday&&!room.blockers.activeRoomImpactMaintenance)return false;
 if(filter.blocked==='clear'&&(room.blockers.activeInventoryBlockToday||room.blockers.activeRoomImpactMaintenance))return false;
 if(filter.date&&room.currentStay?.checkOut!==filter.date&&room.upcomingStay?.checkIn!==filter.date)return false;
 return matchRackSearch(room,filter.search,guestSearch);
}
const stateLabel=(tone:ReturnType<typeof roomTone>)=>({
 occupied:'In house',reserved:'Upcoming reservation',approved:'Vacant · inspected',
 attention:'Readiness action',blocked:'Active restriction',unknown:'Readiness unverified',
})[tone];
const stateIcon=(tone:ReturnType<typeof roomTone>)=>({
 occupied:Users,reserved:CalendarClock,approved:CheckCircle2,
 attention:ClipboardCheck,blocked:ShieldAlert,unknown:Info,
})[tone];

function RackDrawer({room,hotelId,today,canInspect,canBlock=false,canRelease=false,onEditRoom,onClose,restoreFocus,onBlockChanged,photoHash,inline=false}:{
 room:RackRoom;hotelId:string;today:string;canInspect:boolean;canBlock?:boolean;canRelease?:boolean;onEditRoom?: (room:LiveRoom)=>void;
 onClose:()=>void;restoreFocus:()=>void;onBlockChanged:()=>void;photoHash?:string|null;inline?:boolean;
}){
 const dialog=useRef<HTMLElement|null>(null);
 const [view,setView]=useState<'overview'|'readiness'|'manage'>('overview');
 const scroll=useRef<HTMLDivElement|null>(null);
 const [openedReadiness,setOpenedReadiness]=useState(false);
 const [openedManage,setOpenedManage]=useState(false);
 const openView=(next:'overview'|'readiness'|'manage')=>{if(next==='readiness')setOpenedReadiness(true);if(next==='manage')setOpenedManage(true);setView(next);scroll.current?.scrollTo({top:0});};
 useEffect(()=>{
  if(inline){dialog.current?.focus({preventScroll:true});return ()=>restoreFocus();}
  const previous=document.body.style.overflow;
  document.body.style.overflow='hidden';
  dialog.current?.focus();
  const keydown=(event:KeyboardEvent)=>{
   if(event.key==='Escape'){event.preventDefault();onClose();return;}
   if(event.key!=='Tab'||!dialog.current)return;
   const nodes=Array.from(dialog.current.querySelectorAll<HTMLElement>(
    'button:not([disabled]),a[href],input:not([disabled]),select:not([disabled]),textarea:not([disabled])')).filter(node=>node.getClientRects().length>0);
   if(!nodes.length){event.preventDefault();dialog.current.focus();return;}
   if(event.shiftKey&&document.activeElement===nodes[0]){event.preventDefault();nodes[nodes.length-1].focus();}
   if(!event.shiftKey&&document.activeElement===nodes[nodes.length-1]){event.preventDefault();nodes[0].focus();}
  };
  window.addEventListener('keydown',keydown);
  return ()=>{document.body.style.overflow=previous;window.removeEventListener('keydown',keydown);restoreFocus();};
 },[onClose,restoreFocus,inline]);
 const tone=roomTone(room);
 const problem=roomProblem(room);
 const Symbol=stateIcon(tone);
 const liveRoom={id:room.roomId,hotelId,number:room.roomNumber,
  floor:room.floor,roomTypeId:room.roomTypeId,
  roomTypeName:room.roomTypeName,maxOccupancy:room.maxOccupancy};
 const next=roomNextAction(room,canInspect);
 const stay=room.currentStay;
 const upcoming=room.upcomingStay;
 const primary=next==='Open maintenance order'&&room.activeMaintenanceOrderId?
  <Link className="rack-detail-primary" to="/maintenance" search={{order:room.activeMaintenanceOrderId}}>{next}<ArrowRight size={16}/></Link>:
  next==='Open housekeeping task'&&room.openHousekeepingTaskId?
  <Link className="rack-detail-primary" to="/housekeeping" search={{task:room.openHousekeepingTaskId}}>{next}<ArrowRight size={16}/></Link>:
  next==='Review inventory block'&&(onEditRoom||canBlock||canRelease)?
  <button type="button" className="rack-detail-primary" onClick={()=>openView('manage')}>{next}<ArrowRight size={16}/></button>:
  next==='Review inventory block'?
  <Link className="rack-detail-primary" to="/room-calendar" search={{date:undefined,room:room.roomNumber}}>{next}<ArrowRight size={16}/></Link>:
  (next==='Open reservation'||next==='Review departure')&&stay?
  <Link className="rack-detail-primary" to="/reservations" search={{booking:stay.bookingId}}>{next}<ArrowRight size={16}/></Link>:
  next==='Review arrival'&&upcoming?
  <Link className="rack-detail-primary" to="/reservations" search={{booking:upcoming.bookingId}}>{next}<ArrowRight size={16}/></Link>:
  <button type="button" className="rack-detail-primary" onClick={()=>openView('readiness')}>{next==='View room'?'View readiness':next==='Open maintenance order'||next==='Open housekeeping task'||next==='Open reservation'||next==='Review departure'||next==='Review arrival'?'Review readiness':next}<ArrowRight size={16}/></button>;
 const panel=<section ref={dialog} className={'rack-drawer rack-redesign-detail rack-action-detail'+(inline?' rack-detail-inline':'')} role={inline?'region':'dialog'} aria-modal={inline?undefined:true} aria-label={'Room '+room.roomNumber+' details'} tabIndex={-1}>
   <div className="rack-drawer-head">
    <div className="rack-detail-identity"><span className="rack-detail-room-icon"><BedDouble size={22} aria-hidden="true"/></span><div><h2>Room {room.roomNumber}</h2><p>{room.roomTypeName} · Floor {room.floor??'—'} · {room.maxOccupancy} guests</p></div></div>
    <button type="button" className="rack-close" aria-label="Close room details" onClick={onClose}><X size={20}/></button>
   </div>
   <div className="rack-detail-status"><span className={'rack-detail-badge rack-tone-'+tone}><Symbol size={15} aria-hidden="true"/>{stateLabel(tone)}</span><span>{room.occupancy==='vacant'?'Vacant in PMS':room.occupancy==='due_for_checkout'?'Departure due':'Occupied'}</span></div>
   <div className="rack-detail-nav" role="group" aria-label="Room details sections">
    <button type="button" aria-pressed={view==='overview'} onClick={()=>openView('overview')}>Overview</button>
    <button type="button" aria-pressed={view==='readiness'} onClick={()=>openView('readiness')}>Readiness</button>
    {(onEditRoom||canBlock||canRelease)&&<button type="button" aria-pressed={view==='manage'} onClick={()=>openView('manage')}>Manage</button>}
   </div>
   <div className="rack-drawer-scroll" ref={scroll}>
    <div className="rack-detail-view" hidden={view!=='overview'}>
     <section className="rack-detail-action-box"><div><span className="rack-detail-kicker">Next action</span><strong>{problem&&tone!=='occupied'?problem:next==='View room'?'No immediate room action':next}</strong></div>{primary}</section>
     {photoHash&&<figure className="rack-detail-room-photo">
      <RoomTypePhoto hotelId={hotelId} typeId={room.roomTypeId} photoHash={photoHash} className="room-type-photo--rack-detail"/>
      <figcaption>Room type picture <span>{room.roomTypeName}</span></figcaption>
     </figure>}
     <section className="rack-detail-summary">
      <h3>Room readiness</h3>
      <div><span>Housekeeping</span><strong>{room.cleaning.replaceAll('_',' ')}</strong></div>
      <div><span>Inspection</span><strong>{room.advisoryReady?'Current':'Not verified'}</strong></div>
      <div><span>Restrictions</span><strong>{room.blockers.activeInventoryBlockToday||room.blockers.activeRoomImpactMaintenance?'Active':'None reported'}</strong></div>
     </section>
     {onEditRoom&&<RoomHousekeepingActions room={room} hotelId={hotelId} onChanged={onBlockChanged}/>}
     {(stay||upcoming)?<section className="rack-detail-summary"><h3>Guest stay</h3>
      {stay&&<div className="rack-stay"><strong>{stay.guestName??'Guest name unavailable'}</strong><span>In house · {readableDate(stay.checkIn)} – {readableDate(stay.checkOut)}</span><Link to="/reservations" search={{booking:stay.bookingId}}>Open booking <ArrowRight size={15}/></Link></div>}
      {upcoming&&<div className="rack-stay"><strong>{upcoming.guestName??'Guest name unavailable'}</strong><span>Confirmed · {readableDate(upcoming.checkIn)} – {readableDate(upcoming.checkOut)}</span><Link to="/reservations" search={{booking:upcoming.bookingId}}>Review upcoming booking <ArrowRight size={15}/></Link></div>}
     </section>:<p className="rack-detail-empty-stay"><Users size={16} aria-hidden="true"/> No current or upcoming guest stay in this snapshot.</p>}
     {((!onEditRoom&&room.openHousekeepingTaskId)||room.activeMaintenanceOrderId||room.activeInventoryBlockId)&&<section className="rack-detail-summary"><h3>Related tasks</h3><div className="rack-drawer-links">
      {!onEditRoom&&room.openHousekeepingTaskId&&<Link to="/housekeeping" search={{task:room.openHousekeepingTaskId}}>Housekeeping task <ArrowRight size={14}/></Link>}
      {room.activeMaintenanceOrderId&&<Link to="/maintenance" search={{order:room.activeMaintenanceOrderId}}>Maintenance order <ArrowRight size={14}/></Link>}
      {room.activeInventoryBlockId&&<Link to="/room-calendar" search={{date:undefined,room:room.roomNumber}}>Inventory block <ArrowRight size={14}/></Link>}
     </div></section>}
    </div>
    {openedReadiness&&<div className="rack-detail-view" hidden={view!=='readiness'}>
     <RoomReadinessPanel room={liveRoom} onClose={onClose}/>
     <details className="rack-disclosure"><summary>Readiness records</summary><dl className="rack-evidence">
      <div><dt>Cleaning</dt><dd>{room.cleaning.replaceAll('_',' ')}</dd></div>
      <div><dt>Inspection</dt><dd>{room.inspectionStatus==='submitted'?'Older inspection needs repeating':room.inspectionStatus==='approved'?'Completed':room.inspectionStatus==='rejected'?'Rejected':'No inspection recorded'}</dd></div>
      <div><dt>Last cleaned</dt><dd>{room.cleanedAt?readableDateTime(room.cleanedAt):'Not recorded'}</dd></div>
      <div><dt>Inspected</dt><dd>{room.inspectedAt?readableDateTime(room.inspectedAt):'Not recorded'}</dd></div>
      {room.reviewedAt&&<div><dt>Historical review</dt><dd>{readableDateTime(room.reviewedAt)}</dd></div>}
     </dl></details>
    </div>}
    {(onEditRoom||canBlock||canRelease)&&openedManage&&<div className="rack-detail-view" hidden={view!=='manage'}>
     <RoomInventoryBlockManager hotelId={hotelId} roomId={room.roomId} roomNumber={room.roomNumber} today={today} canBlock={!!onEditRoom||canBlock} canRelease={!!onEditRoom||canRelease} onChanged={onBlockChanged}/>
     {onEditRoom&&<button type="button" className="rack-manage-room" onClick={()=>{onClose();onEditRoom(liveRoom);}}><Settings2 size={16}/> Edit room details</button>}
    </div>}
    <details className="rack-disclosure rack-detail-help"><summary>About room statuses</summary><p>PMS vacancy is not a booking-availability result. A completed inspection does not guarantee identity, occupancy, future inventory or settlement. Check-in readiness is enforced only if the hotel policy enables it.</p></details>
   </div>
  </section>;

 return inline?panel:createPortal(<div className="rack-drawer-overlay" onMouseDown={event=>{
  if(event.currentTarget===event.target)onClose();
 }}>{panel}</div>,document.body);
}

export function RoomRackDashboard({hotelId,focusRoomNumber,onEditRoom,canBlock=false,canRelease=false}:{hotelId:string;
 focusRoomNumber?:string;canBlock?:boolean;canRelease?:boolean;onEditRoom?:(room:LiveRoom)=>void;
}){
 const [page,setPage]=useState(1);
 const [perPage,setPerPage]=useState(100);
 const [quick,setQuick]=useState<RackQuickFilter>('all');
 const [filter,setFilter]=useState<Filters>(emptyFilters);
 const [listView,setListView]=useState(()=>typeof window!=='undefined'&&window.matchMedia('(max-width: 760px)').matches);
 const [filtersOpen,setFiltersOpen]=useState(false);
 const [groupBy,setGroupBy]=useState<'floor'|'priority'>('floor');
 const [wide,setWide]=useState(()=>typeof window!=='undefined'&&window.matchMedia('(min-width: 1440px)').matches);
 useEffect(()=>{const media=window.matchMedia('(min-width: 1440px)');const update=()=>setWide(media.matches);update();media.addEventListener('change',update);return ()=>media.removeEventListener('change',update);},[]);
 const [selected,setSelected]=useState<RackRoom|null>(null);
 const trigger=useRef<HTMLButtonElement|null>(null);
 const rack=useRoomRack(page,perPage,7);
 const catalog=useLiveCatalogSummary();
 const roomTypes=useLiveRoomTypes();
 const data=rack.data?.data;
 const meta=rack.data?.meta;
 const arrivals=data?.arrivals??[];
 const visible=useMemo(()=>data?sortRackRooms(data.rooms.filter(room=>
  matchRackQuick(room,quick,data.hotelDate,arrivals)&&matchDetails(room,filter,true)),arrivals,data.hotelDate):[],
 [data,arrivals,quick,filter]);
 const groups=useMemo(()=>{
  if(groupBy==='priority'||listView)return [{key:'all',label:'',rooms:visible}];
  const floors=new Map<string,RackRoom[]>();
  for(const room of visible){const key=String(room.floor??'unassigned');const rooms=floors.get(key)??[];rooms.push(room);floors.set(key,rooms);}
  return [...floors.entries()].sort(([a],[b])=>a==='unassigned'?1:b==='unassigned'?-1:a.localeCompare(b,undefined,{numeric:true})).map(([key,rooms])=>({key,label:key==='unassigned'?'Unassigned floor':'Floor '+key,rooms:rooms.sort((a,b)=>a.roomNumber.localeCompare(b.roomNumber,undefined,{numeric:true}))}));
 },[visible,groupBy,listView]);
 const unassigned=arrivals.filter(a=>a.checkIn===data?.hotelDate&&a.risk==='unassigned_room');
 const chips=([
  ['Floor',filter.floor,'floor'],['Room type',filter.type,'type'],
  ['Occupancy',filter.occupancy,'occupancy'],['Readiness',filter.readiness,'readiness'],
  ['Cleaning',filter.cleaning,'cleaning'],['Block',filter.blocked,'blocked'],
  ['Date',filter.date||'all','date'],['Search',filter.search||'all','search'],
 ] as const).filter(([,value])=>value!=='all');
 const clear=()=>{setQuick('all');setFilter(emptyFilters());setPage(1);};
 useEffect(()=>{setPage(1);setQuick('all');setFilter(emptyFilters());setSelected(null);},[hotelId]);
 const select=(room:RackRoom,button:HTMLButtonElement)=>{trigger.current=button;setSelected(room);};
 const close=useCallback(()=>setSelected(null),[]);
 const restore=useCallback(()=>trigger.current?.focus(),[]);
 const openedDeepLink=useRef<string|null>(null);
 useEffect(()=>{
  if(!focusRoomNumber||!data)return;
  const key=hotelId+':'+focusRoomNumber;
  if(openedDeepLink.current===key)return;
  const target=data.rooms.find(room=>room.roomNumber===focusRoomNumber);
  if(target){openedDeepLink.current=key;setSelected(target);}
 },[focusRoomNumber,data,hotelId]);
 const summary=data?.summary;
 const inline=wide&&!!selected&&!!summary;
 const selectedRoom=selected?(data?.rooms.find(current=>current.roomId===selected.roomId)??selected):null;
 const selectedPhotoHash=roomTypes.data?.data.find(type=>type.hotelId===hotelId&&type.id===selectedRoom?.roomTypeId)?.photoHash;
 const detail=selectedRoom&&<RackDrawer key={hotelId+'-'+selectedRoom.roomId} room={selectedRoom} photoHash={selectedPhotoHash} hotelId={hotelId} today={data?.hotelDate??new Date().toISOString().slice(0,10)} canInspect={data?.allowedActions.completeInspection??false} canBlock={canBlock} canRelease={canRelease} onEditRoom={onEditRoom} onClose={close} restoreFocus={restore} onBlockChanged={()=>{void rack.refetch();}} inline={inline}/>;
 return <section className="rack-dashboard rack-redesign" aria-label="Live hotel room rack">
  <div className="rack-heading">
   <div><h2>Room status</h2><p>Occupancy, readiness and arrivals at a glance.</p></div>
   <button className="rr-secondary-action" disabled={rack.isFetching} type="button" onClick={()=>void rack.refetch()}>
    <RefreshCw size={16}/>{rack.isFetching?'Refreshing…':'Refresh'}</button>
  </div>
  <QueryFeedback loading={rack.isPending} error={rack.error} onRetry={()=>void rack.refetch()}/>
  {(catalog.isError||roomTypes.isError)&&<p role="status" className="rack-partial-warning">
   Room status is available, but some floor or room-type filters could not load.
   Refresh the directory filters before assuming a room is missing.
   <button type="button" className="btn-inline" onClick={()=>{
    void catalog.refetch();void roomTypes.refetch();
   }}>Retry filters</button>
  </p>}
  {summary&&<>
   {unassigned.length>0&&<div className="rack-unassigned" role="status">
    <AlertTriangle size={18}/><div><strong>{unassigned.length} unassigned arrival{unassigned.length===1?'':'s'} today</strong>
     <span>Room assignment is required before arrival check-in.</span></div>
    <Link to="/reservations" search={{}}>Assign rooms <ArrowRight size={15}/></Link>
   </div>}
   <div className="rack-metrics" aria-label="Hotel-wide room and arrival totals">
    {([
     ['Total rooms',summary.totalRooms,BedDouble,false],
     ['Vacant in PMS',summary.pmsVacantRooms,DoorOpen,false],
     ['Occupied in PMS',summary.pmsOccupiedRooms,Users,false],
     ['Arrivals today',summary.arrivalsToday,CalendarClock,false],
     ['Departures today',summary.departuresToday,ArrowRight,false],
     ['Rooms needing cleaning',summary.roomsNeedingCleaning,ClipboardCheck,true],
     ['Old inspections to redo',summary.legacyPendingInspections,Info,true],
     ['Active blockers',summary.activelyBlockedRooms,LockKeyhole,true],
    ] as const).map(([label,value,Symbol,problem])=>{
     const setMetric=()=>{
      setQuick('all');setFilter(emptyFilters());setPage(1);
      if(label==='Vacant in PMS')setFilter({...emptyFilters(),occupancy:'vacant'});
      else if(label==='Occupied in PMS')setQuick('in_house');
      else if(label==='Arrivals today')setQuick('arrivals');
      else if(label==='Departures today')setQuick('departures');
      else if(label==='Rooms needing cleaning')setQuick('cleaning');
      else if(label==='Old inspections to redo')setQuick('review');
      else if(label==='Active blockers')setQuick('blocked');
     };
     const selectedMetric=label==='Total rooms'?quick==='all'&&filter.occupancy==='all':
      label==='Vacant in PMS'?filter.occupancy==='vacant':
      label==='Occupied in PMS'?quick==='in_house':
      label==='Arrivals today'?quick==='arrivals':
      label==='Departures today'?quick==='departures':
      label==='Rooms needing cleaning'?quick==='cleaning':
      label==='Old inspections to redo'?quick==='review':quick==='blocked';
     return <button type="button" key={label} onClick={setMetric}
      title={'Filter room rack: '+label}
      aria-pressed={selectedMetric}
      className={'rack-metric rack-metric-button'+(problem&&value>0?' rack-metric-alert':'')}>
      <span>{label}<Symbol size={16} aria-hidden="true"/></span><strong>{value}</strong>
     </button>;
    })}
   </div>
   <div className="rack-controls">
    <div className="rack-view-switch" aria-label="Room display">
     <button type="button" aria-pressed={!listView} onClick={()=>setListView(false)}><Grid2X2 size={16}/> Grid</button>
     <button type="button" aria-pressed={listView} onClick={()=>setListView(true)}><List size={16}/> List</button>
    </div>
    <label className="rack-search"><Search size={16} aria-hidden="true"/>
     <input type="search" value={filter.search} onChange={e=>setFilter(f=>({...f,search:e.target.value}))}
      aria-label="Search loaded rooms by number or guest" placeholder="Room or guest…" /></label>
    <button type="button" className="rack-filter-toggle" aria-expanded={filtersOpen} aria-controls="rack-advanced-filters"
     onClick={()=>setFiltersOpen(v=>!v)}><Menu size={16}/> {filtersOpen?'Hide filters':'Filters'}{chips.length>0?' ( '+chips.length+' )':''}</button>
    <label className="rack-floor">Floor
     <select value={filter.floor} aria-label="Filter by floor" onChange={e=>setFilter(f=>({...f,floor:e.target.value}))}>
      <option value="all">All floors</option>
      {(catalog.data?.data.floors??[]).map(row=>
       <option key={String(row.number)} value={row.number===null?'unassigned':String(row.number)}>
        {row.number===null?'Unassigned floor':'Floor '+row.number}</option>)}
     </select></label>
   </div>
   <div className="rack-quick" aria-label="Room quick filters">
    {quickFilters.map(([value,label])=><button type="button" key={value}
     aria-pressed={quick===value} className={quick===value?'active':''} onClick={()=>setQuick(value)}>{label}</button>)}
   </div>
   <div id="rack-advanced-filters" className={'rack-advanced'+(filtersOpen?' open':'')}>
    <label>Room type<select aria-label="Room type" value={filter.type} onChange={e=>setFilter(f=>({...f,type:e.target.value}))}>
     <option value="all">All types</option>{(roomTypes.data?.data??[]).map(type=><option value={type.id} key={type.id}>{type.name}</option>)}
    </select></label>
    <label>PMS occupancy<select aria-label="PMS occupancy" value={filter.occupancy} onChange={e=>setFilter(f=>({...f,occupancy:e.target.value}))}>
     <option value="all">All</option><option value="vacant">Vacant</option><option value="occupied">Occupied</option><option value="due_for_checkout">Departure due</option>
    </select></label>
    <label>Inspection<select aria-label="Inspection" value={filter.readiness} onChange={e=>setFilter(f=>({...f,readiness:e.target.value}))}>
     <option value="all">All</option><option value="approved_current">Current approved</option><option value="needs_inspection">Needs inspection</option>
     <option value="awaiting_review">Older inspection to redo</option><option value="blocked_or_stale">Blocked or outdated</option>
    </select></label>
    <label>Housekeeping<select aria-label="Housekeeping" value={filter.cleaning} onChange={e=>setFilter(f=>({...f,cleaning:e.target.value}))}>
     <option value="all">All</option><option value="checkout_cleaning">Checkout cleaning</option><option value="cleaning_in_progress">Cleaning in progress</option>
     <option value="awaiting_inspection">Awaiting inspection</option><option value="ready">Approved</option><option value="not_verified">Unverified</option>
    </select></label>
    <label>Restriction<select aria-label="Restriction" value={filter.blocked} onChange={e=>setFilter(f=>({...f,blocked:e.target.value}))}>
     <option value="all">All</option><option value="blocked">Active restriction</option><option value="clear">No active restriction</option>
    </select></label>
    <label>Arrival / departure date<input type="date" value={filter.date}
     onChange={e=>setFilter(f=>({...f,date:e.target.value}))}/></label>
    <button type="button" className="btn-inline rack-filter-done" onClick={()=>setFiltersOpen(false)}>Done · Hide filters</button>
   </div>
   {(chips.length>0||quick!=='all')&&<div className="rack-chips" aria-label="Active filters">
    {quick!=='all'&&<button type="button" onClick={()=>setQuick('all')}>{quickFilters.find(f=>f[0]===quick)?.[1]} <X size={13}/></button>}
    {chips.map(([label,value,key])=><button key={key} type="button" onClick={()=>setFilter(f=>({...f,[key]:key==='date'||key==='search'?'':'all'}))}>
     {label}: {value} <X size={13}/></button>)}
    <button type="button" className="rack-clear" onClick={clear}>Clear filters</button>
   </div>}
   <div className="rack-results" role="status">
    <strong>{visible.length} {visible.length===1?'room':'rooms'}</strong> shown
    <span>· {meta?.total??0} registered hotel-wide</span>
    {meta&&meta.totalPages>1&&<span>· Page {page} of {meta.totalPages}</span>}
    {meta&&meta.totalPages>1&&<small> Filters/search apply to the loaded page. Change pages to check other rooms.</small>}
   </div>
   <div className={'rack-workspace'+(inline?' rack-workspace-detail':'')}>
    <div className="rack-room-groups">
     {!listView&&<div className="rack-group-controls"><span>Room layout</span><div className="rack-view-switch" aria-label="Room grouping"><button type="button" aria-pressed={groupBy==='floor'} onClick={()=>setGroupBy('floor')}>By floor</button><button type="button" aria-pressed={groupBy==='priority'} onClick={()=>setGroupBy('priority')}>Priority</button></div></div>}
     {visible.length>0?groups.map(group=><section className="rack-floor-group" key={group.key} aria-label={group.label||'Matching rooms'}>
      {group.label&&<h3><BedDouble size={17} aria-hidden="true"/>{group.label}<small>{group.rooms.length} {group.rooms.length===1?'room':'rooms'}</small></h3>}
      <div className={listView?'rack-list':'rack-grid'}>{group.rooms.map(room=><RoomTile key={room.roomId} room={room} arrivals={arrivals} today={data!.hotelDate} list={listView} canInspect={data!.allowedActions.completeInspection} onSelect={select} selected={selected?.roomId===room.roomId}/>)}</div>
     </section>):<div className="rack-empty" role="status"><Info size={22}/><strong>No matching rooms on this page</strong><p>Adjust filters, or navigate to another room page.</p><button type="button" className="btn-inline" onClick={clear}>Clear filters</button></div>}
    </div>
    {inline&&detail}
   </div>
   {meta&&meta.totalPages>1&&<div className="rack-pagination">
    <span>Page {meta.page} of {meta.totalPages}</span>
    <div><button type="button" disabled={page<=1} onClick={()=>setPage(p=>p-1)}><ChevronLeft size={16}/> Previous</button>
     <button type="button" disabled={page>=meta.totalPages} onClick={()=>setPage(p=>p+1)}>Next <ChevronRight size={16}/></button></div>
    <label>Rooms per page<select value={perPage} onChange={e=>{setPerPage(Number(e.target.value));setPage(1);}}>
     <option value={20}>20</option><option value={30}>30</option><option value={50}>50</option><option value={100}>100</option>
    </select></label>
   </div>}
   <details className="rack-disclosure"><summary>How the room rack works</summary>
    <p>Vacant in PMS is not bookable inventory. A room may have future reservations, holds, maintenance, cleaning, or other restrictions. Physical occupancy is not independently verified; room readiness is advisory unless the hotel enables enforcement. Guest identity and financial settlement remain separate checks.</p>
   </details>
  </>}
  {!inline&&detail}
 </section>;
}

export function RoomTile({room,arrivals,today,list=false,canInspect=true,onSelect,selected=false}:{
 room:RackRoom;arrivals:RoomRackDataArrivals;today:string;list?:boolean;canInspect?:boolean;selected?:boolean;
 onSelect:(room:RackRoom,button:HTMLButtonElement)=>void;
}){
 const tone=roomTone(room);
 const Symbol=stateIcon(tone);
 const problem=roomProblem(room);
 const stay=room.currentStay??room.upcomingStay;
 const arrival=arrivals.some(a=>a.assignedRoomId===room.roomId&&a.checkIn===today);
 const departure=room.currentStay?.checkOut===today;
 const next=roomNextAction(room,canInspect);
 const tooltip='Room '+room.roomNumber+' · '+stateLabel(tone)+' · '+(problem??'No current readiness blocker')+
  ' · Next: '+next;
 return <button type="button" title={tooltip} aria-label={tooltip}
  aria-expanded={selected} className={'rack-tile rack-tone-'+tone+(list?' rack-tile-list':'')+(selected?' rack-tile-selected':'')}
  onClick={e=>onSelect(room,e.currentTarget)}>
  <span className="rack-tile-head">
   <strong className="rack-tile-number">{room.roomNumber}</strong>
   <span className="rack-tile-state"><Symbol size={14} aria-hidden="true"/><span>{stateLabel(tone)}</span></span>
  </span>
  <span className="rack-tile-type">{room.roomTypeName} · {room.floor===null?'Floor —':'Floor '+room.floor}</span>
  <span className="rack-tile-occupancy">
   {room.occupancy==='vacant'?'Vacant in PMS':room.occupancy==='due_for_checkout'?'Departure due':'Occupied'}
  </span>
  {stay&&<span className="rack-tile-stay">
   <strong>{stay.guestName??'Guest name unavailable'}</strong>
   <small>{readableDate(stay.checkIn)} – {readableDate(stay.checkOut)}</small>
  </span>}
  {(arrival||departure)&&<span className="rack-tile-event">
   {arrival?'Arrival today':''}{arrival&&departure?' · ':''}{departure?'Departure today':''}</span>}
  {problem&&tone!=='occupied'&&<span className="rack-tile-problem" title={problem}><AlertTriangle size={12} aria-hidden="true"/>{problem}</span>}
  <span className="rack-tile-bottom">
   <span className="rack-tile-quick-icons">
    <span aria-label={'PMS occupancy: '+room.occupancy} title={'PMS occupancy: '+room.occupancy}>
     {room.occupancy==='vacant'?<DoorOpen size={13}/>:<Users size={13}/>}</span>
    <span aria-label={'Housekeeping: '+room.cleaning.replaceAll('_',' ')} title={'Housekeeping: '+room.cleaning.replaceAll('_',' ')}>
     {room.cleaning==='ready'?<CheckCircle2 size={13}/>:<ClipboardCheck size={13}/>}</span>
    <span aria-label={'Inspection: '+(room.advisoryReady?'Current approved':'Not verified')}
     title={'Inspection: '+(room.advisoryReady?'Current approved':'Not verified')}>
     {tone==='blocked'?<ShieldAlert size={13}/>:room.advisoryReady?<CheckCircle2 size={13}/>:<Info size={13}/>}</span>
   </span>
   <span className="rack-tile-next">{next} <ArrowRight size={12} aria-hidden="true"/></span>
  </span>
  <span className="rack-tile-readable-status"><span>Cleaning: {room.cleaning.replaceAll('_',' ')}</span><span>Inspection: {room.advisoryReady?'Current':'Not verified'}</span></span>
 </button>;
}
type RoomRackDataArrivals=NonNullable<ReturnType<typeof useRoomRack>['data']>['data']['arrivals'];
