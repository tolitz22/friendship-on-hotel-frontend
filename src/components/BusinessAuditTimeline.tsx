import {useState} from 'react';
import {Link} from '@tanstack/react-router';
import {Clock3,RefreshCw,ArrowRight,Search,ChevronDown,AlertTriangle} from 'lucide-react';
import {auditCategories,useBusinessAudit,type AuditCategory} from '../api/businessAudit';
import {readableDateTime,statusLabel} from '../lib/format';
import {QueryFeedback} from './QueryFeedback';
import {ApiError} from '../api/http';

const labels:Record<AuditCategory,string>={bookings:'Bookings',housekeeping:'Housekeeping',maintenance:'Maintenance',staff:'Staff access',catalog:'Catalog',payments:'Payments & folios',cashier:'Cashier shifts',expenses:'Expenses',finance:'Financial operations'};

export function BusinessAuditTimeline({hotelId}:{hotelId:string}){
 const [category,setCategory]=useState<AuditCategory|'all'>('all');
 const [days,setDays]=useState(30);
 const [search,setSearch]=useState('');
 const query=useBusinessAudit(hotelId,category,days);
 const items=Array.from(new Map((query.data?.pages.flatMap(page=>page.data.items)??[]).map(item=>[item.id,item])).values());
 const unavailable=Array.from(new Map((query.data?.pages.flatMap(page=>page.meta.unavailableSources)??[]).map(source=>[source.category+':'+source.source,source])).values());
 const keyword=search.trim().toLocaleLowerCase();
 const matching=items.filter(item=>!keyword||[labels[item.category],item.action,statusLabel(item.action),item.subjectId,'Record #'+item.subjectId,item.actorId??'',item.actorId?'User #'+item.actorId:'Actor not recorded',readableDateTime(item.createdAt),item.source,item.id].some(value=>String(value).toLocaleLowerCase().includes(keyword)));
 const filtered=category!=='all'||days!==30||!!search;
 const failedRequest=query.error instanceof ApiError&&query.error.status>=500?query.error:null;
 function clearFilters(){setCategory('all');setDays(30);setSearch('');}
 return <section className="ops-history space-y-4" aria-label="Audit logs">
  <div className="flex flex-wrap items-center justify-between gap-3">
   <div><h2 className="text-base font-semibold">Activity history</h2><p className="text-sm opacity-70">Read-only record of actions across hotel operations.</p></div>
   <button type="button" className="rr-secondary-action" disabled={query.isFetching} onClick={()=>void query.refetch()}><RefreshCw size={16}/> {query.isFetching&&!query.isFetchingNextPage?'Refreshing…':'Refresh'}</button>
  </div>
  <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_auto] xl:items-end">
   <label className="min-w-0 text-sm font-medium sm:col-span-2 xl:col-span-1">Search loaded logs
    <span className="ops-search mt-1 flex w-full"><Search size={17} aria-hidden="true"/><input className="min-w-0 flex-1" aria-label="Search loaded audit logs" type="search" placeholder="Action, user ID or record ID" value={search} onChange={event=>setSearch(event.target.value)}/></span>
   </label>
   <label className="text-sm font-medium">Department<select className="wizard-input mt-1 w-full" value={category} onChange={event=>setCategory(event.target.value as AuditCategory|'all')}><option value="all">All departments</option>{auditCategories.map(key=><option key={key} value={key}>{labels[key]}</option>)}</select></label>
   <label className="text-sm font-medium">Date range<select className="wizard-input mt-1 w-full" value={days} onChange={event=>setDays(Number(event.target.value))}>{[7,30,90].map(value=><option key={value} value={value}>Last {value} days</option>)}</select></label>
   {filtered&&<button type="button" className="rr-secondary-action justify-center" onClick={clearFilters}>Clear filters</button>}
  </div>
  <QueryFeedback loading={query.isPending} error={query.error} onRetry={()=>void query.refetch()}/>
  {failedRequest&&<div className="px-1 text-xs opacity-75" role="status">
   Audit history could not be retrieved from the server (HTTP {failedRequest.status}).
   {failedRequest.requestId&&<> Support reference: <code className="select-all break-all">{failedRequest.requestId}</code>.</>}
   {unavailable.length>0&&<div role="alert" className="flex items-start gap-3 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm">
   <AlertTriangle size={18} className="mt-0.5 shrink-0 text-amber-600" aria-hidden="true"/>
   <div><strong>Some audit history is unavailable</strong><p>Showing available records only. Missing sources: {Array.from(new Set(unavailable.map(source=>labels[source.category]))).join(', ')}. This is not a complete audit history.</p><details className="mt-1"><summary className="cursor-pointer text-xs">Source details</summary><p className="break-words text-xs">{unavailable.map(source=>source.source).join(', ')}</p></details></div>
  </div>}
  {query.data&&<> Previously loaded logs are shown below and may be out of date.</>}
  </div>}
  {query.data&&<>
   <div className="flex flex-wrap items-center justify-between gap-2 text-xs opacity-75" aria-live="polite">
    <span>{matching.length} {keyword?'matching of '+items.length+' loaded':'loaded'} {items.length===1?'log':'logs'}</span><span>Newest activity first</span>
   </div>
   {matching.length===0?<div className="ops-no-tasks"><Clock3 size={24}/><strong>{items.length===0?(unavailable.length||query.error?'No available activity':'No recorded activity'):'No matching loaded logs'}</strong><p>{items.length===0?(unavailable.length||query.error?'Audit history could not be fully verified. Refresh or try another department.':'Try another department or date range.'):query.hasNextPage?'Load older activity or change your search.':'Try another search or clear your filters.'}</p></div>:<div className="min-w-0 overflow-hidden rounded-xl border border-slate-500/20">
    <div className="hidden grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_24px] gap-4 border-b border-slate-500/20 bg-slate-500/5 px-4 py-3 text-xs font-semibold opacity-75 lg:grid" aria-hidden="true">
     <span>Action / Department</span><span>Performed by</span><span>Record</span><span>Date &amp; time</span><span/>
    </div>
    {matching.map(item=><details className="group border-b border-slate-500/20 last:border-b-0" key={item.id}>
     <summary className="grid cursor-pointer list-none grid-cols-[minmax(0,1fr)_24px] items-start gap-3 px-4 py-4 hover:bg-slate-500/5 focus-visible:outline-2 focus-visible:outline-offset-[-2px] lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_24px] lg:items-center [&::-webkit-details-marker]:hidden">
      <div className="min-w-0 break-words"><strong className="block text-sm">{statusLabel(item.action)}</strong><span className="text-xs opacity-70">{labels[item.category]}</span></div>
      <div className="col-start-1 min-w-0 break-words text-sm lg:col-start-auto"><span className="mr-2 text-xs opacity-70 lg:hidden">Performed by</span>{item.actorId?'User #'+item.actorId:'Not recorded'}</div>
      <div className="col-start-1 min-w-0 break-words text-sm lg:col-start-auto"><span className="mr-2 text-xs opacity-70 lg:hidden">Record</span>#{item.subjectId}</div>
      <div className="col-start-1 min-w-0 break-words text-sm opacity-80 lg:col-start-auto">{readableDateTime(item.createdAt)}</div>
      <ChevronDown size={17} className="col-start-2 row-start-1 justify-self-end opacity-60 transition-transform group-open:rotate-180 lg:col-start-5" aria-hidden="true"/>
     </summary>
     <div className="space-y-3 border-t border-slate-500/15 bg-slate-500/5 px-4 py-4">
      <dl className="grid gap-3 text-sm sm:grid-cols-2">
       <div><dt className="text-xs opacity-70">Event ID</dt><dd className="break-all font-medium">{item.id}</dd></div>
       <div><dt className="text-xs opacity-70">Event source</dt><dd className="break-all font-medium">{item.source}</dd></div>
      </dl>
      {item.category==='bookings'&&<Link className="rr-secondary-action inline-flex" to="/reservations" search={{booking:item.subjectId}}>View booking <ArrowRight size={14}/></Link>}
     </div>
    </details>)}
   </div>}
   {query.hasNextPage&&<button className="rr-secondary-action w-full justify-center" type="button" disabled={query.isFetching} onClick={()=>void query.fetchNextPage()}>{query.isFetchingNextPage?'Loading older logs…':'Load older logs'}</button>}
   {keyword&&query.hasNextPage&&<p className="text-xs opacity-70">Search covers loaded logs only. Load older logs to search more activity in the selected date range.</p>}
  </>}
 </section>;
}
