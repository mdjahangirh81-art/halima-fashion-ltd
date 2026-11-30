import { useEffect, useMemo, useState } from 'react';
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Clock,
  Edit3,
  Plus,
  Trash2,
} from 'lucide-react';
import type {
  RolePermissions,
  ScheduleCategory,
  ScheduleEventItem,
  ScheduleStatus,
} from '../types/factory';
import { ModalShell } from './ModalShell';

interface LiveCalendarProps {
  schedules: ScheduleEventItem[];
  shipmentMilestones: Array<{
    id: string;
    poNumber: string;
    buyerName: string;
    styleName: string;
    lineName: string;
    targetQty: number;
    shipmentDate: string;
    status: string;
  }>;
  permissions: RolePermissions | null;
  onCreateSchedule: (
    data: Omit<ScheduleEventItem, 'id' | 'createdAt' | 'updatedAt'>
  ) => Promise<void>;
  onUpdateSchedule: (
    id: string,
    patch: Partial<Omit<ScheduleEventItem, 'id' | 'createdAt' | 'updatedAt'>>
  ) => Promise<void>;
  onDeleteSchedule: (id: string) => Promise<void>;
}

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const CATEGORIES: ScheduleCategory[] = [
  'Buyer Inspection',
  'Shipment Dispatch',
  'Line Target Review',
  'Compliance Audit',
  'Fabric In-House',
  'Staff Briefing',
  'Holiday',
];

const STATUSES: ScheduleStatus[] = ['Scheduled', 'In Progress', 'Completed'];

function toDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function LiveCalendar({
  schedules,
  shipmentMilestones,
  permissions,
  onCreateSchedule,
  onUpdateSchedule,
  onDeleteSchedule,
}: LiveCalendarProps) {
  const [liveNow, setLiveNow] = useState<Date>(() => new Date());
  const [viewYear, setViewYear] = useState<number>(() => new Date().getFullYear());
  const [viewMonth, setViewMonth] = useState<number>(() => new Date().getMonth());
  const [selectedDateKey, setSelectedDateKey] = useState<string>(() => toDateKey(new Date()));

  const [modalOpen, setModalOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<ScheduleEventItem | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<ScheduleCategory>('Buyer Inspection');
  const [dateKey, setDateKey] = useState(selectedDateKey);
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('11:00');
  const [lineOrBuyer, setLineOrBuyer] = useState('');
  const [quantityPcs, setQuantityPcs] = useState('');
  const [assignedLead, setAssignedLead] = useState('MD. NILOY ISLAM');
  const [status, setStatus] = useState<ScheduleStatus>('Scheduled');
  const [notes, setNotes] = useState('');

  // Keep live clock synchronized automatically as days/months/years roll over
  useEffect(() => {
    const timer = window.setInterval(() => {
      const now = new Date();
      setLiveNow(now);
    }, 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const todayKey = toDateKey(liveNow);
  const yearOptions = useMemo(() => {
    const base = liveNow.getFullYear();
    const years: number[] = [];
    for (let y = base - 4; y <= base + 6; y += 1) {
      years.push(y);
    }
    return years;
  }, [liveNow]);

  const calendarCells = useMemo(() => {
    const firstOfMonth = new Date(viewYear, viewMonth, 1);
    const startWeekday = firstOfMonth.getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const daysInPrevMonth = new Date(viewYear, viewMonth, 0).getDate();

    const cells: Array<{
      dateKey: string;
      dayNum: number;
      inCurrentMonth: boolean;
      weekday: number;
    }> = [];

    for (let i = startWeekday - 1; i >= 0; i -= 1) {
      const dayNum = daysInPrevMonth - i;
      const d = new Date(viewYear, viewMonth - 1, dayNum);
      cells.push({
        dateKey: toDateKey(d),
        dayNum: d.getDate(),
        inCurrentMonth: false,
        weekday: d.getDay(),
      });
    }

    for (let d = 1; d <= daysInMonth; d += 1) {
      const dateObj = new Date(viewYear, viewMonth, d);
      cells.push({
        dateKey: toDateKey(dateObj),
        dayNum: d,
        inCurrentMonth: true,
        weekday: dateObj.getDay(),
      });
    }

    const totalCells = cells.length <= 35 ? 35 : 42;
    let nextDay = 1;
    while (cells.length < totalCells) {
      const d = new Date(viewYear, viewMonth + 1, nextDay);
      cells.push({
        dateKey: toDateKey(d),
        dayNum: d.getDate(),
        inCurrentMonth: false,
        weekday: d.getDay(),
      });
      nextDay += 1;
    }

    return cells;
  }, [viewYear, viewMonth]);

  const eventsByDate = useMemo(() => {
    const map = new Map<string, ScheduleEventItem[]>();
    for (const ev of schedules) {
      const list = map.get(ev.dateKey) ?? [];
      list.push(ev);
      map.set(ev.dateKey, list);
    }
    return map;
  }, [schedules]);

  const shipmentsByDate = useMemo(() => {
    const map = new Map<string, typeof shipmentMilestones>();
    for (const order of shipmentMilestones) {
      const list = map.get(order.shipmentDate) ?? [];
      list.push(order);
      map.set(order.shipmentDate, list);
    }
    return map;
  }, [shipmentMilestones]);

  const selectedDayEvents = eventsByDate.get(selectedDateKey) ?? [];
  const selectedDayShipments = shipmentsByDate.get(selectedDateKey) ?? [];

  function stepMonth(delta: number) {
    const next = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(next.getFullYear());
    setViewMonth(next.getMonth());
  }

  function jumpToToday() {
    const now = new Date();
    setLiveNow(now);
    setViewYear(now.getFullYear());
    setViewMonth(now.getMonth());
    setSelectedDateKey(toDateKey(now));
  }

  function openCreateModal() {
    setEditingEvent(null);
    setTitle('');
    setCategory('Buyer Inspection');
    setDateKey(selectedDateKey);
    setStartTime('09:00');
    setEndTime('11:00');
    setLineOrBuyer('');
    setQuantityPcs('');
    setAssignedLead('MD. NILOY ISLAM');
    setStatus('Scheduled');
    setNotes('');
    setFormError(null);
    setModalOpen(true);
  }

  function openEditModal(ev: ScheduleEventItem) {
    setEditingEvent(ev);
    setTitle(ev.title);
    setCategory(ev.category);
    setDateKey(ev.dateKey);
    setStartTime(ev.startTime);
    setEndTime(ev.endTime);
    setLineOrBuyer(ev.lineOrBuyer);
    setQuantityPcs(ev.quantityPcs !== undefined ? String(ev.quantityPcs) : '');
    setAssignedLead(ev.assignedLead);
    setStatus(ev.status);
    setNotes(ev.notes);
    setFormError(null);
    setModalOpen(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    setSubmitting(true);
    try {
      const payload = {
        title: title.trim(),
        category,
        dateKey,
        startTime,
        endTime,
        lineOrBuyer: lineOrBuyer.trim(),
        quantityPcs: quantityPcs.trim() ? Number(quantityPcs) : undefined,
        assignedLead: assignedLead.trim(),
        status,
        notes: notes.trim(),
      };
      if (editingEvent) {
        await onUpdateSchedule(editingEvent.id, payload);
      } else {
        await onCreateSchedule(payload);
      }
      setSelectedDateKey(dateKey);
      const parsed = new Date(`${dateKey}T00:00:00`);
      if (!Number.isNaN(parsed.getTime())) {
        setViewYear(parsed.getFullYear());
        setViewMonth(parsed.getMonth());
      }
      setModalOpen(false);
    } catch (err: any) {
      setFormError(err?.message || 'Unable to save schedule event.');
    } finally {
      setSubmitting(false);
    }
  }

  const formattedSelectedDate = useMemo(() => {
    const parsed = new Date(`${selectedDateKey}T00:00:00`);
    if (Number.isNaN(parsed.getTime())) return selectedDateKey;
    return parsed.toLocaleDateString('en-US', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
  }, [selectedDateKey]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#9A7835] dark:text-[#E2C27A]">
            Automatic Factory Scheduling Engine
          </p>
          <h2 className="font-display text-3xl font-semibold text-[#0B162C] dark:text-slate-100 mt-0.5">
            {MONTH_NAMES[viewMonth]} {viewYear}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-300 mt-1 tabular-nums">
            Live Date: {liveNow.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}
            {' · '}
            {schedules.filter((s) => s.dateKey.startsWith(`${viewYear}-${String(viewMonth + 1).padStart(2, '0')}`)).length} scheduled milestones this month
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center border border-slate-200 dark:border-[#263C66] bg-white dark:bg-[#0F1B33] rounded-lg p-1">
            <button
              type="button"
              onClick={() => stepMonth(-1)}
              aria-label="Previous Month"
              className="p-2 text-slate-600 dark:text-slate-300 hover:text-[#0B162C] dark:hover:text-white hover:bg-slate-50 dark:hover:bg-[#142341] rounded-md transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <select
              aria-label="Select Month"
              value={viewMonth}
              onChange={(e) => setViewMonth(Number(e.target.value))}
              className="bg-transparent dark:bg-[#0F1B33] px-2.5 py-1.5 text-xs font-semibold text-[#0B162C] dark:text-slate-100 focus:outline-none cursor-pointer"
            >
              {MONTH_NAMES.map((name, idx) => (
                <option key={name} value={idx}>
                  {name}
                </option>
              ))}
            </select>
            <select
              aria-label="Select Year"
              value={viewYear}
              onChange={(e) => setViewYear(Number(e.target.value))}
              className="bg-transparent dark:bg-[#0F1B33] px-2.5 py-1.5 text-xs font-mono font-semibold text-[#0B162C] dark:text-slate-100 tabular-nums focus:outline-none cursor-pointer"
            >
              {yearOptions.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => stepMonth(1)}
              aria-label="Next Month"
              className="p-2 text-slate-600 dark:text-slate-300 hover:text-[#0B162C] dark:hover:text-white hover:bg-slate-50 dark:hover:bg-[#142341] rounded-md transition-colors"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={jumpToToday}
            className="px-3.5 py-2 text-xs font-semibold border border-slate-200 dark:border-[#263C66] bg-white dark:bg-[#0F1B33] text-[#0B162C] dark:text-slate-100 rounded-lg hover:border-[#B8924A] transition-colors whitespace-nowrap shrink-0"
          >
            Today
          </button>

          {permissions?.canCreate && (
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#0B162C] dark:bg-[#C9A45C] text-white dark:text-[#0B162C] rounded-lg hover:bg-[#132240] dark:hover:bg-[#E2C27A] transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5 text-[#C9A45C] dark:text-[#0B162C]" />
              <span>Add Schedule</span>
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Monthly Grid */}
        <div className="xl:col-span-8 bg-white dark:bg-[#0F1B33] border border-slate-200 dark:border-[#1E335A] rounded-xl overflow-hidden">
          <div className="grid grid-cols-7 border-b border-slate-200 dark:border-[#1E335A] bg-slate-50/70 dark:bg-[#142341]">
            {WEEKDAYS.map((day, idx) => (
              <div
                key={day}
                className={`py-2.5 px-2 text-center text-[11px] font-semibold tracking-wide ${
                  idx === 5
                    ? 'text-[#9A7835] dark:text-[#E2C27A]'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {day}
                {idx === 5 && (
                  <span className="hidden sm:inline font-normal text-slate-400 dark:text-slate-400">
                    {' '}
                    · Off
                  </span>
                )}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 divide-x divide-y divide-slate-100 dark:divide-[#1E335A]">
            {calendarCells.map((cell) => {
              const dayEvents = eventsByDate.get(cell.dateKey) ?? [];
              const dayShipments = shipmentsByDate.get(cell.dateKey) ?? [];
              const isToday = cell.dateKey === todayKey;
              const isSelected = cell.dateKey === selectedDateKey;
              const isFriday = cell.weekday === 5;

              return (
                <button
                  key={cell.dateKey}
                  type="button"
                  onClick={() => setSelectedDateKey(cell.dateKey)}
                  className={`min-h-[58px] sm:min-h-[112px] p-1 sm:p-2 text-left flex flex-col justify-between transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#B8924A] ${
                    !cell.inCurrentMonth
                      ? 'bg-slate-50/50 dark:bg-[#0A1324] text-slate-400 dark:text-slate-500'
                      : isFriday
                      ? 'bg-amber-50/20 dark:bg-[#14223C] text-[#0B162C] dark:text-slate-100'
                      : 'bg-white dark:bg-[#0F1B33] text-[#0B162C] dark:text-slate-100'
                  } ${
                    isSelected
                      ? 'ring-2 ring-inset ring-[#0B162C] dark:ring-[#C9A45C] bg-slate-50 dark:bg-[#182B4D]'
                      : 'hover:bg-slate-50/80 dark:hover:bg-[#142341]'
                  }`}
                >
                  <div className="flex items-center justify-between w-full">
                    <span
                      className={`inline-flex items-center justify-center w-6 h-6 text-xs font-mono tabular-nums rounded-md ${
                        isToday
                          ? 'bg-[#0B162C] dark:bg-[#C9A45C] text-[#EBDDC0] dark:text-[#0B162C] font-semibold'
                          : isSelected
                          ? 'font-semibold text-[#0B162C] dark:text-[#E2C27A]'
                          : ''
                      }`}
                    >
                      {cell.dayNum}
                    </span>
                    {(dayEvents.length > 0 || dayShipments.length > 0) && (
                      <span className="text-[10px] font-mono tabular-nums font-semibold text-[#9A7835] dark:text-[#E2C27A]">
                        {dayEvents.length + dayShipments.length}
                      </span>
                    )}
                  </div>

                  {(dayEvents.length > 0 || dayShipments.length > 0) && (
                    <div className="flex sm:hidden items-center gap-1 mt-1 px-0.5">
                      {dayEvents.length > 0 && (
                        <span className="h-1.5 flex-1 rounded-sm bg-[#0B162C] dark:bg-sky-400" />
                      )}
                      {dayShipments.length > 0 && (
                        <span className="h-1.5 flex-1 rounded-sm bg-[#C9A45C]" />
                      )}
                    </div>
                  )}

                  <div className="hidden sm:block space-y-1 mt-1.5 w-full overflow-hidden">
                    {dayEvents.slice(0, 2).map((ev) => (
                      <div
                        key={ev.id}
                        className="text-[11px] leading-tight px-1.5 py-1 rounded bg-[#0B162C]/5 dark:bg-[#1A2D52] text-[#0B162C] dark:text-slate-100 truncate"
                      >
                        <span className="font-mono text-[10px] text-[#9A7835] dark:text-[#E2C27A] mr-1">
                          {ev.startTime}
                        </span>
                        {ev.title}
                      </div>
                    ))}
                    {dayShipments.slice(0, 1).map((po) => (
                      <div
                        key={po.id}
                        className="text-[11px] leading-tight px-1.5 py-1 rounded bg-[#B8924A]/15 dark:bg-[#C9A45C]/20 text-[#6F531D] dark:text-[#E2C27A] font-medium truncate"
                      >
                        Ship: {po.poNumber}
                      </div>
                    ))}
                    {dayEvents.length + dayShipments.length > 3 && (
                      <p className="text-[10px] text-slate-500 dark:text-slate-400 px-1">
                        +{dayEvents.length + dayShipments.length - 3} more
                      </p>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Selected Day Agenda */}
        <div className="xl:col-span-4 bg-white dark:bg-[#0F1B33] border border-slate-200 dark:border-[#1E335A] rounded-xl p-5 space-y-5">
          <div className="border-b border-slate-100 dark:border-[#1E335A] pb-4 flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-medium text-[#9A7835] dark:text-[#E2C27A]">
                Daily Operations Agenda
              </p>
              <h3 className="text-base font-semibold text-[#0B162C] dark:text-slate-100 mt-0.5">
                {formattedSelectedDate}
              </h3>
              <p className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400 mt-0.5">
                {selectedDateKey === todayKey ? 'Current Factory Day' : selectedDateKey}
              </p>
            </div>
            {permissions?.canCreate && (
              <button
                type="button"
                onClick={openCreateModal}
                className="px-3 py-1.5 text-xs font-semibold text-[#0B162C] dark:text-[#E2C27A] border border-slate-200 dark:border-[#263C66] rounded-lg hover:border-[#B8924A] transition-colors whitespace-nowrap shrink-0"
              >
                + Schedule
              </button>
            )}
          </div>

          {selectedDayEvents.length === 0 && selectedDayShipments.length === 0 ? (
            <div className="py-10 text-center space-y-2">
              <CalendarIcon className="w-7 h-7 text-slate-300 dark:text-slate-600 mx-auto" />
              <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                No schedules logged for this date
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xs mx-auto">
                Select another calendar date or add a buyer inspection, shipment dispatch, or line review.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {selectedDayShipments.map((po) => (
                <div
                  key={po.id}
                  className="p-3.5 rounded-lg border border-[#C9A45C]/40 bg-[#C9A45C]/5 dark:bg-[#C9A45C]/10 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-[#7A5B1F] dark:text-[#E2C27A]">
                      Shipment Deadline · {po.poNumber}
                    </span>
                    <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                      {po.status}
                    </span>
                  </div>
                  <p className="text-sm font-semibold text-[#0B162C] dark:text-slate-100">
                    {po.buyerName} — {po.styleName}
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                    {po.lineName} · Target {po.targetQty.toLocaleString()} pcs
                  </p>
                </div>
              ))}

              {selectedDayEvents.map((ev) => (
                <div
                  key={ev.id}
                  className="p-3.5 rounded-lg border border-slate-200 dark:border-[#263C66] bg-white dark:bg-[#142341] space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-xs text-slate-500 dark:text-slate-300">
                        {ev.category} · {ev.status}
                      </p>
                      <h4 className="text-sm font-semibold text-[#0B162C] dark:text-slate-100 mt-0.5">
                        {ev.title}
                      </h4>
                    </div>
                  </div>

                  <div className="text-xs text-slate-600 dark:text-slate-300 space-y-1">
                    <p className="inline-flex items-center gap-1.5 font-mono tabular-nums">
                      <Clock className="w-3.5 h-3.5 text-[#9A7835] dark:text-[#E2C27A]" />
                      <span>
                        {ev.startTime} – {ev.endTime}
                      </span>
                    </p>
                    <p>
                      Scope:{' '}
                      <span className="font-medium text-[#0B162C] dark:text-slate-100">
                        {ev.lineOrBuyer}
                      </span>
                      {ev.quantityPcs ? ` · ${ev.quantityPcs.toLocaleString()} pcs` : ''}
                    </p>
                    <p>
                      Lead:{' '}
                      <span className="font-medium text-[#0B162C] dark:text-slate-100">
                        {ev.assignedLead}
                      </span>
                    </p>
                    {ev.notes && (
                      <p className="text-slate-500 dark:text-slate-400 pt-1">{ev.notes}</p>
                    )}
                  </div>

                  {(permissions?.canUpdate || permissions?.canDelete) && (
                    <div className="pt-2 border-t border-slate-100 dark:border-[#263C66] flex items-center justify-end gap-2">
                      {permissions?.canUpdate && (
                        <button
                          type="button"
                          onClick={() => openEditModal(ev)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:text-[#0B162C] dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#1A2D52] rounded-md transition-colors"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>Edit</span>
                        </button>
                      )}

                      {permissions?.canDelete &&
                        (confirmDeleteId === ev.id ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={async () => {
                                await onDeleteSchedule(ev.id);
                                setConfirmDeleteId(null);
                              }}
                              className="px-2.5 py-1.5 text-xs font-semibold bg-red-600 text-white rounded-md hover:bg-red-700 transition-colors"
                            >
                              Confirm Delete
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2 py-1.5 text-xs text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(ev.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-md transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Delete</span>
                          </button>
                        ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Create / Edit Modal */}
      <ModalShell
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        subtitle="Factory Schedule Entry"
        title={editingEvent ? 'Update Schedule Event' : 'New Schedule Event'}
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={handleSubmit} className="flex-1 min-h-0 flex flex-col">
          <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 space-y-4">
            {formError && (
              <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-xs text-red-700 dark:text-red-300">
                {formError}
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                Event Title
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Final AQL Inspection — Line A-01"
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-[#263C66] bg-white dark:bg-[#0B1528] text-[#0B162C] dark:text-slate-100 rounded-lg focus:outline-none focus:border-[#0B162C] dark:focus:border-[#C9A45C]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Category
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as ScheduleCategory)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-[#263C66] rounded-lg bg-white dark:bg-[#0B1528] text-[#0B162C] dark:text-slate-100 focus:outline-none focus:border-[#0B162C] dark:focus:border-[#C9A45C]"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Date
                </label>
                <input
                  type="date"
                  required
                  value={dateKey}
                  onChange={(e) => setDateKey(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-200 dark:border-[#263C66] bg-white dark:bg-[#0B1528] text-[#0B162C] dark:text-slate-100 rounded-lg focus:outline-none focus:border-[#0B162C] dark:focus:border-[#C9A45C]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Start Time
                </label>
                <input
                  type="time"
                  required
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-200 dark:border-[#263C66] bg-white dark:bg-[#0B1528] text-[#0B162C] dark:text-slate-100 rounded-lg focus:outline-none focus:border-[#0B162C] dark:focus:border-[#C9A45C]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  End Time
                </label>
                <input
                  type="time"
                  required
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-200 dark:border-[#263C66] bg-white dark:bg-[#0B1528] text-[#0B162C] dark:text-slate-100 rounded-lg focus:outline-none focus:border-[#0B162C] dark:focus:border-[#C9A45C]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Status
                </label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as ScheduleStatus)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-[#263C66] rounded-lg bg-white dark:bg-[#0B1528] text-[#0B162C] dark:text-slate-100 focus:outline-none focus:border-[#0B162C] dark:focus:border-[#C9A45C]"
                >
                  {STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Production Line / Buyer
                </label>
                <input
                  type="text"
                  required
                  value={lineOrBuyer}
                  onChange={(e) => setLineOrBuyer(e.target.value)}
                  placeholder="e.g. Line A-01 / EuroStyle"
                  className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-[#263C66] bg-white dark:bg-[#0B1528] text-[#0B162C] dark:text-slate-100 rounded-lg focus:outline-none focus:border-[#0B162C] dark:focus:border-[#C9A45C]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Quantity (pcs, optional)
                </label>
                <input
                  type="number"
                  min={0}
                  value={quantityPcs}
                  onChange={(e) => setQuantityPcs(e.target.value)}
                  placeholder="e.g. 5000"
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-200 dark:border-[#263C66] bg-white dark:bg-[#0B1528] text-[#0B162C] dark:text-slate-100 rounded-lg focus:outline-none focus:border-[#0B162C] dark:focus:border-[#C9A45C]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                Assigned Lead
              </label>
              <input
                type="text"
                required
                value={assignedLead}
                onChange={(e) => setAssignedLead(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-[#263C66] bg-white dark:bg-[#0B1528] text-[#0B162C] dark:text-slate-100 rounded-lg focus:outline-none focus:border-[#0B162C] dark:focus:border-[#C9A45C]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                Notes
              </label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-[#263C66] bg-white dark:bg-[#0B1528] text-[#0B162C] dark:text-slate-100 rounded-lg focus:outline-none focus:border-[#0B162C] dark:focus:border-[#C9A45C]"
              />
            </div>
          </div>

          <div className="shrink-0 border-t border-slate-200 dark:border-[#1E335A] bg-slate-50 dark:bg-[#0B1528] px-4 sm:px-6 py-3.5 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2.5 text-xs font-semibold border border-slate-200 dark:border-[#263C66] bg-white dark:bg-[#142341] text-slate-700 dark:text-slate-200 rounded-lg hover:text-[#0B162C] dark:hover:text-white min-h-[40px]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2.5 text-xs font-semibold bg-[#0B162C] dark:bg-[#C9A45C] text-white dark:text-[#0B162C] rounded-lg hover:bg-[#132240] dark:hover:bg-[#E2C27A] disabled:opacity-60 transition-colors min-h-[40px]"
            >
              {submitting ? 'Saving...' : editingEvent ? 'Save Changes' : 'Create Schedule'}
            </button>
          </div>
        </form>
      </ModalShell>
    </div>
  );
}
