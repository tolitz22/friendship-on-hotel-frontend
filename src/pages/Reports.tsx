import {useQuery} from '@tanstack/react-query';
import {z} from 'zod';
import {Link} from '@tanstack/react-router';
import {dataMode} from '../api';
import type {ReactNode} from 'react';
import {hasReportAccess} from '../features/reports/reportAccess';
import {ComplimentaryAuthorizationPanel} from '../components/ComplimentaryAuthorizationPanel';
import {WebsiteConversionPanel} from '../components/WebsiteConversionPanel';
import {BookingChannelAnalyticsPanel} from '../components/BookingChannelAnalyticsPanel';
import {NightAuditReconciliationPanel} from '../components/NightAuditReconciliationPanel';
import {useMemo,useState} from 'react';
import {Activity,ArrowLeft,ArrowLeftRight,ArrowRight,ArrowUpDown,BedDouble,CalendarDays,CalendarX,ChartLine,ClipboardCheck,ContactRound,Download,FileBarChart,GitFork,Printer,RefreshCw,Search,ShoppingBag,Wallet,Wrench} from 'lucide-react';
import {useReports} from '../api/queries';
import {formatBillingMoney} from '../api/billing';
import {getJson} from '../api/http';
import {hotelPath} from '../api/session';
import {useHotelAuth} from '../components/AuthProvider';
import {DemoNotice,Heading,Panel} from '../components/ui';
import {QueryFeedback} from '../components/QueryFeedback';
import {addDays,dayHeading,hotelToday} from '../features/reservations/calendarDate';
import {isReportRange} from '../features/reports/reportMath';
import {currency,dateLabel,statusLabel} from '../lib/format';
import type {ReportMetrics} from '../api/types';
const peso=(value:number)=>currency({amountMinor:value,currency:'PHP'});
const initialToday=()=>hotelToday();
function csvEscape(value:string|number){const s=String(value);return /[",\n]/.test(s)?'"'+s.replaceAll('"','""')+'"':s;}
function reportCsv(data:ReportMetrics,from:string,to:string){
 const rows:(string|number)[][]=[
  ['Friendship On Hotel - SAMPLE REPORT'],['Date range',from,to],
  ['This is illustrative mock data. Booking value is not revenue. Folio totals are not period-scoped.'],
  [],['Metric','Value'],['Arrivals (date filtered)',data.totalArrivals],['Indicative booking value (PHP)',data.bookingValueMinor/100],
  ['Current occupied rooms (snapshot)',data.roomSnapshot.occupied],['Current total rooms (snapshot)',data.roomSnapshot.total],
  ['Folio payment total (ALL sample records PHP)',data.folios.paymentsMinor/100],
  [],['Status','Arriving reservation count'],...data.reservationsByStatus.map(item=>[item.status,item.count]),
  [],['Arrival day','Reservation count'],...data.arrivalsByDay.map(item=>[item.date,item.count])
 ];
 return rows.map(row=>row.map(csvEscape).join(',')).join('\r\n');
}
function Metric({title,value,subtitle,icon}:{title:string;value:string;subtitle:string;icon:ReactNode}){
 return <div className="report-metric"><div><span>{title}</span>{icon}</div><strong>{value}</strong><small>{subtitle}</small></div>;
}
export function Reports(){
 return dataMode==='api'?<LiveReports/>:<SampleReports/>;
}

const reportViews=[
 {id:'monthly',title:'Occupancy & rates',description:'Occupancy, ADR and RevPAR by business date.',icon:ChartLine,ready:true},
 {id:'channels',title:'Revenue by source',description:'What each booking source and direct channel brings in.',icon:GitFork,ready:true},
 {id:'operations',title:'Arrivals & departures',description:'Who checks in, who checks out, and which rooms turn over.',icon:ArrowLeftRight,ready:true},
 {id:'room-types',title:'Room type performance',description:'Room nights sold and revenue by room type.',icon:BedDouble,ready:true},
 {id:'finance',title:'Payments & balances',description:'Money in and out of your accounts, and what each reservation still owes.',icon:Wallet,ready:true},
 {id:'cancellations',title:'Cancellations & no-shows',description:'Cancelled bookings, missed arrivals and their financial impact.',icon:CalendarX,ready:true},
 {id:'extra-sales',title:'Extra sales',description:'Additional services and incidental charges sold at the front desk.',icon:ShoppingBag,ready:true},
 {id:'guest-statistics',title:'Guest statistics',description:'Registered guests and guest nights by nationality.',icon:FileBarChart,ready:true},
 {id:'guest-list',title:'Guest list',description:'Guest registration details and stay information.',icon:ContactRound,ready:false},
 {id:'booking-analytics',title:'Booking channel analytics',description:'Channel performance and booking value.',icon:GitFork,ready:true},
 {id:'website-conversion',title:'Website conversion',description:'Direct website booking activity.',icon:Activity,ready:true},
 {id:'complimentary',title:'Complimentary bookings',description:'Review complimentary booking authorizations.',icon:ClipboardCheck,ready:true},
 {id:'forecast',title:'Next 14 days',description:'Upcoming occupancy, arrivals, departures and remaining room availability.',icon:CalendarDays,ready:true},
] as const;

type ReportView=(typeof reportViews)[number]['id'];
const accessByView:Partial<Record<ReportView,string>>={
 monthly:'reports.occupancy_rates',channels:'reports.revenue_source',operations:'reports.arrivals_departures',
 'room-types':'reports.room_type',finance:'reports.reconciliation',forecast:'reports.forecast',
 'booking-analytics':'reports.channels','website-conversion':'reports.website_conversion',complimentary:'reports.complimentary',
};
function DatedReport({hotelId,kind}:{hotelId:string;kind:'complimentary'|'website-conversion'}){
 const [range,setRange]=useState(()=>({from:addDays(hotelToday(),-29),to:hotelToday()}));
 const valid=isReportRange(range.from,range.to);
 return <><div className="report-date-inputs"><label>From <input type="date" value={range.from} onChange={e=>setRange(r=>({...r,from:e.target.value}))}/></label><label>To <input type="date" value={range.to} onChange={e=>setRange(r=>({...r,to:e.target.value}))}/></label></div>
 {valid?(kind==='complimentary'?<ComplimentaryAuthorizationPanel hotelId={hotelId} from={range.from} to={range.to}/>:<WebsiteConversionPanel hotelId={hotelId} from={range.from} to={range.to}/>):<p role="alert">Choose a valid date range.</p>}</>;
}

function LiveReports(){
 const {hotelId,user}=useHotelAuth();
 const [view,setView]=useState<ReportView|null>(null);
 // Preserve the existing live-report access boundary; the report directory
 // must not expose administrative report data to additional staff roles.
 const admin=!!user?.hotels.some(hotel=>hotel.id===hotelId&&hotel.role==='admin');
 const membership=user?.hotels.find(h=>h.id===hotelId);
 const may=(key:string)=>hasReportAccess(membership?.role,membership?.permissions,key);
 const canExport=may('reports.export');
 const available=reportViews.filter(report=>admin||!!accessByView[report.id]&&may(accessByView[report.id]!));
 const selected=available.find(report=>report.id===view);

 if(!selected)return <>
  <Heading title="Reports" description="Choose a report to review your hotel's performance and operations."/>
  <section aria-label="Available reports" className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
   {available.map(report=>{
    const Icon=report.icon;
    return <button type="button" key={report.id} onClick={()=>setView(report.id)}
     aria-label={'View '+report.title+' report'}
     className="group relative isolate flex min-h-[196px] min-w-0 flex-col items-start overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 text-left text-[var(--text)] transition-colors hover:border-[var(--accent)] sm:p-6">
     <span className="mb-4 grid size-11 shrink-0 place-items-center rounded-lg bg-[var(--canvas)] text-[var(--muted)] group-hover:text-[var(--accent)]"><Icon size={21} aria-hidden="true"/></span>
     <h3 className="relative z-10 mb-2 text-base font-semibold">{report.title}</h3>
     <p className="relative z-10 mb-5 max-w-[95%] text-sm leading-relaxed text-[var(--muted)]">{report.description}</p>
     <span className="relative z-10 mt-auto inline-flex items-center gap-2 text-sm font-medium text-[var(--muted)] group-hover:text-[var(--accent)]">{report.ready?'View report':'Coming soon'} <ArrowRight size={15} aria-hidden="true"/></span>
     <Icon size={110} strokeWidth={1.15} aria-hidden="true" className="pointer-events-none absolute -bottom-6 -right-5 text-[var(--muted)] opacity-[0.055]"/>
    </button>;
   })}
  </section>
 </>;

 return <>
  <div className="mb-4 flex flex-wrap items-center gap-3">
   <button type="button" className="btn-inline inline-flex items-center gap-2" onClick={()=>setView(null)}><ArrowLeft size={15}/> All reports</button>
   {selected.id==='monthly'&&may('reports.physical_occupancy')&&<Link className="btn-inline" to="/occupancy-coverage">Physical occupancy report</Link>}
  </div>
  <Heading title={selected.title} description={selected.description}/>
  {!selected.ready&&<Panel title="Report not yet available"><p className="text-sm text-[var(--muted)]">This report is not implemented yet. No report figures are displayed until its data and reporting rules are available.</p></Panel>}
  {selected.id==='finance'&&(admin&&hotelId?<PaymentsBalancesReport key={hotelId} hotelId={hotelId}/>:<NightAuditReconciliationPanel key={hotelId}/>)}
  {hotelId&&selected.id==='operations'&&<FrontDeskActivityReport key={hotelId} hotelId={hotelId} canExport={canExport}/>}
  {hotelId&&selected.id==='monthly'&&<MonthlyPerformance key={hotelId} hotelId={hotelId} canExport={canExport}/>}
  {hotelId&&selected.id==='forecast'&&<BookingForecast key={hotelId} hotelId={hotelId}/>}
  {hotelId&&selected.id==='channels'&&<RevenueBySource key={hotelId} hotelId={hotelId} canExport={canExport} canAnalytics={may('reports.channels')}/>}
  {hotelId&&selected.id==='room-types'&&<RoomTypePerformance key={hotelId} hotelId={hotelId} canExport={canExport}/>}
  {admin&&hotelId&&selected.id==='cancellations'&&<CancellationsReport key={hotelId} hotelId={hotelId} canExport={canExport}/>}
  {admin&&hotelId&&selected.id==='extra-sales'&&<ExtraSalesReport key={hotelId} hotelId={hotelId} canExport={canExport}/>}
  {admin&&hotelId&&selected.id==='guest-statistics'&&<GuestStatisticsReport key={hotelId} hotelId={hotelId} canExport={canExport}/>}
  {hotelId&&selected.id==='booking-analytics'&&<BookingChannelAnalyticsPanel key={hotelId} hotelId={hotelId}/>}
  {hotelId&&(selected.id==='complimentary'||selected.id==='website-conversion')&&<DatedReport key={hotelId+selected.id} hotelId={hotelId} kind={selected.id}/>}
 </>;
}

const occupancyNightSchema=z.object({
 date:z.iso.date(),forecast:z.boolean(),sold:z.number().int().nonnegative(),
 blocked:z.number().int().nonnegative(),capacity:z.number().int().nonnegative(),
 roomRevenueMinor:z.number().int().nullable(),missingRateCount:z.number().int().nonnegative(),
});
const occupancyReportSchema=z.object({data:z.object({
 hotelId:z.string(),currency:z.string(),from:z.iso.date(),to:z.iso.date(),
 nights:z.array(occupancyNightSchema),scope:z.literal('operational_booking_nights_current_inventory_and_active_folio_room_charges'),
})});
type OccupancyNight=z.infer<typeof occupancyNightSchema>;
const occupancyPresets=['Last 7 days','Last 30 days','Last month','This month','Next month'] as const;
type OccupancyPreset=(typeof occupancyPresets)[number];
function occupancyRange(preset:OccupancyPreset,today:string){
 const monthOffset=(offset:number)=>{
  const [year,month]=today.split('-').map(Number);
  return new Date(Date.UTC(year!,month!-1+offset,1)).toISOString().slice(0,10);
 };
 if(preset==='Last 7 days'||preset==='Last 30 days')return {from:addDays(today,preset==='Last 7 days'?-6:-29),to:today};
 const offset=preset==='Last month'?-1:preset==='Next month'?1:0;
 return {from:monthOffset(offset),to:addDays(monthOffset(offset+1),-1)};
}
const occupancyRatio=(numerator:number|null,denominator:number)=>numerator===null||denominator<=0?null:numerator/denominator;
const occupancyColumns=[
 ['date','Night'],['sold','Sold'],['blocked','Blocked'],['capacity','Capacity'],
 ['occupancy','Occupancy'],['revenue','Room revenue'],['adr','ADR'],['revpar','RevPAR'],
] as const;
type OccupancySort=(typeof occupancyColumns)[number][0];
function occupancyValue(row:OccupancyNight,key:OccupancySort):string|number|null{
 switch(key){
  case 'occupancy':return occupancyRatio(row.sold*100,row.capacity);
  case 'revenue':return row.roomRevenueMinor;
  case 'adr':return occupancyRatio(row.roomRevenueMinor,row.sold);
  case 'revpar':return occupancyRatio(row.roomRevenueMinor,row.capacity);
  default:return row[key];
 }
}
function MonthlyPerformance({hotelId,canExport}:{hotelId:string;canExport:boolean}){
 const today=hotelToday();
 const [range,setRange]=useState(()=>occupancyRange('Last 30 days',today));
 const {from,to}=range;
 const [sort,setSort]=useState<{key:OccupancySort;descending:boolean}>({key:'date',descending:false});
 const valid=z.iso.date().safeParse(from).success&&z.iso.date().safeParse(to).success&&from<=to&&to<=addDays(from,92);
 const report=useQuery({
  queryKey:['live','occupancy-rates',hotelId,from,to],enabled:valid,retry:false,
  queryFn:async()=>{
   const {data}=occupancyReportSchema.parse(await getJson<unknown>(hotelPath('/reports/occupancy-rates'),{from,to}));
   if(data.hotelId!==hotelId||data.from!==from||data.to!==to||!data.nights.length||
    data.nights[0]?.date!==from||data.nights.at(-1)?.date!==to||
    data.nights.some((night,index)=>night.date!==addDays(from,index)))
    throw new Error('Report does not match selected property and dates.');
   return data;
  },
 });
 const data=valid&&!report.isError?report.data:undefined;
 const nights=data?.nights??[];
 const sold=nights.reduce((sum,night)=>sum+night.sold,0);
 const capacity=nights.reduce((sum,night)=>sum+night.capacity,0);
 const revenue=nights.some(night=>night.roomRevenueMinor===null)?null:nights.reduce((sum,night)=>sum+(night.roomRevenueMinor??0),0);
 const missing=nights.reduce((sum,night)=>sum+night.missingRateCount,0);
 const forecastDays=nights.filter(night=>night.forecast).length;
 const money=(amount:number|null)=>amount===null?'—':new Intl.NumberFormat('en-PH',{style:'currency',currency:data?.currency??'PHP'}).format(amount/100);
 const pct=(amount:number|null)=>amount===null?'—':amount.toFixed(1)+'%';
 const ordered=[...nights].sort((a,b)=>{
  const av=occupancyValue(a,sort.key),bv=occupancyValue(b,sort.key);
  if(av===null||bv===null)return av===bv?0:av===null?1:-1;
  const comparison=typeof av==='string'?av.localeCompare(String(bv)):Number(av)-Number(bv);
  return sort.descending?-comparison:comparison;
 });
 const axisMax=Math.max(100,Math.ceil(Math.max(0,...nights.map(n=>occupancyRatio(n.sold*100,n.capacity)??0))/100)*100);
 const labelEvery=Math.max(1,Math.ceil(nights.length/15));
 const download=()=>{
  if(!canExport||!data)return;
  const rows:(string|number)[][]=[
   ['Occupancy & rates - operational booking report'],['Hotel',data.hotelId],['Currency',data.currency],['From',from,'To',to],
   ['Current inventory and active accommodation charges; not audited revenue or physical occupancy.'],
   ['Night','Scope','Sold','Blocked','Capacity','Occupancy %','Room revenue','ADR','RevPAR'],
   ...ordered.map(night=>[night.date,night.forecast?'Forecast':'Recorded stay',night.sold,night.blocked,night.capacity,
    occupancyRatio(night.sold*100,night.capacity)??'Unavailable',
    ...(['revenue','adr','revpar'] as const).map(key=>{const value=occupancyValue(night,key);return typeof value==='number'?(value/100).toFixed(2):'Unavailable';})]),
  ];
  const url=URL.createObjectURL(new Blob(['\uFEFF'+rows.map(row=>row.map(csvEscape).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}));
  const anchor=document.createElement('a');anchor.href=url;anchor.download='occupancy-rates-'+from+'-'+to+'.csv';anchor.click();URL.revokeObjectURL(url);
 };
 return <div className="grid min-w-0 gap-5">
  <div className="flex flex-wrap items-center gap-2 print:hidden">
   <div className="flex flex-wrap items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-1" role="group" aria-label="Date presets">
    {occupancyPresets.map(preset=>{
     const dates=occupancyRange(preset,today);
     const selected=from===dates.from&&to===dates.to;
     return <button key={preset} type="button" aria-pressed={selected} onClick={()=>setRange(dates)}
      className={'rounded-md px-3 py-2 text-xs font-medium '+(selected?'bg-[var(--accent)] text-black':'text-[var(--muted)] hover:bg-[var(--canvas)]')}>{preset}</button>;
    })}
   </div>
   <div className="report-date-inputs">
    <label><span className="sr-only">From</span><input aria-label="From" type="date" value={from} onChange={event=>setRange(previous=>({...previous,from:event.target.value}))}/></label>
    <span className="self-center text-[var(--muted)]">–</span>
    <label><span className="sr-only">To</span><input aria-label="To" type="date" value={to} onChange={event=>setRange(previous=>({...previous,to:event.target.value}))}/></label>
   </div>
   <div className="ml-auto flex gap-2">
    <button type="button" className="icon-btn" title="Refresh report" aria-label="Refresh report" disabled={!valid||report.isFetching} onClick={()=>void report.refetch()}><RefreshCw size={16}/></button>
    <button type="button" className="icon-btn" title="Export CSV" aria-label="Export CSV" disabled={!canExport||!data} onClick={download}><Download size={16}/></button>
    <button type="button" className="icon-btn" title="Print report" aria-label="Print report" disabled={!canExport||!data} onClick={()=>window.print()}><Printer size={16}/></button>
   </div>
  </div>
  {!valid?<p role="alert" className="report-error">Choose a valid inclusive date range of up to 93 nights.</p>:<QueryFeedback loading={report.isPending} error={report.error} onRetry={()=>void report.refetch()}/>}
  {data&&<>
   <section aria-label="Occupancy and rates summary" className="grid grid-cols-1 overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--border)] gap-px sm:grid-cols-2 xl:grid-cols-4">
    {[
     {title:'Occupancy',value:pct(occupancyRatio(sold*100,capacity)),detail:sold+' of '+capacity+' sellable room nights'},
     {title:'Room revenue',value:money(revenue),detail:'Accommodation charges only; extras excluded'},
     {title:'ADR',value:money(occupancyRatio(revenue,sold)),detail:'Average charge per sold room night'},
     {title:'RevPAR',value:money(occupancyRatio(revenue,capacity)),detail:'Room charges per available room night'},
    ].map(metric=><div key={metric.title} className="min-w-0 bg-[var(--surface)] p-5">
     <p className="text-xs text-[var(--muted)]">{metric.title}</p>
     <p className="my-2 break-words text-2xl font-semibold tabular-nums">{metric.value}</p>
     <p className="text-xs text-[var(--muted)]">{metric.detail}</p>
    </div>)}
   </section>
   <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--muted)]">
    <span>{from} – {to} · {nights.length} nights · {forecastDays} forecast nights included</span>
    <span>{missing>0?missing+' room-night rates are unavailable. Revenue totals are withheld.':'Operational booking figures, not audited revenue.'}</span>
   </div>
   <Panel title="Occupancy by night">
    <div className="flex flex-wrap justify-end gap-4 text-xs text-[var(--muted)]">
     <span className="inline-flex items-center gap-1"><span className="size-2.5 rounded-sm bg-[var(--accent)]"/> Recorded stays</span>
     <span className="inline-flex items-center gap-1"><span className="size-2.5 rounded-sm bg-[var(--accent)] opacity-40"/> Forecast</span>
    </div>
    <div className="overflow-x-auto pb-1">
     <div className="relative flex h-60 min-w-[460px] gap-2 pt-4 pb-9" role="img" aria-label="Nightly booking occupancy. Exact values are in the table below.">
      <div className="relative w-11 shrink-0 text-[10px] text-[var(--muted)]">
       {[0,1,2,3,4].map(tick=><span key={tick} className="absolute right-1 -translate-y-1/2" style={{top:(tick*25)+'%'}}>{axisMax*(4-tick)/4}%</span>)}
      </div>
      <div className="relative flex flex-1 items-end gap-px border-b border-[var(--border)]">
       {[0,1,2,3].map(tick=><div key={tick} className="pointer-events-none absolute inset-x-0 border-t border-[var(--border)]" style={{top:(tick*25)+'%'}}/>)}
       {nights.map((night,index)=>{
        const value=occupancyRatio(night.sold*100,night.capacity);
        return <div key={night.date} className="relative flex h-full min-w-0 flex-1 items-end justify-center" title={dayHeading(night.date)+': '+pct(value)+(night.forecast?' (forecast)':'')}>
         {value!==null&&<div className={'relative w-[70%] max-w-10 rounded-t-sm bg-[var(--accent)] '+(night.forecast?'opacity-40':'')} style={{height:(value/axisMax*100)+'%'}}/>}
         {(index%labelEvery===0||index===nights.length-1)&&<span className="absolute top-full mt-2 whitespace-nowrap text-[10px] text-[var(--muted)]">{night.date.slice(5)}</span>}
        </div>;
       })}
      </div>
     </div>
    </div>
   </Panel>
   <section className="overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)]" aria-label="Nightly occupancy details">
    <div className="table-scroll">
     <table className="min-w-[760px]">
      <thead><tr>{occupancyColumns.map(([key,label])=><th key={key} scope="col" aria-sort={sort.key===key?(sort.descending?'descending':'ascending'):'none'}>
       <button type="button" className={'flex w-full items-center gap-1 '+(key==='date'?'justify-start':'justify-end')} onClick={()=>setSort(previous=>({key,descending:previous.key===key?!previous.descending:false}))}>{label}<ArrowUpDown size={12}/></button>
      </th>)}</tr></thead>
      <tbody>{ordered.map(night=><tr key={night.date}>
       <th scope="row" className="!bg-transparent !font-medium !text-[var(--text)]">{dayHeading(night.date)}{night.forecast&&<span className="ml-2 text-[10px] font-normal text-[var(--muted)]">Forecast</span>}</th>
       <td className="text-right tabular-nums">{night.sold}</td>
       <td className="text-right tabular-nums">{night.blocked}</td>
       <td className="text-right tabular-nums">{night.capacity}</td>
       <td className="text-right tabular-nums">{pct(occupancyRatio(night.sold*100,night.capacity))}</td>
       <td className="text-right tabular-nums">{money(night.roomRevenueMinor)}</td>
       <td className="text-right tabular-nums">{money(occupancyRatio(night.roomRevenueMinor,night.sold))}</td>
       <td className="text-right tabular-nums">{money(occupancyRatio(night.roomRevenueMinor,night.capacity))}</td>
      </tr>)}</tbody>
     </table>
    </div>
   </section>
   <p className="text-xs leading-relaxed text-[var(--muted)]">Past nights use checked-in and checked-out booking date ranges. Today and later use confirmed and checked-in bookings and are forecasts. Capacity is current registered rooms less currently active dated blocks; historical inventory changes are not reconstructed. Complimentary nights count toward occupancy. Room revenue here means active nightly folio accommodation charges, not cash receipts or recognized ledger revenue. Missing charges or zero denominators are shown as unavailable. Summary rates are weighted by total room nights, not averages of daily percentages.</p>
  </>}
 </div>;
}

const sourceRevenueSchema=z.object({data:z.object({
 hotelId:z.string(),currency:z.string().regex(/^[A-Z]{3}$/),from:z.iso.date(),to:z.iso.date(),
 basis:z.enum(['stay','booking']),bookings:z.number().int().nonnegative(),extrasAvailable:z.boolean(),
 scope:z.literal('operational_accommodation_and_recorded_incidental_charges'),
 sources:z.array(z.object({
  source:z.string(),bookings:z.number().int().nonnegative(),unitNights:z.number().int().nonnegative(),
  forecastNights:z.number().int().nonnegative(),roomRevenueMinor:z.number().int().nullable(),
  extrasRevenueMinor:z.number().int().nullable(),missingRateCount:z.number().int().nonnegative(),
 })),
})});
type SourceRevenueRow=z.infer<typeof sourceRevenueSchema>['data']['sources'][number];
const sourceRevenueColumns=[['source','Source'],['bookings','Bookings'],['unitNights','Unit nights'],
 ['room','Room revenue'],['extras','Extras'],['total','Total'],['adr','ADR'],['share','Share']] as const;
type SourceRevenueSort=(typeof sourceRevenueColumns)[number][0];
const sourceNames:Record<string,string>={direct:'Direct',walk_in:'Walk-in',website:'Website',ota:'OTA',
 agoda:'Agoda',booking_com:'Booking.com',airbnb:'Airbnb',phone:'Phone',email:'Email',facebook:'Facebook',
 unknown:'Unknown',other:'Other'};
const sourceName=(source:string)=>Object.prototype.hasOwnProperty.call(sourceNames,source)
 ?sourceNames[source]!:source.replace(/[_-]+/g,' ').replace(/\b\w/g,letter=>letter.toUpperCase());
const addRevenue=(a:number|null,b:number|null)=>a===null||b===null?null:a+b;
function sourceRevenueValue(row:SourceRevenueRow,key:SourceRevenueSort,total:number|null):string|number|null{
 switch(key){
  case 'source':return sourceName(row.source);
  case 'room':return row.roomRevenueMinor;
  case 'extras':return row.extrasRevenueMinor;
  case 'total':return addRevenue(row.roomRevenueMinor,row.extrasRevenueMinor);
  case 'adr':return occupancyRatio(row.roomRevenueMinor,row.unitNights);
  case 'share':{const amount=addRevenue(row.roomRevenueMinor,row.extrasRevenueMinor);return total===null||amount===null?null:occupancyRatio(amount*100,total);}
  default:return row[key];
 }
}
function RevenueBySource({hotelId,canExport,canAnalytics}:{hotelId:string;canExport:boolean;canAnalytics:boolean}){
 const today=hotelToday();
 const [range,setRange]=useState(()=>occupancyRange('Last 30 days',today));
 const [basis,setBasis]=useState<'stay'|'booking'>('stay');
 const [advanced,setAdvanced]=useState(false);
 const [sort,setSort]=useState<{key:SourceRevenueSort;descending:boolean}>({key:'total',descending:true});
 const {from,to}=range;
 const valid=z.iso.date().safeParse(from).success&&z.iso.date().safeParse(to).success&&from<=to&&to<=addDays(from,92);
 const report=useQuery({
  queryKey:['live','revenue-by-source',hotelId,basis,from,to],enabled:valid,retry:false,
  queryFn:async()=>{
   const {data}=sourceRevenueSchema.parse(await getJson<unknown>(hotelPath('/reports/revenue-by-source'),{from,to,basis}));
   if(data.hotelId!==hotelId||data.from!==from||data.to!==to||data.basis!==basis)
    throw new Error('Report does not match the selected property or dates.');
   return data;
  },
 });
 const data=valid&&!report.isError?report.data:undefined;
 const rows=data?.sources??[];
 const room=rows.reduce<number|null>((sum,row)=>addRevenue(sum,row.roomRevenueMinor),0);
 const extras=data?.extrasAvailable?rows.reduce<number|null>((sum,row)=>addRevenue(sum,row.extrasRevenueMinor),0):null;
 const total=addRevenue(room,extras);
 const nights=rows.reduce((sum,row)=>sum+row.unitNights,0);
 const forecast=rows.reduce((sum,row)=>sum+row.forecastNights,0);
 const missing=rows.reduce((sum,row)=>sum+row.missingRateCount,0);
 const money=(amount:number|null)=>amount===null?'—':new Intl.NumberFormat('en-PH',{style:'currency',currency:data?.currency??'PHP'}).format(amount/100);
 const ordered=[...rows].sort((a,b)=>{
  const av=sourceRevenueValue(a,sort.key,total),bv=sourceRevenueValue(b,sort.key,total);
  if(av===null||bv===null)return av===bv?0:av===null?1:-1;
  const comparison=typeof av==='string'?av.localeCompare(String(bv)):Number(av)-Number(bv);
  return sort.descending?-comparison:comparison;
 });
 const display=(row:SourceRevenueRow,key:SourceRevenueSort)=>{
  const value=sourceRevenueValue(row,key,total);
  if(value===null)return '—';
  if(typeof value==='string')return value;
  if(key==='bookings'||key==='unitNights')return value.toLocaleString('en-PH');
  if(key==='share')return value.toFixed(1)+'%';
  return money(value);
 };
 const exportCsv=()=>{
  if(!canExport||!data)return;
  const safeText=(value:string)=>/^[=+\-@\t\r\n]/.test(value.trimStart())?"'"+value:value;
  const records:(string|number)[][]=[
   ['Revenue by source - operational charges'],['Hotel',data.hotelId],['Currency',data.currency],
   ['Date basis',basis==='stay'?'Stay date':'Booking date'],['From',from,'To',to],
   ['Forecast room nights',forecast],['Not audited revenue or cash receipts; extras use charge-recorded date in stay mode.'],
   sourceRevenueColumns.map(([,label])=>label),
   ...ordered.map(row=>sourceRevenueColumns.map(([key])=>{
    const value=sourceRevenueValue(row,key,total);
    if(value===null)return 'Unavailable';
    if(typeof value==='string')return safeText(value);
    if(key==='bookings'||key==='unitNights')return value;
    return key==='share'?value.toFixed(2):(value/100).toFixed(2);
   })),
  ];
  const url=URL.createObjectURL(new Blob(['\uFEFF'+records.map(row=>row.map(csvEscape).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}));
  const anchor=document.createElement('a');anchor.href=url;anchor.download='revenue-by-source-'+basis+'-'+from+'-'+to+'.csv';anchor.click();URL.revokeObjectURL(url);
 };
 return <div className="grid min-w-0 gap-5">
  <div className="flex flex-wrap items-center gap-2">
   <label className="flex items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs">
    <span className="sr-only">Date basis</span>
    <select aria-label="Date basis" value={basis} className="bg-[var(--surface)] text-[var(--text)]" onChange={event=>setBasis(event.target.value==='booking'?'booking':'stay')}>
     <option value="stay">Stay date</option><option value="booking">Booking date</option>
    </select>
   </label>
   <div className="flex flex-wrap items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-1" role="group" aria-label="Date presets">
    {occupancyPresets.map(preset=>{
     const dates=occupancyRange(preset,today),selected=from===dates.from&&to===dates.to;
     return <button type="button" key={preset} aria-pressed={selected} onClick={()=>setRange(dates)}
      className={'rounded-md px-3 py-2 text-xs font-medium '+(selected?'bg-[var(--accent)] text-black':'text-[var(--muted)] hover:bg-[var(--canvas)]')}>{preset}</button>;
    })}
   </div>
   <div className="report-date-inputs">
    <label><span className="sr-only">From</span><input aria-label="From" type="date" value={from} onChange={event=>setRange(previous=>({...previous,from:event.target.value}))}/></label>
    <span className="self-center text-[var(--muted)]">–</span>
    <label><span className="sr-only">To</span><input aria-label="To" type="date" value={to} onChange={event=>setRange(previous=>({...previous,to:event.target.value}))}/></label>
   </div>
   <div className="ml-auto flex gap-2">
    <button type="button" className="icon-btn" title="Refresh report" aria-label="Refresh report" disabled={!valid||report.isFetching} onClick={()=>void report.refetch()}><RefreshCw size={16}/></button>
    <button type="button" className="icon-btn" title="Export CSV" aria-label="Export CSV" disabled={!canExport||!data} onClick={exportCsv}><Download size={16}/></button>
   </div>
  </div>
  {!valid?<p role="alert" className="report-error">Choose a valid inclusive date range of up to 93 days.</p>:<QueryFeedback loading={report.isPending} error={report.error} onRetry={()=>void report.refetch()}/>}
  {data&&<>
   <section aria-label="Revenue by source summary" className="grid grid-cols-1 overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--border)] gap-px sm:grid-cols-2 xl:grid-cols-4">
    {[
     {title:'Total revenue',value:money(total),detail:'Accommodation and extras together'},
     {title:'Room revenue',value:money(room),detail:nights+' unit nights sold'},
     {title:'Extras revenue',value:money(extras),detail:basis==='stay'?'Charges recorded in the range':'Charges for selected bookings'},
     {title:'Bookings',value:data.bookings.toLocaleString('en-PH'),detail:basis==='stay'?'With at least one eligible night in the range':'Created in the range with eligible nights'},
    ].map(metric=><div key={metric.title} className="min-w-0 bg-[var(--surface)] p-5">
     <p className="text-xs text-[var(--muted)]">{metric.title}</p>
     <p className="my-2 break-words text-2xl font-semibold tabular-nums">{metric.value}</p>
     <p className="text-xs text-[var(--muted)]">{metric.detail}</p>
    </div>)}
   </section>
   {(forecast>0||missing>0||extras===null)&&<p role="status" className="text-xs leading-relaxed text-[var(--muted)]">
    {forecast>0&&<span>{forecast} forecast room nights included. </span>}
    {missing>0&&<span>{missing} nightly rates are missing or currency-mismatched; affected totals are unavailable. </span>}
    {extras===null&&<span>Extras reporting is incomplete or unavailable.</span>}
   </p>}
   <section className="overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)]" aria-label="Revenue breakdown by source">
    <div className="table-scroll"><table className="min-w-[820px]">
     <thead><tr>{sourceRevenueColumns.map(([key,label])=><th scope="col" key={key} aria-sort={sort.key===key?(sort.descending?'descending':'ascending'):'none'}>
      <button type="button" className={'flex w-full items-center gap-1 '+(key==='source'?'justify-start':'justify-end')}
       onClick={()=>setSort(previous=>({key,descending:previous.key===key?!previous.descending:key!=='source'}))}>{label}<ArrowUpDown size={12}/></button>
     </th>)}</tr></thead>
     <tbody>{ordered.length===0?<tr><td colSpan={8} className="py-8 text-center text-[var(--muted)]">No matching bookings or extras in this date range.</td></tr>:ordered.map(row=><tr key={row.source}>
      <th scope="row" className="!bg-transparent !font-medium !text-[var(--text)]">{sourceName(row.source)}</th>
      {sourceRevenueColumns.slice(1).map(([key])=><td key={key} className="text-right tabular-nums">{display(row,key)}</td>)}
     </tr>)}</tbody>
    </table></div>
   </section>
   <p className="text-xs leading-relaxed text-[var(--muted)]">Operational accommodation and recorded incidental charges, not recognized accounting revenue or cash receipts. Stay date clips room nights to the selected range and uses the recorded charge date for extras (delivery dates are not captured). Booking date uses the creation cohort and its eligible stay nights and extras. Cancelled and no-show bookings are excluded. Multi-room bookings count once overall; mixed-source groups can appear under multiple sources. ADR uses room revenue divided by unit nights; share uses total revenue across sources. General adjustments and refunds are not classified as extras.</p>
  </>}
  <div>
   <button type="button" className="btn-inline" disabled={!canAnalytics} aria-expanded={advanced} onClick={()=>setAdvanced(value=>!value)}>{advanced?'Hide':'Show'} booking channel analytics</button>
  </div>
  {canAnalytics&&advanced&&<BookingChannelAnalyticsPanel key={hotelId} hotelId={hotelId}/>}
 </div>;
}

const roomTypePerformanceSchema=z.object({data:z.object({
 hotelId:z.string(),currency:z.string().regex(/^[A-Z]{3}$/),from:z.iso.date(),to:z.iso.date(),
 basis:z.enum(['stay','booking']),scope:z.literal('operational_room_type_nights_and_active_folio_room_charges'),
 roomTypes:z.array(z.object({
  roomTypeId:z.string(),roomTypeName:z.string(),sold:z.number().int().nonnegative(),
  available:z.number().int().nonnegative().nullable(),forecastNights:z.number().int().nonnegative(),
  roomRevenueMinor:z.number().int().nullable(),missingRateCount:z.number().int().nonnegative(),
 })),
})});
type RoomTypePerformanceRow=z.infer<typeof roomTypePerformanceSchema>['data']['roomTypes'][number];
const roomTypeColumns=[['roomTypeName','Room type'],['sold','Unit nights sold'],['available','Available'],
 ['occupancy','Occupancy'],['revenue','Room revenue'],['adr','ADR'],['revpar','RevPAR'],['share','Share']] as const;
type RoomTypeSort=(typeof roomTypeColumns)[number][0];
function roomTypeValue(row:RoomTypePerformanceRow,key:RoomTypeSort,total:number|null):string|number|null{
 switch(key){
  case 'occupancy':return row.available===null?null:occupancyRatio(row.sold*100,row.available);
  case 'revenue':return row.roomRevenueMinor;
  case 'adr':return occupancyRatio(row.roomRevenueMinor,row.sold);
  case 'revpar':return row.available===null?null:occupancyRatio(row.roomRevenueMinor,row.available);
  case 'share':return row.roomRevenueMinor===null||total===null?null:occupancyRatio(row.roomRevenueMinor*100,total);
  default:return row[key];
 }
}
function RoomTypePerformance({hotelId,canExport}:{hotelId:string;canExport:boolean}){
 const today=hotelToday();
 const [range,setRange]=useState(()=>occupancyRange('Last 30 days',today));
 const [basis,setBasis]=useState<'stay'|'booking'>('stay');
 const [sort,setSort]=useState<{key:RoomTypeSort;descending:boolean}>({key:'roomTypeName',descending:false});
 const {from,to}=range;
 const valid=z.iso.date().safeParse(from).success&&z.iso.date().safeParse(to).success&&from<=to&&to<=addDays(from,92);
 const report=useQuery({
  queryKey:['live','room-type-performance',hotelId,basis,from,to],enabled:valid,retry:false,
  queryFn:async()=>{
   const {data}=roomTypePerformanceSchema.parse(await getJson<unknown>(hotelPath('/reports/room-type-performance'),{from,to,basis}));
   if(data.hotelId!==hotelId||data.from!==from||data.to!==to||data.basis!==basis)
    throw new Error('Report does not match selected property or dates.');
   return data;
  },
 });
 const data=valid&&!report.isError?report.data:undefined;
 const rows=data?.roomTypes??[];
 const sold=rows.reduce((sum,row)=>sum+row.sold,0);
 const available=basis==='stay'?rows.reduce<number|null>((sum,row)=>addRevenue(sum,row.available),0):null;
 const total=rows.reduce<number|null>((sum,row)=>addRevenue(sum,row.roomRevenueMinor),0);
 const forecast=rows.reduce((sum,row)=>sum+row.forecastNights,0);
 const missing=rows.reduce((sum,row)=>sum+row.missingRateCount,0);
 const ranked=rows.flatMap(row=>row.available!==null&&row.available>0?[{name:row.roomTypeName,occupancy:row.sold*100/row.available}]:[])
  .sort((a,b)=>b.occupancy-a.occupancy||a.name.localeCompare(b.name));
 const highest=ranked[0];
 const leaders=highest?ranked.filter(row=>row.occupancy===highest.occupancy).map(row=>row.name).join(', '):'Not available';
 const money=(amount:number|null)=>amount===null?'—':new Intl.NumberFormat('en-PH',{style:'currency',currency:data?.currency??'PHP'}).format(amount/100);
 const pct=(amount:number|null)=>amount===null?'—':amount.toFixed(1)+'%';
 const ordered=[...rows].sort((a,b)=>{
  const av=roomTypeValue(a,sort.key,total),bv=roomTypeValue(b,sort.key,total);
  if(av===null||bv===null)return av===bv?0:av===null?1:-1;
  const comparison=typeof av==='string'?av.localeCompare(String(bv)):Number(av)-Number(bv);
  return sort.descending?-comparison:comparison;
 });
 const display=(row:RoomTypePerformanceRow,key:RoomTypeSort)=>{
  const value=roomTypeValue(row,key,total);
  if(value===null)return '—';
  if(typeof value==='string')return value;
  if(key==='sold'||key==='available')return value.toLocaleString('en-PH');
  if(key==='occupancy'||key==='share')return pct(value);
  return money(value);
 };
 const exportCsv=()=>{
  if(!canExport||!data)return;
  const safe=(value:string)=>/^[=+\-@\t\r\n]/.test(value.trimStart())?"'"+value:value;
  const records:(string|number)[][]=[
   ['Room type performance - operational charges'],['Hotel',data.hotelId],['Currency',data.currency],
   ['Date basis',basis==='stay'?'Stay date':'Booking date'],['From',from,'To',to],
   ['Forecast room nights',forecast],['Current inventory and active room charges; not audited revenue or physical occupancy.'],
   roomTypeColumns.map(([,label])=>label),
   ...ordered.map(row=>roomTypeColumns.map(([key])=>{
    const value=roomTypeValue(row,key,total);
    if(value===null)return 'Unavailable';
    if(typeof value==='string')return safe(value);
    if(key==='sold'||key==='available')return value;
    return key==='occupancy'||key==='share'?value.toFixed(2):(value/100).toFixed(2);
   })),
  ];
  const url=URL.createObjectURL(new Blob(['\uFEFF'+records.map(row=>row.map(csvEscape).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}));
  const anchor=document.createElement('a');anchor.href=url;anchor.download='room-type-performance-'+basis+'-'+from+'-'+to+'.csv';anchor.click();URL.revokeObjectURL(url);
 };
 return <div className="grid min-w-0 gap-5">
  <div className="flex flex-wrap items-center gap-2 print:hidden">
   <label className="flex items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs">
    <span className="sr-only">Date basis</span>
    <select aria-label="Date basis" value={basis} className="bg-[var(--surface)] text-[var(--text)]" onChange={event=>setBasis(event.target.value==='booking'?'booking':'stay')}>
     <option value="stay">Stay date</option><option value="booking">Booking date</option>
    </select>
   </label>
   <div className="flex flex-wrap items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-1" role="group" aria-label="Date presets">
    {occupancyPresets.map(preset=>{
     const dates=occupancyRange(preset,today),selected=from===dates.from&&to===dates.to;
     return <button type="button" key={preset} aria-pressed={selected} onClick={()=>setRange(dates)}
      className={'rounded-md px-3 py-2 text-xs font-medium '+(selected?'bg-[var(--accent)] text-black':'text-[var(--muted)] hover:bg-[var(--canvas)]')}>{preset}</button>;
    })}
   </div>
   <div className="report-date-inputs">
    <label><span className="sr-only">From</span><input aria-label="From" type="date" value={from} onChange={event=>setRange(previous=>({...previous,from:event.target.value}))}/></label>
    <span className="self-center text-[var(--muted)]">–</span>
    <label><span className="sr-only">To</span><input aria-label="To" type="date" value={to} onChange={event=>setRange(previous=>({...previous,to:event.target.value}))}/></label>
   </div>
   <div className="ml-auto flex gap-2">
    <button type="button" className="icon-btn" title="Refresh report" aria-label="Refresh report" disabled={!valid||report.isFetching} onClick={()=>void report.refetch()}><RefreshCw size={16}/></button>
    <button type="button" className="icon-btn" title="Export CSV" aria-label="Export CSV" disabled={!canExport||!data} onClick={exportCsv}><Download size={16}/></button>
    <button type="button" className="icon-btn" title="Print report" aria-label="Print report" disabled={!canExport||!data} onClick={()=>window.print()}><Printer size={16}/></button>
   </div>
  </div>
  {!valid?<p role="alert" className="report-error">Choose a valid inclusive date range of up to 93 days.</p>:<QueryFeedback loading={report.isPending} error={report.error} onRetry={()=>void report.refetch()}/>}
  {data&&<>
   <section aria-label="Room type performance summary" className="grid grid-cols-1 overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--border)] gap-px sm:grid-cols-2 xl:grid-cols-4">
    {[
     {title:'Occupancy',value:pct(available===null?null:occupancyRatio(sold*100,available)),detail:available===null?sold+' room nights; capacity unavailable':sold+' of '+available+' unit nights sold'},
     {title:'Room revenue',value:money(total),detail:'Across every room type'},
     {title:'ADR',value:money(occupancyRatio(total,sold)),detail:'Average rate per unit night sold'},
     {title:'Highest occupancy',value:pct(highest?.occupancy??null),detail:leaders},
    ].map(metric=><div key={metric.title} className="min-w-0 bg-[var(--surface)] p-5">
     <p className="text-xs text-[var(--muted)]">{metric.title}</p>
     <p className="my-2 break-words text-2xl font-semibold tabular-nums">{metric.value}</p>
     <p className="text-xs text-[var(--muted)]">{metric.detail}</p>
    </div>)}
   </section>
   {(forecast>0||missing>0||basis==='booking')&&<p role="status" className="text-xs leading-relaxed text-[var(--muted)]">
    {forecast>0&&<span>{forecast} forecast room nights included. </span>}
    {missing>0&&<span>{missing} nightly rates are missing or currency-mismatched; affected revenue totals are unavailable. </span>}
    {basis==='booking'&&<span>Booking date reports the eligible stay nights of bookings created in the period. Capacity, occupancy and RevPAR are not comparable for this cohort; select Stay date to see them.</span>}
   </p>}
   <section className="overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)]" aria-label="Room type breakdown">
    <div className="table-scroll"><table className="min-w-[850px]">
     <thead><tr>{roomTypeColumns.map(([key,label])=><th scope="col" key={key} aria-sort={sort.key===key?(sort.descending?'descending':'ascending'):'none'}>
      <button type="button" className={'flex w-full items-center gap-1 '+(key==='roomTypeName'?'justify-start':'justify-end')}
       onClick={()=>setSort(previous=>({key,descending:previous.key===key?!previous.descending:key!=='roomTypeName'}))}>{label}<ArrowUpDown size={12}/></button>
     </th>)}</tr></thead>
     <tbody>{ordered.length===0?<tr><td colSpan={8} className="py-8 text-center text-[var(--muted)]">No room types to report.</td></tr>:ordered.map(row=><tr key={row.roomTypeId}>
      <th scope="row" className="!bg-transparent !font-medium !text-[var(--text)]">{row.roomTypeName}<span className="cell-note font-normal">Counted per room</span></th>
      {roomTypeColumns.slice(1).map(([key])=><td key={key} className="text-right tabular-nums">{display(row,key)}</td>)}
     </tr>)}</tbody>
    </table></div>
   </section>
   <p className="text-xs leading-relaxed text-[var(--muted)]">Room nights are attributed to the booked room type. Past nights use checked-in and checked-out bookings; today and future nights use confirmed and checked-in bookings. Available means total sellable room nights, not unsold inventory, based on current rooms and active blocks. Historical inventory is not reconstructed. Complimentary nights count toward occupancy. Room revenue is active nightly accommodation charges, not recognized accounting revenue or cash receipts. ADR and RevPAR use weighted totals; share is the proportion of total room charges.</p>
  </>}
 </div>;
}

const cashReportSchema=z.object({
 data:z.array(z.object({
  id:z.string(),source:z.enum(['payment','expense','refund']),sourceId:z.string(),occurredAt:z.string(),
  account:z.string(),bookingId:z.string().nullable(),bookingReference:z.string().nullable(),
  guestName:z.string().nullable(),description:z.string().nullable(),amountMinor:z.number().int().nonnegative(),
  direction:z.enum(['in','out']),status:z.string(),
 })),
 meta:z.object({hotelId:z.string(),currency:z.literal('PHP'),timezone:z.string(),page:z.number().int(),totalPages:z.number().int(),total:z.number().int()}),
 summary:z.object({incomingMinor:z.number().int(),outgoingMinor:z.number().int(),netMinor:z.number().int(),pendingMinor:z.number().int()}),
 accounts:z.array(z.object({account:z.string(),transactions:z.number().int().nonnegative(),incomingMinor:z.number().int(),outgoingMinor:z.number().int(),netMinor:z.number().int()})),
});
type CashReport=z.infer<typeof cashReportSchema>;
const cashColumns=[['date','Date'],['booking','Reservation'],['guest','Guest'],['type','Type'],['account','Account'],['amount','Amount']] as const;
type CashSort=(typeof cashColumns)[number][0];
const cashLabels:Record<string,string>={cash:'Cash',cashier_drawer:'Cash drawer',hotel_bank:'Hotel bank',hotel_card:'Hotel card',bank_transfer:'Bank transfer',paymongo:'PayMongo',refund:'Refund (account unspecified)',payment:'Booking payment',expense:'Expense',staff_confirmed:'Recorded receipt',pending_review:'Pending evidence',verified:'Verified refund',paid:'Paid',voided:'Voided',rejected:'Rejected'};
const cashLabel=(value:string)=>cashLabels[value]??value.replaceAll('_',' ').replace(/^./,c=>c.toUpperCase());
const cashMoney=(minor:number)=>formatBillingMoney(minor,'PHP');
const csvSafe=(value:string|number|null)=>typeof value==='string'&&/^[=+\-@\t\r\n]/.test(value.trimStart())?"'"+value:value??'';
function saveReportCsv(name:string,records:(string|number)[][]){
 const url=URL.createObjectURL(new Blob(['\uFEFF'+records.map(row=>row.map(csvEscape).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}));
 const anchor=document.createElement('a');anchor.href=url;anchor.download=name;anchor.click();URL.revokeObjectURL(url);
}
function PaymentsBalancesReport({hotelId}:{hotelId:string}){
 const [tab,setTab]=useState<'cash'|'balances'>('cash');
 const [advanced,setAdvanced]=useState(false);
 return <div className="grid min-w-0 gap-5">
  <div className="flex gap-5 border-b border-[var(--border)]" role="group" aria-label="Payments and balances views">
   {([['cash','Cash & transactions'],['balances','Reservation balances']] as const).map(([key,label])=><button type="button" key={key} aria-pressed={tab===key} onClick={()=>setTab(key)}
    className={'border-b-2 px-1 pb-3 text-sm font-medium '+(tab===key?'border-[var(--accent)] text-[var(--accent)]':'border-transparent text-[var(--muted)]')}>{label}</button>)}
  </div>
  {tab==='cash'?<CashTransactionsReport hotelId={hotelId}/>:<ReservationBalancesReport hotelId={hotelId}/>}
  <div><button type="button" className="btn-inline" aria-expanded={advanced} onClick={()=>setAdvanced(value=>!value)}>{advanced?'Hide':'Show'} financial reconciliation</button></div>
  {advanced&&<NightAuditReconciliationPanel key={hotelId}/>}
 </div>;
}
function CashTransactionsReport({hotelId}:{hotelId:string}){
 const today=hotelToday();
 const [range,setRange]=useState(()=>occupancyRange('Last 30 days',today));
 const [sort,setSort]=useState<{key:CashSort;descending:boolean}>({key:'date',descending:false});
 const [page,setPage]=useState(1);
 const [exporting,setExporting]=useState(false);
 const [exportError,setExportError]=useState('');
 const {from,to}=range;
 const valid=z.iso.date().safeParse(from).success&&z.iso.date().safeParse(to).success&&from<=to&&to<=addDays(from,92);
 const fetchPage=async(target:number,perPage:number):Promise<CashReport>=>{
  const result=cashReportSchema.parse(await getJson<unknown>(hotelPath('/transactions'),{from,to,page:target,per_page:perPage,sort:sort.key,order:sort.descending?'desc':'asc'}));
  if(result.meta.hotelId!==hotelId||result.meta.page!==target)throw new Error('Transaction report does not match selected property or page.');
  return result;
 };
 const report=useQuery({queryKey:['live','cash-transactions-report',hotelId,from,to,sort.key,sort.descending,page],enabled:valid,retry:false,queryFn:()=>fetchPage(page,50)});
 const data=valid&&!report.isError?report.data:undefined;
 const summary=data?.summary;
 const transactionCount=data?.accounts.reduce((sum,account)=>sum+account.transactions,0)??0;
 const changeRange=(next:{from:string;to:string})=>{setRange(next);setPage(1);setExportError('');};
 const formatDate=(value:string)=>new Intl.DateTimeFormat('en-PH',{dateStyle:'medium',timeStyle:'short',timeZone:data?.meta.timezone??'Asia/Manila'}).format(new Date(value));
 const download=async()=>{
  if(!data||exporting)return;
  setExporting(true);setExportError('');
  try{
   const first=await fetchPage(1,100);
   if(first.meta.total>5000)throw new Error('Select a narrower date range to export up to 5,000 records.');
   const rows=[...first.data];
   for(let p=2;p<=first.meta.totalPages;p++){
    const next=await fetchPage(p,100);
    if(next.meta.total!==first.meta.total)throw new Error('Transactions changed during export. Refresh and try again.');
    rows.push(...next.data);
   }
   if(rows.length!==first.meta.total||new Set(rows.map(row=>row.id)).size!==rows.length)throw new Error('Transaction list changed during export. Refresh and try again.');
   saveReportCsv('cash-transactions-'+from+'-'+to+'.csv',[
    ['Cash & transactions - recorded PHP movements'],['Hotel',hotelId],['From',from,'To',to],
    ['Money in',first.summary.incomingMinor/100],['Money out',first.summary.outgoingMinor/100],['Net cash flow',first.summary.netMinor/100],
    ['Pending evidence excluded from totals',first.summary.pendingMinor/100],
    [],['Account','Transactions','Money in','Money out','Net'],
    ...first.accounts.map(a=>[csvSafe(cashLabel(a.account)),a.transactions,a.incomingMinor/100,a.outgoingMinor/100,a.netMinor/100]),
    [],['Date','Reservation','Guest','Type','Account','Amount','Status','Included in totals'],
    ...rows.map(row=>[row.occurredAt,row.bookingReference,row.guestName,cashLabel(row.source),cashLabel(row.account),
     (row.direction==='out'?-row.amountMinor:row.amountMinor)/100,cashLabel(row.status),
     row.direction==='out'||row.status==='staff_confirmed'?'Yes':'No'].map(csvSafe)),
   ]);
  }catch(error){setExportError(error instanceof Error?error.message:'Could not export transactions.');}
  finally{setExporting(false);}
 };
 return <div className="grid min-w-0 gap-5">
  <div className="flex flex-wrap items-center gap-2 print:hidden">
   <span className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-xs">Transaction date</span>
   <div className="flex flex-wrap items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-1" role="group" aria-label="Date presets">
    {occupancyPresets.map(preset=>{const dates=occupancyRange(preset,today),selected=from===dates.from&&to===dates.to;
     return <button type="button" key={preset} aria-pressed={selected} onClick={()=>changeRange(dates)} className={'rounded-md px-3 py-2 text-xs font-medium '+(selected?'bg-[var(--accent)] text-black':'text-[var(--muted)] hover:bg-[var(--canvas)]')}>{preset}</button>;
    })}
   </div>
   <div className="report-date-inputs">
    <label><span className="sr-only">From</span><input aria-label="From" type="date" value={from} onChange={event=>changeRange({...range,from:event.target.value})}/></label>
    <span className="self-center text-[var(--muted)]">–</span>
    <label><span className="sr-only">To</span><input aria-label="To" type="date" value={to} onChange={event=>changeRange({...range,to:event.target.value})}/></label>
   </div>
   <div className="ml-auto flex gap-2">
    <button type="button" className="icon-btn" title="Refresh report" aria-label="Refresh report" disabled={!valid||report.isFetching} onClick={()=>void report.refetch()}><RefreshCw size={16}/></button>
    <button type="button" className="icon-btn" title="Export report CSV" aria-label="Export report CSV" disabled={!data||exporting} onClick={()=>void download()}><Download size={16}/></button>
   </div>
  </div>
  {exporting&&<p role="status" className="text-xs text-[var(--muted)]">Preparing CSV…</p>}
  {exportError&&<p role="alert" className="report-error">{exportError}</p>}
  {!valid?<p role="alert" className="report-error">Choose a valid inclusive range of up to 93 days.</p>:<QueryFeedback loading={report.isPending} error={report.error} onRetry={()=>void report.refetch()}/>}
  {data&&summary&&<>
   <section aria-label="Cash movement summary" className="grid grid-cols-1 overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--border)] gap-px md:grid-cols-3">
    {[
     {title:'Money in',value:cashMoney(summary.incomingMinor),detail:'Recorded guest receipts'},
     {title:'Money out',value:cashMoney(summary.outgoingMinor),detail:'Recorded expenses and verified refunds'},
     {title:'Net cash flow',value:cashMoney(summary.netMinor),detail:'Money in less money out, over '+transactionCount+' included records'},
    ].map(metric=><div key={metric.title} className="min-w-0 bg-[var(--surface)] p-5">
     <p className="text-xs text-[var(--muted)]">{metric.title}</p><p className="my-2 break-words text-2xl font-semibold tabular-nums">{metric.value}</p><p className="text-xs text-[var(--muted)]">{metric.detail}</p>
    </div>)}
   </section>
   {summary.pendingMinor>0&&<p role="status" className="text-xs text-[var(--muted)]">Pending evidence: {cashMoney(summary.pendingMinor)} (excluded from money in).</p>}
   <section className="grid gap-2" aria-label="By account">
    <h3 className="text-sm font-medium text-[var(--muted)]">By account</h3>
    <div className="overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)]"><div className="table-scroll"><table className="min-w-[550px]">
     <thead><tr><th>Account</th><th className="text-right">Transactions</th><th className="text-right">Money in</th><th className="text-right">Money out</th><th className="text-right">Net</th></tr></thead>
     <tbody>{data.accounts.length===0?<tr><td colSpan={5} className="py-8 text-center text-[var(--muted)]">No included movements in this period.</td></tr>:data.accounts.map(account=><tr key={account.account}>
      <th scope="row" className="!bg-transparent !font-medium !text-[var(--text)]">{cashLabel(account.account)}</th>
      <td className="text-right tabular-nums">{account.transactions}</td><td className="text-right tabular-nums">{cashMoney(account.incomingMinor)}</td><td className="text-right tabular-nums">{cashMoney(account.outgoingMinor)}</td><td className="text-right tabular-nums">{cashMoney(account.netMinor)}</td>
     </tr>)}</tbody>
    </table></div></div>
   </section>
   <section className="grid gap-2" aria-label="Transactions">
    <h3 className="text-sm font-medium text-[var(--muted)]">Transactions</h3>
    <div className="overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)]"><div className="table-scroll"><table className="min-w-[850px]">
     <thead><tr>{cashColumns.map(([key,label])=><th key={key} scope="col" aria-sort={sort.key===key?(sort.descending?'descending':'ascending'):'none'}>
      <button type="button" className={'flex w-full items-center gap-1 '+(key==='amount'?'justify-end':'justify-start')} onClick={()=>{setSort(previous=>({key,descending:previous.key===key?!previous.descending:key==='amount'}));setPage(1);}}>{label}<ArrowUpDown size={12}/></button>
     </th>)}</tr></thead>
     <tbody>{data.data.length===0?<tr><td colSpan={6} className="py-8 text-center text-[var(--muted)]">No transactions in this date range.</td></tr>:data.data.map(row=>{
      const included=row.direction==='out'||row.status==='staff_confirmed';
      return <tr key={row.id}>
       <td>{formatDate(row.occurredAt)}</td>
       <td>{row.bookingId?<Link className="text-[var(--accent)]" to="/reservations" search={{booking:row.bookingId}}>{row.bookingReference??row.bookingId}</Link>:'—'}</td>
       <td>{row.guestName??'—'}</td><td>{cashLabel(row.source)}<span className="cell-note">{cashLabel(row.status)}{row.description?' · '+row.description:''}</span></td>
       <td>{cashLabel(row.account)}</td><td className={'text-right tabular-nums '+(!included?'text-[var(--muted)]':'')}>{included?(row.direction==='out'?'−':'+')+cashMoney(row.amountMinor):cashMoney(row.amountMinor)}{!included&&<span className="cell-note">Excluded</span>}</td>
      </tr>;
     })}</tbody>
    </table></div></div>
    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--muted)]">
     <span>{data.meta.total} records · Page {page} of {Math.max(1,data.meta.totalPages)}</span>
     <div className="flex gap-2"><button type="button" className="btn-inline" disabled={page<=1} onClick={()=>setPage(p=>p-1)}>Previous</button><button type="button" className="btn-inline" disabled={page>=data.meta.totalPages} onClick={()=>setPage(p=>p+1)}>Next</button></div>
    </div>
   </section>
   <p className="text-xs leading-relaxed text-[var(--muted)]">PHP recorded movements only. Unpaid charges, pending, rejected and voided payment evidence are not included in money in. Staff-confirmed receipts are not independently verified funds. Refund account is unspecified by this read model. Supplier settlements and other cash movements are not included; this is not a complete general ledger or account balance.</p>
  </>}
 </div>;
}
const balanceAmount=z.number().int().nullable();
const reservationBalancesSchema=z.object({data:z.object({
 hotelId:z.string(),currency:z.string().regex(/^[A-Z]{3}$/),from:z.iso.date(),to:z.iso.date(),
 basis:z.enum(['stay','booking']),openOnly:z.boolean(),scope:z.literal('current_provisional_consolidated_booking_balances'),
 summary:z.object({inHouseMinor:z.number().int(),afterCheckoutMinor:z.number().int(),advanceMinor:z.number().int(),
  outstandingMinor:z.number().int(),unpaid:z.number().int().nonnegative(),partPaid:z.number().int().nonnegative(),incomplete:z.number().int().nonnegative()}),
 rows:z.array(z.object({
  bookingId:z.string(),reference:z.string(),guestName:z.string().nullable(),rooms:z.array(z.string()),roomCount:z.number().int().positive(),
  status:z.string(),checkIn:z.iso.date(),checkOut:z.iso.date(),roomMinor:balanceAmount,extrasMinor:balanceAmount,
  channelMinor:balanceAmount,taxMinor:balanceAmount,adjustmentsMinor:balanceAmount,totalMinor:balanceAmount,
  paidMinor:balanceAmount,balanceMinor:balanceAmount,creditMinor:balanceAmount,pendingMinor:balanceAmount,
  state:z.enum(['unknown','unpaid','part_paid','credit','paid']),
 })),
})});
type BalanceRow=z.infer<typeof reservationBalancesSchema>['data']['rows'][number];
const balanceColumns=[['reference','Reservation'],['guestName','Guest'],['checkIn','Stay'],['roomMinor','Rooms'],
 ['extrasMinor','Extras'],['channelMinor','Channel charges'],['taxMinor','Taxes'],['adjustmentsMinor','Adjustments'],
 ['totalMinor','Total'],['paidMinor','Paid'],['balanceMinor','Balance'],['state','State']] as const;
type BalanceSort=(typeof balanceColumns)[number][0];
const balanceStates:Record<BalanceRow['state'],string>={unknown:'Unavailable',unpaid:'Unpaid',part_paid:'Part paid',credit:'Credit',paid:'Paid'};
function ReservationBalancesReport({hotelId}:{hotelId:string}){
 const today=hotelToday();
 const [range,setRange]=useState(()=>occupancyRange('Last 30 days',today));
 const [basis,setBasis]=useState<'stay'|'booking'>('stay');
 const [openOnly,setOpenOnly]=useState(false);
 const [sort,setSort]=useState<{key:BalanceSort;descending:boolean}>({key:'checkIn',descending:false});
 const [page,setPage]=useState(1);
 const [search,setSearch]=useState('');
 const {from,to}=range;
 const valid=z.iso.date().safeParse(from).success&&z.iso.date().safeParse(to).success&&from<=to&&to<=addDays(from,92);
 const report=useQuery({
  queryKey:['live','reservation-balances-report',hotelId,basis,from,to,openOnly],enabled:valid,retry:false,
  queryFn:async()=>{
   const {data}=reservationBalancesSchema.parse(await getJson<unknown>(hotelPath('/reports/reservation-balances'),{from,to,basis,open_only:openOnly?1:0}));
   if(data.hotelId!==hotelId||data.from!==from||data.to!==to||data.basis!==basis||data.openOnly!==openOnly)
    throw new Error('Report does not match selected property or filters.');
   return data;
  },
 });
 const data=valid&&!report.isError?report.data:undefined;
 const summary=data?.summary;
 const money=(value:number|null)=>value===null?'—':formatBillingMoney(value,data?.currency??'PHP');
 const term=search.trim().toLocaleLowerCase();
 const ordered=(data?.rows??[]).filter(row=>!term||[row.reference,row.guestName,...row.rooms].some(value=>value?.toLocaleLowerCase().includes(term))).sort((a,b)=>{
  const av=a[sort.key],bv=b[sort.key];
  if(av===null||bv===null)return av===bv?0:av===null?1:-1;
  const comparison=typeof av==='string'?av.localeCompare(String(bv)):Number(av)-Number(bv);
  return sort.descending?-comparison:comparison;
 });
 const pages=Math.max(1,Math.ceil(ordered.length/50));
 const currentPage=Math.min(page,pages);
 const rows=ordered.slice((currentPage-1)*50,currentPage*50);
 const changeRange=(next:{from:string;to:string})=>{setRange(next);setPage(1);};
 const exportCsv=()=>{
  if(!data)return;
  saveReportCsv('reservation-balances-'+(openOnly?'all-open':basis+'-'+from+'-'+to)+'.csv',[
   ['Reservation balances - current provisional amounts'],['Hotel',hotelId],['Currency',data.currency],
   ['Date basis',basis==='stay'?'Stay date':'Booking date'],['From',from,'To',to],['All open balances',openOnly?'Yes':'No'],
   ['Search',csvSafe(search)],['Incomplete accounts',data.summary.incomplete],
   ['Known account totals only; not historical balances or verified funds.'],
   [],['Outstanding in house',data.summary.inHouseMinor/100],['Outstanding after checkout',data.summary.afterCheckoutMinor/100],
   ['Advance payments',data.summary.advanceMinor/100],['Total outstanding',data.summary.outstandingMinor/100],
   [],[...balanceColumns.map(([,label])=>label),'Room numbers','Check-out','Booking status','Pending payments','Credit'],
   ...ordered.map(row=>[
    ...balanceColumns.map(([key])=>{const value=row[key];return value===null?'Unavailable':typeof value==='number'?(value/100).toFixed(2):csvSafe(key==='state'?balanceStates[row.state]:value);}),
    csvSafe(row.rooms.join(', ')),row.checkOut,row.status,
    row.pendingMinor===null?'Unavailable':(row.pendingMinor/100).toFixed(2),
    row.creditMinor===null?'Unavailable':(row.creditMinor/100).toFixed(2),
   ]),
  ]);
 };
 return <div className="grid min-w-0 gap-5">
  <div className="flex flex-wrap items-center gap-2 print:hidden">
   <label className="flex items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs">
    <span className="sr-only">Date basis</span><select aria-label="Date basis" value={basis} disabled={openOnly} className="bg-[var(--surface)] text-[var(--text)]" onChange={event=>{setBasis(event.target.value==='booking'?'booking':'stay');setPage(1);}}>
     <option value="stay">Stay date</option><option value="booking">Booking date</option>
    </select>
   </label>
   <div className="flex flex-wrap items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-1" role="group" aria-label="Date presets">
    {occupancyPresets.map(preset=>{const dates=occupancyRange(preset,today),selected=from===dates.from&&to===dates.to;
     return <button type="button" key={preset} disabled={openOnly} aria-pressed={selected} onClick={()=>changeRange(dates)}
      className={'rounded-md px-3 py-2 text-xs font-medium disabled:opacity-50 '+(selected?'bg-[var(--accent)] text-black':'text-[var(--muted)] hover:bg-[var(--canvas)]')}>{preset}</button>;
    })}
   </div>
   <div className="report-date-inputs">
    <label><span className="sr-only">From</span><input aria-label="From" type="date" disabled={openOnly} value={from} onChange={event=>changeRange({...range,from:event.target.value})}/></label>
    <span className="self-center text-[var(--muted)]">–</span>
    <label><span className="sr-only">To</span><input aria-label="To" type="date" disabled={openOnly} value={to} onChange={event=>changeRange({...range,to:event.target.value})}/></label>
   </div>
   <div className="ml-auto flex flex-wrap items-center gap-3">
    <label className="inline-flex cursor-pointer items-center gap-2 text-xs"><input type="checkbox" role="switch" checked={openOnly} className="peer sr-only" onChange={event=>{setOpenOnly(event.target.checked);setPage(1);if(!valid)changeRange(occupancyRange('Last 30 days',today));}}/>
     <span className="relative h-5 w-9 rounded-full bg-[var(--muted)]/40 peer-checked:bg-[var(--accent)] peer-focus-visible:outline peer-focus-visible:outline-2 after:absolute after:left-0.5 after:top-0.5 after:size-4 after:rounded-full after:bg-white after:transition-transform peer-checked:after:translate-x-4" aria-hidden="true"/>Show all open balances
    </label>
    <button type="button" className="icon-btn" aria-label="Refresh report" title="Refresh report" disabled={!valid||report.isFetching} onClick={()=>void report.refetch()}><RefreshCw size={16}/></button>
    <button type="button" className="icon-btn" aria-label="Export report CSV" title="Export report CSV" disabled={!data} onClick={exportCsv}><Download size={16}/></button>
   </div>
  </div>
  {!valid?<p role="alert" className="report-error">Choose a valid inclusive range of up to 93 days.</p>:<QueryFeedback loading={report.isPending} error={report.error} onRetry={()=>void report.refetch()}/>}
  {data&&summary&&<>
   <section aria-label="Reservation balances summary" className="grid grid-cols-1 overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--border)] gap-px sm:grid-cols-2 xl:grid-cols-4">
    {[
     {title:'Outstanding in house',value:money(summary.inHouseMinor),detail:'Still owed by checked-in guests'},
     {title:'Outstanding after check-out',value:money(summary.afterCheckoutMinor),detail:'Still owed after the guest left'},
     {title:'Advance payments held',value:money(summary.advanceMinor),detail:'Recorded payments on confirmed reservations'},
     {title:'Total outstanding',value:money(summary.outstandingMinor),detail:summary.unpaid+' unpaid, '+summary.partPaid+' part paid'},
    ].map(metric=><div key={metric.title} className="min-w-0 bg-[var(--surface)] p-5">
     <p className="text-xs text-[var(--muted)]">{metric.title}</p><p className="my-2 break-words text-2xl font-semibold tabular-nums">{metric.value}</p>
     <p className="text-xs text-[var(--muted)]">{metric.detail}</p>
    </div>)}
   </section>
   {summary.incomplete>0&&<p role="alert" className="report-error">{summary.incomplete} account(s) have incomplete folios, refund coverage or different currencies. Summary cards show known accounts only, not a complete total.</p>}
   <div className="flex flex-wrap items-center justify-between gap-2">
    <label className="search-box max-w-sm"><Search size={16}/><input aria-label="Search reservation balances" placeholder="Search guest, reservation or room" value={search} maxLength={120} onChange={event=>{setSearch(event.target.value);setPage(1);}}/></label>
    <span className="text-xs text-[var(--muted)]">{openOnly?'All dates · positive balances and incomplete accounts':'Selected dates · current balances'} · Summary covers all matching accounts</span>
   </div>
   <section className="overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)]" aria-label="Reservation balances">
    <div className="table-scroll"><table className="min-w-[1150px]">
     <thead><tr>{balanceColumns.map(([key,label])=><th key={key} scope="col" aria-sort={sort.key===key?(sort.descending?'descending':'ascending'):'none'}>
      <button type="button" className={'flex w-full items-center gap-1 '+(key.endsWith('Minor')?'justify-end':'justify-start')} onClick={()=>{setSort(previous=>({key,descending:previous.key===key?!previous.descending:key.endsWith('Minor')}));setPage(1);}}>{label}<ArrowUpDown size={12}/></button>
     </th>)}</tr></thead>
     <tbody>{rows.length===0?<tr><td colSpan={11} className="py-8 text-center text-[var(--muted)]">No matching reservation balances.</td></tr>:rows.map(row=><tr key={row.bookingId}>
      <td><Link className="text-[var(--accent)]" to="/billing" search={{booking:row.bookingId}}>{row.reference}</Link></td>
      <td>{row.guestName??'—'}<span className="cell-note">{row.rooms.length?row.rooms.join(', '):'Unassigned'} · {statusLabel(row.status)} · {row.roomCount} room(s)</span></td>
      <td className="whitespace-nowrap">{dateLabel(row.checkIn)} – {dateLabel(row.checkOut)}</td>
      {(['roomMinor','extrasMinor','channelMinor','taxMinor','adjustmentsMinor','totalMinor','paidMinor','balanceMinor'] as const).map(key=><td key={key} className={'text-right tabular-nums '+(key==='balanceMinor'&&(row.balanceMinor??0)>0?'text-red-500':'')}>
       {money(row[key])}{key==='paidMinor'&&(row.pendingMinor??0)>0&&<span className="cell-note">Pending {money(row.pendingMinor)}</span>}{key==='balanceMinor'&&(row.creditMinor??0)>0&&<span className="cell-note">Credit {money(row.creditMinor)}</span>}
      </td>)}
      <td><span className={'inline-flex whitespace-nowrap rounded-md px-2 py-1 text-xs font-medium '+(row.state==='part_paid'?'bg-amber-500/10 text-amber-600 dark:text-amber-400':row.state==='unpaid'?'bg-red-500/10 text-red-500':row.state==='paid'?'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400':'bg-[var(--canvas)] text-[var(--muted)]')}>{balanceStates[row.state]}</span></td>
     </tr>)}</tbody>
    </table></div>
   </section>
   <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--muted)]">
    <span>{ordered.length} of {data.rows.length} reservation accounts · Page {currentPage} of {pages}</span>
    <div className="flex gap-2"><button type="button" className="btn-inline" disabled={currentPage<=1} onClick={()=>setPage(currentPage-1)}>Previous</button><button type="button" className="btn-inline" disabled={currentPage>=pages} onClick={()=>setPage(currentPage+1)}>Next</button></div>
   </div>
   <p className="text-xs leading-relaxed text-[var(--muted)]">Current provisional balances of whole reservations, not historical as-of balances. Room charges may include tax; separate tax and channel amounts are unavailable. Extras are classified incidental charges; other debits and credits appear as adjustments. Paid is recorded payments net of verified refunds; pending payments are excluded. Positive room balances are summed without automatically applying another room's credit. Advance payments are accommodation receipts on confirmed bookings, not verified security deposits. Search filters the table and export, not summary cards.</p>
  </>}
 </div>;
}

