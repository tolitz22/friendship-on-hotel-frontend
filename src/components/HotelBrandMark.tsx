import {useState} from 'react';
import {Hotel} from 'lucide-react';
import './HotelBrandMark.css';

function Mark({logo,hotelName,mobile}:{logo?:string|null;hotelName:string;mobile:boolean}){
 const [failed,setFailed]=useState(false);
 const showImage=!!logo&&!failed;
 return <span className={(mobile?'hk-mobile-brand-mark':'brand-mark')+(showImage?' has-hotel-logo':'')} aria-hidden={showImage?undefined:true}>
  {showImage?<img src={logo} alt={hotelName+' logo'} onError={()=>setFailed(true)} decoding="async"/>:mobile?<Hotel size={22}/>: 'FO'}
 </span>;
}

export function HotelBrandMark({logo,hotelName,mobile=false}:{logo?:string|null;hotelName:string;mobile?:boolean}){
 return <Mark key={logo??'no-logo'} logo={logo} hotelName={hotelName} mobile={mobile}/>;
}
