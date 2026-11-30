import {isGuestBillSettled} from './reviewedPaymentSettlement';
type Bill=Parameters<typeof isGuestBillSettled>[0]&{status:string};
export function canResumeCheckoutAfterCash(bill:Bill,financialBlock:string|null,canCheckout:boolean):boolean{
 return canCheckout&&bill.status==='checked_in'&&financialBlock===null&&isGuestBillSettled(bill);
}
