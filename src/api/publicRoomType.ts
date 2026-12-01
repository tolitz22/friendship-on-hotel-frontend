import {z} from 'zod';
import {getJson,requestJson} from './http';
import {readSession} from './session';
import {validRoomTypePhotoData} from './roomTypePhoto';

const id=z.string().regex(/^[1-9]\d*$/);
const hash=z.string().regex(/^[a-f0-9]{64}$/);
const fields=z.object({
 revision:z.number().int().nonnegative(),description:z.string().max(3000).nullable(),
 amenities:z.array(z.string().min(1).max(80)).max(30),bedConfiguration:z.string().max(120).nullable(),
 maxAdults:z.number().int().min(1).max(65535),maxChildren:z.number().int().min(0).max(65535),
 displayOrder:z.number().int().min(0).max(10000),visible:z.boolean(),
});
export const publicRoomInputSchema=fields.extend({photoOrder:z.array(id).max(8)});
const roomSchema=fields.extend({hotelId:id,roomTypeId:id,roomTypeName:z.string(),maxOccupancy:z.number().int().positive(),
 capacityValid:z.boolean(),legacyPhotoHash:hash.nullable(),photos:z.array(z.object({id,photoHash:hash})).max(8),
 coverPhotoId:id.nullable(),publicAccessEnabled:z.boolean()});
export type PublicRoomType=z.infer<typeof roomSchema>;
export type PublicRoomInput=z.infer<typeof publicRoomInputSchema>;
export type PublicRoomPhoto=PublicRoomType['photos'][number];
export function parsePublicRoom(body:unknown,hotelId:string,typeId:string){
 const room=z.object({data:roomSchema}).parse(body).data;
 if(room.hotelId!==hotelId||room.roomTypeId!==typeId)throw new Error('The room website profile belongs to another property or room type.');
 if(new Set(room.photos.map(p=>p.id)).size!==room.photos.length||room.coverPhotoId!==(room.photos[0]?.id??null))throw new Error('Invalid gallery order.');
 return room;
}
function path(hotelId:string,typeId:string){
 if(readSession().hotelId!==hotelId)throw new Error('The selected hotel changed.');
 return '/hotels/'+encodeURIComponent(hotelId)+'/room-types/'+encodeURIComponent(typeId)+'/website';
}
export async function getPublicRoom(hotelId:string,typeId:string){
 return parsePublicRoom(await getJson<unknown>(path(hotelId,typeId)),hotelId,typeId);
}
export async function savePublicRoom(hotelId:string,typeId:string,input:PublicRoomInput){
 return parsePublicRoom(await requestJson<unknown>(path(hotelId,typeId),{method:'PUT',body:publicRoomInputSchema.parse(input)}),hotelId,typeId);
}
export async function uploadPublicRoomPhoto(hotelId:string,typeId:string,revision:number,photo:string){
 if(!validRoomTypePhotoData(photo))throw new Error('Invalid optimized photo.');
 return parsePublicRoom(await requestJson<unknown>(path(hotelId,typeId)+'/photos',{method:'POST',body:{revision,photo}}),hotelId,typeId);
}
export async function removePublicRoomPhoto(hotelId:string,typeId:string,revision:number,photoId:string){
 return parsePublicRoom(await requestJson<unknown>(path(hotelId,typeId)+'/photos/'+encodeURIComponent(photoId),{method:'DELETE',body:{revision}}),hotelId,typeId);
}
export async function getPublicRoomPhoto(hotelId:string,typeId:string,photo:PublicRoomPhoto,signal?:AbortSignal){
 const result=await requestJson<{data:unknown;photoHash:string}>(path(hotelId,typeId)+'/photos/'+encodeURIComponent(photo.id),{signal});
 if(result.photoHash!==photo.photoHash||!validRoomTypePhotoData(result.data))throw new Error('Gallery image unavailable.');
 return result.data;
}
