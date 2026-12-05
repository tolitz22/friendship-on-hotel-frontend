// Compatibility entry point: settlement behavior lives in the Billing feature.
export { SettlementPanel } from '../features/billing/components/SettlementPanel';
export { getSettlementStatement, useSettlementStatement } from '../features/billing/api/settlementStatement';
export { financialCheckoutBlock } from '../features/billing/financialCheckoutBlock';
