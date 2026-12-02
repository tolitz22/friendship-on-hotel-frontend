import {z} from 'zod';
import {getJson,requestJson} from './http';
import {hotelPath,readSession} from './session';
const count=z.number().int().nonnegative();
const promotion=z.object({id:z.string(),code:z.string(),name:z.string(),kind:z.enum(['percent','fixed']),value:count,
 startsOn:z.iso.date(),endsOn:z.iso.date(),minimumNights:count,roomTypeIds:z.array(z.string()),retired:z.boolean(),
 publicOffer:z.boolean(),maxRedemptions:count.nullable(),capacityUsed:count,confirmedBookings:count,cancelledBookings:count,
 originalDiscountMinor:count,originalBookedValueMinor:count,postedRoomRevenueMinor:z.number().int()});
const schema=z.object({data:z.object({hotelId:z.string(),enabled:z.boolean(),from:z.iso.date(),to:z.iso.date(),truncated:z.boolean(),promotions:z.array(promotion).max(200)})});
export type PromotionInput={code:string;name:string;kind:'percent'|'fixed';value:number;startsOn:string;endsOn:string;minimumNights:number;roomTypeIds:string[];maxRedemptions:number|null;publicOffer:boolean};
function path(hotelId:string){if(readSession().hotelId!==hotelId)throw new Error('Selected hotel changed.');return hotelPath('/website-promotions');}
export async function getWebsitePromotions(hotelId:string,from:string,to:string){
 const {data}=schema.parse(await getJson<unknown>(path(hotelId),{from,to}));
 if(data.hotelId!==hotelId||data.from!==from||data.to!==to)throw new Error('Promotion report does not match the requested hotel or dates.');
 return data;
}
export const createWebsitePromotion=(hotelId:string,body:PromotionInput)=>requestJson(path(hotelId),{method:'POST',body});
export const retireWebsitePromotion=(hotelId:string,id:string)=>requestJson(path(hotelId)+'/'+encodeURIComponent(id)+'/retire',{method:'POST'});
