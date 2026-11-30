import { useEffect, useMemo, useState } from 'react';
import {
  Calendar as CalendarIcon,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Printer,
  Save,
  Search,
  Trash2,
} from 'lucide-react';
import {
  DEFAULT_FACTORY_SETTINGS,
  GARMENT_DESIGNATIONS,
  SALARY_CATEGORIES,
  type AttendanceRecord,
  type AttendanceStatus,
  type FactorySettings,
  type RolePermissions,
  type WorkerProfile,
} from '../types/factory';
import { CorporateLetterhead } from './CorporateLetterhead';

export interface AttendanceEntryInput {
  workerId: string;
  employeeId: string;
  workerName: string;
  designation: string;
  salaryCategory: string;
  dateKey: string;
  status: AttendanceStatus;
  overtimeHours: number;
  notes: string;
}

interface AttendanceManagerProps {
  workers: WorkerProfile[];
  records: AttendanceRecord[];
  monthKey: string;
  loadingMonth: boolean;
  permissions: RolePermissions;
  designations?: string[];
  salaryCategories?: string[];
  settings?: FactorySettings;
  onChangeMonth: (nextMonthKey: string) => Promise<void>;
  onUpsertAttendance: (entry: AttendanceEntryInput) => Promise<void>;
  onBulkUpsertAttendance: (entries: AttendanceEntryInput[]) => Promise<void>;
  onDeleteAttendance: (id: string) => Promise<void>;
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

const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const WEEKDAY_FULL = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const ATTENDANCE_STATUSES: AttendanceStatus[] = [
  'Present',
  'Absent',
  'Leave',
  'Weekly Off',
  'Holiday',
];

function toDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseMonthKey(monthKey: string): { year: number; monthIndex: number } {
  const [yStr, mStr] = monthKey.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  if (!Number.isFinite(y) || !Number.isFinite(m) || m < 1 || m > 12) {
    const now = new Date();
    return { year: now.getFullYear(), monthIndex: now.getMonth() };
  }
  return { year: y, monthIndex: m - 1 };
}

function statusTextClass(status: AttendanceStatus): string {
  if (status === 'Present') return 'text-emerald-700 dark:text-emerald-400 font-semibold';
  if (status === 'Absent') return 'text-red-700 dark:text-red-400 font-semibold';
  if (status === 'Leave') return 'text-amber-700 dark:text-amber-400 font-semibold';
  if (status === 'Holiday') return 'text-[#9A7835] dark:text-[#E2C27A] font-semibold';
  return 'text-slate-500 dark:text-slate-400 font-medium';
}

function statusShortCode(status: AttendanceStatus): string {
  if (status === 'Present') return 'P';
  if (status === 'Absent') return 'A';
  if (status === 'Leave') return 'L';
  if (status === 'Weekly Off') return 'W';
  return 'H';
}

interface DraftState {
  status: AttendanceStatus;
  overtimeHours: number;
  notes: string;
}

export function AttendanceManager({
  workers,
  records,
  monthKey,
  loadingMonth,
  permissions,
  designations,
  salaryCategories,
  settings = DEFAULT_FACTORY_SETTINGS,
  onChangeMonth,
  onUpsertAttendance,
  onBulkUpsertAttendance,
  onDeleteAttendance,
}: AttendanceManagerProps) {
  const baseDesignations = designations?.length ? designations : GARMENT_DESIGNATIONS;
  const baseCategories = salaryCategories?.length ? salaryCategories : SALARY_CATEGORIES;
  const shiftHoursPerDay = Math.max(1, settings.standardShiftHours || 8);
  const monthlyHoursDenominator = shiftHoursPerDay * 26;
  const otMultiplier = Math.max(1, settings.overtimeMultiplier || 2);
  const weeklyOffWeekdayIndex = Math.max(
    0,
    WEEKDAY_FULL.indexOf(settings.weeklyOffDay || 'Friday')
  );

  const [liveNow, setLiveNow] = useState<Date>(() => new Date());
  const { year: viewYear, monthIndex: viewMonth } = useMemo(
    () => parseMonthKey(monthKey),
    [monthKey]
  );

  const [selectedDateKey, setSelectedDateKey] = useState<string>(() => toDateKey(new Date()));
  const [subView, setSubView] = useState<'daily' | 'monthly'>('daily');

  const [search, setSearch] = useState('');
  const [designationFilter, setDesignationFilter] = useState('All');
  const [categoryFilter, setCategoryFilter] = useState('All');

  const [drafts, setDrafts] = useState<Record<string, DraftState>>({});
  const [savingWorkerId, setSavingWorkerId] = useState<string | null>(null);
  const [bulkSaving, setBulkSaving] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const canEdit = permissions.canCreate || permissions.canUpdate;

  // Keep live calendar date synchronized automatically
  useEffect(() => {
    const timer = window.setInterval(() => {
      setLiveNow(new Date());
    }, 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const todayKey = toDateKey(liveNow);
  const daysInMonth = useMemo(
    () => new Date(viewYear, viewMonth + 1, 0).getDate(),
    [viewYear, viewMonth]
  );

  // Keep selectedDateKey inside the active month whenever monthKey changes
  useEffect(() => {
    if (!selectedDateKey.startsWith(`${monthKey}-`)) {
      if (todayKey.startsWith(`${monthKey}-`)) {
        setSelectedDateKey(todayKey);
      } else {
        setSelectedDateKey(`${monthKey}-01`);
      }
    }
  }, [monthKey, selectedDateKey, todayKey]);

  // Reset unsaved drafts when date or server records refresh
  useEffect(() => {
    setDrafts({});
    setConfirmDeleteId(null);
  }, [selectedDateKey, records]);

  const yearOptions = useMemo(() => {
    const base = liveNow.getFullYear();
    const list: number[] = [];
    for (let y = base - 4; y <= base + 6; y += 1) {
      list.push(y);
    }
    return list;
  }, [liveNow]);

  const calendarDays = useMemo(() => {
    const days: Array<{
      dayNum: number;
      dateKey: string;
      weekdayIndex: number;
      weekdayLabel: string;
      isWeeklyOff: boolean;
      isToday: boolean;
    }> = [];
    for (let d = 1; d <= daysInMonth; d += 1) {
      const dt = new Date(viewYear, viewMonth, d);
      const dk = toDateKey(dt);
      const wd = dt.getDay();
      days.push({
        dayNum: d,
        dateKey: dk,
        weekdayIndex: wd,
        weekdayLabel: WEEKDAY_SHORT[wd],
        isWeeklyOff: wd === weeklyOffWeekdayIndex,
        isToday: dk === todayKey,
      });
    }
    return days;
  }, [viewYear, viewMonth, daysInMonth, todayKey, weeklyOffWeekdayIndex]);

  const designationOptions = useMemo(() => {
    const set = new Set<string>(baseDesignations);
    workers.forEach((w) => {
      if (w.designation) set.add(w.designation);
    });
    return Array.from(set);
  }, [baseDesignations, workers]);

  const categoryOptions = useMemo(() => {
    const set = new Set<string>(baseCategories);
    workers.forEach((w) => {
      if (w.salaryCategory) set.add(w.salaryCategory);
    });
    return Array.from(set);
  }, [baseCategories, workers]);

  const filteredWorkers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return workers.filter((w) => {
      if (designationFilter !== 'All' && w.designation !== designationFilter) {
        return false;
      }
      if (categoryFilter !== 'All' && w.salaryCategory !== categoryFilter) {
        return false;
      }
      if (!q) return true;
      return (
        w.fullName.toLowerCase().includes(q) ||
        w.employeeId.toLowerCase().includes(q) ||
        w.phone.toLowerCase().includes(q) ||
        w.designation.toLowerCase().includes(q)
      );
    });
  }, [workers, search, designationFilter, categoryFilter]);

  // Index records by dateKey -> workerId
  const recordMapByDate = useMemo(() => {
    const map = new Map<string, Map<string, AttendanceRecord>>();
    for (const rec of records) {
      let dayMap = map.get(rec.dateKey);
      if (!dayMap) {
        dayMap = new Map<string, AttendanceRecord>();
        map.set(rec.dateKey, dayMap);
      }
      dayMap.set(rec.workerId, rec);
    }
    return map;
  }, [records]);

  const selectedDayRecords = useMemo(
    () => recordMapByDate.get(selectedDateKey) ?? new Map<string, AttendanceRecord>(),
    [recordMapByDate, selectedDateKey]
  );

  const selectedDayInfo = useMemo(
    () => calendarDays.find((d) => d.dateKey === selectedDateKey) ?? calendarDays[0],
    [calendarDays, selectedDateKey]
  );

  function getEffectiveRowState(workerId: string): {
    status: AttendanceStatus;
    overtimeHours: number;
    notes: string;
    persisted?: AttendanceRecord;
    isDirty: boolean;
  } {
    const persisted = selectedDayRecords.get(workerId);
    const draft = drafts[workerId];
    if (draft) {
      const isDirty =
        !persisted ||
        persisted.status !== draft.status ||
        persisted.overtimeHours !== draft.overtimeHours ||
        persisted.notes !== draft.notes;
      return { ...draft, persisted, isDirty };
    }
    if (persisted) {
      return {
        status: persisted.status,
        overtimeHours: persisted.overtimeHours,
        notes: persisted.notes,
        persisted,
        isDirty: false,
      };
    }
    const defaultStatus: AttendanceStatus = selectedDayInfo?.isWeeklyOff ? 'Weekly Off' : 'Present';
    return {
      status: defaultStatus,
      overtimeHours: 0,
      notes: '',
      persisted: undefined,
      isDirty: false,
    };
  }

  function updateWorkerDraft(workerId: string, patch: Partial<DraftState>) {
    setFeedback(null);
    const current = getEffectiveRowState(workerId);
    const nextStatus = patch.status ?? current.status;
    let nextOt = patch.overtimeHours !== undefined ? patch.overtimeHours : current.overtimeHours;
    if (nextStatus === 'Absent' || nextStatus === 'Leave') {
      nextOt = 0;
    } else {
      nextOt = Math.max(0, Math.min(16, Number.isFinite(nextOt) ? nextOt : 0));
    }
    const nextNotes = patch.notes !== undefined ? patch.notes : current.notes;

    setDrafts((prev) => ({
      ...prev,
      [workerId]: {
        status: nextStatus,
        overtimeHours: nextOt,
        notes: nextNotes,
      },
    }));
  }

  async function handleSaveSingle(worker: WorkerProfile) {
    if (!canEdit) return;
    const state = getEffectiveRowState(worker.id);
    setSavingWorkerId(worker.id);
    setFeedback(null);
    try {
      await onUpsertAttendance({
        workerId: worker.id,
        employeeId: worker.employeeId,
        workerName: worker.fullName,
        designation: worker.designation,
        salaryCategory: worker.salaryCategory,
        dateKey: selectedDateKey,
        status: state.status,
        overtimeHours: state.overtimeHours,
        notes: state.notes,
      });
      setFeedback({
        type: 'ok',
        text: `Saved ${worker.fullName} for ${selectedDateKey} (${state.status}, ${state.overtimeHours}h OT).`,
      });
    } catch (err: any) {
      setFeedback({
        type: 'err',
        text: err?.message || `Failed to save attendance for ${worker.fullName}.`,
      });
    } finally {
      setSavingWorkerId(null);
    }
  }

  async function handleSaveAllDay() {
    if (!canEdit || filteredWorkers.length === 0) return;
    setBulkSaving(true);
    setFeedback(null);
    try {
      const entries: AttendanceEntryInput[] = filteredWorkers.map((w) => {
        const state = getEffectiveRowState(w.id);
        return {
          workerId: w.id,
          employeeId: w.employeeId,
          workerName: w.fullName,
          designation: w.designation,
          salaryCategory: w.salaryCategory,
          dateKey: selectedDateKey,
          status: state.status,
          overtimeHours: state.overtimeHours,
          notes: state.notes,
        };
      });
      await onBulkUpsertAttendance(entries);
      setFeedback({
        type: 'ok',
        text: `Saved attendance & overtime for ${entries.length} personnel on ${selectedDateKey}.`,
      });
    } catch (err: any) {
      setFeedback({
        type: 'err',
        text: err?.message || 'Failed to save daily attendance sheet.',
      });
    } finally {
      setBulkSaving(false);
    }
  }

  async function handleConfirmDelete(id: string) {
    if (!permissions.canDelete) return;
    setFeedback(null);
    try {
      await onDeleteAttendance(id);
      setConfirmDeleteId(null);
      setFeedback({
        type: 'ok',
        text: 'Attendance record permanently removed by Administrator.',
      });
    } catch (err: any) {
      setFeedback({
        type: 'err',
        text: err?.message || 'Failed to delete attendance record.',
      });
    }
  }

  function stepMonth(delta: number) {
    const dt = new Date(viewYear, viewMonth + delta, 1);
    const nextMonthKey = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
    void onChangeMonth(nextMonthKey);
  }

  function selectMonthYear(nextYear: number, nextMonthIdx: number) {
    const nextMonthKey = `${nextYear}-${String(nextMonthIdx + 1).padStart(2, '0')}`;
    void onChangeMonth(nextMonthKey);
  }

  function jumpToToday() {
    const now = new Date();
    const mk = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const dk = toDateKey(now);
    setSelectedDateKey(dk);
    if (mk !== monthKey) {
      void onChangeMonth(mk);
    }
  }

  // Monthly totals per worker & aggregate KPIs
  const monthlySummaryRows = useMemo(() => {
    const byWorker = new Map<string, AttendanceRecord[]>();
    for (const rec of records) {
      if (rec.monthKey !== monthKey) continue;
      const list = byWorker.get(rec.workerId) ?? [];
      list.push(rec);
      byWorker.set(rec.workerId, list);
    }

    return filteredWorkers.map((worker) => {
      const workerRecords = byWorker.get(worker.id) ?? [];
      let presentDays = 0;
      let absentDays = 0;
      let leaveDays = 0;
      let offOrHolidayDays = 0;
      let totalOtHours = 0;

      const byDayNum = new Map<number, AttendanceRecord>();
      for (const rec of workerRecords) {
        const dayNum = Number(rec.dateKey.slice(8, 10));
        if (Number.isFinite(dayNum)) {
          byDayNum.set(dayNum, rec);
        }
        if (rec.status === 'Present') presentDays += 1;
        else if (rec.status === 'Absent') absentDays += 1;
        else if (rec.status === 'Leave') leaveDays += 1;
        else offOrHolidayDays += 1;
        totalOtHours += rec.overtimeHours || 0;
      }

      const hourlyOtRate = (worker.monthlyWageBdt / monthlyHoursDenominator) * otMultiplier;
      const otPayBdt = Math.round(hourlyOtRate * totalOtHours);
      const absentDeductionBdt = Math.round((worker.monthlyWageBdt / daysInMonth) * absentDays);
      const netPayableBdt = Math.max(0, worker.monthlyWageBdt + otPayBdt - absentDeductionBdt);

      return {
        worker,
        presentDays,
        absentDays,
        leaveDays,
        offOrHolidayDays,
        totalOtHours,
        hourlyOtRate: Math.round(hourlyOtRate),
        otPayBdt,
        absentDeductionBdt,
        netPayableBdt,
        byDayNum,
      };
    });
  }, [filteredWorkers, records, monthKey, daysInMonth, monthlyHoursDenominator, otMultiplier]);

  const monthTotals = useMemo(() => {
    return monthlySummaryRows.reduce(
      (acc, row) => {
        acc.presentDays += row.presentDays;
        acc.absentDays += row.absentDays;
        acc.leaveDays += row.leaveDays;
        acc.otHours += row.totalOtHours;
        acc.otPayBdt += row.otPayBdt;
        acc.absentDeductionBdt += row.absentDeductionBdt;
        acc.netPayableBdt += row.netPayableBdt;
        return acc;
      },
      {
        presentDays: 0,
        absentDays: 0,
        leaveDays: 0,
        otHours: 0,
        otPayBdt: 0,
        absentDeductionBdt: 0,
        netPayableBdt: 0,
      }
    );
  }, [monthlySummaryRows]);

  // Daily summary counts for the selectedDateKey
  const dailyCounts = useMemo(() => {
    let present = 0;
    let absent = 0;
    let leave = 0;
    let otHours = 0;
    let logged = 0;
    for (const w of filteredWorkers) {
      const st = getEffectiveRowState(w.id);
      if (st.persisted) logged += 1;
      if (st.status === 'Present') present += 1;
      else if (st.status === 'Absent') absent += 1;
      else if (st.status === 'Leave') leave += 1;
      otHours += st.overtimeHours;
    }
    return { present, absent, leave, otHours, logged };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filteredWorkers, selectedDayRecords, drafts, selectedDateKey]);

  return (
    <div className="space-y-6">
      {/* Official Letterhead for Printed Monthly Sheets */}
      <div className="hidden print:block">
        <CorporateLetterhead variant="cv" settings={settings} />
      </div>

      {/* Header & Automatic Live Month/Year Selector */}
      <div className="bg-white dark:bg-[#0F1B33] border border-slate-200 dark:border-[#1E3258] rounded-xl p-5 sm:p-6 space-y-5 no-print">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-[#9A7835] dark:text-[#E2C27A]">
              {settings.companyName} · Permanent MongoDB Attendance &amp; Overtime Ledger
            </p>
            <h2 className="font-display text-3xl font-semibold tracking-tight text-[#0B162C] dark:text-slate-100">
              {MONTH_NAMES[viewMonth]} {viewYear} Attendance &amp; Overtime
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-300 mt-0.5 tabular-nums">
              Live Calendar Date: {todayKey} · Viewing {daysInMonth} calendar days ·{' '}
              {permissions.canDelete
                ? 'Admin Mode (Add, Update & Delete)'
                : canEdit
                  ? 'PM / GM / Staff Mode (Add & Update Only · Delete Locked)'
                  : 'Viewer Mode (Read-Only)'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => stepMonth(-1)}
              aria-label="Previous month"
              className="p-2 border border-slate-200 dark:border-[#263C66] bg-white dark:bg-[#142341] rounded-lg text-slate-700 dark:text-slate-200 hover:border-[#B8924A] dark:hover:border-[#C9A45C] transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <select
              aria-label="Select Month"
              value={viewMonth}
              onChange={(e) => selectMonthYear(viewYear, Number(e.target.value))}
              className="px-3 py-2 text-xs font-semibold bg-white dark:bg-[#0B1528] border border-slate-200 dark:border-[#263C66] rounded-lg text-[#0B162C] dark:text-slate-100 focus:outline-none focus:border-[#B8924A]"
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
              onChange={(e) => selectMonthYear(Number(e.target.value), viewMonth)}
              className="px-3 py-2 text-xs font-semibold bg-white dark:bg-[#0B1528] border border-slate-200 dark:border-[#263C66] rounded-lg text-[#0B162C] dark:text-slate-100 font-mono tabular-nums focus:outline-none focus:border-[#B8924A]"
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
              aria-label="Next month"
              className="p-2 border border-slate-200 dark:border-[#263C66] bg-white dark:bg-[#142341] rounded-lg text-slate-700 dark:text-slate-200 hover:border-[#B8924A] dark:hover:border-[#C9A45C] transition-colors"
            >
              <ChevronRight className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={jumpToToday}
              className="px-3 py-2 text-xs font-semibold border border-[#B8924A]/60 text-[#0B162C] dark:text-[#EBDDC0] dark:bg-[#142341] rounded-lg hover:bg-[#FBF8F1] dark:hover:bg-[#1A2D54] transition-colors"
            >
              Today
            </button>

            <button
              type="button"
              onClick={() => {
                setSubView('monthly');
                window.setTimeout(() => window.print(), 100);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold border border-slate-200 dark:border-[#263C66] bg-white dark:bg-[#142341] text-[#0B162C] dark:text-slate-100 rounded-lg hover:border-[#B8924A] dark:hover:border-[#C9A45C] transition-colors"
            >
              <Printer className="w-3.5 h-3.5 text-[#9A7835] dark:text-[#E2C27A]" />
              <span>Print Sheet</span>
            </button>
          </div>
        </div>

        {/* Sub-view Switcher & Filters */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pt-4 border-t border-slate-100 dark:border-[#1E3258]">
          <div className="inline-flex rounded-lg border border-slate-200 dark:border-[#263C66] p-1 bg-[#F8F9FB] dark:bg-[#142341] self-start">
            <button
              type="button"
              onClick={() => setSubView('daily')}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                subView === 'daily'
                  ? 'bg-[#0B162C] dark:bg-[#C9A45C] text-white dark:text-[#0B162C]'
                  : 'text-slate-600 dark:text-slate-300 hover:text-[#0B162C] dark:hover:text-white'
              }`}
            >
              Daily Attendance &amp; OT Entry
            </button>
            <button
              type="button"
              onClick={() => setSubView('monthly')}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                subView === 'monthly'
                  ? 'bg-[#0B162C] dark:bg-[#C9A45C] text-white dark:text-[#0B162C]'
                  : 'text-slate-600 dark:text-slate-300 hover:text-[#0B162C] dark:hover:text-white'
              }`}
            >
              Monthly Totals &amp; OT Summary
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 flex-1 lg:max-w-2xl">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search worker, ID, or phone..."
                className="w-full pl-8 pr-3 py-2 text-xs bg-white dark:bg-[#0B1528] border border-slate-200 dark:border-[#263C66] text-[#0B162C] dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded-lg focus:outline-none focus:border-[#B8924A]"
              />
            </div>

            <select
              value={designationFilter}
              onChange={(e) => setDesignationFilter(e.target.value)}
              className="px-3 py-2 text-xs bg-white dark:bg-[#0B1528] border border-slate-200 dark:border-[#263C66] text-[#0B162C] dark:text-slate-100 rounded-lg focus:outline-none focus:border-[#B8924A]"
            >
              <option value="All">All Designations</option>
              {designationOptions.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="px-3 py-2 text-xs bg-white dark:bg-[#0B1528] border border-slate-200 dark:border-[#263C66] text-[#0B162C] dark:text-slate-100 rounded-lg focus:outline-none focus:border-[#B8924A]"
            >
              <option value="All">All Salary Categories</option>
              {categoryOptions.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Dynamic Live Month Date Strip */}
        <div className="pt-2">
          <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-300 mb-2">
            <span>
              Select any date in {MONTH_NAMES[viewMonth]} {viewYear} ({settings.weeklyOffDay || 'Friday'} = Weekly Off)
            </span>
            <span className="font-mono tabular-nums">
              {loadingMonth
                ? 'Loading month...'
                : `${records.filter((r) => r.monthKey === monthKey).length} saved entries this month`}
            </span>
          </div>
          <div className="flex items-stretch gap-1.5 overflow-x-auto pb-1">
            {calendarDays.map((day) => {
              const isSelected = day.dateKey === selectedDateKey;
              const savedCount = recordMapByDate.get(day.dateKey)?.size ?? 0;
              return (
                <button
                  key={day.dateKey}
                  type="button"
                  onClick={() => {
                    setSelectedDateKey(day.dateKey);
                    if (subView === 'monthly') setSubView('daily');
                  }}
                  className={`min-w-[46px] px-2 py-2 rounded-lg border text-center transition-colors shrink-0 ${
                    isSelected
                      ? 'bg-[#0B162C] dark:bg-[#C9A45C] border-[#0B162C] dark:border-[#C9A45C] text-white dark:text-[#0B162C]'
                      : day.isToday
                        ? 'bg-[#FBF8F1] dark:bg-[#1A2D54] border-[#B8924A] text-[#0B162C] dark:text-[#EBDDC0]'
                        : day.isWeeklyOff
                          ? 'bg-slate-50 dark:bg-[#0B1528] border-slate-200 dark:border-[#1E3258] text-slate-500 dark:text-slate-400 hover:border-[#B8924A]'
                          : 'bg-white dark:bg-[#142341] border-slate-200 dark:border-[#243963] text-[#0B162C] dark:text-slate-100 hover:border-[#B8924A]'
                  }`}
                >
                  <p
                    className={`text-[10px] ${
                      isSelected
                        ? 'text-[#EBDDC0] dark:text-[#0B162C]/80'
                        : day.isWeeklyOff
                          ? 'text-[#9A7835] dark:text-[#E2C27A]'
                          : 'text-slate-400 dark:text-slate-400'
                    }`}
                  >
                    {day.weekdayLabel}
                  </p>
                  <p className="text-sm font-mono tabular-nums font-semibold leading-tight mt-0.5">
                    {day.dayNum}
                  </p>
                  <p
                    className={`text-[10px] font-mono tabular-nums mt-0.5 ${
                      isSelected
                        ? 'text-[#C9A45C] dark:text-[#0B162C]'
                        : savedCount > 0
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-slate-300 dark:text-slate-600'
                    }`}
                  >
                    {savedCount > 0 ? `${savedCount}` : '—'}
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`p-3.5 rounded-xl border text-xs no-print ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
              : 'bg-red-50 dark:bg-red-950/60 border-red-200 dark:border-red-800 text-red-700 dark:text-red-200'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* KPI Strip for Active Month */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-[#0F1B33] border border-slate-200 dark:border-[#1E3258] rounded-xl p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Monthly Present / Absent</p>
          <p className="text-xl font-mono tabular-nums font-semibold text-[#0B162C] dark:text-slate-100 mt-1">
            <span className="text-emerald-700 dark:text-emerald-400">{monthTotals.presentDays}P</span> ·{' '}
            <span className="text-red-700 dark:text-red-400">{monthTotals.absentDays}A</span> ·{' '}
            <span className="text-amber-700 dark:text-amber-400">{monthTotals.leaveDays}L</span>
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
            {MONTH_NAMES[viewMonth]} {viewYear} cumulative days
          </p>
        </div>

        <div className="bg-white dark:bg-[#0F1B33] border border-slate-200 dark:border-[#1E3258] rounded-xl p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Total Overtime Hours</p>
          <p className="text-xl font-mono tabular-nums font-semibold text-[#0B162C] dark:text-slate-100 mt-1">
            {monthTotals.otHours.toFixed(1)} hrs
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
            OT Allowance: ৳{monthTotals.otPayBdt.toLocaleString()}
          </p>
        </div>

        <div className="bg-white dark:bg-[#0F1B33] border border-slate-200 dark:border-[#1E3258] rounded-xl p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Absent Deductions</p>
          <p className="text-xl font-mono tabular-nums font-semibold text-[#0B162C] dark:text-slate-100 mt-1">
            ৳{monthTotals.absentDeductionBdt.toLocaleString()}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
            Pro-rated over {daysInMonth} days
          </p>
        </div>

        <div className="bg-white dark:bg-[#0F1B33] border border-slate-200 dark:border-[#1E3258] rounded-xl p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Net Payroll Summary</p>
          <p className="text-xl font-mono tabular-nums font-semibold text-[#0B162C] dark:text-slate-100 mt-1">
            ৳{monthTotals.netPayableBdt.toLocaleString()}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
            {filteredWorkers.length} filtered personnel
          </p>
        </div>
      </div>

      {/* SUB-VIEW 1: DAILY ENTRY SHEET */}
      {subView === 'daily' && (
        <div className="bg-white dark:bg-[#0F1B33] border border-slate-200 dark:border-[#1E3258] rounded-xl overflow-hidden">
          <div className="px-5 sm:px-6 py-4 border-b border-slate-200 dark:border-[#1E3258] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <CalendarIcon className="w-4 h-4 text-[#9A7835] dark:text-[#E2C27A]" />
                <h3 className="font-display text-2xl font-semibold text-[#0B162C] dark:text-slate-100">
                  Daily Log · {selectedDateKey} ({selectedDayInfo?.weekdayLabel})
                </h3>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-300 mt-0.5 tabular-nums">
                Saved in MongoDB: {dailyCounts.logged}/{filteredWorkers.length} · Present:{' '}
                {dailyCounts.present} · Absent: {dailyCounts.absent} · Leave: {dailyCounts.leave} ·
                Day OT: {dailyCounts.otHours.toFixed(1)}h
              </p>
            </div>

            {canEdit && (
              <button
                type="button"
                disabled={bulkSaving || filteredWorkers.length === 0}
                onClick={handleSaveAllDay}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-[#0B162C] dark:bg-[#C9A45C] text-white dark:text-[#0B162C] rounded-lg hover:bg-[#132240] dark:hover:bg-[#DEC07D] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
              >
                <Save className="w-3.5 h-3.5 text-[#C9A45C] dark:text-[#0B162C]" />
                <span>
                  {bulkSaving
                    ? 'Saving Sheet...'
                    : `Save All Day Entries (${filteredWorkers.length})`}
                </span>
              </button>
            )}
          </div>

          {/* Mobile Stacked Daily Attendance Cards */}
          <div className="md:hidden divide-y divide-slate-100 dark:divide-[#1E3258]">
            {filteredWorkers.map((worker) => {
              const row = getEffectiveRowState(worker.id);
              const isAbsent = row.status === 'Absent';
              const otDisabled = !canEdit || row.status === 'Absent' || row.status === 'Leave';
              const isSavingThis = savingWorkerId === worker.id;

              return (
                <div
                  key={worker.id}
                  className={`p-4 space-y-3 ${isAbsent ? 'bg-red-50/40 dark:bg-red-950/30' : ''}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#0B162C] dark:text-slate-100 truncate">
                        {worker.fullName}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        <span className="font-mono tabular-nums">{worker.employeeId}</span> ·{' '}
                        {worker.designation} · {worker.salaryCategory}
                      </p>
                    </div>
                    <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#263C66] bg-white dark:bg-[#142341] cursor-pointer select-none shrink-0 min-h-[36px]">
                      <input
                        type="checkbox"
                        checked={isAbsent}
                        disabled={!canEdit}
                        onChange={(e) => {
                          updateWorkerDraft(worker.id, {
                            status: e.target.checked ? 'Absent' : 'Present',
                            overtimeHours: e.target.checked ? 0 : row.overtimeHours,
                          });
                        }}
                        className="w-4 h-4 accent-red-600 rounded cursor-pointer disabled:cursor-not-allowed"
                      />
                      <span
                        className={`text-xs font-semibold ${
                          isAbsent ? 'text-red-700 dark:text-red-400' : 'text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        Absent
                      </span>
                    </label>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                        Status
                      </label>
                      <select
                        value={row.status}
                        disabled={!canEdit}
                        onChange={(e) =>
                          updateWorkerDraft(worker.id, {
                            status: e.target.value as AttendanceStatus,
                          })
                        }
                        className={`w-full px-2.5 py-2 text-xs bg-white dark:bg-[#0B1528] border border-slate-200 dark:border-[#263C66] rounded-lg focus:outline-none focus:border-[#B8924A] disabled:bg-slate-50 dark:disabled:bg-[#142341] ${statusTextClass(
                          row.status
                        )}`}
                      >
                        {ATTENDANCE_STATUSES.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                        Overtime (Hrs)
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={16}
                        step={0.5}
                        disabled={otDisabled}
                        value={row.overtimeHours}
                        onChange={(e) =>
                          updateWorkerDraft(worker.id, {
                            overtimeHours: Number(e.target.value),
                          })
                        }
                        className="w-full px-2.5 py-2 text-xs font-mono tabular-nums bg-white dark:bg-[#0B1528] text-[#0B162C] dark:text-slate-100 border border-slate-200 dark:border-[#263C66] rounded-lg focus:outline-none focus:border-[#B8924A] disabled:bg-slate-100 dark:disabled:bg-[#142341] disabled:text-slate-400"
                      />
                    </div>
                  </div>

                  <div>
                    <input
                      type="text"
                      disabled={!canEdit}
                      value={row.notes}
                      placeholder={
                        row.persisted ? 'Update note...' : 'Optional overtime / leave note...'
                      }
                      onChange={(e) =>
                        updateWorkerDraft(worker.id, { notes: e.target.value })
                      }
                      className="w-full px-3 py-2 text-xs bg-white dark:bg-[#0B1528] text-[#0B162C] dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 border border-slate-200 dark:border-[#263C66] rounded-lg focus:outline-none focus:border-[#B8924A] disabled:bg-slate-50 dark:disabled:bg-[#142341]"
                    />
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1">
                    {canEdit ? (
                      <button
                        type="button"
                        disabled={isSavingThis}
                        onClick={() => void handleSaveSingle(worker)}
                        className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border transition-colors min-h-[36px] ${
                          row.isDirty
                            ? 'bg-[#0B162C] dark:bg-[#C9A45C] border-[#0B162C] dark:border-[#C9A45C] text-white dark:text-[#0B162C] hover:bg-[#132240]'
                            : row.persisted
                              ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 hover:border-[#B8924A]'
                              : 'bg-white dark:bg-[#142341] border-slate-200 dark:border-[#263C66] text-[#0B162C] dark:text-slate-100 hover:border-[#B8924A]'
                        }`}
                      >
                        {row.persisted && !row.isDirty ? (
                          <>
                            <Check className="w-3.5 h-3.5" />
                            <span>Saved</span>
                          </>
                        ) : (
                          <>
                            <Save className="w-3.5 h-3.5" />
                            <span>{isSavingThis ? 'Saving...' : 'Save Entry'}</span>
                          </>
                        )}
                      </button>
                    ) : (
                      <span className="text-xs text-slate-400 dark:text-slate-500">
                        {row.persisted ? 'Logged' : 'Unlogged'}
                      </span>
                    )}

                    {permissions.canDelete && row.persisted && (
                      confirmDeleteId === row.persisted.id ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void handleConfirmDelete(row.persisted!.id)}
                            className="px-2.5 py-1.5 text-xs font-semibold bg-red-600 text-white rounded-lg hover:bg-red-700"
                          >
                            Confirm Delete
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2.5 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          aria-label={`Delete attendance for ${worker.fullName}`}
                          onClick={() => setConfirmDeleteId(row.persisted!.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-red-700 dark:text-red-400 border border-red-200 dark:border-red-900/60 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/40"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Delete</span>
                        </button>
                      )
                    )}
                  </div>
                </div>
              );
            })}

            {filteredWorkers.length === 0 && (
              <div className="py-10 px-4 text-center text-xs text-slate-500 dark:text-slate-400">
                No garment workers match your search or filter criteria.
              </div>
            )}
          </div>

          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F8F9FB] dark:bg-[#142341] border-b border-slate-200 dark:border-[#1E3258] text-[11px] font-semibold text-slate-500 dark:text-slate-300 uppercase tracking-wider">
                  <th className="py-3 px-4">Worker &amp; Role</th>
                  <th className="py-3 px-4 text-center">Absent</th>
                  <th className="py-3 px-4">Attendance Status</th>
                  <th className="py-3 px-4">Overtime (Hrs)</th>
                  <th className="py-3 px-4">Remarks / Notes</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[#1E3258] text-xs">
                {filteredWorkers.map((worker) => {
                  const row = getEffectiveRowState(worker.id);
                  const isAbsent = row.status === 'Absent';
                  const otDisabled = !canEdit || row.status === 'Absent' || row.status === 'Leave';
                  const isSavingThis = savingWorkerId === worker.id;

                  return (
                    <tr
                      key={worker.id}
                      className={`transition-colors ${
                        isAbsent
                          ? 'bg-red-50/40 dark:bg-red-950/30'
                          : 'hover:bg-slate-50/70 dark:hover:bg-[#142341]'
                      }`}
                    >
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          <div>
                            <p className="font-semibold text-[#0B162C] dark:text-slate-100">
                              {worker.fullName}
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                              <span className="font-mono tabular-nums">{worker.employeeId}</span> ·{' '}
                              {worker.designation} · {worker.salaryCategory}
                            </p>
                          </div>
                        </div>
                      </td>

                      {/* Easy Absent Checkbox / Toggle */}
                      <td className="py-3 px-4 text-center">
                        <label className="inline-flex items-center justify-center gap-1.5 cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={isAbsent}
                            disabled={!canEdit}
                            onChange={(e) => {
                              updateWorkerDraft(worker.id, {
                                status: e.target.checked ? 'Absent' : 'Present',
                                overtimeHours: e.target.checked ? 0 : row.overtimeHours,
                              });
                            }}
                            className="w-4 h-4 accent-red-600 rounded cursor-pointer disabled:cursor-not-allowed"
                          />
                          <span
                            className={`text-[11px] font-medium ${
                              isAbsent ? 'text-red-700 dark:text-red-400' : 'text-slate-400 dark:text-slate-500'
                            }`}
                          >
                            {isAbsent ? 'Absent' : 'Mark'}
                          </span>
                        </label>
                      </td>

                      {/* Full Status Select */}
                      <td className="py-3 px-4">
                        <select
                          value={row.status}
                          disabled={!canEdit}
                          onChange={(e) =>
                            updateWorkerDraft(worker.id, {
                              status: e.target.value as AttendanceStatus,
                            })
                          }
                          className={`px-2.5 py-1.5 text-xs bg-white dark:bg-[#0B1528] border border-slate-200 dark:border-[#263C66] rounded-lg focus:outline-none focus:border-[#B8924A] disabled:bg-slate-50 dark:disabled:bg-[#142341] ${statusTextClass(
                            row.status
                          )}`}
                        >
                          {ATTENDANCE_STATUSES.map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                      </td>

                      {/* Overtime Hours Input */}
                      <td className="py-3 px-4">
                        <div className="inline-flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500" />
                          <input
                            type="number"
                            min={0}
                            max={16}
                            step={0.5}
                            disabled={otDisabled}
                            value={row.overtimeHours}
                            onChange={(e) =>
                              updateWorkerDraft(worker.id, {
                                overtimeHours: Number(e.target.value),
                              })
                            }
                            className="w-20 px-2.5 py-1.5 text-xs font-mono tabular-nums bg-white dark:bg-[#0B1528] text-[#0B162C] dark:text-slate-100 border border-slate-200 dark:border-[#263C66] rounded-lg focus:outline-none focus:border-[#B8924A] disabled:bg-slate-100 dark:disabled:bg-[#142341] disabled:text-slate-400"
                          />
                          <span className="text-[11px] text-slate-400 dark:text-slate-500">hrs</span>
                        </div>
                      </td>

                      {/* Remarks */}
                      <td className="py-3 px-4">
                        <input
                          type="text"
                          disabled={!canEdit}
                          value={row.notes}
                          placeholder={
                            row.persisted ? 'Update note...' : 'Optional overtime / leave note...'
                          }
                          onChange={(e) =>
                            updateWorkerDraft(worker.id, { notes: e.target.value })
                          }
                          className="w-full min-w-[160px] px-2.5 py-1.5 text-xs bg-white dark:bg-[#0B1528] text-[#0B162C] dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 border border-slate-200 dark:border-[#263C66] rounded-lg focus:outline-none focus:border-[#B8924A] disabled:bg-slate-50 dark:disabled:bg-[#142341]"
                        />
                      </td>

                      {/* Actions: Save for Admin/Manager; Delete STRICTLY Admin Only */}
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center justify-end gap-2">
                          {canEdit && (
                            <button
                              type="button"
                              disabled={isSavingThis}
                              onClick={() => void handleSaveSingle(worker)}
                              className={`inline-flex items-center gap-1 px-3 py-1.5 text-[11px] font-semibold rounded-lg border transition-colors whitespace-nowrap ${
                                row.isDirty
                                  ? 'bg-[#0B162C] dark:bg-[#C9A45C] border-[#0B162C] dark:border-[#C9A45C] text-white dark:text-[#0B162C] hover:bg-[#132240]'
                                  : row.persisted
                                    ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 hover:border-[#B8924A]'
                                    : 'bg-white dark:bg-[#142341] border-slate-200 dark:border-[#263C66] text-[#0B162C] dark:text-slate-100 hover:border-[#B8924A]'
                              }`}
                            >
                              {row.persisted && !row.isDirty ? (
                                <>
                                  <Check className="w-3 h-3" />
                                  <span>Saved</span>
                                </>
                              ) : (
                                <>
                                  <Save className="w-3 h-3" />
                                  <span>{isSavingThis ? 'Saving...' : 'Save'}</span>
                                </>
                              )}
                            </button>
                          )}

                          {permissions.canDelete && row.persisted && (
                            confirmDeleteId === row.persisted.id ? (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => void handleConfirmDelete(row.persisted!.id)}
                                  className="px-2 py-1 text-[11px] font-semibold bg-red-600 text-white rounded hover:bg-red-700"
                                >
                                  Confirm
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="px-2 py-1 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:text-[#0B162C] dark:hover:text-white"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                aria-label={`Delete attendance for ${worker.fullName}`}
                                onClick={() => setConfirmDeleteId(row.persisted!.id)}
                                className="p-1.5 text-slate-400 dark:text-slate-400 hover:text-red-700 dark:hover:text-red-400 border border-transparent hover:border-red-200 dark:hover:border-red-900/60 rounded-lg transition-colors"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )
                          )}

                          {!canEdit && (
                            <span className="text-[11px] text-slate-400 dark:text-slate-500">
                              {row.persisted ? 'Logged' : 'Unlogged'}
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}

                {filteredWorkers.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
                      No garment workers match your search or filter criteria.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SUB-VIEW 2: MONTHLY TOTALS, OT PAY SUMMARY & DAY MATRIX */}
      {subView === 'monthly' && (
        <div className="space-y-6">
          {/* Monthly Totals & Salary/OT Summary Table */}
          <div className="bg-white dark:bg-[#0F1B33] border border-slate-200 dark:border-[#1E3258] rounded-xl overflow-hidden">
            <div className="px-5 sm:px-6 py-4 border-b border-slate-200 dark:border-[#1E3258] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-2xl font-semibold text-[#0B162C] dark:text-slate-100">
                  {MONTH_NAMES[viewMonth]} {viewYear} · Salary &amp; Overtime Summary
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-300 mt-0.5">
                  OT Rate = (Monthly Salary ÷ {monthlyHoursDenominator} hrs) × {otMultiplier} · Absent Deduction = (Monthly Salary ÷{' '}
                  {daysInMonth} days) × Absent Days
                </p>
              </div>
            </div>

            {/* Mobile Stacked Monthly Salary & OT Cards */}
            <div className="md:hidden divide-y divide-slate-100 dark:divide-[#1E3258]">
              {monthlySummaryRows.map((row) => (
                <div key={row.worker.id} className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#0B162C] dark:text-slate-100 truncate">
                        {row.worker.fullName}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        <span className="font-mono tabular-nums">{row.worker.employeeId}</span> ·{' '}
                        {row.worker.designation} · {row.worker.salaryCategory}
                      </p>
                    </div>
                    <p className="text-sm font-mono tabular-nums font-semibold text-[#0B162C] dark:text-slate-100 shrink-0">
                      ৳{row.netPayableBdt.toLocaleString()}
                    </p>
                  </div>

                  <div className="grid grid-cols-4 gap-2 text-center bg-[#F8F9FB] dark:bg-[#142341] rounded-lg p-2.5 text-xs">
                    <div>
                      <p className="text-[10px] text-slate-500 dark:text-slate-400">Present</p>
                      <p className="font-mono tabular-nums font-semibold text-emerald-700 dark:text-emerald-400">
                        {row.presentDays}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] text-slate-500 dark:text-slate-400">Absent</p>
                      <p className="font-mono tabular-nums font-semibold text-red-700 dark:text-red-400">
                        {row.absentDays}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] text-slate-500 dark:text-slate-400">Leave</p>
                      <p className="font-mono tabular-nums text-amber-700 dark:text-amber-400">
                        {row.leaveDays}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] text-slate-500 dark:text-slate-400">OT Hrs</p>
                      <p className="font-mono tabular-nums font-semibold text-[#0B162C] dark:text-slate-100">
                        {row.totalOtHours.toFixed(1)}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-300">
                    <span>Base: ৳{row.worker.monthlyWageBdt.toLocaleString()}</span>
                    <span className="text-emerald-700 dark:text-emerald-400">+OT: ৳{row.otPayBdt.toLocaleString()}</span>
                    <span className="text-red-700 dark:text-red-400">
                      {row.absentDeductionBdt > 0
                        ? `-Ded: ৳${row.absentDeductionBdt.toLocaleString()}`
                        : 'Ded: ৳0'}
                    </span>
                  </div>
                </div>
              ))}
            </div>

            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#F8F9FB] dark:bg-[#142341] border-b border-slate-200 dark:border-[#1E3258] text-[11px] font-semibold text-slate-500 dark:text-slate-300 uppercase tracking-wider">
                    <th className="py-3 px-4">Worker &amp; Grade</th>
                    <th className="py-3 px-3 text-right">Present</th>
                    <th className="py-3 px-3 text-right">Absent</th>
                    <th className="py-3 px-3 text-right">Leave</th>
                    <th className="py-3 px-3 text-right">OT Hrs</th>
                    <th className="py-3 px-3 text-right">Base Wage</th>
                    <th className="py-3 px-3 text-right">OT Pay</th>
                    <th className="py-3 px-3 text-right">Deduction</th>
                    <th className="py-3 px-4 text-right">Net Payable</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-[#1E3258] text-xs">
                  {monthlySummaryRows.map((row) => (
                    <tr key={row.worker.id} className="hover:bg-slate-50/70 dark:hover:bg-[#142341]">
                      <td className="py-3 px-4">
                        <p className="font-semibold text-[#0B162C] dark:text-slate-100">{row.worker.fullName}</p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          <span className="font-mono tabular-nums">{row.worker.employeeId}</span> ·{' '}
                          {row.worker.designation} · {row.worker.salaryCategory}
                        </p>
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-emerald-700 dark:text-emerald-400">
                        {row.presentDays}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-red-700 dark:text-red-400">
                        {row.absentDays}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-amber-700 dark:text-amber-400">
                        {row.leaveDays}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-[#0B162C] dark:text-slate-100">
                        {row.totalOtHours.toFixed(1)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                        ৳{row.worker.monthlyWageBdt.toLocaleString()}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                        +৳{row.otPayBdt.toLocaleString()}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-red-700 dark:text-red-400">
                        {row.absentDeductionBdt > 0
                          ? `-৳${row.absentDeductionBdt.toLocaleString()}`
                          : '৳0'}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-[#0B162C] dark:text-slate-100">
                        ৳{row.netPayableBdt.toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Full Month Day-by-Day Attendance Register */}
          <div className="bg-white dark:bg-[#0F1B33] border border-slate-200 dark:border-[#1E3258] rounded-xl overflow-hidden no-print">
            <div className="px-5 sm:px-6 py-4 border-b border-slate-200 dark:border-[#1E3258] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-xl font-semibold text-[#0B162C] dark:text-slate-100">
                  Day-by-Day Register ({MONTH_NAMES[viewMonth]} {viewYear})
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  P = Present · A = Absent · L = Leave · W = Weekly Off · H = Holiday · Click any
                  date cell to edit
                </p>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-[11px]">
                <thead>
                  <tr className="bg-[#F8F9FB] dark:bg-[#142341] border-b border-slate-200 dark:border-[#1E3258] text-slate-500 dark:text-slate-300">
                    <th className="py-2.5 px-3 sticky left-0 bg-[#F8F9FB] dark:bg-[#142341] z-10 min-w-[160px] border-r border-slate-200 dark:border-[#1E3258]">
                      Worker
                    </th>
                    {calendarDays.map((day) => (
                      <th
                        key={day.dateKey}
                        className={`py-2 px-1.5 text-center font-mono tabular-nums min-w-[30px] ${
                          day.isToday
                            ? 'bg-[#FBF8F1] dark:bg-[#1A2D54] text-[#0B162C] dark:text-[#EBDDC0] font-bold'
                            : day.isWeeklyOff
                              ? 'text-[#9A7835] dark:text-[#E2C27A]'
                              : ''
                        }`}
                      >
                        <div>{day.dayNum}</div>
                        <div className="text-[9px] font-sans font-normal">
                          {day.weekdayLabel.slice(0, 2)}
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-[#1E3258]">
                  {monthlySummaryRows.map((row) => (
                    <tr key={row.worker.id} className="hover:bg-slate-50/70 dark:hover:bg-[#142341]">
                      <td className="py-2 px-3 sticky left-0 bg-white dark:bg-[#0F1B33] z-10 border-r border-slate-200 dark:border-[#1E3258]">
                        <p className="font-semibold text-[#0B162C] dark:text-slate-100 truncate max-w-[150px]">
                          {row.worker.fullName}
                        </p>
                        <p className="text-[10px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                          {row.worker.employeeId}
                        </p>
                      </td>
                      {calendarDays.map((day) => {
                        const rec = row.byDayNum.get(day.dayNum);
                        const code = rec ? statusShortCode(rec.status) : '·';
                        return (
                          <td key={day.dateKey} className="p-0.5 text-center">
                            <button
                              type="button"
                              title={`${row.worker.fullName} · ${day.dateKey}${
                                rec
                                  ? ` · ${rec.status}${
                                      rec.overtimeHours > 0 ? ` (${rec.overtimeHours}h OT)` : ''
                                    }`
                                  : ' · Not logged'
                              }`}
                              onClick={() => {
                                setSelectedDateKey(day.dateKey);
                                setSubView('daily');
                              }}
                              className={`w-full py-1.5 rounded font-mono tabular-nums leading-none transition-colors hover:bg-slate-100 dark:hover:bg-[#1B2D52] ${
                                rec ? statusTextClass(rec.status) : 'text-slate-300 dark:text-slate-600'
                              }`}
                            >
                              <div>{code}</div>
                              {rec && rec.overtimeHours > 0 && (
                                <div className="text-[9px] text-[#9A7835] dark:text-[#E2C27A] mt-0.5">
                                  +{rec.overtimeHours}
                                </div>
                              )}
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
