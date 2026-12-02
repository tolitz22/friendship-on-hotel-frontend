import {useState,type FormEvent} from 'react';
import {useQuery,useMutation,useQueryClient} from '@tanstack/react-query';
import {getPreviewCatalog} from '../api/onlineBookingPreview';
import {createGatewayAttempt,getGatewayRegistry,reconcileGatewayAttempt,type GatewayAttemptInput,type GatewayAttempt} from '../api/multiRoomGatewayRegistry';
import {hotelToday,addDays} from '../features/reservations/calendarDate';
import {QueryFeedback} from './QueryFeedback';
import './MultiRoomPaymentPreviewPanel.css';
type Room={key:number;roomTypeId:string;adults:number;children:number};
const money=(v:number|null)=>v===null?'—':new Intl.NumberFormat('en-PH',{style:'currency',currency:'PHP'}).format(v/100);
const labels:Record<GatewayAttempt['status'],string>={creating:'Creating',creation_unknown:'Creation requires review',active:'Awaiting test payment',review_required:'Expired proposal — review',expired:'Expired',test_verified:'Test receipt verified',late_test_payment:'Late test payment — review'};
export function MultiRoomGatewayRegistryPanel({hotelId}:{hotelId:string}){
 const client=useQueryClient(),key=['multi-room-gateway-registry',hotelId];
 const q=useQuery({queryKey:key,queryFn:()=>getGatewayRegistry(hotelId),retry:false,refetchInterval:30000});
 const catalog=useQuery({queryKey:['multi-room-registry-catalog',hotelId],queryFn:()=>getPreviewCatalog(hotelId),retry:false,enabled:q.data?.enabled===true});
 const types=catalog.data?.types.filter(r=>r.visible&&r.ratePlanId!==null)??[];
 const [checkIn,setCheckIn]=useState(()=>addDays(hotelToday(),1)),[checkOut,setCheckOut]=useState(()=>addDays(hotelToday(),2));
 const [rooms,setRooms]=useState<Room[]>([{key:1,roomTypeId:'',adults:2,children:0},{key:2,roomTypeId:'',adults:2,children:0}]);
 const [next,setNext]=useState(3),[accepted,setAccepted]=useState(false),[creating,setCreating]=useState(false);
 const [submitted,setSubmitted]=useState<GatewayAttemptInput|null>(null),[selected,setSelected]=useState<string|null>(null),[recovery,setRecovery]=useState('');
 const create=useMutation({mutationFn:(input:GatewayAttemptInput)=>createGatewayAttempt(hotelId,input),onSuccess:async a=>{setSelected(a.id);setCreating(false);setSubmitted(null);setAccepted(false);await client.invalidateQueries({queryKey:key});},onError:()=>{void client.invalidateQueries({queryKey:key});}});
 const verify=useMutation({mutationFn:(input:{id:string;session?:string})=>reconcileGatewayAttempt(hotelId,input.id,input.session),onSuccess:async()=>{setRecovery('');await client.invalidateQueries({queryKey:key});},onError:()=>{void client.invalidateQueries({queryKey:key});}});
 const current=q.data?.attempts.find(a=>a.id===selected);
 const disabled=create.isPending||submitted!==null;
 function update(k:number,patch:Partial<Room>){setRooms(old=>old.map(r=>r.key===k?{...r,...patch}:r));}
 function submit(e:FormEvent){e.preventDefault();if(!accepted||!q.data?.enabled||!types.length||create.isPending)return;
  const input=submitted??{requestKey:crypto.randomUUID(),checkIn,checkOut,rooms:rooms.map(r=>({roomTypeId:r.roomTypeId||types[0]?.id||'',adults:r.adults,children:r.children})),acceptTestOnly:true as const};
  setSubmitted(input);create.mutate(input);
 }
 return <section className="mrp">
  <div><h3>Multi-room test payment registry</h3><p>Sandbox only. No real payment, inventory hold, booking, journal or refund is created.</p></div>
  <QueryFeedback loading={q.isPending} error={q.error} onRetry={()=>void q.refetch()}/>
  {q.data&&!q.data.enabled&&<p>Test checkout creation and verification are disabled for this property. Existing evidence remains visible.</p>}
  {q.data?.enabled&&<><button type="button" className="btn-primary" disabled={creating} onClick={()=>{setCreating(true);create.reset();}}>New sandbox checkout</button>
   {creating&&<><QueryFeedback loading={catalog.isPending} error={catalog.error} onRetry={()=>void catalog.refetch()}/>
   {types.length>0&&<form className="mrp-form" onSubmit={submit}>
    <fieldset disabled={disabled}><legend>Review rooms and stay</legend><div className="mrp-fields"><label>Check in<input type="date" required value={checkIn} onChange={e=>setCheckIn(e.target.value)}/></label><label>Check out<input type="date" min={checkIn?addDays(checkIn,1):undefined} required value={checkOut} onChange={e=>setCheckOut(e.target.value)}/></label></div>
    {rooms.map((r,i)=><div key={r.key} className="mrp-room"><strong>Room {i+1}</strong><div className="mrp-fields"><label>Room type<select value={r.roomTypeId||types[0]?.id||''} onChange={e=>update(r.key,{roomTypeId:e.target.value})}>{types.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</select></label><label>Adults<input type="number" required min="1" max="65535" value={r.adults} onChange={e=>update(r.key,{adults:Number(e.target.value)})}/></label><label>Children<input type="number" required min="0" max="65535" value={r.children} onChange={e=>update(r.key,{children:Number(e.target.value)})}/></label></div>{rooms.length>2&&<button className="btn-inline" type="button" onClick={()=>setRooms(old=>old.filter(x=>x.key!==r.key))}>Remove</button>}</div>)}
    <button type="button" className="btn-inline" disabled={rooms.length>=4} onClick={()=>{setRooms(old=>[...old,{key:next,roomTypeId:'',adults:2,children:0}]);setNext(n=>n+1);}}>Add room</button>
    <label className="mrp-check"><input type="checkbox" required checked={accepted} onChange={e=>setAccepted(e.target.checked)}/> I will use test-mode payment details only.</label></fieldset>
    {create.error&&<p role="alert">{create.error.message} Retry with the same request key or review existing attempts before starting another.</p>}
    <div className="wmr-actions"><button type="button" className="btn-inline" disabled={create.isPending} onClick={()=>{setCreating(false);setSubmitted(null);setAccepted(false);}}>Close</button><button type="submit" className="btn-primary" disabled={!accepted||create.isPending}>{create.isPending?'Creating…':submitted?'Retry same request':'Create test checkout'}</button></div>
   </form>}</>}
  </>}
  <div className="wmr-heading"><h4>Recorded attempts</h4><button className="btn-inline" type="button" disabled={q.isFetching} onClick={()=>void q.refetch()}>Refresh</button></div>
  {q.data?.attempts.length===0&&<p>No sandbox payment attempts.</p>}
  <div className="wmr-list">{q.data?.attempts.map(a=><button type="button" key={a.id} className={'wmr-item'+(selected===a.id?' wmr-selected':'')} onClick={()=>{setSelected(a.id);setRecovery('');verify.reset();}}><div><strong>{a.reference}</strong><small>{labels[a.status]} · {a.rooms.length} rooms</small></div><strong>{money(a.grossMinor)}</strong></button>)}</div>
  {current&&<div className="wmr-detail">
   <h4>{labels[current.status]}</h4><p>{current.reference} · TEST only</p>
   <dl className="mrp-summary">{[{label:'Combined advance',n:current.grossMinor},{label:'Verified fee',n:current.feeMinor},{label:'Verified net',n:current.netMinor}].map(x=><div key={x.label}><dt>{x.label}</dt><dd>{money(x.n)}</dd></div>)}</dl>
   {current.providerSessionId&&<p>Session: {current.providerSessionId}</p>}{current.providerPaymentId&&<p>Payment: {current.providerPaymentId}</p>}
   <p>Proposal expires: {new Date(current.expiresAt).toLocaleString()}</p>
   {current.rooms.map((r,i)=><div className="wmr-line" key={i}><div><strong>Room {i+1} · {r.roomName}</strong><small>{r.adults} adults, {r.children} children</small></div><strong>{money(r.advanceMinor)}</strong></div>)}
   {current.providerVerified&&<p>Provider evidence verified. {current.allocationCount} planned allocation records; nothing posted to folios.</p>}
   {current.status==='late_test_payment'&&<p>Late payment preserved for test recovery review. No booking is created.</p>}
   {current.exceptionCode&&<p>Review: {current.exceptionCode.replaceAll('_',' ')}</p>}
   {q.data?.enabled&&current.checkoutUrl&&<a href={current.checkoutUrl} target="_blank" rel="noreferrer">Open PayMongo test checkout</a>}
   {current.status==='creation_unknown'&&!current.providerSessionId&&<label>Original sandbox session ID<input value={recovery} onChange={e=>setRecovery(e.target.value)} placeholder="cs_…"/></label>}
   <button type="button" className="btn-primary" disabled={!q.data?.enabled||verify.isPending||(!current.providerSessionId&&!(current.status==='creation_unknown'&&/^cs_[A-Za-z0-9]+$/.test(recovery)))} onClick={()=>verify.mutate({id:current.id,session:current.providerSessionId?undefined:recovery})}>{verify.isPending?'Retrieving…':'Retrieve provider evidence'}</button>
   {verify.error&&<p role="alert">{verify.error.message}</p>}
  </div>}
 </section>;
}