const cancellationSchema=z.object({data:z.object({
 hotelId:z.string(),currency:z.string().regex(/^[A-Z]{3}$/),from:z.iso.date(),to:z.iso.date(),basis:z.enum(['arrival','booking']),
 scope:z.literal('recorded_policy_outcomes_not_realized_revenue_loss'),
 summary:z.object({bookings:z.number().int().nonnegative(),cancelled:z.number().int().nonnegative(),noShows:z.number().int().nonnegative(),
  mixed:z.number().int().nonnegative(),affectedNights:z.number().int().nonnegative(),unresolved:z.number().int().nonnegative(),
  lostMinor:z.number().int().nullable(),knownLostMinor:z.number().int()}),
 rows:z.array(z.object({bookingId:z.string(),reference:z.string(),guestName:z.string().nullable(),checkIn:z.iso.date(),checkOut:z.iso.date(),
  nights:z.number().int().nonnegative(),source:z.string(),status:z.enum(['cancelled','no_show','mixed']),bookedDate:z.iso.date().nullable(),
  cancelledDate:z.iso.date().nullable(),bookingValueMinor:z.number().int().nullable(),feeMinor:z.number().int().nullable(),
  lostMinor:z.number().int().nullable(),keptMinor:z.number().int().nullable(),policyOutcome:z.string()})),
})});
const cancellationColumns=[['reference','Booking'],['guestName','Guest'],['checkIn','Stay'],['nights','Nights'],['source','Source'],
 ['status','Status'],['bookedDate','Booked'],['cancelledDate','Cancelled / no-show'],['lostMinor','Estimated loss'],['keptMinor','Kept'],['feeMinor','Policy fee']] as const;
