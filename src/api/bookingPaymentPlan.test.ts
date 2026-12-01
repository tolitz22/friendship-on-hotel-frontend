import {describe,expect,it} from 'vitest';
import {plannedAmount} from './bookingPaymentPlan';
describe('optional payment plan amount',()=>{
 it('uses exact minor units',()=>{
  expect(plannedAmount('')).toBe(0);
  expect(plannedAmount('2000.01')).toBe(200001);
  expect(plannedAmount('0.1')).toBe(10);
 });
 it('rejects negatives, excess precision and unsupported amounts',()=>{
  for(const value of ['-1','1.005','1e3','1000001','1,000'])expect(plannedAmount(value)).toBeNull();
 });
});
