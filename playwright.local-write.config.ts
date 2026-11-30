import {defineConfig,devices} from '@playwright/test';

if(process.env.FOH_QA_LOCAL_WRITES!=='isolated-fixture'){
 throw new Error('Set FOH_QA_LOCAL_WRITES=isolated-fixture for the disposable loopback hotel.');
}

export default defineConfig({
 testDir:'./e2e/local-write',
 testMatch:'**/*.pw.ts',
 timeout:60_000,
 workers:1,
 retries:0,
 reporter:'list',
 use:{
  ...devices['Pixel 7'],
  baseURL:'http://127.0.0.1:5186',
  viewport:{width:390,height:844},
  screenshot:'only-on-failure',
  trace:'retain-on-failure',
 },
});
