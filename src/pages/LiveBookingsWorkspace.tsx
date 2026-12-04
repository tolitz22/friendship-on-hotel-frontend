import {bookingSourceLabel,bookingSources,bookingSourceSchema} from '../api/bookingSource';
import {useEffect,useState} from 'react';
import {Link} from '@tanstack/react-router';
import {CalendarDays,CalendarX,ChevronLeft,ChevronRight,Plus,RefreshCw,Search,SlidersHorizontal,X} from 'lucide-react';
import type {LiveRecord,ReservationListFilter,BookingDateOptions} from '../api/liveReservations';
import {defaultBookingDates,useLiveReservationRecords} from '../api/liveReservations';
import {hotelToday} from '../features/reservations/calendarDate';
import {readableDate,readableDateTime} from '../lib/format';
import {QueryFeedback} from '../components/QueryFeedback';
import './CompactBookings.css';

type Pagination={page:number;perPage:number;total:number;totalPages:number};
type Props={
 dates:BookingDateOptions;onDates:(value:BookingDateOptions)=>void;
 rows:LiveRecord[];pagination:Pagination|undefined;
 isPending:boolean;isError:boolean;error:Error|null;isFetching:boolean;
 searching:boolean;search:string;filter:ReservationListFilter;page:number;
 canOperate:boolean;onSearch:(value:string)=>void;onFilter:(value:ReservationListFilter)=>void;
 onPage:(value:number)=>void;onClear:()=>void;onRefresh:()=>void;
 onOpen:(id:string)=>void;onNew:()=>void;
};
const statuses:[ReservationListFilter,string][]=[['all','All statuses'],['arrivals','Confirmed'],['in_house','Checked in'],['checked_out','Checked out'],['cancelled','Cancelled'],['no_show','No-show'],['needs_room','Needs room'],['completed','Completed']];
const stateName=(state:string|null)=>({confirmed:'Confirmed',checked_in:'Checked in',checked_out:'Checked out',cancelled:'Cancelled',no_show:'No-show',pending:'Pending'}[state as 'confirmed']??'Unknown');
const formatMoney=(minor:number,currency:string)=>new Intl.NumberFormat('en-PH',{style:'currency',currency}).format(minor/100);
const nights=(a:string,b:string)=>Math.max(0,(Date.parse(b+'T00:00:00Z')-Date.parse(a+'T00:00:00Z'))/86400000);
export function LiveBookingsWorkspace({rows,pagination,isPending,isError,error,isFetching,searching,search,filter,page,canOperate,onSearch,onFilter,onPage,onClear,onRefresh,onOpen,onNew,dates,onDates}:Props){
 const [showFilters,setShowFilters]=useState(false);
 const today=hotelToday();
 const todayOnly=dates.from===today&&dates.to===today;
 const noDates=!dates.from&&!dates.to;
 const active=filter==='in_house'&&noDates?'inhouse':filter==='arrivals'&&todayOnly&&dates.field==='check_in'?'arriving':filter==='in_house'&&todayOnly&&dates.field==='check_out'?'leaving':filter==='all'&&todayOnly&&dates.field==='created_at'?'new':filter==='all'&&noDates?'all':'custom';
 const tabs=[{id:'inhouse',label:'In house',filter:'in_house',field:'stay',today:false},{id:'arriving',label:'Arriving',filter:'arrivals',field:'check_in',today:true},{id:'leaving',label:'Leaving',filter:'in_house',field:'check_out',today:true},{id:'new',label:'New',filter:'all',field:'created_at',today:true},{id:'all',label:'All stays',filter:'all',field:'created_at',today:false}] as const;
 const [countSearch,setCountSearch]=useState(search.trim());
 useEffect(()=>{const timer=window.setTimeout(()=>setCountSearch(search.trim()),300);return ()=>window.clearTimeout(timer);},[search]);
 const countDates=(field:BookingDateOptions['field'],todayOnly=false):BookingDateOptions=>({...defaultBookingDates,source:dates.source,field,from:todayOnly?today:'',to:todayOnly?today:''});
 const inHouseCount=useLiveReservationRecords(1,countSearch,'in_house',countDates('stay'),true);
 const arrivalsCount=useLiveReservationRecords(1,countSearch,'arrivals',countDates('check_in',true),true);
 const leavingCount=useLiveReservationRecords(1,countSearch,'in_house',countDates('check_out',true),true);
 const newCount=useLiveReservationRecords(1,countSearch,'all',countDates('created_at',true),true);
 const allCount=useLiveReservationRecords(1,countSearch,'all',countDates('created_at'),true);
 const countQueries={inhouse:inHouseCount,arriving:arrivalsCount,leaving:leavingCount,new:newCount,all:allCount};
 const filtersActive=!!search||filter!=='all'||!!dates.from||!!dates.to||!!dates.source||dates.sortBy!=='created_at'||dates.direction!=='desc';
 const showAmounts=rows.some(r=>r.listOverview?.amounts!=null);
 return <section className="cb-workspace" aria-label="Bookings list">
  <div className="cb-toolbar">
   <div className="cb-tools">
    <label className="cb-search"><Search size={17}/><input type="search" aria-label="Search bookings" placeholder="Search bookings" value={search} onChange={e=>onSearch(e.target.value)}/>{search&&<button type="button" aria-label="Clear search" onClick={()=>onSearch('')}><X size={15}/></button>}</label>
    <button type="button" className={'btn-inline cb-filter-toggle'+(showFilters||filtersActive?' cb-filter-active':'')} aria-expanded={showFilters} aria-controls="booking-date-filters" aria-label="Booking filters" title="Filters" onClick={()=>setShowFilters(v=>!v)}><SlidersHorizontal size={17}/><span>Filters</span></button>
    <button type="button" className="btn-inline" title="Refresh bookings" aria-label="Refresh bookings" disabled={isFetching} onClick={()=>{onRefresh();Object.values(countQueries).forEach(q=>void q.refetch());}}><RefreshCw size={16}/></button>
    <Link to="/room-calendar" search={{date:today}} className="btn-inline" title="Room calendar" aria-label="Room calendar"><CalendarDays size={17}/><span>Calendar</span></Link>
    {canOperate&&<button type="button" className="btn-primary" onClick={onNew}><Plus size={16}/> New booking</button>}
   </div>
   <div className="cb-tabs" role="group" aria-label="Quick booking filters">
    {tabs.map(t=><button key={t.id} type="button" aria-pressed={active===t.id} className={active===t.id?'selected':''} onClick={()=>{onFilter(t.filter);onDates({...defaultBookingDates,source:dates.source,field:t.field,from:t.today?today:'',to:t.today?today:''});}}>{t.label}<small aria-label={countQueries[t.id].isSuccess?`${countQueries[t.id].data?.meta.total??0} bookings`:'Count unavailable'}>{search.trim()===countSearch&&countQueries[t.id].isSuccess?countQueries[t.id].data?.meta.total:'—'}</small></button>)}
   </div>
  </div>
  {showFilters&&<div className="cb-filters" id="booking-date-filters">
   <label>Status<select className="wizard-input" value={filter} onChange={e=>onFilter(e.target.value as ReservationListFilter)}>{statuses.map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
   <label>Date field<select className="wizard-input" value={dates.field} onChange={e=>onDates({...dates,field:e.target.value as BookingDateOptions['field']})}><option value="created_at">Created</option><option value="check_in">Check-in</option><option value="check_out">Check-out</option><option value="stay">Stay period</option><option value="updated_at">Updated</option></select></label>
   <label>From<input className="wizard-input" type="date" value={dates.from} max={dates.to||undefined} onChange={e=>onDates({...dates,from:e.target.value,to:dates.to&&e.target.value>dates.to?'':dates.to})}/></label>
   <label>To<input className="wizard-input" type="date" value={dates.to} min={dates.from||undefined} onChange={e=>onDates({...dates,to:e.target.value,from:dates.from&&e.target.value&&e.target.value<dates.from?'':dates.from})}/></label>
   <label>Source<select className="wizard-input" value={dates.source??''} onChange={e=>onDates({...dates,source:e.target.value?bookingSourceSchema.parse(e.target.value):undefined})}><option value="">All sources</option>{bookingSources.map(s=><option key={s} value={s}>{bookingSourceLabel(s)}</option>)}</select></label>
   <label>Sort by<select className="wizard-input" value={dates.sortBy+':'+dates.direction} onChange={e=>{const [sortBy,direction]=e.target.value.split(':');onDates({...dates,sortBy:sortBy as BookingDateOptions['sortBy'],direction:direction as BookingDateOptions['direction']});}}>{[['created_at','Created'],['check_in','Check-in'],['check_out','Check-out'],['updated_at','Updated']].flatMap(([v,l])=>['desc','asc'].map(d=><option key={v+':'+d} value={v+':'+d}>{l} · {d==='desc'?'latest':'earliest'}</option>))}</select></label>
   <button type="button" className="btn-inline" onClick={onClear}>Clear filters</button>
  </div>}
  <div className="cb-results" aria-busy={isPending||searching||isFetching}>
  <QueryFeedback loading={isPending||searching} error={error} onRetry={onRefresh}/>
  {!searching&&!isPending&&!isError&&rows.length===0&&<div className="cb-empty" role="status"><div className="cb-empty-icon"><CalendarX size={26}/></div><h3>{filtersActive?'No matching bookings':'No bookings yet'}</h3><p>{filtersActive?'Try another search or clear your filters.':'Bookings will appear here once they are created.'}</p>{filtersActive?<button className="btn-inline" type="button" onClick={onClear}>Clear filters</button>:canOperate?<button className="btn-primary" type="button" onClick={onNew}><Plus size={16}/> Create booking</button>:null}</div>}
  {!isPending&&!isError&&!searching&&rows.length>0&&<div className="cb-table-wrap"><table className="cb-table"><thead><tr><th>Guest</th><th>Rooms</th><th>Check-in</th><th className="cb-arrival-time">Arrival time</th><th>Check-out</th><th>Nights</th><th>Status</th>{showAmounts&&<><th className="cb-money">Total price</th><th className="cb-money">Recorded balance</th></>}<th>Booking ID</th><th>Created</th></tr></thead><tbody>
   {rows.map(r=>{
    const o=r.listOverview;
    const a=o?.checkIn??r.checkIn,b=o?.checkOut??r.checkOut;
    const rooms=o?.rooms??[{bookingId:r.id,number:r.assignedRoomNumber??null}];
    const extra=Math.max(0,(o?.registeredGuests??0)-1);
    const state=o?.mixedStatus?'mixed':r.lifecycleState==='confirmed'&&r.checkIn===today?'arriving':r.lifecycleState??'unknown';
    return <tr key={r.id} onClick={()=>onOpen(r.id)}>
     <td><button type="button" className="cb-guest" onClick={e=>{e.stopPropagation();onOpen(r.id);}}>{r.guestName?.trim()||'Guest unavailable'}{extra>0?' +'+extra:''}</button>{r.isComplimentary&&<small>Complimentary</small>}{!!o?.registeredGuests&&<small>{o.registeredGuests} registered {o.registeredGuests===1?'guest':'guests'}</small>}</td>
     <td data-label="Rooms"><div className="cb-rooms">{rooms.map(room=><span key={room.bookingId}>{room.number??'Unassigned'}</span>)}</div></td>
     <td data-label="Check-in">{readableDate(a)}</td><td className="cb-arrival-time">—</td><td data-label="Check-out">{readableDate(b)}</td><td data-label="Nights">{nights(a,b)}</td>
     <td data-label="Status"><span className="cb-state" data-state={state}>{state==='mixed'?'Needs review':state==='arriving'?'Arriving':stateName(r.lifecycleState)}</span></td>
     {showAmounts&&<><td className="cb-money" data-label="Total price">{o?.amounts?.map(m=><span key={m.currency}>{formatMoney(m.totalMinor,m.currency)}</span>)??'—'}</td><td className="cb-money" data-label="Recorded balance">{o?.amounts?.map(m=><span key={m.currency} className={m.balanceMinor>0?'cb-due':''}>{formatMoney(m.balanceMinor,m.currency)}{m.pendingMinor>0&&<small>Review pending</small>}</span>)??'—'}</td></>}
     <td className="cb-reference" data-label="Booking ID">{r.reference}</td><td data-label="Created">{readableDateTime(r.createdAt??r.createdDate)}</td>
    </tr>;
   })}</tbody></table></div>}
  {pagination&&pagination.total>0&&!searching&&!isPending&&!isError&&<div className="cb-footer"><small>{pagination.total} matching bookings{showAmounts?' · Recorded balances are provisional; pending receipts are not deducted.':''}</small>{pagination.totalPages>1&&<div><button type="button" className="btn-inline" aria-label="Previous page" disabled={page<=1} onClick={()=>onPage(page-1)}><ChevronLeft size={16}/></button><span>{page} / {Math.max(1,pagination.totalPages)}</span><button type="button" className="btn-inline" aria-label="Next page" disabled={page>=pagination.totalPages} onClick={()=>onPage(page+1)}><ChevronRight size={16}/></button></div>}</div>}
  </div>
 </section>;
}
