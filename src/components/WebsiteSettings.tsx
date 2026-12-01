import {useState} from 'react';
import {Globe,BedDouble} from 'lucide-react';
import {PublicHotelProfilePanel} from './PublicHotelProfilePanel';
import {PublicRoomTypePanel} from './PublicRoomTypePanel';
import type {LiveRoomType} from '../api/liveCatalog';

export function WebsiteSettings({hotelId,internalName,roomTypes,roomsLoading}:{hotelId:string;internalName:string;roomTypes:LiveRoomType[];roomsLoading:boolean}){
 const [section,setSection]=useState<'profile'|'rooms'>('profile');
 return <div className="hs-section">
  <nav className="hs-tabs" aria-label="Website sections">
   <button type="button" aria-pressed={section==='profile'} onClick={()=>setSection('profile')}><Globe size={17}/> Property profile</button>
   <button type="button" aria-pressed={section==='rooms'} onClick={()=>setSection('rooms')}><BedDouble size={17}/> Room listings</button>
  </nav>
  {section==='profile'?<PublicHotelProfilePanel hotelId={hotelId} internalName={internalName}/>:<PublicRoomTypePanel hotelId={hotelId} roomTypes={roomTypes} loading={roomsLoading}/>}
 </div>;
}
