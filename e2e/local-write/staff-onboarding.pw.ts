import {randomUUID} from 'node:crypto';
import {expect,test} from '@playwright/test';

const api='http://127.0.0.1:8186/api/v1';
const hotel=api+'/hotels/1';

test('onboards a receptionist and verifies password rotation and role boundaries',async({page,request})=>{
 const adminPassword=process.env.FOH_QA_BROWSER_PASSWORD;
 if(!adminPassword)throw new Error('Set FOH_QA_BROWSER_PASSWORD for the synthetic QA account.');
 const suffix=randomUUID();
 const email='qa-reception-'+suffix+'@example.test';
 const temporary='Temporary-QA-1-'+randomUUID();
 const permanent='Updated-QA-2-'+randomUUID();
 const accept={Accept:'application/json'};
 const setup=await request.post(api+'/auth/login',{
  headers:accept,data:{email:'qa-a@example.test',password:adminPassword},maxRedirects:0,
 });
 expect(setup.status()).toBe(200);
 const headers={...accept,Authorization:'Bearer '+(await setup.json()).data.token};
 try{
  const property=await request.get(hotel,{headers,maxRedirects:0});
  expect(property.status()).toBe(200);
  expect((await property.json()).data.name).toBe('QA-20261130-01 Property A');
  const provisioned=await request.post(hotel+'/staff/create-account',{
   headers,maxRedirects:0,data:{
    name:'Synthetic QA Receptionist',email,role:'front_desk',
    password:temporary,password_confirmation:temporary,
   },
  });
  expect(provisioned.status()).toBe(201);
 }finally{
  const revoked=await request.post(api+'/auth/logout',{headers,maxRedirects:0});
  expect(revoked.ok()).toBe(true);
 }

 await page.route('**/api/v1/**',route=>new URL(route.request().url()).origin==='http://127.0.0.1:8186'
  ?route.continue():route.abort());
 await page.goto('/front-desk');
 const signIn=page.getByRole('button',{name:'Sign in',exact:true});
 const emailInput=page.getByRole('textbox',{name:'Email address'});
 const passwordInput=page.getByLabel('Password',{exact:true});
 await emailInput.fill(email);
 await passwordInput.fill(temporary);
 await signIn.click();
 await expect(page.getByRole('heading',{name:'Change password',exact:true})).toBeVisible();
 await expect(page.getByRole('navigation',{name:'Front desk mobile navigation'})).toHaveCount(0);

 const readStatus=(url:string)=>page.evaluate(async target=>(await fetch(target,{
  credentials:'include',headers:{Accept:'application/json'},
 })).status,url);
 expect(await readStatus(hotel)).toBe(403);
 await page.getByLabel('Current password',{exact:true}).fill(temporary);
 await page.getByLabel('New password',{exact:true}).fill(permanent);
 await page.getByLabel('Confirm new password',{exact:true}).fill(permanent);
 const changed=page.waitForResponse(response=>response.url()===api+'/auth/change-password'
  &&response.request().method()==='POST');
 await page.getByRole('button',{name:'Change password and sign out'}).click();
 expect((await changed).ok()).toBe(true);
 await expect(signIn).toBeVisible();
 expect(await readStatus(api+'/auth/me')).toBe(401);

 await emailInput.fill(email);
 await passwordInput.fill(permanent);
 await signIn.click();
 await expect(page.getByRole('navigation',{name:'Front desk mobile navigation'})).toBeVisible();
 expect(await readStatus(hotel)).toBe(200);
 expect(await readStatus(hotel+'/finance/business-day')).toBe(403);
 expect(await readStatus(api+'/hotels/2')).toBe(404);
});
