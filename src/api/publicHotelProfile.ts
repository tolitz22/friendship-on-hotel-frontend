import {z} from 'zod';
import {getJson,requestJson} from './http';
import {hotelPath,readSession} from './session';

const time=z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/);
export const publicProfileInputSchema=z.object({
 revision:z.number().int().nonnegative(),
 slug:z.string().min(3).max(80).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).nullable(),
 publicName:z.string().min(2).max(120).nullable(),
 description:z.string().max(5000).nullable(),
 address:z.string().max(300).nullable(),
 contactEmail:z.email().max(255).nullable(),
 contactPhone:z.string().max(40).nullable(),
 checkInTime:time,checkOutTime:time,publicationReady:z.boolean(),
});
const responseSchema=z.object({data:publicProfileInputSchema.extend({
 hotelId:z.string().regex(/^[1-9]\d*$/),publicAccessEnabled:z.boolean(),
})});
export type PublicProfileInput=z.infer<typeof publicProfileInputSchema>;
export type PublicHotelProfile=z.infer<typeof responseSchema>['data'];

export function parsePublicProfile(body:unknown,hotelId:string):PublicHotelProfile{
 const profile=responseSchema.parse(body).data;
 if(profile.hotelId!==hotelId)throw new Error('The website profile belongs to another hotel.');
 return profile;
}
function path(hotelId:string){
 if(readSession().hotelId!==hotelId)throw new Error('The selected hotel changed. Reopen its website settings.');
 return hotelPath('/public-profile');
}
export async function getPublicProfile(hotelId:string){
 return parsePublicProfile(await getJson<unknown>(path(hotelId)),hotelId);
}
export async function savePublicProfile(hotelId:string,input:PublicProfileInput){
 const result=parsePublicProfile(await requestJson<unknown>(path(hotelId),{method:'PUT',body:publicProfileInputSchema.parse(input)}),hotelId);
 if(result.revision!==input.revision+1)throw new Error('Unexpected profile revision. Reload before making another edit.');
 return result;
}
export function suggestHotelSlug(name:string){
 return name.normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,80).replace(/-+$/,'');
}
