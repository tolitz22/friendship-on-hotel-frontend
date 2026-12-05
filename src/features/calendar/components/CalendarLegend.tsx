export function CalendarLegend({
  showCheckedOut,
  bookingStatus,
}: {
  showCheckedOut: boolean;
  bookingStatus: string;
}) {
  return (
    <div className="lrc-legend" role="group" aria-label="Booking status legend">
      <span>
        <i className="lrc-dot lrc-pending" /> Pending
      </span>
      <span>
        <i className="lrc-dot lrc-confirmed" /> Confirmed
      </span>
      <span>
        <i className="lrc-dot lrc-inhouse" /> In house
      </span>
      {showCheckedOut && (
        <span>
          <i className="lrc-dot lrc-history" /> Checked out (historical)
        </span>
      )}
      <span>
        <i className="lrc-dot lrc-maintenance" /> Maintenance block
      </span>
      <span>
        <i className="lrc-dot lrc-conflict" /> Overlap / needs review
      </span>
      <span>
        <i className="lrc-dot lrc-free" /> No assigned booking
      </span>
      {bookingStatus !== 'all' && (
        <span>
          <i className="lrc-dot lrc-filtered" /> Other status
        </span>
      )}
    </div>
  );
}
