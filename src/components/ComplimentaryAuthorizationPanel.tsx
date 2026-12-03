import {useState} from 'react';
import {useQuery} from '@tanstack/react-query';
import {z} from 'zod';
import {getJson} from '../api/http';
import {hotelPath,readSession} from '../api/session';
import {QueryFeedback} from './QueryFeedback';
import {statusLabel} from '../lib/format';

const nullableText=z.string().nullable();
const positive=z.number().int().positive();
const schema=z.object({data:z.object({
 hotelId:z.string(),from:z.iso.date(),to:z.iso.date(),page:positive,totalPages:positive,total:z.number().int().nonnegative(),
 rows:z.array(z.object({
  id:z.string(),reference:z.string(),status:nullableText,guestName:nullableText,roomNumber:nullableText,
  checkIn:z.iso.date(),checkOut:z.iso.date(),authorizedBy:nullableText,authorizerName:nullableText,
  authorizedAt:nullableText,reason:nullableText,remarks:nullableText,
  currentWaivedValueMinor:z.number().int().nonnegative().nullable(),currency:z.string().regex(/^[A-Z]{3}$/).nullable(),
  extensions:z.array(z.object({id:z.string(),actorId:z.string(),actorName:nullableText,note:nullableText,createdAt:nullableText})),
 })).max(25),
})});

export function ComplimentaryAuthorizationPanel({hotelId,from,to}:{hotelId:string;from:string;to:string}){
 const [page,setPage]=useState(1);
 const q=useQuery({queryKey:['live','complimentary-authorizations',hotelId,from,to,page],retry:false,queryFn:async()=>{
  if(readSession().hotelId!==hotelId)throw new Error('Selected hotel changed.');
  const params=new URLSearchParams({from,to,page:String(page)});
  const {data}=schema.parse(await getJson<unknown>(hotelPath('/reports/complimentary-authorizations')+'?'+params));
  if(readSession().hotelId!==hotelId||data.hotelId!==hotelId||data.from!==from||data.to!==to||data.page!==page)
   throw new Error('Authorization history does not match the requested hotel or dates.');
  return data;
 }});
 const data=q.isError?undefined:q.data;
 return <section aria-label="Complimentary authorization history">
  <div className="report-controls"><h3>Authorization history</h3>
   <button type="button" className="btn-inline" disabled={q.isFetching} onClick={()=>void q.refetch()}>Refresh history</button>
  </div>
  <p className="report-hint">Filtered by original authorization date. Cancelled stays and records missing authorization dates remain visible. Values represent the current whole stay, including extensions, not the amount originally approved. Each room reservation is listed separately. Timestamps are shown as returned by the server.</p>
  <QueryFeedback loading={q.isPending} error={q.error} onRetry={()=>void q.refetch()}/>
  {data&&<><p className="report-hint">{data.total} room reservations</p>
   {data.rows.length===0?<p>No complimentary authorizations found on this page.</p>:<div className="table-scroll"><table>
    <thead><tr><th scope="col">Booking / guest</th><th scope="col">Room / stay</th><th scope="col">Original authorization</th><th scope="col">Reason</th><th scope="col">Current waived value</th><th scope="col">Status</th><th scope="col">Extensions</th></tr></thead>
    <tbody>{data.rows.map(row=><tr key={row.id}>
     <th scope="row">{row.reference}<small className="cell-note">{row.guestName??'Guest unavailable'}</small></th>
     <td>{row.roomNumber??'Unassigned'}<small className="cell-note">{row.checkIn} – {row.checkOut}</small></td>
     <td>{row.authorizerName??(row.authorizedBy?'User #'+row.authorizedBy:'Missing authorizer')}<small className="cell-note">{row.authorizedAt??'Missing authorization date'}</small></td>
     <td>{row.reason??'Missing reason'}{row.remarks&&<small className="cell-note">{row.remarks}</small>}</td>
     <td>{row.currentWaivedValueMinor===null||!row.currency?'Unavailable':new Intl.NumberFormat('en-PH',{style:'currency',currency:row.currency}).format(row.currentWaivedValueMinor/100)}</td>
     <td>{row.status?statusLabel(row.status):'Unknown'}</td>
     <td>{row.extensions.length===0?'None recorded':<details><summary>{row.extensions.length} event(s)</summary>{row.extensions.map(event=><div key={event.id}><strong>{event.actorName??'User #'+event.actorId}</strong><small className="cell-note">{event.createdAt??'Date unavailable'}</small><p>{event.note??'No audit note'}</p></div>)}</details>}</td>
    </tr>)}</tbody>
   </table></div>}
   <div className="report-controls">
    <button type="button" className="btn-inline" disabled={page<=1||q.isFetching} onClick={()=>setPage(p=>p-1)}>Previous</button>
    <span>Page {page} of {data.totalPages}</span>
    <button type="button" className="btn-inline" disabled={page>=data.totalPages||q.isFetching} onClick={()=>setPage(p=>p+1)}>Next</button>
   </div>
  </>}
 </section>;
}
