import {describe,expect,it} from 'vitest';
import {ApiError} from '../../api/http';
import {hotelOnboardingError,validateInitialPassword} from './hotelOnboardingValidation';

describe('hotel onboarding validation',()=>{
 it('explains password requirements before submitting',()=>{
  expect(validateInitialPassword('ExamplePassword123','ExamplePassword123')).toBeNull();
  expect(validateInitialPassword('examplepassword123','examplepassword123')).toContain('uppercase');
  expect(validateInitialPassword('ExamplePassword','ExamplePassword')).toContain('numbers');
  expect(validateInitialPassword('ExamplePassword123','DifferentPassword123')).toContain('do not match');
  expect(validateInitialPassword('Ab1','Ab1')).toContain('12 characters');
  const long='Aa1'+'é'.repeat(36);
  expect(validateInitialPassword(long,long)).toContain('72 bytes');
 });
 it('shows the exact server validation message without confusing it with other fields',()=>{
  expect(hotelOnboardingError(new ApiError(422,'HTTP_ERROR','Invalid input',{
   adminEmail:['This email already has an account. Use a new administrator email.'],
  }))).toBe('This email already has an account. Use a new administrator email.');
  expect(hotelOnboardingError(new ApiError(422,'HTTP_ERROR','Invalid input',{
   password:['The password field must contain at least one number.'],
  }))).toContain('at least one number');
  expect(hotelOnboardingError(new ApiError(403,'HTTP_ERROR','Forbidden'))).toContain('not authorized');
 });
});
