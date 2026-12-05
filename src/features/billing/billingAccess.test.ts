import { describe, expect, it } from 'vitest';
import { billingAccess } from './billingAccess';

const desk = {id:'1',name:'Test property',role:'front_desk'};

describe('billing access', () => {
  it('does not infer a financial grant from reception role or an empty list', () => {
    expect(billingAccess({...desk,permissions:[]})).toEqual({read:false,collect:false,incidental:false});
    expect(billingAccess({...desk,permissions:['finance.read']})).toEqual({read:true,collect:false,incidental:false});
    expect(billingAccess({...desk,permissions:['finance.collect']}).collect).toBe(false);
  });
  it('allows explicit routine collection without granting incidental charges', () => {
    expect(billingAccess({...desk,permissions:['finance.read','finance.collect']})).toEqual({read:true,collect:true,incidental:false});
  });
  it('preserves administrator and legacy read-only reception access', () => {
    expect(billingAccess({...desk,role:'admin'})).toEqual({read:true,collect:true,incidental:true});
    expect(billingAccess(desk)).toEqual({read:true,collect:false,incidental:false});
    expect(billingAccess(undefined)).toEqual({read:false,collect:false,incidental:false});
  });
});