type CancellationSort=(typeof cancellationColumns)[number][0];
function CancellationsReport({hotelId,canExport}:{hotelId:string;canExport:boolean}){
 const today=hotelToday();
 const [range,setRange]=useState(()=>occupancyRange('Last 30 days',today));
 const [basis,setBasis]=useState<'arrival'|'booking'>('arrival');
 const [sort,setSort]=useState<{key:CancellationSort;descending:boolean}>({key:'checkIn',descending:false});
 const {from,to}=range;
 const valid=z.iso.date().safeParse(from).success&&z.iso.date().safeParse(to).success&&from<=to&&to<=addDays(from,92);
 const report=useQuery({queryKey:['live','cancellations-report',hotelId,basis,from,to],enabled:valid,retry:false,queryFn:async()=>{
  const {data}=cancellationSchema.parse(await getJson<unknown>(hotelPath('/reports/cancellations'),{from,to,basis}));
  if(data.hotelId!==hotelId||data.from!==from||data.to!==to||data.basis!==basis)throw new Error('Report does not match selected property or dates.');
  return data;
 }});
 const data=valid&&!report.isError?report.data:undefined;
 const summary=data?.summary;
 const money=(amount:number|null)=>amount===null?'—':formatBillingMoney(amount,data?.currency??'PHP');
 const ordered=[...(data?.rows??[])].sort((a,b)=>{
  const av=a[sort.key],bv=b[sort.key];
  if(av===null||bv===null)return av===bv?0:av===null?1:-1;
  const comparison=typeof av==='string'?av.localeCompare(String(bv)):Number(av)-Number(bv);
  return sort.descending?-comparison:comparison;
 });
 const cancellationRate=summary?occupancyRatio(summary.cancelled*100,summary.bookings):null;
 const download=()=>{
  if(!data||!canExport)return;
  saveReportCsv('cancellations-'+basis+'-'+from+'-'+to+'.csv',[
   ['Cancellations and no-shows - recorded policy outcomes'],['Hotel',hotelId],['Currency',data.currency],['From',from,'To',to],
   ['Basis',basis==='arrival'?'Check-in date':'Booking date'],['Unresolved accounts',data.summary.unresolved],
   ['Estimated loss is booked room value less documented fee; resale is not assessed.'],
   [...cancellationColumns.map(([,label])=>label),'Check-out','Booking value','Policy outcome'],
   ...ordered.map(row=>[
    ...cancellationColumns.map(([key])=>{const value=row[key];return value===null?'Unavailable':typeof value==='number'?(key==='nights'?value:(value/100).toFixed(2)):csvSafe(value);}),
    row.checkOut,row.bookingValueMinor===null?'Unavailable':(row.bookingValueMinor/100).toFixed(2),csvSafe(row.policyOutcome),
   ]),
  ]);
 };
 return <div className="grid min-w-0 gap-5">
  <div className="flex flex-wrap items-center gap-2 print:hidden">
   <label className="flex items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs">
    <span className="sr-only">Date basis</span><select aria-label="Date basis" value={basis} className="bg-[var(--surface)] text-[var(--text)]" onChange={event=>setBasis(event.target.value==='booking'?'booking':'arrival')}>
     <option value="arrival">Check-in date</option><option value="booking">Booking date</option>
    </select>
   </label>
   <div className="flex flex-wrap items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-1" role="group" aria-label="Date presets">
    {occupancyPresets.map(preset=>{const dates=occupancyRange(preset,today),selected=from===dates.from&&to===dates.to;
     return <button key={preset} type="button" aria-pressed={selected} onClick={()=>setRange(dates)}
      className={'rounded-md px-3 py-2 text-xs font-medium '+(selected?'bg-[var(--accent)] text-black':'text-[var(--muted)] hover:bg-[var(--canvas)]')}>{preset}</button>;
    })}
   </div>
   <div className="report-date-inputs">
    <label><span className="sr-only">From</span><input aria-label="From" type="date" value={from} onChange={event=>setRange(previous=>({...previous,from:event.target.value}))}/></label>
    <span className="self-center text-[var(--muted)]">–</span>
    <label><span className="sr-only">To</span><input aria-label="To" type="date" value={to} onChange={event=>setRange(previous=>({...previous,to:event.target.value}))}/></label>
   </div>
   <div className="ml-auto flex gap-2">
    <button type="button" className="icon-btn" title="Refresh report" aria-label="Refresh report" disabled={!valid||report.isFetching} onClick={()=>void report.refetch()}><RefreshCw size={16}/></button>
    {canExport&&<><button type="button" className="icon-btn" title="Export CSV" aria-label="Export CSV" disabled={!data} onClick={download}><Download size={16}/></button>
    <button type="button" className="icon-btn" title="Print report" aria-label="Print report" disabled={!data} onClick={()=>window.print()}><Printer size={16}/></button></>}
   </div>
  </div>
  {!valid?<p role="alert" className="report-error">Choose a valid inclusive date range of up to 93 days.</p>:<QueryFeedback loading={report.isPending} error={report.error} onRetry={()=>void report.refetch()}/>}
  {data&&summary&&<>
   <section aria-label="Cancellations and no-shows summary" className="grid grid-cols-1 overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--border)] gap-px sm:grid-cols-2 xl:grid-cols-4">
    {[
     {title:'Cancellation rate',value:cancellationRate===null?'—':cancellationRate.toFixed(1)+'%',detail:'Of '+summary.bookings+' eligible bookings in the range'},
     {title:'Cancelled',value:String(summary.cancelled),detail:'Cancelled reservations'},
     {title:'No-shows',value:String(summary.noShows),detail:'Did not arrive'},
     {title:'Estimated lost revenue',value:money(summary.lostMinor),detail:summary.affectedNights+' affected room nights · net of documented fees'},
    ].map(metric=><div key={metric.title} className="min-w-0 bg-[var(--surface)] p-5">
     <p className="text-xs text-[var(--muted)]">{metric.title}</p><p className="my-2 break-words text-2xl font-semibold tabular-nums">{metric.value}</p>
     <p className="text-xs text-[var(--muted)]">{metric.detail}</p>
    </div>)}
   </section>
   {(summary.unresolved>0||summary.mixed>0)&&<p role="status" className="text-xs leading-relaxed text-[var(--muted)]">
    {summary.unresolved>0&&<span>{summary.unresolved} booking(s) have unresolved or missing policy outcomes. Known estimated loss: {money(summary.knownLostMinor)}; the overall total is unavailable. </span>}
    {summary.mixed>0&&<span>{summary.mixed} linked booking(s) have mixed statuses and are listed separately from fully cancelled or no-show bookings.</span>}
   </p>}
   <section className="overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)]" aria-label="Cancellation and no-show breakdown">
    <div className="table-scroll"><table className="min-w-[1100px]">
     <thead><tr>{cancellationColumns.map(([key,label])=><th scope="col" key={key} aria-sort={sort.key===key?(sort.descending?'descending':'ascending'):'none'}>
      <button type="button" className={'flex w-full items-center gap-1 '+(key.endsWith('Minor')||key==='nights'?'justify-end':'justify-start')}
       onClick={()=>setSort(previous=>({key,descending:previous.key===key?!previous.descending:key.endsWith('Minor')}))}>{label}<ArrowUpDown size={12}/></button>
     </th>)}</tr></thead>
     <tbody>{ordered.length===0?<tr><td colSpan={11} className="py-8 text-center text-[var(--muted)]">No cancellations or no-shows in this date range.</td></tr>:ordered.map(row=><tr key={row.bookingId}>
      <td><Link className="text-[var(--accent)]" to="/reservations" search={{booking:row.bookingId}}>{row.reference}</Link></td>
      <td>{row.guestName??'—'}</td><td className="whitespace-nowrap">{dateLabel(row.checkIn)} – {dateLabel(row.checkOut)}</td>
      <td className="text-right tabular-nums">{row.nights}</td><td>{sourceName(row.source)}</td>
      <td><span className="inline-flex rounded-md bg-red-500/10 px-2 py-1 text-xs font-medium text-red-500">{row.status==='mixed'?'Mixed status':statusLabel(row.status)}</span></td>
      <td>{row.bookedDate?dateLabel(row.bookedDate):'—'}</td><td>{row.cancelledDate?dateLabel(row.cancelledDate):'—'}</td>
      <td className="text-right tabular-nums">{money(row.lostMinor)}<span className="cell-note">Booked: {money(row.bookingValueMinor)}</span></td>
      <td className="text-right tabular-nums">{money(row.keptMinor)}</td>
      <td className="text-right tabular-nums">{money(row.feeMinor)}<span className="cell-note whitespace-normal">{row.policyOutcome}</span></td>
     </tr>)}</tbody>
    </table></div>
   </section>
   <p className="text-xs leading-relaxed text-[var(--muted)]">Estimated lost revenue is the booked accommodation charge less the documented effective cancellation or no-show fee, on the same gross charge basis. Kept means funds allocated to a validated fee, not simply an advance receipt. Unresolved policies, missing pricing or unconfirmed financial outcomes are shown as unavailable. This does not estimate rooms resold to other guests, actual net accounting revenue or profit. Counts consolidate linked rooms within the selected date cohort; affected nights are room nights. Current booking statuses and recorded fee outcomes are used, not today's policy settings applied retroactively.</p>
  </>}
 </div>;
}

