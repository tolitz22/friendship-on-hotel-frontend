import {describe,it,expect} from 'vitest';
import {parseNightlyMinor,validateRoomTypeFields} from './RoomTypeFields';
const draft={name:'Family',roomKind:'private' as const,maxOccupancy:'4',basePrice:'1500.25'};
describe('room type fields',()=>{
 it('uses integer minor units',()=>expect(parseNightlyMinor('1500.25')).toBe(150025));
 it('accepts maximum occupancy',()=>expect(validateRoomTypeFields(draft,true)).toEqual({}));
 it('rejects invalid maximum occupancy',()=>{for(const maxOccupancy of ['0','65536','1.5',''])expect(validateRoomTypeFields({...draft,maxOccupancy},true)).toHaveProperty('maxOccupancy');});
 it('rejects negative and excessive precision prices',()=>{for(const basePrice of ['-1','1.001',''])expect(validateRoomTypeFields({...draft,basePrice},true)).toHaveProperty('baseNightlyMinor');});
});
