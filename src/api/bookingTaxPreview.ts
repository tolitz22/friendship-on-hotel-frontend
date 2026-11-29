import {z} from 'zod';
const amount=z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
const night=z.object({date:z.iso.date(),policyId:z.string(),priceMode:z.enum(['inclusive','exclusive']),rateBps:z.number().int().min(0).max(10000),baseMinor:amount,taxMinor:amount,totalMinor:amount});
export const bookingTaxPreviewSchema=z.discriminatedUnion('status',[
 z.object({status:z.literal('available'),previewOnly:z.literal(true),currency:z.literal('PHP'),baseMinor:amount,taxMinor:amount,totalMinor:amount,nights:z.array(night)}),
 z.object({status:z.literal('unavailable'),previewOnly:z.literal(true),reason:z.string(),date:z.iso.date().optional()}),
]);
export type BookingTaxPreview=z.infer<typeof bookingTaxPreviewSchema>;
export function verifiedTaxPreview(input:unknown,rates:{date:string;amountMinor:number}[],currency:string):BookingTaxPreview|undefined{
 const result=bookingTaxPreviewSchema.safeParse(input);
 if(!result.success)return undefined;
 const p=result.data;
 if(p.status==='unavailable')return p;
 if(currency!==p.currency||p.nights.length!==rates.length||p.nights.some((n,i)=>n.date!==rates[i].date||n.baseMinor+n.taxMinor!==n.totalMinor||(n.priceMode==='inclusive'?n.totalMinor:n.baseMinor)!==rates[i].amountMinor))return undefined;
 if(p.nights.reduce((sum,n)=>sum+n.baseMinor,0)!==p.baseMinor||p.nights.reduce((sum,n)=>sum+n.taxMinor,0)!==p.taxMinor||p.nights.reduce((sum,n)=>sum+n.totalMinor,0)!==p.totalMinor)return undefined;
 return p;
}

const chargeState=z.object({activationStatus:z.enum(['staged','blocked','active']),writesEnabled:z.boolean(),requiresReview:z.boolean().optional(),reviewToken:z.string().regex(/^[a-f0-9]{64}$/).optional(),plan:z.object({grossMinor:amount,netMinor:amount,vatMinor:amount,originalRoomSubtotalMinor:amount}).optional()});
export function parseTaxChargeState(raw:unknown,preview:BookingTaxPreview|undefined,subtotal:number){
 if(raw===undefined)return undefined;
 const state=chargeState.parse(raw);
 const required=state.requiresReview??state.writesEnabled;
 if(state.writesEnabled&&(state.activationStatus!=='active'||!required||!state.reviewToken||!state.plan||preview?.status!=='available'||state.plan.grossMinor!==preview.totalMinor||state.plan.netMinor!==preview.baseMinor||state.plan.vatMinor!==preview.taxMinor||state.plan.originalRoomSubtotalMinor!==subtotal))throw new Error('The reviewed tax charge could not be verified.');
 if(state.activationStatus==='active'&&!state.writesEnabled)throw new Error('Inconsistent tax charge activation.');
 return {...state,requiresReview:required};
}
