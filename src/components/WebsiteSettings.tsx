import {useState} from 'react';
import {Globe,BedDouble,CalendarCheck,Search,Clock} from 'lucide-react';
import {PublicHotelProfilePanel} from './PublicHotelProfilePanel';
import {PublicRoomTypePanel} from './PublicRoomTypePanel';
import {OnlineBookingHoldsPanel} from './OnlineBookingHoldsPanel';
import {OnlineBookingPreviewPanel} from './OnlineBookingPreviewPanel';
import {OnlineBookingSettingsPanel} from './OnlineBookingSettingsPanel';
import type {LiveRoomType} from '../api/liveCatalog';

export function WebsiteSettings({hotelId,internalName,roomTypes,roomsLoading}:{hotelId:string;internalName:string;roomTypes:LiveRoomType[];roomsLoading:boolean}){
 const [section,setSection]=useState<'profile'|'rooms'|'booking'|'preview'|'holds'>('profile');
 return <div className="hs-section">
  <nav className="hs-tabs" aria-label="Website sections">
   <button type="button" aria-pressed={section==='profile'} onClick={()=>setSection('profile')}><Globe size={17}/> Property profile</button>
   <button type="button" aria-pressed={section==='rooms'} onClick={()=>setSection('rooms')}><BedDouble size={17}/> Room listings</button>
   <button type="button" aria-pressed={section==='booking'} onClick={()=>setSection('booking')}><CalendarCheck size={17}/> Booking settings</button>
   <button type="button" aria-pressed={section==='preview'} onClick={()=>setSection('preview')}><Search size={17}/> Booking preview</button>
   <button type="button" aria-pressed={section==='holds'} onClick={()=>setSection('holds')}><Clock size={17}/> Online holds</button>
  </nav>
  {section==='profile'?<PublicHotelProfilePanel hotelId={hotelId} internalName={internalName}/>:section==='rooms'?<PublicRoomTypePanel hotelId={hotelId} roomTypes={roomTypes} loading={roomsLoading}/>:section==='booking'?<OnlineBookingSettingsPanel hotelId={hotelId}/>:section==='preview'?<OnlineBookingPreviewPanel hotelId={hotelId}/>:<OnlineBookingHoldsPanel hotelId={hotelId} roomTypes={roomTypes}/>}
 </div>;
}
