import {useState} from 'react';
import {Link} from '@tanstack/react-router';
import {Clock3,RefreshCw,ArrowRight,Search,ChevronDown,AlertTriangle} from 'lucide-react';
import {auditCategories,useBusinessAudit,type AuditCategory} from '../../../api/businessAudit';
import {readableDateTime,statusLabel} from '../../../lib/format';
import {QueryFeedback} from '../../../components/QueryFeedback';
import {ApiError} from '../../../api/http';
import '../../../components/BusinessAuditTimeline.css';

const labels:Record<AuditCategory,string>={bookings:'Bookings',housekeeping:'Housekeeping',maintenance:'Maintenance',staff:'Staff access',catalog:'Catalog',payments:'Payments & folios',cashier:'Cashier shifts',expenses:'Expenses',finance:'Financial operations'};

export function BusinessAuditTimeline({hotelId}:{hotelId:string}){
 return <BusinessAuditWorkspace key={hotelId} hotelId={hotelId}/>;
}

function BusinessAuditWorkspace({hotelId}:{hotelId:string}){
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
 return <section className="audit-log-panel" aria-label="Audit logs">
  <div className="audit-log-toolbar">
   <div className="audit-log-title">
    <div><h3>Activity history</h3><p>Read-only record of staff and system activity.</p></div>
    <button type="button" className="rr-secondary-action" disabled={query.isFetching} onClick={()=>void query.refetch()}><RefreshCw size={15} aria-hidden="true"/> {query.isFetching&&!query.isFetchingNextPage?'Refreshing…':'Refresh'}</button>
   </div>
   <div className="audit-log-filters">
    <label className="audit-log-field">Search loaded logs
     <span className="audit-log-search"><Search size={16} aria-hidden="true"/><input aria-label="Search loaded audit logs" type="search" placeholder="Action, user ID or record ID" value={search} onChange={event=>setSearch(event.target.value)}/></span>
    </label>
    <label className="audit-log-field">Department<select value={category} onChange={event=>{const value=auditCategories.find(key=>key===event.target.value);setCategory(value??'all');}}><option value="all">All departments</option>{auditCategories.map(key=><option key={key} value={key}>{labels[key]}</option>)}</select></label>
    <label className="audit-log-field">Date range<select value={days} onChange={event=>setDays(Number(event.target.value))}>{[7,30,90].map(value=><option key={value} value={value}>Last {value} days</option>)}</select></label>
   </div>
   {(query.data||filtered)&&<div className="audit-log-meta" aria-live="polite">
    <span>{query.data?(keyword?matching.length+' of '+items.length+' loaded':items.length+' loaded')+' '+(items.length===1?'log':'logs'):'Filters applied'}</span>
    {filtered?<button type="button" onClick={clearFilters}>Clear filters</button>:<span>Newest first</span>}
   </div>}
  </div>
  {(query.isPending||query.error)&&<div className="audit-log-feedback"><QueryFeedback loading={query.isPending} error={query.error} onRetry={()=>void query.refetch()}/></div>}
  {failedRequest&&<div className="audit-log-error" role="status">
   Audit history could not be retrieved (HTTP {failedRequest.status}).
   {failedRequest.requestId&&<> Support reference: <code className="select-all">{failedRequest.requestId}</code>.</>}
   {query.data&&<> Previously loaded logs may be out of date.</>}
  </div>}
  {unavailable.length>0&&<div role="alert" className="audit-log-notice">
   <AlertTriangle size={18} aria-hidden="true"/>
   <div><strong>Some audit history is unavailable</strong><p>Showing available records only. Affected departments: {Array.from(new Set(unavailable.map(source=>labels[source.category]))).join(', ')}. This is not a complete audit history.</p><details><summary>Source details</summary><p>{unavailable.map(source=>source.source).join(', ')}</p></details></div>
  </div>}
  {query.data&&<>
   {matching.length===0?<div className="audit-log-empty"><Clock3 size={22} aria-hidden="true"/><strong>{items.length===0?(unavailable.length||query.error?'No available activity':'No recorded activity'):'No matching loaded logs'}</strong><p>{items.length===0?(unavailable.length||query.error?'Audit history could not be fully verified. Refresh or try another department.':'Try another department or date range.'):query.hasNextPage?'Load older activity or change your search.':'Try another search or clear your filters.'}</p></div>:<div className="audit-log-table">
    <div className="audit-log-columns" aria-hidden="true"><span>Action / Department</span><span>Performed by</span><span>Record</span><span>Date &amp; time</span><span/></div>
    {matching.map(item=><details className="audit-log-entry" key={item.id}>
     <summary className="audit-log-row">
      <div><strong>{statusLabel(item.action)}</strong><small>{labels[item.category]}</small></div>
      <div><span className="audit-log-mobile-label">Performed by</span>{item.actorId?'User #'+item.actorId:'Not recorded'}</div>
      <div><span className="audit-log-mobile-label">Record</span>#{item.subjectId}</div>
      <div><span className="audit-log-mobile-label">Date &amp; time</span>{readableDateTime(item.createdAt)}</div>
      <ChevronDown size={16} aria-hidden="true"/>
     </summary>
     <div className="audit-log-detail">
      <dl>
       <div><dt>Event ID</dt><dd>{item.id}</dd></div>
       <div><dt>Event source</dt><dd>{item.source}</dd></div>
      </dl>
      {item.category==='bookings'&&<Link className="rr-secondary-action" to="/reservations" search={{booking:item.subjectId}}>View booking <ArrowRight size={14}/></Link>}
     </div>
    </details>)}
   </div>}
   {query.hasNextPage&&<div className="audit-log-footer">
    <button className="rr-secondary-action" type="button" disabled={query.isFetching} onClick={()=>void query.fetchNextPage()}>{query.isFetchingNextPage?'Loading older logs…':'Load older logs'}</button>
    {keyword&&<p>Search covers loaded logs only.</p>}
   </div>}
  </>}
 </section>;
}
