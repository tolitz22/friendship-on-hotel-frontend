import {expect,test} from '@playwright/test';

const frontend='http://127.0.0.1:5186';
const api='http://127.0.0.1:8186';

test.skip(process.env.PMS_STAGING_URL!==frontend,'Requires the dedicated loopback QA services');

test('restores a real cookie session and keeps an unrelated hotel inaccessible',async({page})=>{
 const password=process.env.FOH_QA_BROWSER_PASSWORD;
 if(!password)throw new Error('Set FOH_QA_BROWSER_PASSWORD for the synthetic QA account.');

 const isApi=(url:string,path:string)=>url===api+path;
 const authMe=(url:string)=>isApi(url,'/api/v1/auth/me');
 const signIn=page.getByRole('button',{name:'Sign in',exact:true});
 const navigation=page.getByRole('navigation',{name:'Hotel workspace navigation'});

 await page.goto('/');
 await page.getByRole('textbox',{name:'Email address'}).fill('qa-a@example.test');
 await page.getByLabel('Password',{exact:true}).fill(password);
 const csrf=page.waitForResponse(response=>isApi(response.url(),'/sanctum/csrf-cookie'));
 const login=page.waitForResponse(response=>isApi(response.url(),'/api/v1/auth/spa-login')&&response.request().method()==='POST');
 await signIn.click();
 expect((await csrf).status()).toBe(204);
 expect((await login).status()).toBe(200);
 await expect(navigation).toBeVisible();

 const profile=page.waitForResponse(response=>authMe(response.url()));
 await page.addInitScript(()=>{
  const check=()=>{
   if(document.querySelector('input[type="password"]'))sessionStorage.setItem('qa.login-rendered','yes');
  };
  new MutationObserver(check).observe(document,{childList:true,subtree:true});
 });
 await page.reload();
 const restored=await profile;
 expect(restored.status()).toBe(200);
 expect((await restored.json()).data.hotels.map((hotel:{id:string})=>String(hotel.id))).toEqual(['1']);
 await expect(navigation).toBeVisible();
 expect(await page.evaluate(()=>sessionStorage.getItem('qa.login-rendered'))).toBeNull();

 const hotelStatus=await page.evaluate(async url=>(await fetch(url,{credentials:'include',headers:{Accept:'application/json'}})).status,api+'/api/v1/hotels/2');
 expect(hotelStatus).toBe(404);

 await page.locator('.admin-profile summary').click();
 const logout=page.waitForResponse(response=>isApi(response.url(),'/api/v1/auth/spa-logout')&&response.request().method()==='POST');
 await page.getByRole('button',{name:'Sign out',exact:true}).click();
 expect((await logout).ok()).toBe(true);
 await expect(signIn).toBeVisible();
 const signedOut=await page.evaluate(async url=>(await fetch(url,{credentials:'include',headers:{Accept:'application/json'}})).status,api+'/api/v1/auth/me');
 expect(signedOut).toBe(401);
});
