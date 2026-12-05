import type { Statement } from './api/settlementStatement';

export function financialCheckoutBlock(data:Pick<Statement,'consolidatedOperationalCheckout'|'simplifiedCashierModeEnabled'|'routineCashCheckoutEligible'|'routineCashCheckoutReason'|'settlementWorkflowEnabled'|'signed'|'signedSnapshotIntegrity'|'canSignOff'|'blockers'>):string|null{
 if(data.consolidatedOperationalCheckout)return data.consolidatedOperationalCheckout.eligible?null:data.consolidatedOperationalCheckout.reason||'Review the combined guest bill before checkout.';
 if(data.simplifiedCashierModeEnabled){
  return data.routineCashCheckoutEligible?null:data.routineCashCheckoutReason||'Review the guest bill and linked cash receipt.';
 }
 if(!data.settlementWorkflowEnabled)return null;
 if(data.signed&&!data.signedSnapshotIntegrity)return 'The signed financial statement needs investigation.';
 if(!data.canSignOff)return data.blockers[0]??'Resolve the remaining billing checks before checkout.';
 return null;
}

