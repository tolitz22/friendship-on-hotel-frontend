import {GuestCancellationRequestsPanel} from './GuestCancellationRequestsPanel';
import {WebsitePromotionsPanel} from './WebsitePromotionsPanel';
import {WebsiteInventoryPanel} from './WebsiteInventoryPanel';
import {WebsitePricingCalendarPanel} from './WebsitePricingCalendarPanel';
import {WebsiteMultiRoomPanel} from './WebsiteMultiRoomPanel';
import type {WebsiteSection} from '../features/settings/settingsNavigation';
import {PublicHotelProfilePanel} from './PublicHotelProfilePanel';
import {PublicRoomTypePanel} from './PublicRoomTypePanel';
import {OnlineBookingPaymentsPanel} from './OnlineBookingPaymentsPanel';
import {OnlineBookingRequestsPanel} from './OnlineBookingRequestsPanel';
import {OnlineBookingHoldsPanel} from './OnlineBookingHoldsPanel';
import {OnlineBookingPreviewPanel} from './OnlineBookingPreviewPanel';
import {OnlineBookingSettingsPanel} from './OnlineBookingSettingsPanel';
import type {LiveRoomType} from '../api/liveCatalog';

export function WebsiteSettings({hotelId,internalName,roomTypes,roomsLoading,requestId,cancellationId,section}:{section:WebsiteSection;requestId?:string;cancellationId?:string;hotelId:string;internalName:string;roomTypes:LiveRoomType[];roomsLoading:boolean}){
 return <div className="hs-section">
  {section==='profile'?<PublicHotelProfilePanel hotelId={hotelId} internalName={internalName}/>:section==='rooms'?<PublicRoomTypePanel hotelId={hotelId} roomTypes={roomTypes} loading={roomsLoading}/>:section==='booking'?<OnlineBookingSettingsPanel hotelId={hotelId}/>:section==='preview'?<OnlineBookingPreviewPanel hotelId={hotelId}/>:section==='holds'?<OnlineBookingHoldsPanel hotelId={hotelId} roomTypes={roomTypes}/>:section==='requests'?<OnlineBookingRequestsPanel requestId={requestId} hotelId={hotelId} roomTypes={roomTypes}/>:section==='cancellations'?<GuestCancellationRequestsPanel hotelId={hotelId} requestId={cancellationId}/>:section==='promotions'?<WebsitePromotionsPanel key={hotelId} hotelId={hotelId} roomTypes={roomTypes}/>:section==='inventory'?<WebsiteInventoryPanel key={hotelId} hotelId={hotelId} roomTypes={roomTypes} roomsLoading={roomsLoading}/>:section==='pricing-calendar'?<WebsitePricingCalendarPanel key={hotelId} hotelId={hotelId}/>:section==='multi-room'?<WebsiteMultiRoomPanel key={hotelId} hotelId={hotelId}/>:<OnlineBookingPaymentsPanel hotelId={hotelId}/>}
 </div>;
}