const extraSalesSchema=z.object({data:z.object({
 hotelId:z.string(),from:z.iso.date(),to:z.iso.date(),basis:z.enum(['sale','delivery']),timezone:z.string(),
 scope:z.literal('gross_recorded_incidental_charges'),available:z.boolean(),
 reason:z.enum(['delivery_not_recorded','classification_unavailable']).nullable(),
 totals:z.array(z.object({currency:z.string(),charges:z.number().int().nonnegative(),amountMinor:z.number().int()})),
 rows:z.array(z.object({id:z.string(),bookingId:z.string(),reference:z.string(),guestName:z.string().nullable(),
  roomNumber:z.string().nullable(),bookingStatus:z.string(),category:z.string(),description:z.string(),
  soldAt:z.string(),deliveryDate:z.iso.date().nullable(),currency:z.string(),amountMinor:z.number().int().nonnegative()})),
})});
const extraColumns=[['soldAt','Sale date'],['category','Category'],['description','Extra'],['reference','Booking'],
 ['guestName','Guest'],['roomNumber','Room'],['currency','Currency'],['amountMinor','Amount']] as const;
type ExtraSort=(typeof extraColumns)[number][0];
function ExtraSalesReport({hotelId,canExport}:{hotelId:string;canExport:boolean}){
 const today=hotelToday();
 const [basis,setBasis]=useState<'sale'|'delivery'>('sale');
 const [range,setRange]=useState(()=>occupancyRange('Last 30 days',today));
 const [sort,setSort]=useState<{key:ExtraSort;descending:boolean}>({key:'soldAt',descending:true});
 const [page,setPage]=useState(1);
 const {from,to}=range;
 const valid=z.iso.date().safeParse(from).success&&z.iso.date().safeParse(to).success&&from<=to&&to<=addDays(from,92);
 const report=useQuery({queryKey:['live','extra-sales-report',hotelId,basis,from,to],enabled:valid,retry:false,queryFn:async()=>{
  const {data}=extraSalesSchema.parse(await getJson<unknown>(hotelPath('/reports/extra-sales'),{from,to,basis}));
  if(data.hotelId!==hotelId||data.from!==from||data.to!==to||data.basis!==basis)throw new Error('Report does not match selected property or dates.');
  return data;
 }});
 const data=valid&&!report.isError?report.data:undefined;
 const presets=[{label:'Today',from:today,to:today},{label:'Tomorrow',from:addDays(today,1),to:addDays(today,1)},
  ...occupancyPresets.map(label=>({label,...occupancyRange(label,today)}))];
 const changeRange=(next:{from:string;to:string})=>{setRange(next);setPage(1);};
 const ordered=[...(data?.rows??[])].sort((a,b)=>{
  if(sort.key==='amountMinor'&&a.currency!==b.currency)return a.currency.localeCompare(b.currency);
  const av=a[sort.key],bv=b[sort.key];
  if(av===null||bv===null)return av===bv?0:av===null?1:-1;
  const comparison=typeof av==='string'?av.localeCompare(String(bv)):Number(av)-Number(bv);
  return sort.descending?-comparison:comparison;
 });
 const categories=new Map<string,{category:string;currency:string;charges:number;amount:number}>();
 for(const row of ordered){
  const key=JSON.stringify([row.category,row.currency]);
  const entry=categories.get(key)??{category:row.category,currency:row.currency,charges:0,amount:0};
  entry.charges++;entry.amount+=row.amountMinor;categories.set(key,entry);
 }
 const byCategory=[...categories.values()].sort((a,b)=>a.category.localeCompare(b.category)||a.currency.localeCompare(b.currency));
 const pages=Math.max(1,Math.ceil(ordered.length/50)),currentPage=Math.min(page,pages);
 const dateTime=(value:string)=>new Intl.DateTimeFormat('en-PH',{dateStyle:'medium',timeStyle:'short',timeZone:data?.timezone??'Asia/Manila'}).format(new Date(value));
 const download=()=>{
  if(!data?.available||!canExport)return;
  saveReportCsv('extra-sales-'+basis+'-'+from+'-'+to+'.csv',[
   ['Extra sales - gross recorded charges'],['Hotel',hotelId],['From',from,'To',to],['Basis',basis],
   ['Not cash receipts, delivered services, net revenue or item quantities.'],
   [],['Category','Currency','Charge records','Gross charges'],
   ...byCategory.map(row=>[csvSafe(row.category),row.currency,row.charges,(row.amount/100).toFixed(2)]),
   [],['Sale date (UTC)','Delivery date','Category','Extra','Booking','Guest','Room','Booking status','Currency','Amount'],
   ...ordered.map(row=>[row.soldAt,row.deliveryDate??'Unavailable',row.category,row.description,row.reference,row.guestName,row.roomNumber,row.bookingStatus,row.currency,(row.amountMinor/100).toFixed(2)].map(csvSafe)),
  ]);
 };
 return <div className="grid min-w-0 gap-5">
  <div className="flex flex-wrap items-center gap-2 print:hidden">
   <label className="flex items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs">
    <span className="sr-only">Date basis</span><select aria-label="Date basis" value={basis} className="bg-[var(--surface)] text-[var(--text)]" onChange={event=>{setBasis(event.target.value==='delivery'?'delivery':'sale');setPage(1);}}>
     <option value="delivery">Delivery date</option><option value="sale">Sale date</option>
    </select>
   </label>
   <div className="flex flex-wrap items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-1" role="group" aria-label="Date presets">
    {presets.map(({label,...dates})=><button type="button" key={label} aria-pressed={from===dates.from&&to===dates.to} onClick={()=>changeRange(dates)}
     className={'rounded-md px-3 py-2 text-xs font-medium '+(from===dates.from&&to===dates.to?'bg-[var(--accent)] text-black':'text-[var(--muted)] hover:bg-[var(--canvas)]')}>{label}</button>)}
   </div>
   <div className="report-date-inputs">
    <label><span className="sr-only">From</span><input aria-label="From" type="date" value={from} onChange={event=>changeRange({...range,from:event.target.value})}/></label>
    <span className="self-center text-[var(--muted)]">–</span>
    <label><span className="sr-only">To</span><input aria-label="To" type="date" value={to} onChange={event=>changeRange({...range,to:event.target.value})}/></label>
   </div>
   <div className="ml-auto flex gap-2">
    <button type="button" className="icon-btn" aria-label="Refresh report" title="Refresh report" disabled={!valid||report.isFetching} onClick={()=>void report.refetch()}><RefreshCw size={16}/></button>
    {canExport&&<><button type="button" className="icon-btn" aria-label="Export CSV" title="Export CSV" disabled={!data?.available} onClick={download}><Download size={16}/></button>
    <button type="button" className="icon-btn" aria-label="Print report" title="Print report" disabled={!data?.available} onClick={()=>window.print()}><Printer size={16}/></button></>}
   </div>
  </div>
  {!valid?<p role="alert" className="report-error">Choose a valid inclusive date range of up to 93 days.</p>:<QueryFeedback loading={report.isPending} error={report.error} onRetry={()=>void report.refetch()}/>}
  {data&&!data.available&&<section role="status" className="flex min-h-[190px] flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-[var(--border)] bg-[var(--surface)] p-6 text-center">
   <ShoppingBag size={27} className="text-[var(--muted)]"/>
   <p className="text-sm font-medium">{data.reason==='delivery_not_recorded'?'Delivery dates are not recorded yet':'Extra charge classification is unavailable'}</p>
   <p className="text-sm text-[var(--muted)]">{data.reason==='delivery_not_recorded'?'Use Sale date to see recorded incidental charges. Delivery dates cannot be inferred from sale dates.':'The incidental charge classification must be available before reporting sales.'}</p>
   {data.reason==='delivery_not_recorded'&&<button type="button" className="btn-inline" onClick={()=>{setBasis('sale');setPage(1);}}>View sale dates</button>}
  </section>}
  {data?.available&&data.rows.length===0&&<section role="status" className="flex min-h-[190px] flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-[var(--border)] bg-[var(--surface)] p-6 text-center">
   <ShoppingBag size={27} className="text-[var(--muted)]"/>
   <p className="text-sm font-medium">Nothing was sold in this range</p>
   <p className="text-sm text-[var(--muted)]">Pick a wider range, or a period when extra charges were recorded.</p>
  </section>}
  {data?.available&&data.rows.length>0&&<>
   <section aria-label="Extra sales summary" className="grid grid-cols-1 overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--border)] gap-px sm:grid-cols-3">
    <div className="bg-[var(--surface)] p-5"><p className="text-xs text-[var(--muted)]">Gross extra charges</p>{data.totals.map(total=><p key={total.currency} className="my-2 text-2xl font-semibold tabular-nums">{formatBillingMoney(total.amountMinor,total.currency)}</p>)}<p className="text-xs text-[var(--muted)]">Before unallocated adjustments</p></div>
    <div className="bg-[var(--surface)] p-5"><p className="text-xs text-[var(--muted)]">Extra charge records</p><p className="my-2 text-2xl font-semibold tabular-nums">{data.rows.length}</p><p className="text-xs text-[var(--muted)]">Not physical item quantities</p></div>
    <div className="bg-[var(--surface)] p-5"><p className="text-xs text-[var(--muted)]">Categories</p><p className="my-2 text-2xl font-semibold tabular-nums">{new Set(data.rows.map(row=>row.category)).size}</p><p className="text-xs text-[var(--muted)]">With recorded charges</p></div>
   </section>
   <section className="grid gap-2" aria-label="Extra sales by category"><h3 className="text-sm font-medium text-[var(--muted)]">By category</h3>
    <div className="overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)]"><div className="table-scroll"><table className="min-w-[420px]">
     <thead><tr><th>Category</th><th>Currency</th><th className="text-right">Charge records</th><th className="text-right">Gross charges</th></tr></thead>
     <tbody>{byCategory.map(row=><tr key={JSON.stringify([row.category,row.currency])}><td>{row.category}</td><td>{row.currency}</td><td className="text-right">{row.charges}</td><td className="text-right tabular-nums">{formatBillingMoney(row.amount,row.currency)}</td></tr>)}</tbody>
    </table></div></div>
   </section>
   <section className="grid gap-2" aria-label="Extra charge details"><h3 className="text-sm font-medium text-[var(--muted)]">Extra sales</h3>
    <div className="overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)]"><div className="table-scroll"><table className="min-w-[900px]">
     <thead><tr>{extraColumns.map(([key,label])=><th key={key} scope="col" aria-sort={sort.key===key?(sort.descending?'descending':'ascending'):'none'}><button type="button" className={'flex w-full items-center gap-1 '+(key==='amountMinor'?'justify-end':'justify-start')} onClick={()=>{setSort(previous=>({key,descending:previous.key===key?!previous.descending:key==='amountMinor'}));setPage(1);}}>{label}<ArrowUpDown size={12}/></button></th>)}</tr></thead>
     <tbody>{ordered.slice((currentPage-1)*50,currentPage*50).map(row=><tr key={row.id}>
      <td>{dateTime(row.soldAt)}</td><td>{row.category}</td><td>{row.description}</td>
      <td><Link className="text-[var(--accent)]" to="/reservations" search={{booking:row.bookingId}}>{row.reference}</Link><span className="cell-note">{statusLabel(row.bookingStatus)}</span></td>
      <td>{row.guestName??'—'}</td><td>{row.roomNumber??'Unassigned'}</td><td>{row.currency}</td><td className="text-right tabular-nums">{formatBillingMoney(row.amountMinor,row.currency)}</td>
     </tr>)}</tbody>
    </table></div></div>
    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--muted)]"><span>{ordered.length} records · Page {currentPage} of {pages}</span>
     <div className="flex gap-2"><button type="button" className="btn-inline" disabled={currentPage<=1} onClick={()=>setPage(currentPage-1)}>Previous</button><button type="button" className="btn-inline" disabled={currentPage>=pages} onClick={()=>setPage(currentPage+1)}>Next</button></div>
    </div>
   </section>
   <p className="text-xs leading-relaxed text-[var(--muted)]">Gross recorded incidental debit charges, including charges on bookings that subsequently changed status. Generic credits and refunds cannot be allocated to individual extras by the current system. Not verified cash receipts, delivered quantities, or net accounting revenue. Room numbers and booking statuses are current records. Currencies are kept separate.</p>
  </>}
 </div>;
}

