import {useQuery} from '@tanstack/react-query';
import {getWebsiteConversion} from '../api/websiteConversion';
import {QueryFeedback} from './QueryFeedback';

const pct=(value:number|null)=>value===null?'—':value.toFixed(1)+'%';
const number=new Intl.NumberFormat('en-PH');

export function WebsiteConversionPanel({hotelId,from,to}:{hotelId:string;from:string;to:string}){
 const q=useQuery({queryKey:['live','website-conversion',hotelId,from,to],queryFn:()=>getWebsiteConversion(hotelId,from,to),retry:false});
 const d=q.isError?undefined:q.data;
 const stages=d?[
  ['Tracked website sessions',d.sessions],
  ['Availability search',d.availabilitySearches],
  ['Room selection',d.roomSelections],
  ['Checkout started',d.checkoutSessions],
  ['Booking submitted',d.submittedSessions],
  ['Booking confirmed',d.confirmedSessions],
 ] as const:[];
 return <section aria-labelledby="website-conversion-title">
  <div className="report-controls"><h3 id="website-conversion-title">Website conversion funnel</h3>
   <button type="button" className="btn-inline" disabled={q.isFetching} onClick={()=>void q.refetch()}>Refresh funnel</button></div>
  <QueryFeedback loading={q.isPending} error={q.error} onRetry={()=>void q.refetch()}/>
  {d&&<>
   <p className="report-hint">{d.trackingEnabled?'Tracking is enabled for this property.':'Tracking is disabled. Previously collected sessions may still appear.'} Only consented, successfully tracked sessions are included; these are not unique people.</p>
   {d.rangeMayBePruned&&<p role="status" className="report-hint">Part of this date range may be outside the {d.retentionDays}-day retention period.</p>}
   {d.sessions===0?<p className="report-hint">No tracked website sessions in this range. The public website must be instrumented before conversion can be measured.</p>:<>
    <div className="report-financial-grid">
     <div><span>Tracked sessions</span><strong>{number.format(d.sessions)}</strong></div>
     <div><span>Confirmed sessions</span><strong>{number.format(d.confirmedSessions)}</strong></div>
     <div><span>Session conversion</span><strong>{pct(d.sessionConversionRate)}</strong></div>
     <div><span>Abandoned checkout sessions</span><strong>{number.format(d.abandonedCheckoutSessions)}</strong></div>
    </div>
    <div className="report-bars" aria-label="Observed website milestones">{stages.map(([name,count])=>
     <div key={name} className="report-bar-row"><span>{name}</span><div className="report-bar-track"><div style={{width:(100*count/d.sessions)+'%'}}/></div><strong>{number.format(count)} · {pct(100*count/d.sessions)}</strong></div>
    )}</div>
    <p className="report-hint">Each stage counts distinct sessions, not event totals. Search and selection are independently observed milestones, so steps may be skipped. Checkout, submission and confirmation use linked server records. Abandonment excludes live checkouts and sessions younger than 24 hours; later outcomes can change previous cohorts.</p>
    <h3>Marketing attribution</h3>
    <div className="table-scroll"><table>
     <thead><tr><th scope="col">Source</th><th scope="col">Medium</th><th scope="col">Campaign</th><th scope="col">Sessions</th><th scope="col">Confirmed</th><th scope="col">Conversion</th></tr></thead>
     <tbody>{d.campaigns.map(c=><tr key={JSON.stringify([c.source,c.medium,c.campaign])}><th scope="row">{c.source}</th><td>{c.medium}</td><td>{c.campaign}</td><td>{number.format(c.sessions)}</td><td>{number.format(c.confirmedSessions)}</td><td>{pct(c.conversionRate)}</td></tr>)}</tbody>
    </table></div>
    <p className="report-hint">First-touch campaign codes supplied by the website, not verified advertising-platform statistics. {d.campaignsTruncated?'Showing top 20 campaign combinations by sessions; overall totals include all tracked sessions.':''}</p>
   </>}
  </>}
 </section>;
}
