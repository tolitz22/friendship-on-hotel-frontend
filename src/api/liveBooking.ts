import {z} from 'zod';
import {bookingSourceSchema,staffBookingSourceSchema} from './bookingSource';
import type {StaffBookingSource} from './bookingSource';
import {paymentPlanSchema} from './bookingPaymentPlan';
import type {BookingPaymentPlan} from './bookingPaymentPlan';
import {getJson,requestJson} from './http';
import {hotelPath,readSession} from './session';
import {validLiveStay} from './liveReservations';
import type {LiveStay} from './liveReservations';

const id=z.string().regex(/^[1-9]\d*$/);
const responseSchema=z.object({data:z.object({
 id,reference:z.string().min(1),hotelId:id,guestId:id,roomTypeId:id,
 assignedRoomId:id.nullable(),checkIn:z.iso.date(),checkOut:z.iso.date(),
 isComplimentary:z.boolean().optional(),complimentaryReason:z.string().optional(),complimentaryRoomValueMinor:z.number().optional(),
 status:z.literal('confirmed'),bookingSource:bookingSourceSchema.optional(),idempotentReplay:z.boolean(),paymentPlan:paymentPlanSchema.optional(),
})});
export type ConfirmedBooking=z.infer<typeof responseSchema>['data'];
export type ComplimentaryBooking={reason:string;remarks?:string};
export type BookingSelection=LiveStay&{guestId:string;ratePlanId:string;bookingSource?:StaffBookingSource;assignedRoomId?:string;complimentary?:ComplimentaryBooking};
export type ReviewedPricing={dynamicQuoteToken:string;corporateCode?:string;promoCode?:string};
export type BookingSubmission={hotelId:string;key:string;selection:BookingSelection;pricing?:ReviewedPricing;taxReviewToken?:string;paymentPlan?:BookingPaymentPlan};
export type BookingPayload={
 idempotencyKey:string;guestId:number;roomTypeId:number;ratePlanId:number;
 checkIn:string;checkOut:string;assignedRoomId?:number;bookingSource?:StaffBookingSource;taxReviewToken?:string;dynamicQuoteToken?:string;corporateCode?:string;promoCode?:string;paymentPlan?:BookingPaymentPlan;complimentary?:ComplimentaryBooking;
};

function numericId(value:string):number{
 if(!id.safeParse(value).success)throw new Error('Select a valid hotel, guest, room type and rate.');
 const number=Number(value);
 if(!Number.isSafeInteger(number)||number<=0)throw new Error('Booking identifier exceeds the supported integer range.');
 return number;
}

export function buildBookingPayload(submission:BookingSubmission):BookingPayload{
 const {selection,key,pricing,taxReviewToken,paymentPlan}=submission;
 if(paymentPlan)paymentPlanSchema.parse(paymentPlan);
 if(selection.complimentary&&(!selection.complimentary.reason.trim()||selection.complimentary.reason.length>120||(selection.complimentary.remarks?.length??0)>1000||(paymentPlan?.advanceMinor??0)>0||pricing?.corporateCode||pricing?.promoCode))throw new Error('Invalid complimentary booking details.');
 if(taxReviewToken!==undefined&&!/^[a-f0-9]{64}$/.test(taxReviewToken))throw new Error('Invalid tax review token. Request a new quote.');
 if(pricing&&(!/^[a-f0-9]{64}$/.test(pricing.dynamicQuoteToken)||(pricing.corporateCode&&pricing.promoCode)||[pricing.corporateCode,pricing.promoCode].some(code=>code!==undefined&&!/^[A-Z0-9_-]{1,40}$/.test(code))))throw new Error('Invalid reviewed pricing. Request a new quote.');
 numericId(submission.hotelId);
 if(!validLiveStay(selection))throw new Error('Choose a valid stay from 1 to 31 nights.');
 if(key.length<8||key.length>100)throw new Error('Invalid booking request key.');
 return {
  idempotencyKey:key,
  guestId:numericId(selection.guestId),
  roomTypeId:numericId(selection.roomTypeId),
  ratePlanId:numericId(selection.ratePlanId),
  checkIn:selection.checkIn,
  checkOut:selection.checkOut,
  ...(selection.assignedRoomId?{assignedRoomId:numericId(selection.assignedRoomId)}:{}),
  ...(selection.bookingSource!==undefined?{bookingSource:staffBookingSourceSchema.parse(selection.bookingSource)}:{}),
  ...(pricing?{...pricing}:{}),
  ...(taxReviewToken?{taxReviewToken}:{}),
  ...(paymentPlan?{paymentPlan:{...paymentPlan}}:{}),
  ...(selection.complimentary?{complimentary:{...selection.complimentary,reason:selection.complimentary.reason.trim()}}:{}),
 };
}