const guestCountSchema=z.number().int().nonnegative();
const guestStatsSchema=z.object({data:z.object({
 hotelId:z.string(),from:z.iso.date(),to:z.iso.date(),basis:z.enum(['stay','booking']),
 scope:z.literal('registered_primary_guest_stays_current_records'),
 summary:z.object({guests:guestCountSchema,guestNights:guestCountSchema,forecastGuestNights:guestCountSchema,
  nationalities:guestCountSchema,stays:guestCountSchema,missingGuestRooms:guestCountSchema,cityTaxMinor:z.null()}),
 nationalities:z.array(z.object({nationality:z.string().nullable(),guests:guestCountSchema,guestNights:guestCountSchema})),
 rows:z.array(z.object({bookingId:z.string(),reference:z.string(),guestName:z.string().nullable(),
  checkIn:z.iso.date(),checkOut:z.iso.date(),nights:guestCountSchema,guests:guestCountSchema,guestNights:guestCountSchema,
  forecastGuestNights:guestCountSchema,nationalities:z.array(z.string()),missingGuestRooms:guestCountSchema,
  status:z.string(),cityTaxMinor:z.null()})),
})});
const nationalityColumns=[['nationality','Nationality'],['guests','Total registered guests'],['guestNights','Guest nights'],['share','Share']] as const;
type NationalitySort=(typeof nationalityColumns)[number][0];
const guestStayColumns=[['reference','Booking'],['guestName','Guest'],['checkIn','Stay'],['nights','Stay nights'],['guests','Guests'],
 ['guestNights','Guest nights'],['nationalities','Nationality'],['cityTaxMinor','City tax']] as const;
