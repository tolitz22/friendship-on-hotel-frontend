import {describe,expect,it} from 'vitest';
import {avatarCrop,validateAvatarFile,AVATAR_INPUT_LIMIT,userAvatarKey} from './userAvatar';
describe('user avatar optimization and account isolation',()=>{
 it('accepts 3 MB images and rejects unsupported or larger files',()=>{
  expect(()=>validateAvatarFile({type:'image/png',size:AVATAR_INPUT_LIMIT})).not.toThrow();
  expect(()=>validateAvatarFile({type:'image/png',size:AVATAR_INPUT_LIMIT+1})).toThrow();
  expect(()=>validateAvatarFile({type:'image/svg+xml',size:10})).toThrow();
 });
 it('center crops wide and tall pictures',()=>{
  expect(avatarCrop(1200,800)).toEqual({side:800,x:200,y:0});
  expect(avatarCrop(800,1200)).toEqual({side:800,x:0,y:200});
  expect(()=>avatarCrop(0,1200)).toThrow();
 });
 it('uses different cache keys for different users',()=>{expect(userAvatarKey('1')).not.toEqual(userAvatarKey('2'));});
});
