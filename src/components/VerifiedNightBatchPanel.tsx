import {useState,useRef} from 'react';
import {useQuery,useQueryClient} from '@tanstack/react-query';
import {loadNightBatch,executeNightBatch,type BatchAction} from '../api/verifiedNightBatch';
import {readSession} from '../api/session';
import {Panel} from './ui';
import {QueryFeedback} from './QueryFeedback';
import {readableDate} from '../lib/format';

const labels:Record<BatchAction,string>={prepare:'Prepare assessments',approve:'Approve assessments',recognize:'Recognize revenue'};
const acknowledgements:Record<BatchAction,string>={
 prepare:'I reviewed every selected room night and verified that no statutory benefit applies.',
 approve:'I independently reviewed each selected assessment and authorize its accounting entries.',
 recognize:'I verified that each selected night is earned and ready for revenue recognition.',
};
const peso=(minor:number)=>new Intl.NumberFormat('en-PH',{style:'currency',currency:'PHP'}).format(minor/100);

export function VerifiedNightBatchPanel({hotelId,onCompleted}:{hotelId:string;onCompleted:()=>Promise<void>}){
 const client=useQueryClient();
 const [open,setOpen]=useState(false);
 const [action,setAction]=useState<BatchAction>('prepare');
 const [after,setAfter]=useState('');
 const [selected,setSelected]=useState<Record<string,string>>({});
 const [ack,setAck]=useState(false);
 const [busy,setBusy]=useState(false);
 const [feedback,setFeedback]=useState('');
 const [error,setError]=useState('');
 const running=useRef(false);
 const query=useQuery({queryKey:['live','verified-night-batch',hotelId,action,after],enabled:open,
  queryFn:({signal})=>loadNightBatch(hotelId,action,after,signal),retry:false,staleTime:0});
 const rows=query.data?.rows??[];
 const chosen=rows.filter(r=>selected[r.entryId]===r.reviewToken);
 const total=(key:'grossMinor'|'netMinor'|'vatMinor')=>chosen.reduce((sum,r)=>sum+r[key],0);
 const valid=chosen.length>0&&chosen.length===Object.keys(selected).length;
 function clear(){setSelected({});setAck(false);}
 function selectAction(next:BatchAction){setAction(next);setAfter('');clear();setFeedback('');setError('');}
 async function run(){
  if(running.current||busy||!valid||!ack||!query.data?.enabled||!query.data.businessDate||query.isFetching||readSession().hotelId!==hotelId)return;
  running.current=true;setBusy(true);setFeedback('');setError('');
  try{
   const result=await executeNightBatch(hotelId,action,query.data.businessDate,chosen);
   if(readSession().hotelId!==hotelId)return;
   clear();setAfter('');
   setFeedback(result.processed+' room nights processed. '+(action==='prepare'?'A different administrator must approve them.':'Accounting action completed.'));
   await Promise.allSettled([
    client.invalidateQueries({queryKey:['live','verified-night-batch',hotelId]}),
    client.invalidateQueries({queryKey:['live','folio-accounting-assessments',hotelId]}),
    client.invalidateQueries({queryKey:['live','folio-accounting-nights',hotelId]}),
    client.invalidateQueries({queryKey:['live','settlement-statement',hotelId]}),
    client.invalidateQueries({queryKey:['live','billing-folios',hotelId]}),
    onCompleted(),
   ]);
  }catch(e){
   if(readSession().hotelId===hotelId){setError((e instanceof Error?e.message:'Batch request failed.')+' Refresh the queue to verify the outcome before retrying.');clear();await query.refetch();}
  }finally{running.current=false;setBusy(false);}
 }
 return <Panel title="Batch nightly accounting">
  <div className="desk-tools"><p className="desk-muted">Review up to 25 eligible room nights from the current business date in one action.</p>
   <button type="button" className="btn-inline" disabled={busy} aria-expanded={open} onClick={()=>{setOpen(v=>!v);clear();}}>{open?'Hide batch queue':'Open batch queue'}</button></div>
  {open&&<>
   <div className="flex flex-wrap gap-2 py-3" role="group" aria-label="Batch accounting stage">
    {(Object.keys(labels) as BatchAction[]).map(a=><button key={a} type="button" className={a===action?'btn-primary':'btn-inline'} aria-pressed={a===action} disabled={busy} onClick={()=>selectAction(a)}>{labels[a]}</button>)}
   </div>
   <QueryFeedback loading={query.isPending} error={query.error} onRetry={()=>{clear();void query.refetch();}}/>
   {query.data&&!query.data.enabled&&<p role="status" className="desk-muted">Batch accounting is not activated for this hotel or the financial business date is not open.</p>}
   {query.data?.enabled&&<>
    <p>Business date: <strong>{readableDate(query.data.businessDate??'')}</strong></p>
    <p className="desk-muted">Only standard, evidence-backed room nights are listed. Use individual review for benefit eligibility, exceptions, corrections and older nights.</p>
    {rows.length===0?<p role="status">No eligible room nights for this stage.</p>:<>
     <div className="desk-tools"><label><input type="checkbox" checked={rows.length>0&&chosen.length===rows.length} disabled={busy||query.isFetching} onChange={e=>{setSelected(e.target.checked?Object.fromEntries(rows.map(r=>[r.entryId,r.reviewToken])):{});setAck(false);}}/> Select this page ({rows.length})</label>
     <span>{chosen.length} selected</span></div>
     <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{rows.map(r=><label className="ex-record cursor-pointer" key={r.entryId}>
      <div className="flex items-start gap-2"><input type="checkbox" checked={selected[r.entryId]===r.reviewToken} disabled={busy||query.isFetching} onChange={e=>{setSelected(prev=>{const next={...prev};if(e.target.checked)next[r.entryId]=r.reviewToken;else delete next[r.entryId];return next;});setAck(false);}}/>
       <div><strong>{r.reference}</strong><div className="desk-muted">Room charge #{r.entryId}{r.preparedBy?' · Prepared by #'+r.preparedBy:''}</div></div></div>
      <div className="rb-summary-row"><span>Gross charge</span><strong>{peso(r.grossMinor)}</strong></div>
      <div className="rb-summary-row"><span>Net revenue</span><strong>{peso(r.netMinor)}</strong></div>
      <div className="rb-summary-row"><span>VAT</span><strong>{peso(r.vatMinor)}</strong></div>
     </label>)}</div>
     <div className="night-audit-metrics">
      <div className="night-audit-metric"><small>Selected gross</small><strong>{peso(total('grossMinor'))}</strong></div>
      <div className="night-audit-metric"><small>Net revenue</small><strong>{peso(total('netMinor'))}</strong></div>
      <div className="night-audit-metric"><small>VAT</small><strong>{peso(total('vatMinor'))}</strong></div>
     </div>
     <label className="night-review-ack"><input type="checkbox" checked={ack&&valid} disabled={busy||!valid||query.isFetching} onChange={e=>setAck(e.target.checked)}/><span>{acknowledgements[action]}</span></label>
     <button className="btn-primary" type="button" disabled={busy||!ack||!valid||query.isFetching} onClick={()=>void run()}>{busy?'Processing…':labels[action]+' ('+chosen.length+')'}</button>
     <p className="desk-muted">All selected actions must succeed together. Preparation does not post journals; approval requires a different administrator.</p>
    </>}
    <div className="desk-tools"><button className="btn-inline" type="button" disabled={busy||!after} onClick={()=>{setAfter('');clear();}}>First page</button>
     <button className="btn-inline" type="button" disabled={busy||!query.data.nextAfter} onClick={()=>{setAfter(query.data?.nextAfter??'');clear();}}>Next page</button>
     <button className="btn-inline" type="button" disabled={busy||query.isFetching} onClick={()=>{clear();void query.refetch();}}>Refresh queue</button></div>
   </>}
   {feedback&&<p role="status" className="stay-feedback-success">{feedback}</p>}
   {error&&<p role="alert" className="stay-feedback-error">{error}</p>}
  </>}
 </Panel>;
}