type GuestStaySort=(typeof guestStayColumns)[number][0];
function GuestStatisticsReport({hotelId,canExport}:{hotelId:string;canExport:boolean}){
 const today=hotelToday();
 const [basis,setBasis]=useState<'stay'|'booking'>('stay');
 const [range,setRange]=useState(()=>occupancyRange('Last 30 days',today));
 const [countrySort,setCountrySort]=useState<{key:NationalitySort;descending:boolean}>({key:'guests',descending:true});
 const [staySort,setStaySort]=useState<{key:GuestStaySort;descending:boolean}>({key:'checkIn',descending:false});
 const [page,setPage]=useState(1);
 const {from,to}=range;
 const valid=z.iso.date().safeParse(from).success&&z.iso.date().safeParse(to).success&&from<=to&&to<=addDays(from,92);
 const report=useQuery({queryKey:['live','guest-statistics-report',hotelId,basis,from,to],enabled:valid,retry:false,queryFn:async()=>{
  const {data}=guestStatsSchema.parse(await getJson<unknown>(hotelPath('/reports/guest-statistics'),{from,to,basis}));
  if(data.hotelId!==hotelId||data.from!==from||data.to!==to||data.basis!==basis)throw new Error('Report does not match selected property or dates.');
  return data;
 }});
 const data=valid&&!report.isError?report.data:undefined;
 const summary=data?.summary;
 const percentage=(guests:number)=>summary&&summary.guests>0?guests*100/summary.guests:null;
 const formatShare=(guests:number)=>{const share=percentage(guests);return share===null?'—':share.toFixed(1)+'%';};
 const compare=(a:string|number|null,b:string|number|null,descending:boolean)=>{
  if(a===null||b===null)return a===b?0:a===null?1:-1;
  const result=typeof a==='number'&&typeof b==='number'?a-b:String(a).localeCompare(String(b));
  return descending?-result:result;
 };
 const countryValue=(row:z.infer<typeof guestStatsSchema>['data']['nationalities'][number],key:NationalitySort)=>
  key==='share'?percentage(row.guests):key==='nationality'?(row.nationality??'Not recorded'):row[key];
 const countries=[...(data?.nationalities??[])].sort((a,b)=>compare(countryValue(a,countrySort.key),countryValue(b,countrySort.key),countrySort.descending));
 const stayValue=(row:z.infer<typeof guestStatsSchema>['data']['rows'][number],key:GuestStaySort)=>
  key==='nationalities'?row.nationalities.join(', '):row[key];
 const stays=[...(data?.rows??[])].sort((a,b)=>compare(stayValue(a,staySort.key),stayValue(b,staySort.key),staySort.descending));
 const pages=Math.max(1,Math.ceil(stays.length/50)),currentPage=Math.min(page,pages);
 const changeRange=(next:{from:string;to:string})=>{setRange(next);setPage(1);};
 const download=(kind:'nationality'|'stays')=>{
  if(!data||!canExport)return;
  const header:(string|number)[][]=[['Guest statistics - registered guest records'],['Hotel',hotelId],['From',from,'To',to],['Basis',basis],
   ['Registered guest stays, not total occupants; nationality is not country of residence. City tax unavailable.'],[]];
  const rows:(string|number)[][]=kind==='nationality'?
   [['Nationality','Registered guest stays','Guest nights','Share %'],...countries.map(row=>[csvSafe(row.nationality??'Not recorded'),row.guests,row.guestNights,percentage(row.guests)?.toFixed(2)??'Unavailable'])]:
   [['Booking','Guest','Check-in','Check-out','Stay nights','Registered guests','Guest nights','Forecast guest nights','Nationality','City tax','Missing guest rooms','Status'],
    ...stays.map(row=>[row.reference,row.guestName,row.checkIn,row.checkOut,row.nights,row.guests,row.guestNights,row.forecastGuestNights,row.nationalities.join(', '),'Unavailable',row.missingGuestRooms,row.status].map(csvSafe))];
  saveReportCsv('guest-statistics-'+kind+'-'+from+'-'+to+'.csv',[...header,...rows]);
 };
 return <div className="grid min-w-0 gap-5">
  <div className="flex flex-wrap items-center gap-2 print:hidden">
   <label className="flex items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs">
    <span className="sr-only">Date basis</span><select aria-label="Date basis" value={basis} className="bg-[var(--surface)] text-[var(--text)]" onChange={event=>{setBasis(event.target.value==='booking'?'booking':'stay');setPage(1);}}>
     <option value="stay">Stay date</option><option value="booking">Booking date</option>
    </select>
   </label>
   <div className="flex flex-wrap items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-1" role="group" aria-label="Date presets">
    {occupancyPresets.map(preset=>{const dates=occupancyRange(preset,today),selected=from===dates.from&&to===dates.to;
     return <button type="button" key={preset} aria-pressed={selected} onClick={()=>changeRange(dates)}
      className={'rounded-md px-3 py-2 text-xs font-medium '+(selected?'bg-[var(--accent)] text-black':'text-[var(--muted)] hover:bg-[var(--canvas)]')}>{preset}</button>;
    })}
   </div>
   <div className="report-date-inputs">
    <label><span className="sr-only">From</span><input aria-label="From" type="date" value={from} onChange={event=>changeRange({...range,from:event.target.value})}/></label>
    <span className="self-center text-[var(--muted)]">–</span>
    <label><span className="sr-only">To</span><input aria-label="To" type="date" value={to} onChange={event=>changeRange({...range,to:event.target.value})}/></label>
   </div>
   <div className="ml-auto flex gap-2">
    <button type="button" className="icon-btn" title="Refresh report" aria-label="Refresh report" disabled={!valid||report.isFetching} onClick={()=>void report.refetch()}><RefreshCw size={16}/></button>
    {canExport&&<button type="button" className="icon-btn" title="Print report" aria-label="Print report" disabled={!data} onClick={()=>window.print()}><Printer size={16}/></button>}
   </div>
  </div>
  {!valid?<p role="alert" className="report-error">Choose a valid inclusive date range of up to 93 days.</p>:<QueryFeedback loading={report.isPending} error={report.error} onRetry={()=>void report.refetch()}/>}
  {data&&summary&&<>
   <section aria-label="Guest statistics summary" className="grid grid-cols-1 overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--border)] gap-px sm:grid-cols-2 xl:grid-cols-4">
    {[
     {title:'City tax',value:'—',detail:'Separate city tax not recorded'},
     {title:'Guest nights',value:summary.guestNights.toLocaleString('en-PH'),detail:basis==='stay'?'Registered guest nights inside range':'Eligible nights of selected bookings'},
     {title:'Registered guests',value:summary.guests.toLocaleString('en-PH'),detail:'Guest records per booking stay'},
     {title:'Nationalities',value:summary.nationalities.toLocaleString('en-PH'),detail:'Distinct recorded nationality labels'},
    ].map(metric=><div key={metric.title} className="min-w-0 bg-[var(--surface)] p-5">
     <p className="text-xs text-[var(--muted)]">{metric.title}</p><p className="my-2 text-2xl font-semibold tabular-nums">{metric.value}</p>
     <p className="text-xs text-[var(--muted)]">{metric.detail}</p>
    </div>)}
   </section>
   {(summary.forecastGuestNights>0||summary.missingGuestRooms>0)&&<p role="status" className="text-xs leading-relaxed text-[var(--muted)]">
    {summary.forecastGuestNights>0&&<span>{summary.forecastGuestNights} forecast guest nights included. </span>}
    {summary.missingGuestRooms>0&&<span>{summary.missingGuestRooms} eligible room reservations lack a linked guest; their guest counts are unavailable.</span>}
   </p>}
   <section className="grid gap-2" aria-label="Guest register by nationality">
    <div className="flex items-center justify-between"><h3 className="text-sm font-medium text-[var(--muted)]">Guest register by nationality</h3>
     {canExport&&<button type="button" className="icon-btn print:hidden" aria-label="Export nationality CSV" title="Export nationality CSV" onClick={()=>download('nationality')}><Download size={16}/></button>}
    </div>
    <div className="overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)]"><div className="table-scroll"><table className="min-w-[500px]">
     <thead><tr>{nationalityColumns.map(([key,label])=><th scope="col" key={key} aria-sort={countrySort.key===key?(countrySort.descending?'descending':'ascending'):'none'}>
      <button type="button" className={'flex w-full items-center gap-1 '+(key==='nationality'?'justify-start':'justify-end')} onClick={()=>setCountrySort(previous=>({key,descending:previous.key===key?!previous.descending:key!=='nationality'}))}>{label}<ArrowUpDown size={12}/></button>
     </th>)}</tr></thead>
     <tbody>{countries.length===0?<tr><td colSpan={4} className="py-8 text-center text-[var(--muted)]">No registered guests in this range.</td></tr>:countries.map(row=><tr key={row.nationality===null?'unknown':'nationality:'+row.nationality}>
      <td>{row.nationality??'Not recorded'}</td><td className="text-right tabular-nums">{row.guests}</td><td className="text-right tabular-nums">{row.guestNights}</td><td className="text-right tabular-nums">{formatShare(row.guests)}</td>
     </tr>)}</tbody>
    </table></div></div>
   </section>
   <section className="grid gap-2" aria-label="Stays in this range">
    <div className="flex items-center justify-between"><h3 className="text-sm font-medium text-[var(--muted)]">Stays in this range</h3>
     {canExport&&<button type="button" className="icon-btn print:hidden" aria-label="Export stays CSV" title="Export stays CSV" onClick={()=>download('stays')}><Download size={16}/></button>}
    </div>
    <div className="overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)]"><div className="table-scroll"><table className="min-w-[900px]">
     <thead><tr>{guestStayColumns.map(([key,label])=><th scope="col" key={key} aria-sort={staySort.key===key?(staySort.descending?'descending':'ascending'):'none'}>
      <button type="button" className={'flex w-full items-center gap-1 '+(['nights','guests','guestNights','cityTaxMinor'].includes(key)?'justify-end':'justify-start')} onClick={()=>{setStaySort(previous=>({key,descending:previous.key===key?!previous.descending:false}));setPage(1);}}>{label}<ArrowUpDown size={12}/></button>
     </th>)}</tr></thead>
     <tbody>{stays.length===0?<tr><td colSpan={8} className="py-8 text-center text-[var(--muted)]">No eligible stays in this range.</td></tr>:stays.slice((currentPage-1)*50,currentPage*50).map(row=><tr key={row.bookingId}>
      <td><Link className="text-[var(--accent)]" to="/reservations" search={{booking:row.bookingId}}>{row.reference}</Link></td>
      <td>{row.guestName??'—'}<span className="cell-note">{statusLabel(row.status)}</span></td>
      <td className="whitespace-nowrap">{dateLabel(row.checkIn)} – {dateLabel(row.checkOut)}</td>
      <td className="text-right tabular-nums">{row.nights}</td><td className="text-right tabular-nums">{row.guests}{row.missingGuestRooms>0?' known':''}</td>
      <td className="text-right tabular-nums">{row.guestNights}{row.forecastGuestNights>0&&<span className="cell-note">{row.forecastGuestNights} forecast</span>}</td>
      <td>{row.nationalities.join(', ')||'Not recorded'}</td><td className="text-right">—</td>
     </tr>)}</tbody>
    </table></div></div>
    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--muted)]"><span>{stays.length} stays · Page {currentPage} of {pages}</span>
     <div className="flex gap-2 print:hidden"><button type="button" className="btn-inline" disabled={currentPage<=1} onClick={()=>setPage(currentPage-1)}>Previous</button><button type="button" className="btn-inline" disabled={currentPage>=pages} onClick={()=>setPage(currentPage+1)}>Next</button></div>
    </div>
   </section>
   <p className="text-xs leading-relaxed text-[var(--muted)]">Guest counts are registered primary guest records per booking, deduplicated across linked rooms. Guest nights count each registered guest once per night within a booking. Repeat bookings count separately. Additional occupants, adults and children are not reliably captured. Nationality is the current recorded label, not country of residence. Missing nationality is shown as Not recorded. Today and future eligible nights are forecasts. Cancelled and no-show bookings are excluded. City tax is unavailable; VAT is not a substitute. CSV contains all matching rows; print shows the current table page.</p>
  </>}
 </div>;
}

