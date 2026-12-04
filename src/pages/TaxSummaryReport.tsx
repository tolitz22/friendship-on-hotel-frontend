import {useState} from 'react';
import {TaxTransactionPanel} from '../components/TaxTransactionPanel';
import type {TaxTransactionFilter} from '../api/taxTransactions';
import {useQuery} from '@tanstack/react-query';
import {Download,RefreshCw} from 'lucide-react';
import {fetchTaxSummary,taxSummaryCsv,taxLabels} from '../api/taxSummary';
import {readSession} from '../api/session';
import {useHotelAuth} from '../components/AuthProvider';
import {Heading,Panel} from '../components/ui';
import {QueryFeedback} from '../components/QueryFeedback';
import {readableDate} from '../lib/format';

const peso=(n:number)=>new Intl.NumberFormat('en-PH',{style:'currency',currency:'PHP'}).format(n/100);
function manilaToday(){return new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Manila',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());}
function currentMonth(){const to=manilaToday();return {from:to.slice(0,7)+'-01',to};}
const sourceLabel=(s:string)=>({vat_liability:'Original VAT allocation',folio_tax_correction:'Approved tax correction'} as Record<string,string>)[s]??s.replaceAll('_',' ');

function TaxReportBody({hotelId,canExport}:{hotelId:string;canExport:boolean}){
 const [draft,setDraft]=useState(currentMonth);
 const [range,setRange]=useState(currentMonth);
 const [tab,setTab]=useState<'sales'|'ledger'>('sales');
 const [error,setError]=useState('');
 const [drill,setDrill]=useState<TaxTransactionFilter|null>(null);
 function inspect(filter:Omit<TaxTransactionFilter,'from'|'to'>){setDrill({...range,...filter});}
 const query=useQuery({queryKey:['live','tax-summary',hotelId,range.from,range.to],queryFn:({signal})=>fetchTaxSummary(hotelId,range.from,range.to,signal),retry:false});
 const data=query.data;
 const l=data?.liability;
 function apply(){
  const days=(Date.parse(draft.to)-Date.parse(draft.from))/86400000;
  if(!Number.isFinite(days)||days<0||days>365){setError('Choose a valid range of at most 366 days.');return;}
  setError('');setDrill(null);setRange({...draft});
 }
 function download(){
  if(!canExport||!data||query.isFetching||query.isError||readSession().hotelId!==hotelId)return;
  const url=URL.createObjectURL(new Blob([taxSummaryCsv(data)],{type:'text/csv;charset=utf-8'}));
  const a=document.createElement('a');a.href=url;a.download='tax-summary-'+data.from+'-'+data.to+'.csv';document.body.appendChild(a);a.click();a.remove();window.setTimeout(()=>URL.revokeObjectURL(url),1000);
 }
 return <>
  <Heading title="Tax reports" description="Review assessed accommodation sales and recorded VAT liability by accounting date."/>
  <Panel title="Reporting period">
   <form className="desk-tools" onSubmit={e=>{e.preventDefault();apply();}}>
    <label>From<input className="wizard-input" type="date" required value={draft.from} onChange={e=>setDraft(v=>({...v,from:e.target.value}))}/></label>
    <label>To<input className="wizard-input" type="date" required min={draft.from} value={draft.to} onChange={e=>setDraft(v=>({...v,to:e.target.value}))}/></label>
    <button type="submit" className="btn-primary">Apply dates</button>
    <button type="button" className="btn-inline" onClick={()=>{const next=currentMonth();setDraft(next);setRange(next);setDrill(null);setError('');}}>This month</button>
    <button type="button" className="btn-inline" disabled={query.isFetching} onClick={()=>void query.refetch()}><RefreshCw size={15}/> Refresh</button>
    <button type="button" className="btn-inline" disabled={!canExport||!data||query.isFetching||query.isError} onClick={download}><Download size={15}/> Export CSV</button>
   </form>
   {error&&<p role="alert" className="stay-feedback-error">{error}</p>}
   <p className="desk-muted">Results: {readableDate(range.from)} – {readableDate(range.to)}{data?.businessDate?' · Hotel business date: '+readableDate(data.businessDate):''}</p>
  </Panel>
  <QueryFeedback loading={query.isPending} error={query.error} onRetry={()=>void query.refetch()}/>
  {data&&l&&!query.isError&&<>
   <div className="night-audit-metrics">
    <div className="night-audit-metric"><small>Original assessed net sales</small><strong>{peso(data.originalAssessments.netMinor)}</strong></div>
    <div className="night-audit-metric"><small>Original assessed VAT</small><strong>{peso(data.originalAssessments.vatMinor)}</strong></div>
    <div className="night-audit-metric"><small>VAT liability movement</small><strong>{peso(l.netMovementMinor)}</strong></div>
    <div className="night-audit-metric"><small>Closing VAT ledger balance</small><strong>{peso(l.closingMinor)}</strong></div>
   </div>
   {(data.reversedOriginalSourceCount>0||data.categories.some(c=>c.classification==='unclassified'&&c.nightCount>0))&&<p role="alert" className="stay-feedback-error">Some original sources were reversed or lack classification. Review the ledger before using these figures.</p>}
   <div className="flex flex-wrap gap-2 py-3" role="group" aria-label="Report view">
    <button className={tab==='sales'?'btn-primary':'btn-inline'} type="button" aria-pressed={tab==='sales'} onClick={()=>{setTab('sales');setDrill(null);}}>Room sales</button>
    <button className={tab==='ledger'?'btn-primary':'btn-inline'} type="button" aria-pressed={tab==='ledger'} onClick={()=>{setTab('ledger');setDrill(null);}}>VAT liability</button>
   </div>
   <div className="desk-tools"><button className="btn-inline" type="button" onClick={()=>inspect({kind:tab})}>View all {tab==='sales'?'assessments':'VAT journals'}</button></div>
   {tab==='sales'?<Panel title="Original approved room-night assessments">
    <p className="desk-muted">Grouped by original policy and source journal posting date, before subsequent corrections or reversals. Benefit cases are shown separately rather than assumed to be fully exempt.</p>
    {data.originalAssessments.nightCount===0&&<p role="status">No matching approved room-night assessments. Unassessed bookings and payments are not included.</p>}
    <div className="overflow-x-auto"><table className="w-full text-sm text-left">
     <thead><tr className="border-b"><th scope="col" className="p-3">Classification</th><th scope="col" className="p-3 text-right">Nights</th><th scope="col" className="p-3 text-right">Net sales</th><th scope="col" className="p-3 text-right">VAT</th><th scope="col" className="p-3 text-right">Payable</th></tr></thead>
     <tbody>{data.categories.map(c=><tr className="border-b" key={c.classification}><th scope="row" className="p-3"><button type="button" className="btn-inline" disabled={!c.nightCount} onClick={()=>inspect({kind:'sales',classification:c.classification})}>{taxLabels[c.classification]}</button></th><td className="p-3 text-right">{c.nightCount}</td><td className="p-3 text-right whitespace-nowrap">{peso(c.netMinor)}</td><td className="p-3 text-right whitespace-nowrap">{peso(c.vatMinor)}</td><td className="p-3 text-right whitespace-nowrap">{peso(c.payableMinor)}</td></tr>)}</tbody>
     <tfoot><tr className="font-semibold"><th scope="row" className="p-3">Total</th><td className="p-3 text-right">{data.originalAssessments.nightCount}</td><td className="p-3 text-right">{peso(data.originalAssessments.netMinor)}</td><td className="p-3 text-right">{peso(data.originalAssessments.vatMinor)}</td><td className="p-3 text-right">{peso(data.originalAssessments.payableMinor)}</td></tr></tfoot>
    </table></div>
    <p>Original gross: <strong>{peso(data.originalAssessments.grossMinor)}</strong> · Benefit credits: <strong>{peso(data.originalAssessments.benefitCreditMinor)}</strong> · Reversed original sources: {data.reversedOriginalSourceCount}</p>
   </Panel>:<>
    <Panel title="VAT payable reconciliation">
     {([['Opening balance',l.openingMinor],['VAT ledger credits',l.creditMinor],['VAT ledger debits',-l.debitMinor],['Net movement',l.netMovementMinor],['Closing balance',l.closingMinor]] as const).map(([label,n])=><div className="rb-summary-row py-2" key={label}><span>{label}</span><strong>{peso(n)}</strong></div>)}
     <details><summary>Movement by source</summary>{data.sourceMovements.map(s=><div className="rb-summary-row" key={s.sourceType}><button className="btn-inline" type="button" onClick={()=>inspect({kind:'ledger',sourceType:s.sourceType})}>{sourceLabel(s.sourceType)} · {s.journalCount} journals</button><strong>{peso(s.netMinor)}</strong></div>)}</details>
     <p className="desk-muted">Includes all recorded PHP VAT_PAYABLE credits and debits, including corrections, reversals and recorded remittances. A debit balance is shown as negative.</p>
    </Panel>
    <Panel title="Daily VAT ledger movement">
     {data.dailyMovements.length===0?<p>No VAT ledger movements in this period.</p>:<div className="overflow-x-auto"><table className="w-full text-sm text-left"><thead><tr className="border-b"><th className="p-3">Date</th><th className="p-3 text-right">Credits</th><th className="p-3 text-right">Debits</th><th className="p-3 text-right">Net</th></tr></thead><tbody>{data.dailyMovements.map(r=><tr key={r.date} className="border-b"><td className="p-3"><button type="button" className="btn-inline" onClick={()=>inspect({kind:'ledger',date:r.date})}>{readableDate(r.date)}</button></td><td className="p-3 text-right whitespace-nowrap">{peso(r.creditMinor)}</td><td className="p-3 text-right whitespace-nowrap">{peso(r.debitMinor)}</td><td className="p-3 text-right whitespace-nowrap">{peso(r.netMinor)}</td></tr>)}</tbody></table></div>}
    </Panel>
   </>}
   {drill&&<TaxTransactionPanel key={JSON.stringify(drill)} hotelId={hotelId} filter={drill} canExport={canExport} onClose={()=>setDrill(null)}/>}
   <p className="desk-preview-note">Internal accommodation accounting report only. It does not calculate input VAT, verified collections, other sales, percentage tax or a BIR return. A zero ledger balance does not establish compliance.</p>
  </>}
 </>;
}
export function TaxSummaryReport(){
 const {hotelId,user}=useHotelAuth();
 if(!hotelId||!user?.hotels.some(h=>h.id===hotelId&&(h.role==='admin'||h.permissions?.includes('reports.tax')===true)))return <Heading title="Tax reports" description="Hotel administrator access is required."/>;
 return <TaxReportBody key={hotelId} hotelId={hotelId} canExport={!!user?.hotels.some(h=>h.id===hotelId&&(h.role==='admin'||h.permissions?.includes('reports.export')===true))}/>;
}
