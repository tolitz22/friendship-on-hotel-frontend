import {GuestCancellationRequestsPanel} from './GuestCancellationRequestsPanel';
import {WebsitePromotionsPanel} from './WebsitePromotionsPanel';
import {WebsiteInventoryPanel} from './WebsiteInventoryPanel';
import {WebsitePricingCalendarPanel} from './WebsitePricingCalendarPanel';
import {WebsiteMultiRoomPanel} from './WebsiteMultiRoomPanel';
import {useState} from 'react';
import {Globe,BedDouble,CalendarCheck,Search,Clock,Inbox,CreditCard} from 'lucide-react';
import {PublicHotelProfilePanel} from './PublicHotelProfilePanel';
import {PublicRoomTypePanel} from './PublicRoomTypePanel';
import {OnlineBookingPaymentsPanel} from './OnlineBookingPaymentsPanel';
import {OnlineBookingRequestsPanel} from './OnlineBookingRequestsPanel';
import {OnlineBookingHoldsPanel} from './OnlineBookingHoldsPanel';
import {OnlineBookingPreviewPanel} from './OnlineBookingPreviewPanel';
import {OnlineBookingSettingsPanel} from './OnlineBookingSettingsPanel';
import type {LiveRoomType} from '../api/liveCatalog';

export function WebsiteSettings({hotelId,internalName,roomTypes,roomsLoading,requestId,cancellationId}:{requestId?:string;cancellationId?:string;hotelId:string;internalName:string;roomTypes:LiveRoomType[];roomsLoading:boolean}){
 const [section,setSection]=useState<'profile'|'rooms'|'booking'|'preview'|'holds'|'requests'|'payments'|'cancellations'|'promotions'|'inventory'|'pricing-calendar'|'multi-room'>(cancellationId?'cancellations':requestId?'requests':'profile');
 return <div className="hs-section">
  <nav className="hs-tabs" aria-label="Website sections">
   <button type="button" aria-pressed={section==='profile'} onClick={()=>setSection('profile')}><Globe size={17}/> Property profile</button>
   <button type="button" aria-pressed={section==='rooms'} onClick={()=>setSection('rooms')}><BedDouble size={17}/> Room listings</button>
   <button type="button" aria-pressed={section==='booking'} onClick={()=>setSection('booking')}><CalendarCheck size={17}/> Booking settings</button>
   <button type="button" aria-pressed={section==='preview'} onClick={()=>setSection('preview')}><Search size={17}/> Booking preview</button>
   <button type="button" aria-pressed={section==='holds'} onClick={()=>setSection('holds')}><Clock size={17}/> Online holds</button>
   <button type="button" aria-pressed={section==='requests'} onClick={()=>setSection('requests')}><Inbox size={17}/> Booking requests</button>
   <button type="button" aria-pressed={section==='cancellations'} onClick={()=>setSection('cancellations')}><Inbox size={17}/> Cancellation requests</button>
   <button type="button" aria-pressed={section==='payments'} onClick={()=>setSection('payments')}><CreditCard size={17}/> Online payments</button>
   <button type="button" aria-pressed={section==='promotions'} onClick={()=>setSection('promotions')}>Promotions</button>
   <button type="button" aria-pressed={section==='inventory'} onClick={()=>setSection('inventory')}><CalendarCheck size={17}/> Inventory restrictions</button>
   <button type="button" aria-pressed={section==='pricing-calendar'} onClick={()=>setSection('pricing-calendar')}><CalendarCheck size={17}/> Pricing calendar</button>
   <button type="button" aria-pressed={section==='multi-room'} onClick={()=>setSection('multi-room')}><BedDouble size={17}/> Multi-room requests</button>
  </nav>
  {section==='profile'?<PublicHotelProfilePanel hotelId={hotelId} internalName={internalName}/>:section==='rooms'?<PublicRoomTypePanel hotelId={hotelId} roomTypes={roomTypes} loading={roomsLoading}/>:section==='booking'?<OnlineBookingSettingsPanel hotelId={hotelId}/>:section==='preview'?<OnlineBookingPreviewPanel hotelId={hotelId}/>:section==='holds'?<OnlineBookingHoldsPanel hotelId={hotelId} roomTypes={roomTypes}/>:section==='requests'?<OnlineBookingRequestsPanel requestId={requestId} hotelId={hotelId} roomTypes={roomTypes}/>:section==='cancellations'?<GuestCancellationRequestsPanel hotelId={hotelId} requestId={cancellationId}/>:section==='promotions'?<WebsitePromotionsPanel key={hotelId} hotelId={hotelId} roomTypes={roomTypes}/>:section==='inventory'?<WebsiteInventoryPanel key={hotelId} hotelId={hotelId} roomTypes={roomTypes} roomsLoading={roomsLoading}/>:section==='pricing-calendar'?<WebsitePricingCalendarPanel key={hotelId} hotelId={hotelId}/>:section==='multi-room'?<WebsiteMultiRoomPanel key={hotelId} hotelId={hotelId}/>:<OnlineBookingPaymentsPanel hotelId={hotelId}/>}
 </div>;
}
