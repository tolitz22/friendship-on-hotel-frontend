import {z} from 'zod';
import {requestJson} from './http';
import {hotelPath,readSession} from './session';

const minor=z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
const taxLine=z.object({date:z.iso.date(),entryId:z.string().optional(),policyId:z.string(),baseMinor:minor,taxMinor:minor,amountMinor:minor});
const taxDelta=z.object({retained:z.array(taxLine),removed:z.array(taxLine),added:z.array(taxLine),
 originalGrossMinor:minor,proposedGrossMinor:minor,removedGrossMinor:minor,addedGrossMinor:minor,proposedNetMinor:minor,proposedVatMinor:minor});
export type AmendmentPricingMode='reprice'|'keep_original';
export const amendmentPreviewSchema=z.object({
 pricingMode:z.enum(['reprice','keep_original']).optional(),keepOriginalAvailable:z.boolean().optional(),destinationRoomId:z.string().nullable().optional(),
 id:z.string(),oldCheckIn:z.iso.date(),oldCheckOut:z.iso.date(),checkIn:z.iso.date(),checkOut:z.iso.date(),
 currency:z.string().regex(/^[A-Z]{3}$/),originalRoomSubtotalMinor:z.number().int(),
 proposedRoomSubtotalMinor:z.number().int(),differenceMinor:z.number().int(),
 nightlyRates:z.array(z.object({date:z.iso.date(),amountMinor:z.number().int(),source:z.string()})),
 taxAmendmentPlan:taxDelta.optional(),taxAmendmentWriteBlocked:z.boolean().optional(),
 closedPeriodAffected:z.boolean(),accountingAlreadyAssessed:z.boolean().optional(),requiresFinancialCorrection:z.boolean().optional(),
 pricedSaveAvailable:z.boolean().default(false),reviewFingerprint:z.string().regex(/^[a-f0-9]{64}$/).optional(),previewOnly:z.literal(true),saved:z.literal(false),
});
export type AmendmentPreview=z.infer<typeof amendmentPreviewSchema>;
export async function previewStayAmendment(hotelId:string,bookingId:string,checkIn:string,checkOut:string,roomId?:string,pricingMode:AmendmentPricingMode='reprice'){
 if(readSession().hotelId!==hotelId)throw new Error('Select the original hotel before reviewing this booking.');
 const response=await requestJson<{data:unknown}>(hotelPath('/bookings/'+bookingId+(roomId?'/calendar-move/preview':'/dates/preview')),{method:'POST',body:{checkIn,checkOut,...(roomId?{roomId}:{}),pricingMode}});
 const data=amendmentPreviewSchema.parse(response.data);
 if(readSession().hotelId!==hotelId||data.id!==bookingId||data.checkIn!==checkIn||data.checkOut!==checkOut||(data.pricingMode??'reprice')!==pricingMode||(roomId&&data.destinationRoomId!==roomId))
  throw new Error('The booking context changed. Review the dates again.');
 const tax=data.taxAmendmentPlan;
 if(tax){
  const sum=(lines:z.infer<typeof taxLine>[])=>lines.reduce((total,n)=>total+n.amountMinor,0);
  const next=[...tax.retained,...tax.added];
  const prior=[...tax.retained,...tax.removed];
  if(tax.originalGrossMinor!==data.originalRoomSubtotalMinor||tax.proposedGrossMinor!==data.proposedRoomSubtotalMinor||
   tax.proposedGrossMinor-tax.originalGrossMinor!==data.differenceMinor||sum(prior)!==tax.originalGrossMinor||
   sum(next)!==tax.proposedGrossMinor||sum(tax.removed)!==tax.removedGrossMinor||sum(tax.added)!==tax.addedGrossMinor||
   [...prior,...tax.added].some(n=>n.baseMinor+n.taxMinor!==n.amountMinor)||
   next.reduce((total,n)=>total+n.baseMinor,0)!==tax.proposedNetMinor||next.reduce((total,n)=>total+n.taxMinor,0)!==tax.proposedVatMinor)
   throw new Error('The proposed tax breakdown does not reconcile. Review again.');
 }
 return data;
}

