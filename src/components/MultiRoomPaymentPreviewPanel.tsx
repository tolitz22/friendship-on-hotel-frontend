import {useState,type FormEvent} from 'react';
import {useQuery,useMutation} from '@tanstack/react-query';
import {getPreviewCatalog} from '../api/onlineBookingPreview';
import {previewMultiRoomPayment,type PreviewPaymentInput} from '../api/multiRoomPaymentPreview';
import {hotelToday,addDays} from '../features/reservations/calendarDate';
import {QueryFeedback} from './QueryFeedback';
import './MultiRoomPaymentPreviewPanel.css';
type Room={key:number;roomTypeId:string;adults:number;children:number};
const money=(n:number)=>new Intl.NumberFormat('en-PH',{style:'currency',currency:'PHP'}).format(n/100);
const minor=(v:string)=>{if(!/^\d{1,6}(?:\.\d{1,2})?$/.test(v))throw new Error('Enter a valid PHP amount, up to two decimal places.');const [whole,decimal='']=v.split('.');return Number(whole)*100+Number(decimal.padEnd(2,'0'));};
function Journal({lines}:{lines:{accountCode:string;debitMinor:number;creditMinor:number}[]}){
 return <div className="mrp-scroll"><table><thead><tr><th>Account</th><th>Debit</th><th>Credit</th></tr></thead><tbody>{lines.map((l,i)=><tr key={i}><td>{l.accountCode.replaceAll('_',' ')}</td><td>{l.debitMinor?money(l.debitMinor):'—'}</td><td>{l.creditMinor?money(l.creditMinor):'—'}</td></tr>)}</tbody></table></div>;
}
export function MultiRoomPaymentPreviewPanel({hotelId}:{hotelId:string}){
 const q=useQuery({queryKey:['multi-room-preview-catalog',hotelId],queryFn:()=>getPreviewCatalog(hotelId),retry:false});
 const types=q.data?.types.filter(r=>r.visible&&r.ratePlanId!==null)??[];
 const [checkIn,setCheckIn]=useState(()=>addDays(hotelToday(),1)),[checkOut,setCheckOut]=useState(()=>addDays(hotelToday(),2));
 const [rooms,setRooms]=useState<Room[]>([{key:1,roomTypeId:'',adults:2,children:0},{key:2,roomTypeId:'',adults:2,children:0}]);
 const [nextKey,setNextKey]=useState(3),[fee,setFee]=useState('0'),[refundEnabled,setRefundEnabled]=useState(false);
 const [position,setPosition]=useState(1),[refund,setRefund]=useState('0'),[previous,setPrevious]=useState('0'),[applied,setApplied]=useState('0'),[refundFee,setRefundFee]=useState('0');
 const [error,setError]=useState('');
 const run=useMutation({mutationFn:(input:PreviewPaymentInput)=>previewMultiRoomPayment(hotelId,input)});
 function update(key:number,patch:Partial<Room>){setRooms(old=>old.map(r=>r.key===key?{...r,...patch}:r));run.reset();}
 function submit(e:FormEvent){e.preventDefault();setError('');try{
  const input:PreviewPaymentInput={checkIn,checkOut,rooms:rooms.map(r=>({roomTypeId:r.roomTypeId||types[0]?.id||'',adults:r.adults,children:r.children})),simulatedFeeMinor:minor(fee)};
  if(refundEnabled){input.refunds=[{position,refundMinor:minor(refund),previousRefundMinor:minor(previous),appliedMinor:minor(applied)}];input.simulatedRefundFeeMinor=minor(refundFee);}
  run.mutate(input);
 }catch(e){setError(e instanceof Error?e.message:'Invalid amount.');}}
 const result=run.data;
 return <section className="mrp">
  <div><h3>Multi-room payment simulation</h3><p>Test a proposed online advance and financial allocation using current room rates and tax rules. No payment is collected, verified, refunded or posted.</p></div>
  <QueryFeedback loading={q.isPending} error={q.error} onRetry={()=>void q.refetch()}/>
  {q.data?.policy.paymentMode==='pay_at_hotel'&&<p>Online collection is not configured. Use an approved test property with online advance rules for this simulation.</p>}
  {types.length>0&&<form onSubmit={submit} className="mrp-form">
   <fieldset disabled={run.isPending}><legend>Stay and rooms</legend><div className="mrp-fields"><label>Check in<input type="date" required value={checkIn} onChange={e=>{setCheckIn(e.target.value);run.reset();}}/></label><label>Check out<input type="date" required min={checkIn?addDays(checkIn,1):undefined} value={checkOut} onChange={e=>{setCheckOut(e.target.value);run.reset();}}/></label></div>
    {rooms.map((r,i)=><div key={r.key} className="mrp-room"><strong>Room {i+1}</strong><div className="mrp-fields"><label>Room type<select value={r.roomTypeId||types[0]?.id||''} onChange={e=>update(r.key,{roomTypeId:e.target.value})}>{types.map(t=><option value={t.id} key={t.id}>{t.name}</option>)}</select></label><label>Adults<input type="number" min="1" max="65535" required value={r.adults} onChange={e=>update(r.key,{adults:Number(e.target.value)})}/></label><label>Children<input type="number" min="0" max="65535" required value={r.children} onChange={e=>update(r.key,{children:Number(e.target.value)})}/></label></div>{rooms.length>2&&<button type="button" className="btn-inline" onClick={()=>{setRooms(old=>old.filter(x=>x.key!==r.key));setPosition(1);run.reset();}}>Remove</button>}</div>)}
    <button type="button" className="btn-inline" disabled={rooms.length>=4} onClick={()=>{setRooms(old=>[...old,{key:nextKey,roomTypeId:'',adults:2,children:0}]);setNextKey(k=>k+1);run.reset();}}>Add room</button>
   </fieldset>
   <fieldset disabled={run.isPending}><legend>Simulated gateway evidence</legend><label>Processing fee (PHP)<input inputMode="decimal" required value={fee} onChange={e=>{setFee(e.target.value);run.reset();}}/></label><label className="mrp-check"><input type="checkbox" checked={refundEnabled} onChange={e=>{setRefundEnabled(e.target.checked);run.reset();}}/> Preview partial refund</label>
    {refundEnabled&&<div className="mrp-fields"><label>Room<select value={position} onChange={e=>{setPosition(Number(e.target.value));run.reset();}}>{rooms.map((r,i)=><option key={r.key} value={i+1}>Room {i+1}</option>)}</select></label>{([{label:'Refund principal (PHP)',value:refund,set:setRefund},{label:'Already refunded (PHP)',value:previous,set:setPrevious},{label:'Already applied to AR (PHP)',value:applied,set:setApplied},{label:'Simulated refund fee (PHP)',value:refundFee,set:setRefundFee}]).map(f=><label key={f.label}>{f.label}<input required inputMode="decimal" value={f.value} onChange={e=>{f.set(e.target.value);run.reset();}}/></label>)}</div>}
   </fieldset>
   {error&&<p role="alert">{error}</p>}{run.error&&<p role="alert">{run.error.message}</p>}
   <button className="btn-primary" disabled={run.isPending} type="submit">{run.isPending?'Calculating…':'Calculate preview'}</button>
  </form>}
  {result&&<div className="mrp-result"><h4>Proposed reconciliation — not posted</h4><dl className="mrp-summary">{[{name:'Room charges',n:result.plan.roomTotalMinor},{name:'Online advance',n:result.plan.advanceMinor},{name:'Gateway fee',n:result.plan.feeMinor},{name:'Gateway net',n:result.plan.netMinor},{name:'Due at hotel',n:result.plan.dueAtHotelMinor}].map(x=><div key={x.name}><dt>{x.name}</dt><dd>{money(x.n)}</dd></div>)}</dl>
   <h4>Single receipt journal</h4><Journal lines={result.plan.receiptJournalLines}/>
   {result.plan.allocations.map((a,i)=><div key={a.position}><h4>Room {a.position} · {result.rooms[i].roomName}</h4><p>Advance {money(a.advanceMinor)} · Due at hotel {money(a.dueAtHotelMinor)}</p>{a.depositJournalLines.length>0?<Journal lines={a.depositJournalLines}/>:<p>No deposit allocation.</p>}</div>)}
   {result.refund&&<div><h4>Proposed refund</h4><p>Guest principal {money(result.refund.principalMinor)} · Gateway deduction {money(result.refund.deductionMinor)}</p><Journal lines={result.refund.journalLines}/></div>}
   <h4>Recovery if confirmation fails</h4><p>{money(result.plan.recovery.unappliedReceiptMinor)} would remain unapplied. No room deposits or booking records would be allocated. Finance review is required.</p>
  </div>}
 </section>;
}
