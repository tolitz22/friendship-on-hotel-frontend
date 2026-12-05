import type { QueryClient } from '@tanstack/react-query';

// Refresh hotel-scoped views without assuming a child room is the group leader.
export function refreshPaymentQueries(client: QueryClient, hotelId: string | null) {
  if (!hotelId) return Promise.resolve([]);
  const keys = [
    'current-cashier-shift', 'cashier-shifts', 'settlement-statement', 'group-finance',
    'payment-safety', 'folio-ledger', 'billing-folios', 'transactions',
    'consolidated-bill', 'reservation-history',
  ];
  return Promise.all(keys.map(key => client.invalidateQueries({queryKey: ['live', key, hotelId]})));
}
