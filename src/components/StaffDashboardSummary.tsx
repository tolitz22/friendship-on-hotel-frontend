import {useQuery} from '@tanstack/react-query';
import {useHotelAuth} from './AuthProvider';
import {getJson} from '../api/http';
import {hotelPath} from '../api/session';
import {QueryFeedback} from './QueryFeedback';
import {Panel} from './ui';

type Summary={hotelId:string;date:string;currency:string;metrics:Record<string,number|string|null>};
const labels:Record<string,string>={totalRooms:'Registered rooms',occupiedRooms:'Occupied in PMS',arrivals:'Arrivals today',departures:'Departures today',overdueDepartures:'Overdue from earlier dates',openCleaningTasks:'Open cleaning tasks',roomChargesMinor:'Scheduled accommodation charges today',recognizedRevenueMinor:'Recognized room revenue',netExpenseMinor:'Net posted expenses'};
const grants:Record<string,string>={totalRooms:'dashboard.occupancy',occupiedRooms:'dashboard.occupancy',arrivals:'dashboard.arrivals',departures:'dashboard.departures',overdueDepartures:'dashboard.alerts',openCleaningTasks:'dashboard.housekeeping',roomChargesMinor:'dashboard.revenue',recognizedRevenueMinor:'dashboard.finance',netExpenseMinor:'dashboard.finance'};
export function StaffDashboardSummary({additionalOnly=false}:{additionalOnly?:boolean}){
 const {hotelId,user}=useHotelAuth();
 const member=user?.hotels.find(h=>h.id===hotelId);
 const keys=Object.keys(labels).filter(key=>member?.permissions?.includes(grants[key])&&(!additionalOnly||['roomChargesMinor','recognizedRevenueMinor','netExpenseMinor','openCleaningTasks'].includes(key)));
 const enabled=!!hotelId&&keys.length>0;
 const q=useQuery({queryKey:['staff-dashboard',hotelId],enabled,queryFn:async()=>{
  const result=await getJson<{data:Summary}>(hotelPath('/staff-dashboard'));
  if(result.data.hotelId!==hotelId)throw new Error('Property changed.');
  return result.data;
 },retry:false,refetchInterval:60000});
 if(!enabled)return null;
 return <Panel title="Hotel overview">
  <QueryFeedback loading={q.isPending} error={q.error}/>
  {q.data&&<><p className="desk-muted">{q.data.date}{q.data.metrics.accountingDate?' · Accounting summary for '+q.data.metrics.accountingDate:''}</p><div className="fd-home-metrics">{keys.filter(key=>Object.prototype.hasOwnProperty.call(q.data!.metrics,key)).map(key=>{
   const value=q.data!.metrics[key];
   return <div className="fd-home-metric" key={key}><span><small>{labels[key]}</small><strong>{value===null?'Unavailable':key.endsWith('Minor')&&typeof value==='number'?new Intl.NumberFormat('en-PH',{style:'currency',currency:q.data!.currency}).format(value/100):value}</strong></span></div>;
  })}</div><p className="desk-muted">PMS occupancy is not physical occupancy. Scheduled accommodation charges are not collections or recognized revenue.</p></>}
 </Panel>;
}