const count=z.number().int().nonnegative();
const forecastSchema=z.object({data:z.object({
 hotelId:z.string(),
 nights:z.array(z.object({date:z.iso.date(),sellable:count,reserved:count,blocked:count,
  groupHeld:count,remaining:count,arrivals:count,departures:count,overcommitted:z.boolean()})).length(14),
})});

function BookingForecast({hotelId}:{hotelId:string}){
 const today=hotelToday();
 const forecast=useQuery({
  queryKey:['live','booking-forecast',hotelId,today],
  retry:false,
  queryFn:async()=>{
   const {data}=forecastSchema.parse(await getJson<unknown>(hotelPath('/reports/booking-forecast')));
   if(data.hotelId!==hotelId||data.nights.some((night,index)=>night.date!==addDays(data.nights[0]!.date,index)))
    throw new Error('The booking forecast does not match the property or date range.');
   return data;
  },
 });
 return <Panel title="Next 14 Days">
  <div className="report-controls">
   <button type="button" className="btn-inline" disabled={forecast.isFetching}
    onClick={()=>void forecast.refetch()}>Refresh</button>
   <Link className="btn-inline" to="/room-calendar">Open Room Calendar</Link>
  </div>
  <p className="report-hint">Booked occupancy uses reservations divided by sellable rooms. Rooms left account for active maintenance blocks and group holds. Departures are scheduled, and housekeeping readiness is checked separately.</p>
  <QueryFeedback loading={forecast.isPending} error={forecast.error} onRetry={()=>void forecast.refetch()}/>
  {forecast.data&&!forecast.isError&&<div className="table-scroll">
   <table>
    <thead><tr><th scope="col">Date</th><th scope="col">Booked / sellable</th><th scope="col">Booked occupancy</th><th scope="col">Arrivals</th><th scope="col">Departures</th><th scope="col">Blocked</th><th scope="col">Group holds</th><th scope="col">Rooms left</th></tr></thead>
    <tbody>{forecast.data.nights.map(night=><tr key={night.date}>
     <th scope="row">{dayHeading(night.date)}</th><td>{night.reserved} / {night.sellable}</td>
     <td>{night.sellable?(night.reserved/night.sellable*100).toFixed(1)+'%':'Unavailable'}</td>
     <td>{night.arrivals}</td><td>{night.departures}</td><td>{night.blocked}</td><td>{night.groupHeld}</td>
     <td><strong>{night.remaining}</strong>{night.overcommitted&&<span className="cell-note">Room type overcommitted</span>}</td>
    </tr>)}</tbody>
   </table>
  </div>}
 </Panel>;
}

