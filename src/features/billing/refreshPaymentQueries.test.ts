import { describe, expect, it, vi } from 'vitest';
import { QueryClient } from '@tanstack/react-query';
import { refreshPaymentQueries } from './refreshPaymentQueries';

describe('payment cache refresh', () => {
  it('refreshes all affected hotel-scoped billing and transaction views', async () => {
    const client = new QueryClient();
    const invalidate = vi.spyOn(client, 'invalidateQueries').mockResolvedValue(undefined);
    await refreshPaymentQueries(client, '7');
    for (const key of ['settlement-statement','consolidated-bill','billing-folios','group-finance','payment-safety','folio-ledger','transactions','reservation-history','cashier-shifts','current-cashier-shift']) {
      expect(invalidate).toHaveBeenCalledWith({queryKey:['live',key,'7']});
    }
    expect(invalidate).toHaveBeenCalledTimes(10);
  });

  it('does not invalidate queries when there is no active hotel', async () => {
    const client = new QueryClient();
    const invalidate = vi.spyOn(client, 'invalidateQueries');
    await refreshPaymentQueries(client, null);
    expect(invalidate).not.toHaveBeenCalled();
  });
});
