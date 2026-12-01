import {z} from 'zod';
import {getJson,requestJson} from './http';
import {hotelPath,readSession} from './session';

export const onlineBookingInputSchema=z.object({
 revision:z.number().int().nonnegative(),activationRequested:z.boolean(),
 confirmationMode:z.enum(['manual','automatic']),
 paymentMode:z.enum(['pay_at_hotel','online_required','guest_choice']),
 advanceKind:z.enum(['rate_plan','fixed','percent','first_night','full']),
 advanceValue:z.number().int().min(0).max(100000000),
 securityDepositMinor:z.number().int().min(0).max(100000000),
 minimumLeadDays:z.number().int().min(0).max(365),maximumLeadDays:z.number().int().min(0).max(730),
 minimumNights:z.number().int().min(1).max(365),maximumNights:z.number().int().min(1).max(365),
 paymentHoldMinutes:z.number().int().min(5).max(60),
 cancellationMode:z.enum(['staff_only','request','within_free_window']),notifyStaff:z.boolean(),
});
const responseSchema=z.object({data:onlineBookingInputSchema.extend({
 hotelId:z.string().regex(/^[1-9]\d*$/),currency:z.string().regex(/^[A-Z]{3}$/),
 publicBookingEnabled:z.boolean(),activationBlockers:z.array(z.string()),engineMaximumNights:z.number().int().positive(),
})});
export type OnlineBookingInput=z.infer<typeof onlineBookingInputSchema>;
export type OnlineBookingSettings=z.infer<typeof responseSchema>['data'];
export function parseOnlineBookingSettings(body:unknown,hotelId:string){
 const settings=responseSchema.parse(body).data;
 if(settings.hotelId!==hotelId)throw new Error('Booking settings belong to another hotel.');
 return settings;
}
function path(hotelId:string){
 if(readSession().hotelId!==hotelId)throw new Error('The selected hotel changed. Reopen its booking settings.');
 return hotelPath('/online-booking-settings');
}
export async function getOnlineBookingSettings(hotelId:string){
 return parseOnlineBookingSettings(await getJson<unknown>(path(hotelId)),hotelId);
}
export async function saveOnlineBookingSettings(hotelId:string,input:OnlineBookingInput){
 const result=parseOnlineBookingSettings(await requestJson<unknown>(path(hotelId),{method:'PUT',body:onlineBookingInputSchema.parse(input)}),hotelId);
 if(result.revision!==input.revision+1)throw new Error('Unexpected policy revision. Reload the saved settings.');
 return result;
}
export function validateOnlineBookingPolicy(input:OnlineBookingInput,currency:string,engineMaximumNights:number):string|null{
 if(!onlineBookingInputSchema.safeParse(input).success)return 'Check the entered numbers and selected options.';
 if(input.maximumLeadDays<input.minimumLeadDays)return 'Maximum advance booking must be at least the minimum lead time.';
 if(input.maximumNights<input.minimumNights||input.maximumNights>engineMaximumNights)return 'Stay limits must fit the current reservation engine.';
 if(input.paymentMode==='pay_at_hotel'&&input.advanceKind!=='rate_plan')return 'Pay at hotel cannot require an additional online advance.';
 if(input.paymentMode==='online_required'&&input.advanceKind==='rate_plan')return 'Choose a positive minimum advance rule for required online payment.';
 if(input.advanceKind==='percent'&&(input.advanceValue<1||input.advanceValue>10000))return 'Enter a percentage between 0.01 and 100.';
 if(input.advanceKind==='fixed'&&input.advanceValue<1)return 'Enter a positive advance amount.';
 if(['rate_plan','first_night','full'].includes(input.advanceKind)&&input.advanceValue!==0)return 'Unexpected advance amount.';
 if(currency!=='PHP'&&(input.advanceKind==='fixed'||input.securityDepositMinor>0))return 'Fixed amounts are currently supported only for PHP properties.';
 return null;
}
