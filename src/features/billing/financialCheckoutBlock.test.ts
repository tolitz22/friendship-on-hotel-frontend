import { describe, expect, it } from 'vitest';
import { financialCheckoutBlock } from './financialCheckoutBlock';

const ready = {
  simplifiedCashierModeEnabled: false,
  routineCashCheckoutEligible: false,
  routineCashCheckoutReason: null,
  settlementWorkflowEnabled: true,
  signed: false,
  signedSnapshotIntegrity: false,
  canSignOff: true,
  blockers: [],
};

describe('financial checkout decision', () => {
  it('honors the server consolidated checkout decision before legacy modes', () => {
    expect(financialCheckoutBlock({...ready, consolidatedOperationalCheckout: {eligible: false, reason: 'Deposit unresolved'}})).toBe('Deposit unresolved');
    expect(financialCheckoutBlock({...ready, consolidatedOperationalCheckout: {eligible: true, reason: null}})).toBeNull();
  });

  it('retains the legacy drawer checkout decision', () => {
    expect(financialCheckoutBlock({...ready, simplifiedCashierModeEnabled: true, routineCashCheckoutReason: 'Drawer receipt missing'})).toBe('Drawer receipt missing');
    expect(financialCheckoutBlock({...ready, simplifiedCashierModeEnabled: true, routineCashCheckoutEligible: true})).toBeNull();
  });

  it('retains settlement blockers and signed statement integrity checks', () => {
    expect(financialCheckoutBlock({...ready, canSignOff: false, blockers: ['Incidental balance due']})).toBe('Incidental balance due');
    expect(financialCheckoutBlock({...ready, signed: true})).toBe('The signed financial statement needs investigation.');
    expect(financialCheckoutBlock({...ready, signed: true, signedSnapshotIntegrity: true})).toBeNull();
    expect(financialCheckoutBlock({...ready, settlementWorkflowEnabled: false})).toBeNull();
  });
});
