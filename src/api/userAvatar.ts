import {useQuery,type QueryClient} from '@tanstack/react-query';
import {requestJson} from './http';

export const AVATAR_INPUT_LIMIT=3*1024*1024;
export const AVATAR_OUTPUT_LIMIT=96*1024;
export const userAvatarKey=(id:string|null)=>['user-avatar',id] as const;
const path='/auth/me/avatar';
type AvatarResponse={data:string|null;userId:string};

function verify(response:AvatarResponse,userId:string){
 if(response.userId!==userId)throw new Error('Your account changed. Please reopen your profile.');
 if(response.data!==null&&(!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(response.data)||response.data.length>131100))
  throw new Error('Invalid profile picture response.');
 return response;
}

export function useUserAvatar(userId:string|null,enabled=true){
 return useQuery({
  queryKey:userAvatarKey(userId),enabled:enabled&&!!userId,
  queryFn:async({signal})=>verify(await requestJson<AvatarResponse>(path,{signal}),userId!),
  staleTime:5*60*1000,retry:false,
 });
}
export async function saveUserAvatar(client:QueryClient,userId:string,avatar:string|null){
 const response=verify(await requestJson<AvatarResponse>(path,{method:'PUT',body:{userId,avatar}}),userId);
 await client.cancelQueries({queryKey:userAvatarKey(userId),exact:true});
 // Do not recreate a cleared private cache after sign-out or account switch.
 if(client.getQueryState(userAvatarKey(userId)))client.setQueryData(userAvatarKey(userId),response);
 return response;
}

export function validateAvatarFile(file:Pick<File,'size'|'type'>){
 if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size<1||file.size>AVATAR_INPUT_LIMIT)
  throw new Error('Choose a PNG, JPG or WebP image up to 3 MB.');
}
export function avatarCrop(width:number,height:number){
 if(!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1||width*height>40000000)
  throw new Error('Choose an image smaller than 40 megapixels.');
 const side=Math.min(width,height);
 return {side,x:(width-side)/2,y:(height-side)/2};
}
function bytes(data:string){
 const encoded=data.split(',')[1]??'';
 return Math.floor(encoded.length*3/4)-(encoded.endsWith('==')?2:encoded.endsWith('=')?1:0);
}
export async function prepareUserAvatar(file:File):Promise<string>{
 validateAvatarFile(file);
 let bitmap:ImageBitmap;
 try{bitmap=await createImageBitmap(file);}catch{throw new Error('Could not open this picture.');}
 try{
  const crop=avatarCrop(bitmap.width,bitmap.height);
  const canvas=document.createElement('canvas');
  const context=canvas.getContext('2d',{alpha:true});
  if(!context)throw new Error('Could not prepare your picture.');
  for(const size of [256,192,128,96]){
   const side=Math.min(size,crop.side);
   canvas.width=side;canvas.height=side;
   context.clearRect(0,0,side,side);
   context.drawImage(bitmap,crop.x,crop.y,crop.side,crop.side,0,0,side,side);
   for(const quality of [0.9,0.8,0.65]){
    const webp=canvas.toDataURL('image/webp',quality);
    if(/^data:image\/webp;base64,/.test(webp)&&bytes(webp)<=AVATAR_OUTPUT_LIMIT)return webp;
   }
   const png=canvas.toDataURL('image/png');
   if(/^data:image\/png;base64,/.test(png)&&bytes(png)<=AVATAR_OUTPUT_LIMIT)return png;
  }
  throw new Error('Could not optimize your picture. Choose another image.');
 }finally{bitmap.close();}
}
