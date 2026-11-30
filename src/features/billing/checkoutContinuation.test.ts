import {describe,it,expect} from 'vitest';
import {canResumeCheckoutAfterCash} from './checkoutContinuation';
const cash={status:'staff_confirmed',verificationStatus:null,amountMinor:100000};
const paid={status:'checked_in',netRecordedChargesMinor:100000,payments:[cash],refunds:[]};
describe('checkout continuation after a saved cash receipt',()=>{
 it('resumes checkout review for an eligible fully paid stay',()=>expect(canResumeCheckoutAfterCash(paid,null,true)).toBe(true));
 it('keeps partial, excess and pending payments in billing',()=>{
  expect(canResumeCheckoutAfterCash({...paid,payments:[{...cash,amountMinor:50000}]},null,true)).toBe(false);
  expect(canResumeCheckoutAfterCash({...paid,payments:[cash,cash]},null,true)).toBe(false);
  expect(canResumeCheckoutAfterCash({...paid,payments:[{...cash,status:'pending_review'}]},null,true)).toBe(false);
 });
 it('honors financial blockers, permission and stay lifecycle',()=>{
  expect(canResumeCheckoutAfterCash(paid,'Review required',true)).toBe(false);
  expect(canResumeCheckoutAfterCash(paid,null,false)).toBe(false);
  expect(canResumeCheckoutAfterCash({...paid,status:'checked_out'},null,true)).toBe(false);
  expect(canResumeCheckoutAfterCash({...paid,refunds:[{status:'requested'}]},null,true)).toBe(false);
 });
});
