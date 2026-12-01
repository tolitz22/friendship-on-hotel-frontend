import {z} from 'zod';
export const paymentPlanSchema=z.object({
 advanceMinor:z.number().int().min(0).max(100000000),
 advanceTiming:z.enum(['after_booking','check_in']),
 securityMinor:z.number().int().min(0).max(100000000),
});
export type BookingPaymentPlan=z.infer<typeof paymentPlanSchema>;
export function plannedAmount(value:string):number|null {
 const v=value.trim();
 if(!v)return 0;
 if(!/^\d{1,7}(\.\d{1,2})?$/.test(v))return null;
 const [whole,fraction='']=v.split('.');
 const minor=Number(whole)*100+Number(fraction.padEnd(2,'0'));
 return minor<=100000000?minor:null;
}
