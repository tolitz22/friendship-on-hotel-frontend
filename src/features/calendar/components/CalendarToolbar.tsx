import type { Dispatch, SetStateAction } from 'react';
import { ChevronLeft, ChevronRight, RotateCw, Search, X } from 'lucide-react';
import { statusLabel, type CalendarRoom } from '../calendarRecords';
import { dayText, navigatePeriod, type CalendarMode, type CalendarPeriod } from '../calendarPeriod';
import { addDays } from '../calendarDate';

type CalendarToolbarProps = {
  mode: CalendarMode;
  anchor: string;
  today: string;
  dates: CalendarPeriod;
  bookingStatus: string;
  statusOptions: string[];
  filtersExpanded: boolean;
  hasFilters: boolean;
  showCheckedOut: boolean;
  isFetching: boolean;
  roomTypeId: string;
  roomTypes: { id: string; name: string }[];
  floor: string;
  rooms: CalendarRoom[];
  search: string;
  setAnchor: Dispatch<SetStateAction<string>>;
  setMode: (mode: CalendarMode) => void;
  setPage: (page: number) => void;
  changeBookingStatus: (status: string) => void;
  setFiltersExpanded: Dispatch<SetStateAction<boolean>>;
  setRoomTypeId: (id: string) => void;
  setFloor: (floor: string) => void;
  setSearch: (search: string) => void;
  setShowCheckedOut: (show: boolean) => void;
  refresh: () => void;
  clearFilters: () => void;
};

export function CalendarToolbar({
  mode,
  anchor,
  today,
  dates,
  bookingStatus,
  statusOptions,
  filtersExpanded,
  hasFilters,
  showCheckedOut,
  isFetching,
  roomTypeId,
  roomTypes,
  floor,
  rooms,
  search,
  setAnchor,
  setMode,
  setPage,
  changeBookingStatus,
  setFiltersExpanded,
  setRoomTypeId,
  setFloor,
  setSearch,
  setShowCheckedOut,
  refresh,
  clearFilters,
}: CalendarToolbarProps) {
  const periodLabel =
    mode === 'day'
      ? dayText(anchor, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })
      : mode === 'week'
        ? dayText(dates.start, { month: 'short', day: 'numeric', year: 'numeric' }) +
          ' – ' +
          dayText(addDays(dates.end, -1), { month: 'short', day: 'numeric', year: 'numeric' })
        : dayText(dates.start, { month: 'long', year: 'numeric' });
  return (
    <>
      <div className="lrc-toolbar">
        <div className="lrc-navigation">
          <button type="button" className="btn-inline" onClick={() => setAnchor(today)}>
            Today
          </button>
          <button
            type="button"
            className="btn-inline"
            aria-label="Previous period"
            onClick={() => setAnchor((d) => navigatePeriod(d, mode, -1))}
          >
            <ChevronLeft size={16} />
          </button>
          <button
            type="button"
            className="btn-inline"
            aria-label="Next period"
            onClick={() => setAnchor((d) => navigatePeriod(d, mode, 1))}
          >
            <ChevronRight size={16} />
          </button>
          <strong aria-live="polite">{periodLabel}</strong>
        </div>
        <div className="lrc-period-controls">
          <label className="lrc-jump-date">
            Jump to date{' '}
            <input
              type="date"
              aria-label="Jump to calendar date"
              value={anchor}
              onChange={(e) => {
                if (e.target.value) setAnchor(e.target.value);
              }}
            />
          </label>
          <div className="view-switch" role="group" aria-label="Calendar period">
            <button
              type="button"
              aria-pressed={mode === 'day'}
              className={mode === 'day' ? 'selected' : ''}
              onClick={() => {
                setMode('day');
                setPage(1);
              }}
            >
              Day
            </button>
            <button
              type="button"
              aria-pressed={mode === 'week'}
              className={mode === 'week' ? 'selected' : ''}
              onClick={() => {
                setMode('week');
                setPage(1);
              }}
            >
              Week
            </button>
            <button
              type="button"
              aria-pressed={mode === 'month'}
              className={mode === 'month' ? 'selected' : ''}
              onClick={() => {
                setMode('month');
                setPage(1);
              }}
            >
              Month
            </button>
          </div>
          <div className="lrc-toolbar-actions">
            <select
              aria-label="Booking status"
              title="Filter booking status"
              className={'lrc-booking-status' + (bookingStatus !== 'all' ? ' is-active' : '')}
              value={bookingStatus}
              onChange={(e) => changeBookingStatus(e.target.value)}
            >
              <option value="all">All statuses</option>
              {statusOptions.map((status) => (
                <option key={status} value={status}>
                  {statusLabel(status)}
                </option>
              ))}
            </select>
            <button
              type="button"
              className={
                'btn-inline lrc-filter-toggle' + (hasFilters || !showCheckedOut ? ' has-active-filters' : '')
              }
              aria-expanded={filtersExpanded}
              aria-controls="room-calendar-filters"
              onClick={() => setFiltersExpanded((v) => !v)}
            >
              {filtersExpanded ? 'Hide filters' : 'Room filters'}
              {hasFilters || !showCheckedOut ? ' · Active' : ''}
            </button>
            <button
              type="button"
              className="btn-inline"
              aria-label="Refresh calendar"
              title="Refresh calendar"
              disabled={isFetching}
              onClick={refresh}
            >
              <RotateCw size={16} aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
      <div id="room-calendar-filters" className={'lrc-filters' + (filtersExpanded ? ' lrc-filters-expanded' : '')}>
        <label>
          Room type
          <select
            value={roomTypeId}
            onChange={(e) => {
              setRoomTypeId(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All room types</option>
            {roomTypes.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Floor
          <select
            value={floor}
            onChange={(e) => {
              setFloor(e.target.value);
              setPage(1);
            }}
          >
            <option value="all">All floors</option>
            {Array.from(new Set(rooms.map((r) => r.floor).filter((x): x is number => x !== null)))
              .sort((a, b) => a - b)
              .map((n) => (
                <option key={n} value={n}>
                  Floor {n}
                </option>
              ))}
          </select>
        </label>
        <label className="lrc-search">
          <Search size={16} />
          <input
            aria-label="Search room number"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Room number"
          />
        </label>
        <label className="lrc-history-toggle">
          <input
            type="checkbox"
            checked={showCheckedOut}
            onChange={(e) => {
              setShowCheckedOut(e.target.checked);
              if (!e.target.checked && bookingStatus === 'checked_out') changeBookingStatus('all');
            }}
          />{' '}
          Show checked-out stays
        </label>
        {hasFilters && (
          <button type="button" className="btn-inline lrc-clear-filters" onClick={clearFilters}>
            <X size={14} /> Clear filters
          </button>
        )}
      </div>
    </>
  );
}
