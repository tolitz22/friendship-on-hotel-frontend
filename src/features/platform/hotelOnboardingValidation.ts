import {ApiError} from '../../api/http';

export function validateInitialPassword(password:string,confirmation:string):string|null{
 if(password!==confirmation)return 'Passwords do not match.';
 if(password.length<12)return 'Use at least 12 characters for the initial password.';
 if(new TextEncoder().encode(password).length>72)return 'Use a password of at most 72 bytes.';
 if(!/\p{Lu}/u.test(password)||!/\p{Ll}/u.test(password)||!/\p{N}/u.test(password))
  return 'Initial password must include uppercase letters, lowercase letters and numbers.';
 return null;
}

export function hotelOnboardingError(failure:unknown):string{
 if(failure instanceof ApiError){
  if(failure.status===422){
   const messages=['name','adminName','adminEmail','password','password_confirmation']
    .flatMap(field=>Array.isArray(failure.fieldErrors?.[field])?failure.fieldErrors![field]:[])
    .filter(message=>typeof message==='string'&&message.trim()!=='');
   return [...new Set(messages)].join(' ')||'Check the hotel name, manager details and password requirements.';
  }
  if(failure.status===429)return 'Too many onboarding attempts. Wait before trying again.';
  if(failure.status===403)return 'Your account is not authorized to onboard hotels.';
  if(failure.status===401||failure.status===419)return 'Your session expired. Sign in again.';
 }
 return 'Creation could not be confirmed. Refresh the directory before retrying.';
}
