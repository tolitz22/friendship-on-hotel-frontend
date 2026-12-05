import {describe,it,expect} from 'vitest';
import {parseNightlyMinor,validateRoomTypeFields} from './RoomTypeFields';
const draft={name:'Family',roomKind:'private' as const,baseOccupancy:'2',maxOccupancy:'4',basePrice:'1500.25'};
describe('room type fields',()=>{
 it('uses integer minor units',()=>expect(parseNightlyMinor('1500.25')).toBe(150025));
 it('accepts separate base occupancy',()=>expect(validateRoomTypeFields(draft,true)).toEqual({}));
 it('rejects excessive base occupancy',()=>expect(validateRoomTypeFields({...draft,baseOccupancy:'5'},true)).toHaveProperty('baseOccupancy'));
 it('rejects negative and excessive precision prices',()=>{for(const basePrice of ['-1','1.001',''])expect(validateRoomTypeFields({...draft,basePrice},true)).toHaveProperty('baseNightlyMinor');});
});
