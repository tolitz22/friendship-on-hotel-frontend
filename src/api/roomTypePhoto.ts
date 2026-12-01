import {useQuery} from '@tanstack/react-query';
import {requestJson} from './http';

export type RoomTypePhotoResponse={data:string|null;photoHash:string|null};
export function validRoomTypePhotoData(value:unknown):value is string {
 return typeof value==='string'&&value.length<=699100&&/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(value);
}
export function useRoomTypePhoto(hotelId:string,typeId?:string,photoHash?:string|null,enabled=true){
 return useQuery({
  queryKey:['room-type-photo',hotelId,typeId,photoHash],
  enabled:enabled&&!!hotelId&&!!typeId&&!!photoHash,
  staleTime:Infinity,
  retry:false,
  queryFn:async({signal})=>{
   const result=await requestJson<RoomTypePhotoResponse>('/hotels/'+encodeURIComponent(hotelId)+'/room-types/'+encodeURIComponent(typeId!)+'/photo',{signal});
   if(result.photoHash!==photoHash||!validRoomTypePhotoData(result.data))throw new Error('Room picture changed or is unavailable.');
   return result.data;
  },
 });
}

export async function prepareRoomTypePhoto(file:File):Promise<string>{
 if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>15*1024*1024)
  throw new Error('Choose a PNG, JPG or WebP image up to 15 MB.');
 const bitmap=await createImageBitmap(file);
 try{
  if(!bitmap.width||!bitmap.height||bitmap.width*bitmap.height>40000000)
   throw new Error('Choose an image smaller than 40 megapixels.');
  const canvas=document.createElement('canvas');
  const context=canvas.getContext('2d');
  if(!context)throw new Error('Could not prepare this picture.');
  for(const size of [1280,1024,768,512]){
   const scale=Math.min(1,size/Math.max(bitmap.width,bitmap.height));
   canvas.width=Math.max(1,Math.round(bitmap.width*scale));
   canvas.height=Math.max(1,Math.round(bitmap.height*scale));
   context.fillStyle='#fff';
   context.fillRect(0,0,canvas.width,canvas.height);
   context.drawImage(bitmap,0,0,canvas.width,canvas.height);
   for(const quality of [0.85,0.72,0.58]){
    const data=canvas.toDataURL('image/jpeg',quality);
    const encoded=data.split(',')[1]??'';
    const bytes=Math.floor(encoded.length*3/4)-(encoded.endsWith('==')?2:encoded.endsWith('=')?1:0);
    if(validRoomTypePhotoData(data)&&bytes<=524288)return data;
   }
  }
  throw new Error('Could not compress this picture below 512 KB.');
 }finally{bitmap.close();}
}
