import {useQuery,type QueryClient} from '@tanstack/react-query';
import {requestJson} from './http';

export type HotelLogoResponse={data:string|null};
export const hotelLogoKey=(hotelId:string|null)=>['hotel-logo',hotelId] as const;
const hotelLogoPath=(hotelId:string)=>'/hotels/'+encodeURIComponent(hotelId)+'/logo';

export function useHotelLogo(hotelId:string|null,enabled=true){
 return useQuery({
  queryKey:hotelLogoKey(hotelId),
  queryFn:({signal})=>requestJson<HotelLogoResponse>(hotelLogoPath(hotelId!),{signal}),
  enabled:enabled&&!!hotelId,
  staleTime:5*60*1000,
  retry:false,
 });
}

export async function saveHotelLogo(client:QueryClient,hotelId:string,logo:string|null){
 const result=await requestJson<HotelLogoResponse>(hotelLogoPath(hotelId),{method:'PUT',body:{logo}});
 // Prevent an older in-flight GET from replacing the newly saved logo.
 await client.cancelQueries({queryKey:hotelLogoKey(hotelId),exact:true});
 client.setQueryData(hotelLogoKey(hotelId),result);
 return result;
}

export const HOTEL_LOGO_MAX_INPUT_BYTES=3*1024*1024;
export const HOTEL_LOGO_MAX_STORED_BYTES=256*1024;
export const HOTEL_LOGO_MAX_SIDE=512;

export function validateHotelLogoFile(file:Pick<File,'type'|'size'>):void{
 if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size<1||file.size>HOTEL_LOGO_MAX_INPUT_BYTES)
  throw new Error('Choose a PNG, JPG or WebP image up to 3 MB.');
}

export function hotelLogoDimensions(width:number,height:number,maxSide=HOTEL_LOGO_MAX_SIDE){
 if(!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1||width*height>40000000)
  throw new Error('Choose an image smaller than 40 megapixels.');
 const scale=Math.min(1,maxSide/Math.max(width,height));
 return {width:Math.max(1,Math.round(width*scale)),height:Math.max(1,Math.round(height*scale))};
}

function imageBytes(data:string):number{
 const encoded=data.split(',')[1]??'';
 return Math.floor(encoded.length*3/4)-(encoded.endsWith('==')?2:encoded.endsWith('=')?1:0);
}

export async function prepareHotelLogo(file:File):Promise<string>{
 validateHotelLogoFile(file);
 let bitmap:ImageBitmap;
 try{bitmap=await createImageBitmap(file);}catch{throw new Error('Could not open this image. Choose another logo.');}
 try{
  const canvas=document.createElement('canvas');
  const context=canvas.getContext('2d',{alpha:true});
  if(!context)throw new Error('Could not prepare the logo.');
  // Preserve transparency, aspect ratio and small source dimensions.
  // Prefer lossless PNG for crisp text/line art when it is small enough;
  // otherwise use alpha-capable WebP or a smaller lossless PNG.
  for(const maxSide of [512,384,256,192,128]){
   const dimensions=hotelLogoDimensions(bitmap.width,bitmap.height,maxSide);
   canvas.width=dimensions.width;canvas.height=dimensions.height;
   context.clearRect(0,0,canvas.width,canvas.height);
   context.drawImage(bitmap,0,0,canvas.width,canvas.height);
   const png=canvas.toDataURL('image/png');
   if(/^data:image\/png;base64,/.test(png)&&imageBytes(png)<=HOTEL_LOGO_MAX_STORED_BYTES)return png;
   for(const quality of [0.9,0.82,0.72]){
    const webp=canvas.toDataURL('image/webp',quality);
    if(/^data:image\/webp;base64,/.test(webp)&&imageBytes(webp)<=HOTEL_LOGO_MAX_STORED_BYTES)return webp;
   }
  }
  throw new Error('Could not optimize this logo. Please choose another image.');
 }finally{bitmap.close();}
}