export function canSavePricedAmendment(review:AmendmentPreview){
 return !review.taxAmendmentWriteBlocked&&review.pricedSaveAvailable===true&&!review.closedPeriodAffected&&!review.accountingAlreadyAssessed&&!review.requiresFinancialCorrection&&!!review.reviewFingerprint;
}
export async function savePricedAmendment(hotelId:string,bookingId:string,checkIn:string,checkOut:string,review:AmendmentPreview,roomId?:string,pricingMode:AmendmentPricingMode='reprice'){
 if(readSession().hotelId!==hotelId||review.id!==bookingId||review.checkIn!==checkIn||review.checkOut!==checkOut||(review.pricingMode??'reprice')!==pricingMode||(roomId&&review.destinationRoomId!==roomId)||!canSavePricedAmendment(review))
  throw new Error('Review the current stay pricing before saving.');
 const response=await requestJson<{data:unknown}>(hotelPath('/bookings/'+bookingId+(roomId?'/calendar-move':'/dates')),{method:'PATCH',body:{checkIn,checkOut,reviewFingerprint:review.reviewFingerprint,...(roomId?{roomId}:{}),pricingMode}});
 const data=z.object({id:z.string(),checkIn:z.iso.date(),checkOut:z.iso.date(),saved:z.literal(true),pricingRevisionId:z.string()}).parse(response.data);
 if(readSession().hotelId!==hotelId||data.id!==bookingId||data.checkIn!==checkIn||data.checkOut!==checkOut)
  throw new Error('The booking context changed. Refresh the booking to verify the result.');
 return data;
}

const groupMoveSchema=z.object({
 groupId:z.string(),checkIn:z.iso.date(),checkOut:z.iso.date(),
 rooms:z.array(amendmentPreviewSchema).min(2).max(10),
 reviewFingerprint:z.string().regex(/^[a-f0-9]{64}$/),saved:z.boolean(),
});
export type GroupMoveReview=z.infer<typeof groupMoveSchema>;
export function canSaveGroupMove(review:GroupMoveReview){
 return !review.saved&&review.rooms.every(canSavePricedAmendment);
}
function parseGroupMove(raw:unknown,hotelId:string,bookingId:string,groupId:string,checkIn:string,checkOut:string,pricingMode:AmendmentPricingMode,saved:boolean){
 const data=groupMoveSchema.parse(raw);
 if(readSession().hotelId!==hotelId||data.groupId!==groupId||data.checkIn!==checkIn||data.checkOut!==checkOut||data.saved!==saved||
  !data.rooms.some(room=>room.id===bookingId)||new Set(data.rooms.map(room=>room.id)).size!==data.rooms.length||
  data.rooms.some(room=>room.checkIn!==checkIn||room.checkOut!==checkOut||room.pricingMode!==pricingMode||room.currency!==data.rooms[0].currency))
  throw new Error('The linked booking context changed. Refresh and review again.');
 return data;
}
export async function previewGroupMove(hotelId:string,bookingId:string,groupId:string,checkIn:string,checkOut:string,pricingMode:AmendmentPricingMode='reprice'){
 if(readSession().hotelId!==hotelId)throw new Error('Select the original hotel.');
 const response=await requestJson<{data:unknown}>(hotelPath('/bookings/'+encodeURIComponent(bookingId)+'/calendar-group-move/preview'),{method:'POST',body:{checkIn,checkOut,pricingMode}});
 return parseGroupMove(response.data,hotelId,bookingId,groupId,checkIn,checkOut,pricingMode,false);
}
export async function saveGroupMove(hotelId:string,bookingId:string,groupId:string,review:GroupMoveReview,pricingMode:AmendmentPricingMode){
 if(readSession().hotelId!==hotelId||review.groupId!==groupId||!canSaveGroupMove(review)||review.rooms.some(room=>room.pricingMode!==pricingMode))
  throw new Error('Review all linked rooms before saving.');
 const {checkIn,checkOut,reviewFingerprint}=review;
 const response=await requestJson<{data:unknown}>(hotelPath('/bookings/'+encodeURIComponent(bookingId)+'/calendar-group-move'),{method:'PATCH',body:{checkIn,checkOut,pricingMode,reviewFingerprint}});
 return parseGroupMove(response.data,hotelId,bookingId,groupId,checkIn,checkOut,pricingMode,true);
}