export function parseBookingResult(body:unknown,submission:BookingSubmission):ConfirmedBooking{
 const booking=responseSchema.parse(body).data;
 const {selection}=submission;
 if(booking.hotelId!==submission.hotelId||booking.guestId!==selection.guestId
  ||booking.roomTypeId!==selection.roomTypeId||booking.checkIn!==selection.checkIn
  ||booking.checkOut!==selection.checkOut){
  throw new Error('Booking response does not match the submitted property, guest or stay. Verify in the hotel records.');
 }
 if(!booking.idempotentReplay&&selection.assignedRoomId&&booking.assignedRoomId!==selection.assignedRoomId)throw new Error('Booking was returned without the selected room assignment. Reconcile the existing booking before retrying.');
 if(selection.bookingSource!==undefined&&booking.bookingSource!==selection.bookingSource)throw new Error('Booking source was not confirmed. Reconcile the booking before retrying.');
 if(submission.paymentPlan&&(!booking.paymentPlan||booking.paymentPlan.advanceMinor!==submission.paymentPlan.advanceMinor||booking.paymentPlan.advanceTiming!==submission.paymentPlan.advanceTiming||booking.paymentPlan.securityMinor!==submission.paymentPlan.securityMinor))throw new Error('Booking payment plan was not confirmed. Reconcile the booking before retrying.');
 if(selection.complimentary&&(!booking.isComplimentary||booking.complimentaryReason!==selection.complimentary.reason.trim()))throw new Error('Complimentary authorization was not confirmed. Reconcile the booking before retrying.');
 return booking;
}

/** Authenticated admin endpoint; status/replay and hotel scope are verified. */
export async function createLiveBooking(submission:BookingSubmission):Promise<ConfirmedBooking>{
 const payload=buildBookingPayload(submission);
 if(readSession().hotelId!==submission.hotelId){
  throw new Error('The selected hotel changed. Reconcile this booking before continuing.');
 }
 const result=await requestJson<unknown>(hotelPath('/bookings'),{method:'POST',body:payload});
 return parseBookingResult(result,submission);
}

export function makeBookingSubmission(hotelId:string,selection:BookingSelection,key:string,pricing?:ReviewedPricing,taxReviewToken?:string,paymentPlan?:BookingPaymentPlan):BookingSubmission{
 return {hotelId,selection:{...selection,...(selection.complimentary?{complimentary:{...selection.complimentary}}:{})},key,...(pricing?{pricing:{...pricing}}:{}),...(taxReviewToken?{taxReviewToken}:{}),...(paymentPlan?{paymentPlan:{...paymentPlan}}:{})};
}

const roomChoicesSchema=z.object({data:z.array(z.object({id,number:z.string(),floor:z.number().int().nullable(),status:z.enum(['available','unavailable']),reason:z.enum(['maintenance_block','reservation_conflict']).nullable()})),meta:z.object({hotelId:id,roomTypeId:id,checkIn:z.iso.date(),checkOut:z.iso.date(),advisoryOnly:z.literal(true)})});
export async function getBookingRoomChoices(hotelId:string,stay:LiveStay){
 if(readSession().hotelId!==hotelId)throw new Error('Selected hotel changed.');
 const result=roomChoicesSchema.parse(await getJson<unknown>(hotelPath('/booking-room-choices'),{roomTypeId:stay.roomTypeId,checkIn:stay.checkIn,checkOut:stay.checkOut}));
 if(result.meta.hotelId!==hotelId||result.meta.roomTypeId!==stay.roomTypeId||result.meta.checkIn!==stay.checkIn||result.meta.checkOut!==stay.checkOut)throw new Error('Room choices do not match the selected hotel or stay.');
 return result.data;
}
