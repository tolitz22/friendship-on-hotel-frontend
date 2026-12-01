import {describe,expect,it} from 'vitest';
import {displayRatePlanOption,displayRatePlanName} from './ratePlanLabels';
const types=[{id:'1',name:'Studio'},{id:'2',name:'2 Bedroom'},{id:'3',name:'1 Bedroom'}];
const make=(id:string,roomTypeId:string,name:string,active=true)=>({id,roomTypeId,name,active,nightlyMinor:250000,currency:'PHP'});
const plans=[make('1','1','Standard Demo Rate'),make('2','2','Deluxe Demo Rate'),make('3','3','Family Demo Rate')];
describe('rate plan labels',()=>{
 it('uses current room type names instead of stale demo labels',()=>{
  expect(plans.map(plan=>displayRatePlanOption(plan,types,plans))).toEqual(['Studio','2 Bedroom','1 Bedroom']);
  expect(displayRatePlanName(plans[1],plans)).toBe('Base rate');
 });
 it('preserves custom rate names and distinguishes multiple active rates',()=>{
  const corporate=make('4','1','Corporate');
  const all=[...plans,corporate];
  expect(displayRatePlanOption(plans[0],types,all)).toBe('Studio · Base rate');
  expect(displayRatePlanOption(corporate,types,all)).toBe('Studio · Corporate');
 });
 it('does not count inactive plans and distinguishes legacy duplicates',()=>{
  const inactive=make('5','1','Corporate',false);
  expect(displayRatePlanOption(plans[0],types,[...plans,inactive])).toBe('Studio');
  const duplicate=make('6','1','Family Demo Rate');
  const all=[...plans,duplicate];
  expect(displayRatePlanOption(plans[0],types,all)).toBe('Studio · Base rate (#1)');
  expect(displayRatePlanOption(duplicate,types,all)).toBe('Studio · Base rate (#6)');
 });
});
