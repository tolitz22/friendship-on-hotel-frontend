import {describe,it,expect} from 'vitest';
import {parseWebsiteInventory,defaultRestrictions} from './websiteInventory';
const day={...defaultRestrictions,date:'2026-12-02',revision:0,physicalRooms:5,reserved:1,blocked:0,groupHeld:0,websiteHeld:1,remaining:3,overcommitted:false,websiteBooked:1,websiteCapacity:3,websiteRemaining:1};
const data={hotelId:'1',roomTypeId:'2',from:'2026-12-02',to:'2026-12-02',days:[day]};
describe('website inventory calendar',()=>{
 it('accepts scoped capacity',()=>expect(parseWebsiteInventory({data},'1','2',data.from,data.to).days[0].websiteRemaining).toBe(1));
 it('rejects wrong property and impossible availability',()=>{
  expect(()=>parseWebsiteInventory({data},'3','2',data.from,data.to)).toThrow();
  expect(()=>parseWebsiteInventory({data:{...data,days:[{...day,websiteRemaining:4}]}},'1','2',data.from,data.to)).toThrow();
 });
});
