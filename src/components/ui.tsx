import {dataMode} from '../api';
export function DemoNotice(){return <div className="notice"><strong>Design preview</strong> · {dataMode === 'mock' ? 'Sample data only. No live reservations, guests, or payments.' : 'This screen uses sample data for illustration; it does not load or modify live hotel records. Use the operational pages for real actions.'}</div>}
// Compatibility exports; new consumers should import shared UI directly.
export {Heading, Panel, Status, Stat} from '../shared/components/ui';