const movementEntrySchema=z.object({
 id:z.string(),reference:z.string(),groupReference:z.string().nullable(),
 guestId:z.string().nullable(),guestName:z.string().nullable(),email:z.string().nullable(),phone:z.string().nullable(),
 roomNumber:z.string().nullable(),roomType:z.string().nullable(),checkIn:z.iso.date(),checkOut:z.iso.date(),
 status:z.enum(['confirmed','checked_in','checked_out']),
});
const movementReportSchema=z.object({data:z.object({
 hotelId:z.string(),date:z.iso.date(),today:z.iso.date(),
 arrivals:z.array(movementEntrySchema),departures:z.array(movementEntrySchema),inHouse:z.array(movementEntrySchema),
 summary:z.object({
  arrivals:count,arrivalsCheckedIn:count,arrivalGuests:count,departures:count,departuresCheckedOut:count,
  departureGuests:count,stayovers:count,stayoverGuests:count,inHouse:count,capacity:count,
 }),
 scope:z.literal('scheduled_dates_current_booking_status_and_current_inventory'),
})});
const movementTabs=[['arrivals','Arrivals'],['departures','Departures'],['inHouse','In-house']] as const;
type MovementTab=(typeof movementTabs)[number][0];

function FrontDeskActivityReport({hotelId,canExport}:{hotelId:string;canExport:boolean}){
 const today=hotelToday(),tomorrow=addDays(today,1);
 const [date,setDate]=useState(initialToday);
 const [tab,setTab]=useState<MovementTab>('arrivals');
 const [search,setSearch]=useState('');
 const valid=z.iso.date().safeParse(date).success;
 const report=useQuery({
  queryKey:['live','arrivals-departures-report',hotelId,date],enabled:valid,retry:false,
  queryFn:async()=>{
   const {data}=movementReportSchema.parse(await getJson<unknown>(hotelPath('/reports/arrivals-departures'),{date}));
   if(data.hotelId!==hotelId||data.date!==date)throw new Error('Report does not match selected property or date.');
   return data;
  },
 });
 const data=valid&&!report.isError?report.data:undefined;
 const term=search.trim().toLocaleLowerCase();
 const rows=(data?.[tab]??[]).filter(row=>!term||[row.guestName,row.email,row.phone,row.reference,row.groupReference,row.roomNumber,row.id]
  .some(value=>value?.toLocaleLowerCase().includes(term)));
 const tabLabel=movementTabs.find(([key])=>key===tab)?.[1]??'Arrivals';
 const exportCsv=()=>{
  if(!canExport||!data)return;
  const safe=(value:string|number|null)=>typeof value==='string'&&/^[=+\-@\t\r\n]/.test(value.trimStart())?"'"+value:value??'';
  const records:(string|number)[][]=[
   ['Arrivals & departures'],['Hotel',hotelId],['Date',date],['View',tabLabel],
   ['Scheduled dates and current booking status; current room assignments.'],
   ['Booking','Group','Guest','Email','Phone','Room','Room type','Check-in','Check-out','Status'],
   ...rows.map(row=>[row.reference,row.groupReference,row.guestName,row.email,row.phone,row.roomNumber,row.roomType,row.checkIn,row.checkOut,row.status].map(safe)),
  ];
  const url=URL.createObjectURL(new Blob(['\uFEFF'+records.map(row=>row.map(csvEscape).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}));
  const anchor=document.createElement('a');anchor.href=url;anchor.download='arrivals-departures-'+tab+'-'+date+'.csv';anchor.click();URL.revokeObjectURL(url);
 };
 const summary=data?.summary;
 const occupancy=summary?occupancyRatio(summary.inHouse*100,summary.capacity):null;
 return <div className="grid min-w-0 gap-5">
  <div className="flex flex-wrap items-center gap-2 print:hidden">
   <div className="flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-1" role="group" aria-label="Date presets">
    {[[today,'Today'],[tomorrow,'Tomorrow']].map(([day,label])=><button type="button" key={label} aria-pressed={date===day} onClick={()=>setDate(day!)}
     className={'rounded-md px-3 py-2 text-xs font-medium '+(date===day?'bg-[var(--accent)] text-black':'text-[var(--muted)] hover:bg-[var(--canvas)]')}>{label}</button>)}
   </div>
   <div className="report-date-inputs"><label><span className="sr-only">Activity date</span><input aria-label="Activity date" type="date" value={date} onChange={event=>setDate(event.target.value)}/></label></div>
   <div className="ml-auto flex gap-2">
    <button type="button" className="icon-btn" aria-label="Refresh report" title="Refresh report" disabled={!valid||report.isFetching} onClick={()=>void report.refetch()}><RefreshCw size={16}/></button>
    <button type="button" className="icon-btn" aria-label="Export selected list" title="Export selected list" disabled={!canExport||!data} onClick={exportCsv}><Download size={16}/></button>
    <button type="button" className="icon-btn" aria-label="Print report" title="Print report" disabled={!canExport||!data} onClick={()=>window.print()}><Printer size={16}/></button>
   </div>
  </div>
  {!valid?<p role="alert" className="report-error">Choose a valid activity date.</p>:<QueryFeedback loading={report.isPending} error={report.error} onRetry={()=>void report.refetch()}/>}
  {data&&summary&&<>
   <section aria-label="Daily movement summary" className="grid grid-cols-1 overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--border)] gap-px sm:grid-cols-2 xl:grid-cols-4">
    {[
     {title:'Arrivals',value:String(summary.arrivals),detail:summary.arrivalsCheckedIn+' checked in, '+summary.arrivalGuests+' registered guests'},
     {title:'Departures',value:String(summary.departures),detail:summary.departuresCheckedOut+' checked out, '+summary.departureGuests+' registered guests'},
     {title:'Stayovers',value:String(summary.stayovers),detail:summary.stayoverGuests+' registered guests staying through the night'},
     {title:'In-house occupancy',value:occupancy===null?'—':occupancy.toFixed(1)+'%',detail:summary.inHouse+' of '+summary.capacity+' sellable units that night'},
    ].map(metric=><div key={metric.title} className="min-w-0 bg-[var(--surface)] p-5">
     <p className="text-xs text-[var(--muted)]">{metric.title}</p>
     <p className="my-2 text-2xl font-semibold tabular-nums">{metric.value}</p>
     <p className="text-xs text-[var(--muted)]">{metric.detail}</p>
    </div>)}
   </section>
   <div className="flex flex-wrap items-center justify-between gap-3">
    <label className="search-box max-w-sm print:hidden"><Search size={16} aria-hidden="true"/><input aria-label="Search guest, email, phone or booking" placeholder="Search guest, email, phone or booking" value={search} onChange={event=>setSearch(event.target.value)}/></label>
    <div className="flex flex-wrap gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-1" role="group" aria-label="Movement list">
     {movementTabs.map(([key,label])=><button type="button" key={key} aria-pressed={tab===key} onClick={()=>setTab(key)}
      className={'rounded-md px-3 py-2 text-xs font-medium '+(tab===key?'bg-[var(--accent)] text-black':'text-[var(--muted)] hover:bg-[var(--canvas)]')}>{label} <span className="tabular-nums">{data[key].length}</span></button>)}
    </div>
   </div>
   <section aria-label={tabLabel+' guest list'} className="overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)]">
    {!rows.length?<p className="p-8 text-center text-sm text-[var(--muted)]" role="status">{term?'No matching guests or bookings.':tab==='arrivals'?'Nobody arrives on this day.':tab==='departures'?'Nobody departs on this day.':'No in-house stays for this night.'}</p>:<div className="table-scroll"><table className="min-w-[760px]">
     <thead><tr><th>Guest</th><th>Booking</th><th>Room</th><th>Check-in</th><th>Check-out</th><th>Status</th></tr></thead>
     <tbody>{rows.map(row=><tr key={row.id}>
      <td><strong>{row.guestName??'Unregistered guest'}</strong>{row.email&&<span className="cell-note">{row.email}</span>}{row.phone&&<span className="cell-note">{row.phone}</span>}</td>
      <td>{row.groupReference??row.reference}{row.groupReference&&<span className="cell-note">{row.reference}</span>}</td>
      <td>{row.roomNumber??'Unassigned'}{row.roomType&&<span className="cell-note">{row.roomType}</span>}</td>
      <td>{dayHeading(row.checkIn)}</td><td>{dayHeading(row.checkOut)}</td>
      <td><span className={'status status-'+row.status.replaceAll('_','-')}>{statusLabel(row.status)}</span></td>
     </tr>)}</tbody>
    </table></div>}
   </section>
   <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--muted)]">
    <span>{dayHeading(date)} · {rows.length} of {data[tab].length} room reservations{date>=data.today?' · Overnight forecast':''}</span>
    <Link className="btn-inline print:hidden" to="/front-desk">Open Front Desk</Link>
   </div>
   <p className="text-xs leading-relaxed text-[var(--muted)]">Counts are per room reservation; registered guests are distinct primary guest records, not total people. Arrivals and departures use scheduled dates and current booking status, not historical movement timestamps. In-house occupancy includes eligible stays overlapping the selected night, excluding departures that day. Today and future nights are forecasts, not physical occupancy. Room assignments and sellable capacity reflect current records.</p>
  </>}
 </div>;
}

function SampleReports(){
 const [from,setFrom]=useState(()=>addDays(initialToday(),-29));
 const [to,setTo]=useState(initialToday);
 const valid=isReportRange(from,to);
 const q=useReports({from,to},valid);
 const data=q.data?.data;
 const maxStatus=Math.max(1,...(data?.reservationsByStatus.map(s=>s.count)??[]));
 const maxDay=Math.max(1,...(data?.arrivalsByDay.map(s=>s.count)??[]));
 const arrivalDays=useMemo(()=>data?.arrivalsByDay??[],[data]);
 function preset(days:number){const today=hotelToday();setTo(today);setFrom(addDays(today,1-days));}
 function exportCsv(){
  if(!data||!valid)return;
  const blob=new Blob([reportCsv(data,from,to)],{type:'text/csv;charset=utf-8'});
  const url=URL.createObjectURL(blob);
  const anchor=document.createElement('a');anchor.href=url;anchor.download='friendship-hotel-sample-report-'+from+'-to-'+to+'.csv';
  anchor.click();URL.revokeObjectURL(url);
 }
 return <><DemoNotice/>
  <Heading title="Reports & analytics" description="Explore sample operational reports with clearly separated date-based metrics and current-state snapshots." action={<button className="btn-primary" disabled={!data||!valid} onClick={exportCsv}><Download size={16}/> Export sample CSV</button>}/>
  <section className="report-controls">
   <div className="report-date-inputs"><label>From<input type="date" value={from} onChange={e=>setFrom(e.target.value)}/></label><label>To<input type="date" value={to} onChange={e=>setTo(e.target.value)}/></label></div>
   <div className="view-switch" role="group" aria-label="Report presets">{[7,30,90].map(days=><button key={days} onClick={()=>preset(days)}>{days} days</button>)}</div>
   <span className="table-count">Selected range is inclusive</span>
  </section>
  {!valid&&<p className="report-error" role="alert">Choose valid dates; “From” cannot be later than “To”.</p>}
  {valid&&<QueryFeedback loading={q.isPending} error={q.error}/>}
  {data&&valid&&<>
   <p className="report-notice"><Activity size={17}/> Illustration only. Date filters apply to reservation arrival dates and maintenance report dates. Room and housekeeping figures are current-state mock snapshots; folio totals cover all sample records.</p>
   <div className="report-metrics">
    <Metric title="Arriving reservations" value={String(data.totalArrivals)} subtitle="Check-in within selected dates" icon={<CalendarDays size={19}/>}/>
    <Metric title="Booking value" value={peso(data.bookingValueMinor)} subtitle="Non-cancelled arrivals; NOT revenue" icon={<Wallet size={19}/>}/>
    <Metric title="Rooms occupied" value={String(data.roomSnapshot.occupied)+' / '+data.roomSnapshot.total} subtitle={'Snapshot: '+dateLabel(q.data?.meta.roomSnapshotAsOf??'')} icon={<BedDouble size={19}/>}/>
    <Metric title="Maintenance reported" value={String(data.maintenance.reported)} subtitle="Work orders opened in date range" icon={<Wrench size={19}/>}/>
   </div>
   <div className="report-panels">
    <Panel title="Reservations by status · arrival date"><div className="report-bars">
     {data.reservationsByStatus.map(item=><div key={item.status} className="report-bar-row"><span>{statusLabel(item.status)}</span><div className="report-bar-track"><div style={{width:(item.count/maxStatus*100)+'%'}}/></div><strong>{item.count}</strong></div>)}
    </div></Panel>
    <Panel title="Arrivals by date"><div className="report-chart">
     {arrivalDays.length===0?<div className="report-empty">No arriving reservations in this sample period.</div>:arrivalDays.map(item=><div className="report-chart-column" key={item.date} title={dateLabel(item.date)+': '+item.count}><strong>{item.count}</strong><div style={{height:Math.max(8,item.count/maxDay*130)+'px'}}/><small>{item.date.slice(5)}</small></div>)}
    </div><p className="report-hint">Only dates with sample arrivals are shown. Counts do not represent occupied room nights.</p></Panel>
   </div>
   <div className="report-panels">
    <Panel title="Housekeeping · current task snapshot"><div className="report-mini-stats"><div><ClipboardCheck size={17}/><span>To do</span><strong>{data.housekeeping.todo}</strong></div><div><span>In progress</span><strong>{data.housekeeping.inProgress}</strong></div><div><span>Completed</span><strong>{data.housekeeping.done}</strong></div></div><p className="report-hint">Current task statuses, not productivity over the selected dates.</p></Panel>
    <Panel title="Maintenance · reported in selected dates"><div className="report-mini-stats"><div><span>Open</span><strong>{data.maintenance.open}</strong></div><div><span>In progress</span><strong>{data.maintenance.inProgress}</strong></div><div><span>Resolved</span><strong>{data.maintenance.resolved}</strong></div><div><span>Closed</span><strong>{data.maintenance.closed}</strong></div></div><p className="report-hint">{data.maintenance.highPriority} reported work orders are marked high or urgent. These statuses are current, not historical states at the reporting date.</p></Panel>
   </div>
   <section className="report-financial">
    <header><h3>Folio snapshot · all sample records</h3><span>Not filtered by date · Not a P&L report</span></header>
    <div className="report-financial-grid"><div><span>Sample charges</span><strong>{peso(data.folios.chargesMinor)}</strong></div><div><span>Recorded sample payments</span><strong>{peso(data.folios.paymentsMinor)}</strong></div><div><span>Open balances</span><strong>{peso(data.folios.balanceMinor)}</strong></div></div>
    <p>These figures summarize fictional folio records. Payment totals are not recognized revenue, and date-attributed sales, VAT, RevPAR, ADR, and financial occupancy metrics require a real ledger and explicit hotel reporting policies.</p>
   </section>
  </>}
 </>;
}
