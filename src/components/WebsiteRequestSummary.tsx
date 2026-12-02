import {useQuery} from '@tanstack/react-query';
import {Link} from '@tanstack/react-router';
import {Inbox,ArrowRight} from 'lucide-react';
import {z} from 'zod';
import {getJson} from '../api/http';
export function WebsiteRequestSummary({hotelId}:{hotelId:string}){
 const q=useQuery({queryKey:['online-booking-request-summary',hotelId],queryFn:async()=>{
 const {data}=z.object({data:z.object({hotelId:z.string(),pendingCount:z.number().int().nonnegative(),firstRequestId:z.uuid().nullable(),notificationsEnabled:z.boolean()})}).parse(await getJson<unknown>('/hotels/'+encodeURIComponent(hotelId)+'/online-booking-request-summary'));
 if(data.hotelId!==hotelId||(data.pendingCount>0)!==(data.firstRequestId!==null))throw new Error('Invalid website workload summary.');return data;
 },retry:false,refetchInterval:15000});
 if(q.isError)return <p role="status">Website request summary unavailable. <button className="btn-inline" type="button" onClick={()=>void q.refetch()}>Retry</button></p>;
 const d=q.data;if(!d||!d.pendingCount||!d.firstRequestId)return null;
 return <section className="mdesk-overdue" aria-label="Website booking requests"><Inbox size={22}/><strong>{d.pendingCount} website booking request{d.pendingCount===1?'':'s'}</strong><span>Review before the inventory hold expires.</span><Link className="mdesk-action" to="/settings" search={{hotel:hotelId,request:d.firstRequestId}}>Review requests <ArrowRight size={15}/></Link></section>;
}
