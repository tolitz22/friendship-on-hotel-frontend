import {describe,expect,it} from 'vitest';
import {roomBedNames,validateRoomMetadata,type RoomMetadataDraft} from './RoomMetadataFields';

const draft=(patch:Partial<RoomMetadataDraft>={}):RoomMetadataDraft=>({
 notes:'',area:'',color:'',strategy:'numbers',count:'1',custom:'',...patch,
});

describe('room metadata',()=>{
 it('generates numbered and lettered bed names',()=>{
  expect(roomBedNames(draft({count:'3'}))).toEqual(['Bed 1','Bed 2','Bed 3']);
  expect(roomBedNames(draft({count:'3',strategy:'letters'}))).toEqual(['Bed A','Bed B','Bed C']);
  expect(roomBedNames(draft({count:'26',strategy:'letters'})).at(-1)).toBe('Bed Z');
 });
 it('trims custom names and accepts valid metadata',()=>{
  const value=draft({count:'2',strategy:'custom',custom:' Window bed, Door bed ',area:'24.50',color:'#509AF3'});
  expect(roomBedNames(value)).toEqual(['Window bed','Door bed']);
  expect(validateRoomMetadata(value)).toEqual({});
  expect(validateRoomMetadata(draft())).toEqual({});
 });
 it.each(['0','27','1.5','', 'Infinity'])('rejects invalid count %s',count=>{
  expect(validateRoomMetadata(draft({count}))).toHaveProperty('bedNames');
  expect(roomBedNames(draft({count}))).toEqual([]);
 });
 it.each(['Same,same','One,','One','One,Two,Three', 'x'.repeat(65)+',Two'])('rejects invalid custom names %s',custom=>{
  expect(validateRoomMetadata(draft({strategy:'custom',count:'2',custom}))).toHaveProperty('bedNames');
 });
 it.each(['-1','0','1.234','100000000','abc'])('rejects invalid area %s',area=>{
  expect(validateRoomMetadata(draft({area}))).toHaveProperty('areaSqm');
 });
 it('rejects invalid colors and supports clearing the color',()=>{
  expect(validateRoomMetadata(draft({color:'red'}))).toHaveProperty('color');
  expect(validateRoomMetadata(draft({color:''}))).toEqual({});
 });
});
