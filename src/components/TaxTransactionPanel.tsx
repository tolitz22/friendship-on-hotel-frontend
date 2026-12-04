import {useState,useRef,useEffect} from 'react';
import './TaxTransactionPanel.css';
import {useQuery} from '@tanstack/react-query';
import {Download,ChevronRight} from 'lucide-react';
import {fetchTaxTransactions,fetchTaxTransactionDetail,transactionCsv,type TaxTransactionFilter} from '../api/taxTransactions';
import {taxLabels} from '../api/taxSummary';
import {readSession} from '../api/session';
import {Panel} from './ui';
import {QueryFeedback} from './QueryFeedback';
import {readableDate} from '../lib/format';

const peso=(n:number)=>new Intl.NumberFormat('en-PH',{style:'currency',currency:'PHP'}).format(n/100);
export function TaxTransactionPanel({hotelId,filter,onClose,canExport=true}:{hotelId:string;filter:TaxTransactionFilter;onClose:()=>void;canExport?:boolean}){
 const [after,setAfter]=useState('');
 const [entry,setEntry]=useState('');
 const [exporting,setExporting]=useState(false);
 const [error,setError]=useState('');
 const inFlight=useRef(false);
 const dialog=useRef<HTMLDialogElement>(null);
 useEffect(()=>{const d=dialog.current;if(d&&!d.open)d.showModal();return()=>{if(d?.open)d.close();};},[]);
 const query=useQuery({queryKey:['live','tax-transactions',hotelId,filter,after],queryFn:({signal})=>fetchTaxTransactions(hotelId,filter,after,false,signal),retry:false});
 const detail=useQuery({queryKey:['live','tax-transaction-detail',hotelId,filter,entry],queryFn:({signal})=>fetchTaxTransactionDetail(hotelId,filter,entry,signal),enabled:!!entry,retry:false});
 const rows=query.data?.rows??[];
 async function download(){
  if(!canExport||inFlight.current||readSession().hotelId!==hotelId)return;
  inFlight.current=true;setExporting(true);setError('');
  try{
   const data=await fetchTaxTransactions(hotelId,filter,'',true);
   if(readSession().hotelId!==hotelId)return;
   const url=URL.createObjectURL(new Blob([transactionCsv(filter,data.rows)],{type:'text/csv;charset=utf-8'}));
   const a=document.createElement('a');a.href=url;a.download='tax-'+filter.kind+'-'+filter.from+'-'+filter.to+'.csv';
   document.body.appendChild(a);a.click();a.remove();window.setTimeout(()=>URL.revokeObjectURL(url),1000);
  }catch(e){setError(e instanceof Error?e.message:'Unable to export transactions.');}
  finally{inFlight.current=false;setExporting(false);}
 }
 return <dialog ref={dialog} className="tax-transaction-dialog" aria-label="Tax transaction drill-down" onCancel={e=>{e.preventDefault();onClose();}}><Panel title={filter.kind==='sales'?'Room-night assessment register':'VAT journal register'}>
  <div className="desk-tools"><p className="desk-muted">{readableDate(filter.from)} – {readableDate(filter.to)} · {filter.classification?taxLabels[filter.classification]:filter.sourceType??filter.date??'All matching transactions'}</p>
   <button type="button" className="btn-inline" disabled={!canExport||exporting||query.isError||query.isPending} onClick={()=>void download()}><Download size={15}/>{exporting?'Exporting…':'Export matching transactions'}</button>
   <button type="button" className="btn-inline" onClick={onClose}>Close register</button></div>
  <p className="desk-muted">50 records per page. Full filtered export includes up to 5,000 transactions; narrow the period if needed. Related journal lines and corrections are available in the detail view.</p>
  {error&&<p role="alert" className="stay-feedback-error">{error}</p>}
  <QueryFeedback loading={query.isPending} error={query.error} onRetry={()=>void query.refetch()}/>
  {query.isSuccess&&rows.length===0&&<p role="status">No matching transactions.</p>}
  {rows.length>0&&<div className="overflow-x-auto"><table className="w-full text-sm text-left">
   <thead><tr className="border-b"><th scope="col" className="p-3">Posting date</th><th scope="col" className="p-3">Reference</th><th scope="col" className="p-3 text-right">{filter.kind==='sales'?'Net sales':'VAT credits'}</th><th scope="col" className="p-3 text-right">{filter.kind==='sales'?'VAT':'VAT debits'}</th><th scope="col" className="p-3 text-right">{filter.kind==='sales'?'Payable':'Net movement'}</th><th scope="col" className="p-3">Detail</th></tr></thead>
   <tbody>{rows.map(r=><tr key={r.id} className="border-b"><td className="p-3 whitespace-nowrap">{readableDate(r.businessDate)}</td>
    <td className="p-3">{'bookingId' in r?<><strong>{r.reference??'Booking #'+r.bookingId}</strong><div className="desk-muted">Stay {readableDate(r.stayDate)} · Assessment #{r.id}</div></>:<><strong>Journal #{r.id}</strong><div className="desk-muted">{r.sourceType.replaceAll('_',' ')} · {r.sourceReference}</div></>}</td>
    <td className="p-3 text-right whitespace-nowrap">{peso('bookingId' in r?r.netMinor:r.creditMinor)}</td>
    <td className="p-3 text-right whitespace-nowrap">{peso('bookingId' in r?r.vatMinor:r.debitMinor)}</td>
    <td className="p-3 text-right whitespace-nowrap">{peso('bookingId' in r?r.payableMinor:r.netMinor)}</td>
    <td className="p-3"><button className="btn-inline" type="button" aria-expanded={entry===r.id} onClick={()=>setEntry(entry===r.id?'':r.id)}>Details <ChevronRight size={14}/></button></td>
   </tr>)}</tbody></table></div>}
  <div className="desk-tools"><button className="btn-inline" type="button" disabled={!after||query.isFetching} onClick={()=>{setAfter('');setEntry('');}}>First page</button>
   <button className="btn-inline" type="button" disabled={!query.data?.nextAfter||query.isFetching} onClick={()=>{setAfter(query.data?.nextAfter??'');setEntry('');}}>Next page</button></div>
  {entry&&<section className="ex-record" aria-label="Selected tax transaction detail">
   <div className="desk-tools"><h3>{filter.kind==='sales'?'Assessment':'Journal'} #{entry}</h3><button className="btn-inline" type="button" onClick={()=>setEntry('')}>Close details</button></div>
   <QueryFeedback loading={detail.isPending} error={detail.error} onRetry={()=>void detail.refetch()}/>
   {detail.data&&<>
    {'bookingId' in detail.data.row&&<><p>Booking #{detail.data.row.bookingId} · Folio entry #{detail.data.row.folioEntryId} · Policy #{detail.data.row.taxPolicyId}</p>
     <p>{taxLabels[detail.data.row.classification]} · {detail.data.row.priceMode??'Unknown pricing'} · {detail.data.row.rateBps===null?'Unknown rate':detail.data.row.rateBps/100+'%'} · Benefit {detail.data.row.benefitKind}</p>
     <p>Gross {peso(detail.data.row.grossMinor)} · Benefit credit {peso(detail.data.row.benefitCreditMinor)} · Net {peso(detail.data.row.netMinor)} · VAT {peso(detail.data.row.vatMinor)}</p></>}
    {filter.kind==='ledger'&&detail.data.linkedAssessment&&<p>Linked assessment #{detail.data.linkedAssessment.id} · {detail.data.linkedAssessment.reference??'Booking #'+detail.data.linkedAssessment.bookingId} · Stay {readableDate(detail.data.linkedAssessment.stayDate)} · Policy #{detail.data.linkedAssessment.taxPolicyId}</p>}
    <h4>Journal entries</h4>
    {detail.data.journals.length===0&&<p>No matching journal records.</p>}
    {detail.data.journals.map(j=><details key={j.id}><summary>Journal #{j.id} · {j.sourceType.replaceAll('_',' ')} · {readableDate(j.businessDate)}</summary>
     {j.reversesJournalId&&<p>Reverses journal #{j.reversesJournalId}</p>}
     <div className="overflow-x-auto"><table className="w-full text-sm text-left"><thead><tr><th className="p-2">Account</th><th className="p-2 text-right">Debit</th><th className="p-2 text-right">Credit</th></tr></thead><tbody>{j.lines.map((l,i)=><tr key={i}><td className="p-2">{l.accountCode}</td><td className="p-2 text-right">{peso(l.debitMinor)}</td><td className="p-2 text-right">{peso(l.creditMinor)}</td></tr>)}</tbody></table></div>
    </details>)}
    <h4>Linked approved corrections</h4>
    <p className="desk-muted">Corrections show replacement assessment amounts, not additional sales. History is shown through the selected report end date.</p>
    {detail.data.corrections.length===0&&<p>No linked approved corrections found.</p>}
    {detail.data.corrections.map(c=><p key={c.id}>Correction #{c.id} · {readableDate(c.businessDate)} · Journal #{c.journalId} · Net {peso(c.netMinor)} · VAT {peso(c.vatMinor)} · Benefit credit {peso(c.benefitCreditMinor)}</p>)}
    {detail.data.correctionsTruncated&&<p role="alert">Only the first 100 approved corrections are displayed. Consult the accounting ledger for the rest.</p>}
   </>}
  </section>}
 </Panel></dialog>;
}
