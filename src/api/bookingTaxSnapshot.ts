import {useQuery} from '@tanstack/react-query';
import {z} from 'zod';
import {getJson} from './http';
import {readSession} from './session';
import {bookingTaxPreviewSchema,verifiedTaxPreview} from './bookingTaxPreview';

const amount=z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
const nightlyRate=z.object({date:z.iso.date(),amountMinor:amount});
const classification=z.enum(['vat_standard','vat_zero','vat_exempt','non_vat']);
const storedNight=z.object({classification,enteredMinor:amount});
const schema=z.object({data:z.object({
 status:z.enum(['available','unavailable']),capturedAt:z.string(),
 snapshot:z.object({
  version:z.literal(1),scope:z.literal('original_booking'),postingStatus:z.literal('not_posted'),chargeStatus:z.literal('gross_recorded').optional(),
  currency:z.string().regex(/^[A-Z]{3}$/),ratePlanId:z.string(),originalRoomSubtotalMinor:amount,
  originalNightlyRates:z.array(nightlyRate).min(1),
  taxEstimate:bookingTaxPreviewSchema,
 }),
}).nullable()});

export function parseBookingTaxSnapshot(value:unknown){
 const data=schema.parse(value).data;
 if(!data)return null;
 const s=data.snapshot;
 const rates=s.originalNightlyRates;
 const p=verifiedTaxPreview(s.taxEstimate,rates,s.currency);
 if(!p||data.status!==p.status||rates.reduce((sum,n)=>sum+n.amountMinor,0)!==s.originalRoomSubtotalMinor||
  rates.some((n,i)=>i>0&&Date.parse(n.date+'T00:00:00Z')-Date.parse(rates[i-1].date+'T00:00:00Z')!==86400000))
  throw new Error('The saved tax snapshot could not be verified.');
 let treatments: z.infer<typeof storedNight>[]=[];
 if(p.status==='available'){
  const raw=z.object({data:z.object({snapshot:z.object({taxEstimate:z.object({nights:z.array(storedNight)})})})}).parse(value);
  treatments=raw.data.snapshot.taxEstimate.nights;
  if(treatments.length!==rates.length||treatments.some((n,i)=>n.enteredMinor!==rates[i].amountMinor))
   throw new Error('Original tax classification or nightly rate does not match the saved snapshot.');
 }
 return {...data,snapshot:{...s,taxEstimate:p},treatments};
}

export function useBookingTaxSnapshot(hotelId:string|null,bookingId:string,enabled:boolean){
 return useQuery({
  queryKey:['live','booking-tax-snapshot',hotelId,bookingId],
  enabled:enabled&&!!hotelId&&/^[1-9]\d*$/.test(bookingId),
  queryFn:async({signal})=>{
   if(!hotelId||readSession().hotelId!==hotelId)throw new Error('Hotel selection changed.');
   const result=await getJson<unknown>('/hotels/'+encodeURIComponent(hotelId)+'/bookings/'+encodeURIComponent(bookingId)+'/tax-snapshot',{},signal);
   if(readSession().hotelId!==hotelId)throw new Error('Hotel selection changed.');
   return parseBookingTaxSnapshot(result);
  },
  retry:false,staleTime:60_000,
 });
}
