import {ShieldCheck} from 'lucide-react';
import {useHotelAuth} from '../components/AuthProvider';
import {Heading} from '../components/ui';
import {BusinessAuditTimeline} from '../components/BusinessAuditTimeline';

// Keep the existing route and authorization so saved links and role permissions remain valid.
export function OperationalExceptions(){
 const {hotelId,user}=useHotelAuth();
 const admin=!!hotelId&&!!user?.hotels.some(item=>item.id===hotelId&&(item.role==='admin'||item.permissions?.includes('settings.audit')));
 if(!admin||!hotelId)return <>
  <Heading title="Audit Logs" description="Review recorded hotel activity."/>
  <div className="exception-access" role="status"><ShieldCheck size={21}/> You do not have permission to view audit logs for this property.</div>
 </>;
 return <div className="audit-page">
  <Heading title="Audit Logs" description="Track staff actions and system-recorded activity across your hotel."/>
  <BusinessAuditTimeline key={hotelId} hotelId={hotelId}/>
 </div>;
}
