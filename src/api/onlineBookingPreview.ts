import {z} from 'zod';
import {getJson,requestJson} from './http';
import {hotelPath,readSession} from './session';
const id=z.string().regex(/^[1-9]\d*$/);
const minor=z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
const day=z.iso.date();
const envelope=<T extends z.ZodType>(schema:T)=>z.object({data:schema});
const catalogSchema=z.object({hotelId:id,types:z.array(z.object({id,name:z.string(),visible:z.boolean(),ratePlanId:id.nullable(),rates:z.array(z.object({id,name:z.string()}))})),profile:z.object({name:z.string().nullable(),timeZone:z.string(),currency:z.string()}),policy:z.object({paymentMode:z.enum(['pay_at_hotel','online_required','guest_choice'])})});
const searchSchema=z.object({checkIn:day,checkOut:day,adults:z.number().int().min(1).max(65535),children:z.number().int().min(0).max(65535)});
const availabilitySchema=searchSchema.extend({rooms:z.array(z.object({roomTypeId:id,name:z.string(),available:z.boolean()})),advisoryOnly:z.literal(true),bookingEnabled:z.literal(false)});
const quoteSchema=searchSchema.extend({roomTypeId:id,roomName:z.string(),currency:z.string(),nights:z.array(z.object({date:day,baseMinor:minor,taxMinor:minor,totalMinor:minor})),roomBaseMinor:minor,taxMinor:minor,roomTotalMinor:minor,advanceMinor:minor,remainingRoomMinor:minor,securityDepositMinor:minor,dueAtHotelMinor:minor,paymentChoice:z.enum(['online','hotel']),policyRevision:z.number().int().nonnegative(),ratePolicyVersion:z.number().int().positive(),expiresAt:z.iso.datetime({offset:true}),quoteToken:z.string().min(1),advisoryOnly:z.literal(true),inventoryHeld:z.literal(false),bookingEnabled:z.literal(false)});
export type PreviewSearch=z.infer<typeof searchSchema>;
export type PreviewCatalog=z.infer<typeof catalogSchema>;
export type PreviewAvailability=z.infer<typeof availabilitySchema>;
export type PreviewQuote=z.infer<typeof quoteSchema>;
export type QuoteInput=PreviewSearch&{roomTypeId:string;paymentChoice:'online'|'hotel'};
function path(hotelId:string){if(readSession().hotelId!==hotelId)throw new Error('The selected hotel changed.');return hotelPath('/online-booking-preview');}
function catalog(body:unknown,hotelId:string){const data=envelope(catalogSchema).parse(body).data;if(data.hotelId!==hotelId)throw new Error('Wrong hotel preview.');return data;}
export async function getPreviewCatalog(hotelId:string){return catalog(await getJson<unknown>(path(hotelId)),hotelId);}
export async function setPreviewRate(hotelId:string,typeId:string,ratePlanId:string|null){return catalog(await requestJson<unknown>(path(hotelId)+'/room-types/'+encodeURIComponent(typeId)+'/rate',{method:'PUT',body:{ratePlanId}}),hotelId);}
export async function searchPreview(hotelId:string,input:PreviewSearch){
 const data=envelope(availabilitySchema).parse(await getJson<unknown>(path(hotelId)+'/availability',searchSchema.parse(input))).data;
 if(!sameStay(data,input))throw new Error('Availability does not match the requested stay.');return data;
}
function sameStay(a:PreviewSearch,b:PreviewSearch){return a.checkIn===b.checkIn&&a.checkOut===b.checkOut&&a.adults===b.adults&&a.children===b.children;}
export function parsePreviewQuote(body:unknown,input:QuoteInput){
 const q=envelope(quoteSchema).parse(body).data;
 if(!sameStay(q,input)||q.roomTypeId!==input.roomTypeId||q.paymentChoice!==input.paymentChoice)throw new Error('Quote does not match the request.');
 const expectedNights=(Date.parse(q.checkOut+'T00:00:00Z')-Date.parse(q.checkIn+'T00:00:00Z'))/86400000;
 if(q.nights.length!==expectedNights||q.nights.some((n,i)=>n.date!==new Date(Date.parse(q.checkIn+'T00:00:00Z')+i*86400000).toISOString().slice(0,10)||n.baseMinor+n.taxMinor!==n.totalMinor)||q.nights.reduce((s,n)=>s+n.baseMinor,0)!==q.roomBaseMinor||q.nights.reduce((s,n)=>s+n.taxMinor,0)!==q.taxMinor||q.roomBaseMinor+q.taxMinor!==q.roomTotalMinor||q.advanceMinor+q.remainingRoomMinor!==q.roomTotalMinor||q.remainingRoomMinor+q.securityDepositMinor!==q.dueAtHotelMinor)throw new Error('Quote amounts do not reconcile.');
 return q;
}
export async function getPreviewQuote(hotelId:string,input:QuoteInput){return parsePreviewQuote(await requestJson<unknown>(path(hotelId)+'/quotes',{method:'POST',body:input}),input);}
