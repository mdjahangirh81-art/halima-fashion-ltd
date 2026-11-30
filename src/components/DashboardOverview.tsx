import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Calendar,
  ChevronRight,
  ClipboardCheck,
  DollarSign,
  FileText,
  Lock,
  PackageCheck,
  PencilLine,
  ShoppingBag,
  Sparkles,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import type { OverviewResponse } from '../lib/api';
import { useLanguage } from '../lib/i18n';
import type {
  AccountingEntry,
  AttendanceRecord,
  FactoryFeedPost,
  OwnerProfile,
  ProductionOrderItem,
  RolePermissions,
  ScheduleEventItem,
  UserAccount,
  WorkerProfile,
} from '../types/factory';
import { LiveCalendar } from './LiveCalendar';

export type DashboardTabTarget =
  | 'overview'
  | 'calendar'
  | 'workforce'
  | 'attendance'
  | 'accounting'
  | 'production'
  | 'owners'
  | 'feed'
  | 'buyerInquiries'
  | 'access'
  | 'settings';

interface DashboardOverviewProps {
  overview: OverviewResponse | null;
  loadingOverview: boolean;
  theme?: 'light' | 'dark';
  user: UserAccount | null;
  permissions: RolePermissions | null;
  workers: WorkerProfile[];
  orders: ProductionOrderItem[];
  attendance: AttendanceRecord[];
  accounting: AccountingEntry[];
  users: UserAccount[];
  owners?: OwnerProfile[];
  feedPosts?: FactoryFeedPost[];
  onOpenBuyerOrderModal?: () => void;
  onNavigateTab: (tab: DashboardTabTarget) => void;
  onOpenAuthModal: () => void;
  onCreateSchedule: (
    data: Omit<ScheduleEventItem, 'id' | 'createdAt' | 'updatedAt'>
  ) => Promise<void>;
  onUpdateSchedule: (
    id: string,
    patch: Partial<Omit<ScheduleEventItem, 'id' | 'createdAt' | 'updatedAt'>>
  ) => Promise<void>;
  onDeleteSchedule: (id: string) => Promise<void>;
}

const MONTH_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

function formatReadableDate(dateKey: string): string {
  const parts = dateKey.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return dateKey;
  const [y, m, d] = parts;
  return `${d} ${MONTH_SHORT[m - 1] ?? ''} ${y}`;
}

function getInitials(name: string): string {
  return (
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() ?? '')
      .join('') || 'HF'
  );
}

export function DashboardOverview({
  overview,
  loadingOverview,
  theme = 'light',
  user,
  permissions,
  workers,
  orders,
  attendance,
  accounting,
  users,
  owners = [],
  feedPosts = [],
  onOpenBuyerOrderModal,
  onNavigateTab,
  onOpenAuthModal,
  onCreateSchedule,
  onUpdateSchedule,
  onDeleteSchedule,
}: DashboardOverviewProps) {
  const { t, lang } = useLanguage();
  const [chartMode, setChartMode] = useState<'attendance' | 'production'>('attendance');
  const isDark = theme === 'dark';

  const today = new Date();
  const todayKey = today.toISOString().slice(0, 10);

  const totalWorkforce = user
    ? workers.length
    : overview?.metrics.totalWorkersCount ?? 0;
  const activeWorkforce = user
    ? workers.filter((w) => w.status === 'Active').length
    : overview?.metrics.activeWorkforceCount ?? 0;
  const pendingCvReviewCount = user
    ? workers.filter((w) => !w.photoUrl || !w.nidFrontPhoto || !w.nidBackPhoto).length
    : overview?.metrics.pendingCvReviewCount ?? 0;

  const totalTargetPcs = overview?.metrics.totalTargetPcs ?? 0;
  const totalCompletedPcs = overview?.metrics.totalCompletedPcs ?? 0;
  const avgEfficiencyPct = overview?.metrics.avgEfficiencyPct ?? 0;

  // Real attendance stats & trend series computed strictly from MongoDB records
  const attendanceStats = useMemo(() => {
    let present = 0;
    let absent = 0;
    let leave = 0;
    let otHours = 0;
    const byDate = new Map<
      string,
      { present: number; leaveOrAbsent: number; total: number }
    >();
    const todayStatusByWorkerId = new Map<string, AttendanceRecord['status']>();

    for (const rec of attendance) {
      if (rec.status === 'Present') present += 1;
      else if (rec.status === 'Absent') absent += 1;
      else if (rec.status === 'Leave') leave += 1;
      otHours += rec.overtimeHours || 0;

      if (rec.dateKey === todayKey) {
        todayStatusByWorkerId.set(rec.workerId, rec.status);
      }

      const bucket = byDate.get(rec.dateKey) ?? {
        present: 0,
        leaveOrAbsent: 0,
        total: 0,
      };
      bucket.total += 1;
      if (rec.status === 'Present') bucket.present += 1;
      if (rec.status === 'Absent' || rec.status === 'Leave') bucket.leaveOrAbsent += 1;
      byDate.set(rec.dateKey, bucket);
    }

    const totalLogged = present + absent + leave;
    const attendanceRatePct =
      totalLogged > 0 ? Math.round((present / totalLogged) * 100) : 0;

    const series = Array.from(byDate.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-7)
      .map(([dateKey, vals]) => ({
        label: `${Number(dateKey.slice(8, 10))} ${MONTH_SHORT[Number(dateKey.slice(5, 7)) - 1] ?? ''}`,
        primaryValue: vals.present,
        secondaryValue: vals.leaveOrAbsent,
        primaryPct: vals.total > 0 ? Math.round((vals.present / vals.total) * 100) : 0,
        secondaryPct:
          vals.total > 0 ? Math.round((vals.leaveOrAbsent / vals.total) * 100) : 0,
      }));

    return {
      present,
      absent,
      leave,
      otHours,
      attendanceRatePct,
      todayStatusByWorkerId,
      series,
    };
  }, [attendance, todayKey]);

  const presentTodayCount = user
    ? attendance.filter((a) => a.dateKey === todayKey && a.status === 'Present').length
    : overview?.metrics.presentTodayCount ?? 0;
  const todayLoggedCount = user
    ? attendance.filter((a) => a.dateKey === todayKey).length
    : overview?.metrics.todayLoggedCount ?? 0;
  const todayAttendancePct =
    totalWorkforce > 0 ? Math.round((presentTodayCount / totalWorkforce) * 100) : 0;

  // Accounting summary computed strictly from MongoDB ledger entries
  const accountingSummary = useMemo(() => {
    let income = 0;
    let expense = 0;
    for (const entry of accounting) {
      if (entry.type === 'income') income += entry.amountBdt;
      else expense += entry.amountBdt;
    }
    return { income, expense, net: income - expense };
  }, [accounting]);

  // Production order trend series computed strictly from MongoDB buyer orders
  const productionSeries = useMemo(() => {
    const sourceOrders = orders.length > 0 ? orders : overview?.orders ?? [];
    return sourceOrders.slice(0, 7).map((o) => {
      const donePct =
        o.targetQty > 0
          ? Math.min(100, Math.round((o.completedQty / o.targetQty) * 100))
          : 0;
      return {
        label: o.lineName || o.poNumber.slice(-5),
        primaryValue: o.efficiencyPct,
        secondaryValue: donePct,
        primaryPct: Math.min(100, Math.max(0, o.efficiencyPct)),
        secondaryPct: donePct,
      };
    });
  }, [orders, overview]);

  const effectiveChartMode =
    chartMode === 'attendance' && attendanceStats.series.length > 0
      ? 'attendance'
      : productionSeries.length > 0
        ? 'production'
        : 'attendance';

  const activeSeries =
    effectiveChartMode === 'attendance' ? attendanceStats.series : productionSeries;

  const chartGeometry = useMemo(() => {
    const width = 580;
    const height = 190;
    const padX = 32;
    const padY = 20;
    const usableW = width - padX * 2;
    const usableH = height - padY * 2;

    if (activeSeries.length === 0) {
      return {
        width,
        height,
        padX,
        padY,
        pts: [] as Array<{
          x: number;
          y1: number;
          y2: number;
          label: string;
          v1: number;
          v2: number;
        }>,
        line1: '',
        area1: '',
        line2: '',
      };
    }

    const stepX = activeSeries.length > 1 ? usableW / (activeSeries.length - 1) : 0;
    const pts = activeSeries.map((item, idx) => {
      const x = activeSeries.length === 1 ? width / 2 : padX + idx * stepX;
      const y1 =
        padY + usableH * (1 - Math.min(100, Math.max(0, item.primaryPct)) / 100);
      const y2 =
        padY + usableH * (1 - Math.min(100, Math.max(0, item.secondaryPct)) / 100);
      return {
        x,
        y1,
        y2,
        label: item.label,
        v1: item.primaryPct,
        v2: item.secondaryPct,
      };
    });

    const line1 = pts
      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y1.toFixed(1)}`)
      .join(' ');
    const area1 =
      pts.length > 1
        ? `${line1} L ${pts[pts.length - 1].x.toFixed(1)} ${(height - padY).toFixed(1)} L ${pts[0].x.toFixed(1)} ${(height - padY).toFixed(1)} Z`
        : '';
    const line2 = pts
      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y2.toFixed(1)}`)
      .join(' ');

    return { width, height, padX, padY, pts, line1, area1, line2 };
  }, [activeSeries]);

  // Dynamic Tasks & Alerts derived 100% from real MongoDB state
  const dynamicTasks = useMemo(() => {
    const items: Array<{
      id: string;
      title: string;
      meta: string;
      kind: 'cv' | 'attendance' | 'access' | 'schedule';
      targetTab: DashboardTabTarget;
    }> = [];

    const pendingUsers = users.filter((u) => u.status === 'pending').length;
    if (user?.role === 'admin' && pendingUsers > 0) {
      items.push({
        id: 'pending-access',
        title: lang === 'bn' ? 'স্টাফ অ্যাকাউন্ট অনুমোদন' : 'Staff Access Approvals',
        meta:
          lang === 'bn'
            ? `${pendingUsers}টি অপেক্ষমাণ আবেদন`
            : `${pendingUsers} pending account request${pendingUsers > 1 ? 's' : ''}`,
        kind: 'access',
        targetTab: 'access',
      });
    }

    if (pendingCvReviewCount > 0) {
      items.push({
        id: 'pending-cvs',
        title: lang === 'bn' ? 'সিভি ও এনআইডি বাকি আছে' : 'CV & NID Updates Pending',
        meta:
          lang === 'bn'
            ? `${pendingCvReviewCount} জন কর্মীর ছবি/এনআইডি অসম্পূর্ণ`
            : `${pendingCvReviewCount} worker${pendingCvReviewCount > 1 ? 's' : ''} missing photo or NID scan`,
        kind: 'cv',
        targetTab: 'workforce',
      });
    }

    if (totalWorkforce > 0 && todayLoggedCount < totalWorkforce) {
      const remaining = totalWorkforce - todayLoggedCount;
      items.push({
        id: 'today-attendance',
        title: lang === 'bn' ? 'আজকের হাজিরা বাকি' : 'Daily Attendance Pending',
        meta:
          lang === 'bn'
            ? `${formatReadableDate(todayKey)}-এ ${remaining} জনের হাজিরা বাকি`
            : `${remaining} worker${remaining > 1 ? 's' : ''} not logged for ${formatReadableDate(todayKey)}`,
        kind: 'attendance',
        targetTab: 'attendance',
      });
    }

    const upcomingSchedules = [...(overview?.schedules ?? [])]
      .filter((s) => s.status !== 'Completed')
      .sort((a, b) => a.dateKey.localeCompare(b.dateKey))
      .slice(0, 3);

    for (const s of upcomingSchedules) {
      items.push({
        id: `schedule-${s.id}`,
        title: s.title,
        meta: `${formatReadableDate(s.dateKey)} · ${s.startTime} · ${s.lineOrBuyer}`,
        kind: 'schedule',
        targetTab: 'calendar',
      });
    }

    return items.slice(0, 4);
  }, [
    users,
    user?.role,
    lang,
    pendingCvReviewCount,
    totalWorkforce,
    todayLoggedCount,
    todayKey,
    overview?.schedules,
  ]);

  const primaryLineStroke = isDark ? '#E2C27A' : '#0B162C';
  const secondaryLineStroke = isDark ? '#38BDF8' : '#B8924A';
  const gridStroke = isDark ? '#1E335A' : '#EFECE4';
  const axisFill = isDark ? '#94A3B8' : '#64748B';

  return (
    <div className="space-y-5">
      {/* 4-Column KPI Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white dark:bg-[#0F1B33] border border-[#E6E0D4] dark:border-[#1E335A] rounded-xl p-4 sm:p-5 flex items-start gap-3">
          <div className="w-9 h-9 rounded-lg bg-[#F6F3EC] dark:bg-[#142341] border border-[#E6E0D4] dark:border-[#263C66] flex items-center justify-center shrink-0">
            <Users className="w-4 h-4 text-[#0B162C] dark:text-[#E2C27A]" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-300 truncate">
              {t('totalWorkers')}
            </p>
            <p className="text-xl sm:text-2xl font-mono tabular-nums font-semibold text-[#0B162C] dark:text-slate-100 mt-0.5">
              {loadingOverview ? '—' : totalWorkforce}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate tabular-nums">
              {activeWorkforce} {t('activeOnFloor')}
            </p>
          </div>
        </div>

        <div className="bg-white dark:bg-[#0F1B33] border border-[#E6E0D4] dark:border-[#1E335A] rounded-xl p-4 sm:p-5 flex items-start gap-3">
          <div className="w-9 h-9 rounded-lg bg-[#F6F3EC] dark:bg-[#142341] border border-[#E6E0D4] dark:border-[#263C66] flex items-center justify-center shrink-0">
            <ClipboardCheck className="w-4 h-4 text-[#0B162C] dark:text-[#E2C27A]" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-300 truncate">
              {t('presentToday')}
            </p>
            <div className="flex items-baseline gap-2 mt-0.5">
              <p className="text-xl sm:text-2xl font-mono tabular-nums font-semibold text-[#0B162C] dark:text-slate-100">
                {loadingOverview ? '—' : presentTodayCount}
              </p>
              {totalWorkforce > 0 && (
                <span className="text-xs font-mono tabular-nums text-emerald-700 dark:text-emerald-400 font-semibold">
                  {todayAttendancePct}%
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate tabular-nums">
              {todayLoggedCount} {t('loggedLabel')} · {attendanceStats.otHours.toFixed(1)}h {t('monthlyOt')}
            </p>
          </div>
        </div>

        <div className="bg-white dark:bg-[#0F1B33] border border-[#E6E0D4] dark:border-[#1E335A] rounded-xl p-4 sm:p-5 flex items-start gap-3">
          <div className="w-9 h-9 rounded-lg bg-[#F6F3EC] dark:bg-[#142341] border border-[#E6E0D4] dark:border-[#263C66] flex items-center justify-center shrink-0">
            <FileText className="w-4 h-4 text-[#0B162C] dark:text-[#E2C27A]" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-300 truncate">
              {t('cvsToReview')}
            </p>
            <p className="text-xl sm:text-2xl font-mono tabular-nums font-semibold text-[#0B162C] dark:text-slate-100 mt-0.5">
              {loadingOverview ? '—' : pendingCvReviewCount}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate tabular-nums">
              {totalWorkforce} {t('totalRecords')}
            </p>
          </div>
        </div>

        <div className="bg-white dark:bg-[#0F1B33] border border-[#E6E0D4] dark:border-[#1E335A] rounded-xl p-4 sm:p-5 flex items-start gap-3">
          <div className="w-9 h-9 rounded-lg bg-[#F6F3EC] dark:bg-[#142341] border border-[#E6E0D4] dark:border-[#263C66] flex items-center justify-center shrink-0">
            {user ? (
              <DollarSign className="w-4 h-4 text-[#9A7835] dark:text-[#E2C27A]" />
            ) : (
              <PackageCheck className="w-4 h-4 text-[#9A7835] dark:text-[#E2C27A]" />
            )}
          </div>
          <div className="min-w-0">
            <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-300 truncate">
              {user ? t('netAccountsBalance') : t('activeBuyerOrders')}
            </p>
            <p className="text-xl sm:text-2xl font-mono tabular-nums font-semibold text-[#0B162C] dark:text-slate-100 mt-0.5 truncate">
              {loadingOverview
                ? '—'
                : user
                  ? `৳${accountingSummary.net.toLocaleString()}`
                  : overview?.metrics.activeOrdersCount ?? 0}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate tabular-nums">
              {user
                ? `${accounting.length} ${t('ledgerEntries')}`
                : `${totalCompletedPcs.toLocaleString()} / ${totalTargetPcs.toLocaleString()} pcs (${avgEfficiencyPct}%)`}
            </p>
          </div>
        </div>
      </section>

      {/* Commercial Buyer Order CTA Banner & Executive Leadership Showcase */}
      <section className="bg-gradient-to-r from-[#0B162C] via-[#12213F] to-[#0B162C] text-white rounded-xl border border-[#C9A45C]/35 p-4 sm:p-6 shadow-xl relative overflow-hidden space-y-5">
        <div className="absolute top-0 right-0 w-96 h-96 bg-[#C9A45C]/5 rounded-full blur-3xl pointer-events-none" />

        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 relative z-10">
          <div className="space-y-1.5 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded bg-[#C9A45C]/20 border border-[#C9A45C]/40 text-[#EBDDC0] text-[11px] font-semibold uppercase tracking-wider">
              <Sparkles className="w-3.5 h-3.5 text-[#C9A45C]" />
              <span>{lang === 'bn' ? 'গার্মেন্টস অর্ডার ও বাণিজ্যিক স্যাম্পল' : 'Direct Garment Orders & Tech-Pack Samples'}</span>
            </div>
            <h2 className="text-lg sm:text-xl font-bold text-white tracking-tight">
              {lang === 'bn'
                ? 'হালিমা ফ্যাশন লিঃ এক্সপোর্ট কোয়ালিটি গার্মেন্টস ও স্যাম্পল বুকিং'
                : 'Halima Fashion Ltd. Garment Manufacturing & Sample Inquiries'}
            </h2>
            <p className="text-xs sm:text-sm text-slate-300">
              {lang === 'bn'
                ? 'গেঞ্জি/টি-শার্ট, পোলো শার্ট, প্যান্ট, শার্ট, জ্যাকেট ও হুডির আন্তর্জাতিক ও স্থানীয় বায়ারদের জন্য সরাসরি ফ্যাক্টরি বুকিং ও স্যাম্পল সুবিধা।'
                : 'Direct factory pricing for domestic & international buyers on T-Shirts, Polos, Pants, Jackets, Hoodies & Custom Garments with strict AQL compliance.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {onOpenBuyerOrderModal && (
              <button
                type="button"
                onClick={onOpenBuyerOrderModal}
                className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#C9A45C] hover:bg-[#B38F46] text-[#060D1A] font-bold text-xs sm:text-sm rounded-lg shadow-md transition-transform active:scale-95"
              >
                <ShoppingBag className="w-4 h-4" />
                <span>{lang === 'bn' ? 'বায়ার অর্ডার দিন' : 'Submit Buyer Order'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigateTab('feed')}
              className="inline-flex items-center gap-2 px-3.5 py-2.5 bg-white/10 hover:bg-white/20 text-[#EBDDC0] hover:text-white font-semibold text-xs sm:text-sm rounded-lg transition-colors border border-white/15"
            >
              <Award className="w-4 h-4 text-[#C9A45C]" />
              <span>{lang === 'bn' ? 'ফ্যাক্টরি ফিড' : 'Factory Feed'}</span>
            </button>
          </div>
        </div>

        {/* Executive Leadership & Owners Strip */}
        <div className="pt-4 border-t border-white/15 relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-[#C9A45C]/20 border border-[#C9A45C]/40 flex items-center justify-center shrink-0">
              <UserCheck className="w-4 h-4 text-[#C9A45C]" />
            </div>
            <div>
              <p className="text-xs font-bold text-white uppercase tracking-wider">
                {lang === 'bn' ? 'মালিক ও ব্যবস্থাপনা পরিচালকবৃন্দ (Executive Leadership)' : 'Executive Leadership & Managing Directors'}
              </p>
              <p className="text-[11px] text-slate-400">
                {lang === 'bn'
                  ? 'কোম্পানির শীর্ষ পরিচালনা পর্ষদ ও ব্যবস্থাপনা নেতৃত্ব'
                  : 'Board of Directors, Managing Directors & Corporate Leadership'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {owners.length > 0 ? (
              <div className="flex items-center -space-x-2 mr-2">
                {owners.slice(0, 5).map((owner) => (
                  <div
                    key={owner.id}
                    className="w-8 h-8 rounded-full border-2 border-[#0B162C] overflow-hidden bg-slate-700 shrink-0"
                    title={`${owner.fullName} (${owner.title})`}
                  >
                    {owner.photoUrl ? (
                      <img
                        src={owner.photoUrl}
                        alt={owner.fullName}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-[10px] font-bold text-[#EBDDC0] bg-[#142341]">
                        {getInitials(owner.fullName)}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            ) : null}

            <button
              type="button"
              onClick={() => onNavigateTab('owners')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white/10 hover:bg-white/20 text-[#EBDDC0] hover:text-white rounded-lg text-xs font-semibold transition-colors border border-white/15 whitespace-nowrap"
            >
              <span>{lang === 'bn' ? 'পরিচালক প্রোফাইল ও বায়োডাটা দেখুন' : 'View MD Directory & Bio'}</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </section>

      {/* Main 12-Column Executive Grid */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left 8 Columns: Trend + Quick Actions + Worker Directory */}
        <div className="lg:col-span-8 space-y-5">
          {/* Trend Chart Card */}
          <div className="bg-white dark:bg-[#0F1B33] border border-[#E6E0D4] dark:border-[#1E335A] rounded-xl p-4 sm:p-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
              <div>
                <h3 className="text-base font-semibold text-[#0B162C] dark:text-slate-100">
                  {effectiveChartMode === 'attendance'
                    ? t('attendanceTrend')
                    : t('productionTrend')}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-300">
                  {effectiveChartMode === 'attendance'
                    ? lang === 'bn'
                      ? 'MongoDB হাজিরা লগ থেকে দৈনিক উপস্থিতি বনাম অনুপস্থিতি অনুপাত'
                      : 'Daily present vs. absent/leave ratio from MongoDB attendance logs'
                    : lang === 'bn'
                      ? 'MongoDB অর্ডার থেকে লাইভ সেলাই দক্ষতা (%) এবং সমাপ্তি (%)'
                      : 'Live sewing efficiency (%) and completion (%) from MongoDB orders'}
                </p>
              </div>

              {attendanceStats.series.length > 0 && productionSeries.length > 0 && (
                <div className="inline-flex items-center gap-1 p-1 bg-[#F6F3EC] dark:bg-[#142341] rounded-lg self-start">
                  <button
                    type="button"
                    onClick={() => setChartMode('attendance')}
                    className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors whitespace-nowrap ${
                      effectiveChartMode === 'attendance'
                        ? 'bg-white dark:bg-[#C9A45C] text-[#0B162C] shadow-xs'
                        : 'text-slate-600 dark:text-slate-300 hover:text-[#0B162C] dark:hover:text-white'
                    }`}
                  >
                    {t('navAttendance')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setChartMode('production')}
                    className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors whitespace-nowrap ${
                      effectiveChartMode === 'production'
                        ? 'bg-white dark:bg-[#C9A45C] text-[#0B162C] shadow-xs'
                        : 'text-slate-600 dark:text-slate-300 hover:text-[#0B162C] dark:hover:text-white'
                    }`}
                  >
                    {t('navProduction')}
                  </button>
                </div>
              )}
            </div>

            {chartGeometry.pts.length === 0 ? (
              <div className="h-44 flex flex-col items-center justify-center gap-3 text-center px-4 bg-[#FAF8F4] dark:bg-[#142341] rounded-lg border border-[#E6E0D4] dark:border-[#263C66]">
                <p className="text-xs text-slate-600 dark:text-slate-300 max-w-sm">
                  {lang === 'bn'
                    ? 'এখনো MongoDB-তে হাজিরা বা উৎপাদনের কোনো লগ সংরক্ষিত হয়নি। বাস্তব কার্যক্রম যুক্ত করে গ্রাফ চালু করুন।'
                    : 'No attendance or production logs recorded in MongoDB yet. Start logging real factory operations to plot live trends.'}
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => onNavigateTab('attendance')}
                    className="px-3.5 py-2 text-xs font-semibold bg-[#0B162C] dark:bg-[#C9A45C] text-white dark:text-[#0B162C] rounded-lg hover:bg-[#132240] dark:hover:bg-[#E2C27A] transition-colors whitespace-nowrap"
                  >
                    {t('markAttendance')}
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigateTab('production')}
                    className="px-3.5 py-2 text-xs font-semibold bg-white dark:bg-[#0B1528] border border-[#E6E0D4] dark:border-[#263C66] text-[#0B162C] dark:text-slate-100 rounded-lg hover:border-[#B8924A] transition-colors whitespace-nowrap"
                  >
                    {t('navProduction')}
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="w-full overflow-x-auto">
                  <svg
                    viewBox={`0 0 ${chartGeometry.width} ${chartGeometry.height}`}
                    className="w-full min-w-[320px] h-44 sm:h-48"
                    role="img"
                    aria-label="Halima Fashion performance trend chart"
                  >
                    <defs>
                      <linearGradient id="hflAreaGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor={primaryLineStroke} stopOpacity="0.22" />
                        <stop offset="100%" stopColor={primaryLineStroke} stopOpacity="0.01" />
                      </linearGradient>
                    </defs>

                    {[0, 25, 50, 75, 100].map((pct) => {
                      const y =
                        chartGeometry.padY +
                        (chartGeometry.height - chartGeometry.padY * 2) * (1 - pct / 100);
                      return (
                        <g key={pct}>
                          <line
                            x1={chartGeometry.padX}
                            y1={y}
                            x2={chartGeometry.width - chartGeometry.padX}
                            y2={y}
                            stroke={gridStroke}
                            strokeWidth="1"
                          />
                          <text
                            x={4}
                            y={y + 3}
                            fill={axisFill}
                            fontSize="9"
                            fontFamily="JetBrains Mono, monospace"
                          >
                            {pct}%
                          </text>
                        </g>
                      );
                    })}

                    {chartGeometry.area1 && (
                      <path d={chartGeometry.area1} fill="url(#hflAreaGrad)" />
                    )}
                    {chartGeometry.line1 && (
                      <path
                        d={chartGeometry.line1}
                        fill="none"
                        stroke={primaryLineStroke}
                        strokeWidth="2.4"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    )}
                    {chartGeometry.line2 && (
                      <path
                        d={chartGeometry.line2}
                        fill="none"
                        stroke={secondaryLineStroke}
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    )}

                    {chartGeometry.pts.map((p, idx) => (
                      <g key={`${p.label}-${idx}`}>
                        <circle
                          cx={p.x}
                          cy={p.y1}
                          r="3.5"
                          fill={isDark ? '#0F1B33' : '#FFFFFF'}
                          stroke={primaryLineStroke}
                          strokeWidth="2.2"
                        >
                          <title>{`${p.label}: ${p.v1}%`}</title>
                        </circle>
                        <circle
                          cx={p.x}
                          cy={p.y2}
                          r="3"
                          fill={isDark ? '#0F1B33' : '#FFFFFF'}
                          stroke={secondaryLineStroke}
                          strokeWidth="1.8"
                        >
                          <title>{`${p.label}: ${p.v2}%`}</title>
                        </circle>
                        <text
                          x={p.x}
                          y={chartGeometry.height - 3}
                          textAnchor="middle"
                          fill={axisFill}
                          fontSize="9"
                        >
                          {p.label}
                        </text>
                      </g>
                    ))}
                  </svg>
                </div>

                <div className="flex items-center justify-center gap-6 text-[11px] text-slate-600 dark:text-slate-300 pt-1">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-3 h-0.5 bg-[#0B162C] dark:bg-[#E2C27A] inline-block" />
                    <span>
                      {effectiveChartMode === 'attendance'
                        ? lang === 'bn'
                          ? 'উপস্থিতির হার %'
                          : 'Present Rate %'
                        : lang === 'bn'
                          ? 'লাইন দক্ষতা %'
                          : 'Line Efficiency %'}
                    </span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-3 h-0.5 bg-[#B8924A] dark:bg-sky-400 inline-block" />
                    <span>
                      {effectiveChartMode === 'attendance'
                        ? lang === 'bn'
                          ? 'অনুপস্থিত / ছুটি %'
                          : 'Absent / Leave %'
                        : lang === 'bn'
                          ? 'অর্ডার সমাপ্তি %'
                          : 'Order Completion %'}
                    </span>
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Quick Actions Bar */}
          <div className="hidden sm:block bg-[#0B162C] dark:bg-[#0F1B33] dark:border dark:border-[#1E335A] text-white rounded-xl p-5">
            <p className="text-sm font-semibold text-white mb-3">{t('quickActions')}</p>
            <div className="grid grid-cols-3 gap-3">
              <button
                type="button"
                onClick={() => onNavigateTab('workforce')}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold bg-white dark:bg-[#142341] text-[#0B162C] dark:text-slate-100 rounded-lg hover:bg-[#FAF8F4] dark:hover:bg-[#1A2D52] transition-colors whitespace-nowrap"
              >
                <UserPlus className="w-4 h-4 text-[#0B162C] dark:text-[#E2C27A]" />
                <span>{t('addWorker')}</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigateTab('attendance')}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold bg-white dark:bg-[#142341] text-[#0B162C] dark:text-slate-100 rounded-lg hover:bg-[#FAF8F4] dark:hover:bg-[#1A2D52] transition-colors whitespace-nowrap"
              >
                <Calendar className="w-4 h-4 text-[#0B162C] dark:text-[#E2C27A]" />
                <span>{t('markAttendance')}</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigateTab('workforce')}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold bg-white dark:bg-[#142341] text-[#0B162C] dark:text-slate-100 rounded-lg hover:bg-[#FAF8F4] dark:hover:bg-[#1A2D52] transition-colors whitespace-nowrap"
              >
                <PencilLine className="w-4 h-4 text-[#0B162C] dark:text-[#E2C27A]" />
                <span>{t('updateCv')}</span>
              </button>
            </div>
          </div>

          {/* Mobile Quick Actions */}
          <div className="sm:hidden space-y-2.5">
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => onNavigateTab('workforce')}
                className="inline-flex items-center justify-center gap-2 px-3 py-3 text-xs font-semibold bg-[#0B162C] dark:bg-[#C9A45C] text-white dark:text-[#0B162C] rounded-xl hover:bg-[#132240] dark:hover:bg-[#E2C27A] transition-colors whitespace-nowrap"
              >
                <UserPlus className="w-4 h-4 text-[#C9A45C] dark:text-[#0B162C]" />
                <span>{t('addWorker')}</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigateTab('attendance')}
                className="inline-flex items-center justify-center gap-2 px-3 py-3 text-xs font-semibold bg-[#0B162C] dark:bg-[#C9A45C] text-white dark:text-[#0B162C] rounded-xl hover:bg-[#132240] dark:hover:bg-[#E2C27A] transition-colors whitespace-nowrap"
              >
                <Calendar className="w-4 h-4 text-[#C9A45C] dark:text-[#0B162C]" />
                <span>{t('markAttendance')}</span>
              </button>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('workforce')}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 text-xs font-semibold bg-white dark:bg-[#0F1B33] border border-[#E6E0D4] dark:border-[#1E335A] text-[#0B162C] dark:text-slate-100 rounded-xl hover:border-[#B8924A] transition-colors"
            >
              <PencilLine className="w-4 h-4 text-[#0B162C] dark:text-[#E2C27A]" />
              <span>{t('updateCv')}</span>
            </button>
          </div>

          {/* Worker Directory / Active Buyer Orders Card */}
          <div className="bg-white dark:bg-[#0F1B33] border border-[#E6E0D4] dark:border-[#1E335A] rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#EFECE4] dark:border-[#1E335A] flex items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-semibold text-[#0B162C] dark:text-slate-100">
                  {user ? t('workerDirectory') : t('productionSummary')}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-300">
                  {user
                    ? lang === 'bn'
                      ? 'MongoDB থেকে যাচাইকৃত কর্মীদের বায়োডাটা ও উপস্থিতির অবস্থা'
                      : 'Verified worker bio-data & attendance status from MongoDB'
                    : lang === 'bn'
                      ? 'রিয়েল-টাইম উৎপাদন অর্ডার ও কর্মী সারসংক্ষেপ'
                      : 'Real-time production orders and workforce overview'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigateTab(user ? 'workforce' : 'production')}
                className="text-xs font-semibold text-[#9A7835] dark:text-[#E2C27A] hover:text-[#0B162C] dark:hover:text-white whitespace-nowrap"
              >
                {t('viewAll')}
              </button>
            </div>

            {user ? (
              workers.length === 0 ? (
                <div className="p-8 text-center space-y-3">
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    {lang === 'bn'
                      ? 'MongoDB-তে এখনো কোনো কর্মীর প্রোফাইল সংরক্ষিত নেই।'
                      : 'No worker profiles saved in MongoDB yet.'}
                  </p>
                  {permissions?.canCreate && (
                    <button
                      type="button"
                      onClick={() => onNavigateTab('workforce')}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#0B162C] dark:bg-[#C9A45C] text-white dark:text-[#0B162C] rounded-lg hover:bg-[#132240] dark:hover:bg-[#E2C27A] transition-colors"
                    >
                      <UserPlus className="w-3.5 h-3.5 text-[#C9A45C] dark:text-[#0B162C]" />
                      <span>{t('addWorker')}</span>
                    </button>
                  )}
                </div>
              ) : (
                <>
                  {/* Mobile Worker Stack */}
                  <div className="sm:hidden divide-y divide-[#EFECE4] dark:divide-[#1E335A]">
                    {workers.slice(0, 5).map((w) => {
                      const todayStatus =
                        attendanceStats.todayStatusByWorkerId.get(w.id) ?? w.status;
                      return (
                        <button
                          key={w.id}
                          type="button"
                          onClick={() => onNavigateTab('workforce')}
                          className="w-full p-4 flex items-center justify-between gap-3 text-left hover:bg-[#FAF8F4]/70 dark:hover:bg-[#142341]"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-9 h-9 rounded-lg bg-[#F6F3EC] dark:bg-[#142341] border border-[#E6E0D4] dark:border-[#263C66] overflow-hidden flex items-center justify-center shrink-0">
                              {w.photoUrl ? (
                                <img
                                  src={w.photoUrl}
                                  alt={w.fullName}
                                  referrerPolicy="no-referrer"
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <span className="text-xs font-semibold text-[#0B162C] dark:text-[#E2C27A]">
                                  {getInitials(w.fullName)}
                                </span>
                              )}
                            </div>
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-[#0B162C] dark:text-slate-100 truncate">
                                {w.fullName}
                              </p>
                              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                                {w.department} · {w.designation}
                              </p>
                            </div>
                          </div>
                          <span
                            className={`text-xs font-semibold shrink-0 ${
                              todayStatus === 'Absent'
                                ? 'text-red-700 dark:text-red-400'
                                : todayStatus === 'Leave'
                                  ? 'text-amber-700 dark:text-amber-400'
                                  : 'text-emerald-700 dark:text-emerald-400'
                            }`}
                          >
                            {todayStatus}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Desktop Worker Directory Table */}
                  <div className="hidden sm:block overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-[#FAF8F4] dark:bg-[#142341] border-b border-[#EFECE4] dark:border-[#1E335A] text-[11px] font-semibold text-slate-500 dark:text-slate-300">
                          <th className="py-2.5 px-4">Name</th>
                          <th className="py-2.5 px-4">Department</th>
                          <th className="py-2.5 px-4">Designation</th>
                          <th className="py-2.5 px-4">Status</th>
                          <th className="py-2.5 px-4 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#EFECE4] dark:divide-[#1E335A]">
                        {workers.slice(0, 6).map((w) => {
                          const todayStatus =
                            attendanceStats.todayStatusByWorkerId.get(w.id) ?? w.status;
                          return (
                            <tr
                              key={w.id}
                              className="hover:bg-[#FAF8F4]/70 dark:hover:bg-[#142341]/70"
                            >
                              <td className="py-3 px-4">
                                <div className="flex items-center gap-2.5">
                                  <div className="w-8 h-8 rounded-lg bg-[#F6F3EC] dark:bg-[#142341] border border-[#E6E0D4] dark:border-[#263C66] overflow-hidden flex items-center justify-center shrink-0">
                                    {w.photoUrl ? (
                                      <img
                                        src={w.photoUrl}
                                        alt={w.fullName}
                                        referrerPolicy="no-referrer"
                                        className="w-full h-full object-cover"
                                      />
                                    ) : (
                                      <span className="text-[11px] font-semibold text-[#0B162C] dark:text-[#E2C27A]">
                                        {getInitials(w.fullName)}
                                      </span>
                                    )}
                                  </div>
                                  <div className="min-w-0">
                                    <p className="font-semibold text-[#0B162C] dark:text-slate-100 truncate">
                                      {w.fullName}
                                    </p>
                                    <p className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                                      {w.employeeId}
                                    </p>
                                  </div>
                                </div>
                              </td>
                              <td className="py-3 px-4 text-slate-700 dark:text-slate-200">
                                {w.department}
                              </td>
                              <td className="py-3 px-4 text-slate-600 dark:text-slate-300">
                                {w.designation}
                              </td>
                              <td className="py-3 px-4">
                                <span
                                  className={`font-semibold ${
                                    todayStatus === 'Absent'
                                      ? 'text-red-700 dark:text-red-400'
                                      : todayStatus === 'Leave'
                                        ? 'text-amber-700 dark:text-amber-400'
                                        : 'text-emerald-700 dark:text-emerald-400'
                                  }`}
                                >
                                  {todayStatus}
                                </span>
                              </td>
                              <td className="py-3 px-4 text-right">
                                <button
                                  type="button"
                                  onClick={() => onNavigateTab('workforce')}
                                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#0B162C] dark:text-[#E2C27A] hover:text-[#9A7835] dark:hover:text-white whitespace-nowrap"
                                >
                                  <span>{t('openCv')}</span>
                                  <ChevronRight className="w-3.5 h-3.5" />
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </>
              )
            ) : (overview?.orders ?? []).length > 0 ? (
              <>
                <div className="sm:hidden divide-y divide-[#EFECE4] dark:divide-[#1E335A]">
                  {(overview?.orders ?? []).slice(0, 5).map((o) => (
                    <div key={o.id} className="p-4 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#0B162C] dark:text-slate-100 truncate">
                          {o.buyerName}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          {o.poNumber} · {o.lineName} · {o.status}
                        </p>
                      </div>
                      <span className="text-xs font-mono tabular-nums font-semibold text-[#0B162C] dark:text-[#E2C27A] shrink-0">
                        {o.efficiencyPct}%
                      </span>
                    </div>
                  ))}
                </div>
                <div className="hidden sm:block overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-[#FAF8F4] dark:bg-[#142341] border-b border-[#EFECE4] dark:border-[#1E335A] text-[11px] font-semibold text-slate-500 dark:text-slate-300">
                        <th className="py-2.5 px-4">Buyer & PO</th>
                        <th className="py-2.5 px-4">Line</th>
                        <th className="py-2.5 px-4">Stage</th>
                        <th className="py-2.5 px-4 text-right">Output</th>
                        <th className="py-2.5 px-4 text-right">Shipment</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EFECE4] dark:divide-[#1E335A]">
                      {(overview?.orders ?? []).slice(0, 5).map((o) => (
                        <tr key={o.id} className="hover:bg-[#FAF8F4]/70 dark:hover:bg-[#142341]/70">
                          <td className="py-3 px-4">
                            <p className="font-semibold text-[#0B162C] dark:text-slate-100">
                              {o.buyerName}
                            </p>
                            <p className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                              {o.poNumber}
                            </p>
                          </td>
                          <td className="py-3 px-4 text-slate-700 dark:text-slate-200">{o.lineName}</td>
                          <td className="py-3 px-4 text-slate-700 dark:text-slate-200">{o.status}</td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums text-[#0B162C] dark:text-slate-100">
                            {o.completedQty.toLocaleString()} / {o.targetQty.toLocaleString()}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                            {formatReadableDate(o.shipmentDate)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            ) : (
              <div className="p-8 text-center space-y-3">
                <p className="text-xs text-slate-600 dark:text-slate-300 max-w-md mx-auto">
                  {lang === 'bn'
                    ? 'কর্মী তালিকা, সিভি এবং চলমান উৎপাদন অর্ডার দেখতে স্টাফ অ্যাকাউন্ট দিয়ে সাইন ইন করুন।'
                    : 'Sign in with your Halima Fashion Ltd. staff credentials to inspect the Worker Directory, CVs, and active production orders.'}
                </p>
                <button
                  type="button"
                  onClick={onOpenAuthModal}
                  className="px-4 py-2 text-xs font-semibold bg-[#0B162C] dark:bg-[#C9A45C] text-white dark:text-[#0B162C] rounded-lg hover:bg-[#132240] dark:hover:bg-[#E2C27A] transition-colors"
                >
                  {overview?.hasAdmin ? t('staffSignIn') : t('claimAdmin')}
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Right 4 Columns: Tasks & Alerts + Authorized Staff */}
        <div className="lg:col-span-4 space-y-5">
          <div className="bg-white dark:bg-[#0F1B33] border border-[#E6E0D4] dark:border-[#1E335A] border-t-2 border-t-[#C9A45C] rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#EFECE4] dark:border-[#1E335A]">
              <h3 className="text-base font-semibold text-[#0B162C] dark:text-slate-100">
                {t('tasksAndAlerts')}
              </h3>
              <span className="text-xs font-mono tabular-nums text-[#9A7835] dark:text-[#E2C27A]">
                {dynamicTasks.length} {t('activeCount')}
              </span>
            </div>

            {dynamicTasks.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-300 py-4 text-center">
                {t('noTasksRightNow')}
              </p>
            ) : (
              <div className="divide-y divide-[#EFECE4] dark:divide-[#1E335A]">
                {dynamicTasks.map((task) => (
                  <button
                    key={task.id}
                    type="button"
                    onClick={() => onNavigateTab(task.targetTab)}
                    className="w-full py-3 first:pt-1 last:pb-1 flex items-start gap-3 text-left hover:bg-[#FAF8F4]/80 dark:hover:bg-[#142341] rounded-lg px-1.5 transition-colors"
                  >
                    <div className="w-8 h-8 rounded-lg bg-[#FAF8F4] dark:bg-[#142341] border border-[#E6E0D4] dark:border-[#263C66] flex items-center justify-center shrink-0 mt-0.5">
                      {task.kind === 'cv' ? (
                        <FileText className="w-4 h-4 text-[#0B162C] dark:text-[#E2C27A]" />
                      ) : task.kind === 'attendance' ? (
                        <AlertTriangle className="w-4 h-4 text-[#9A7835] dark:text-[#E2C27A]" />
                      ) : task.kind === 'access' ? (
                        <Users className="w-4 h-4 text-[#0B162C] dark:text-[#E2C27A]" />
                      ) : (
                        <Calendar className="w-4 h-4 text-[#9A7835] dark:text-[#E2C27A]" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-[#0B162C] dark:text-slate-100 truncate">
                        {task.title}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                        {task.meta}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            )}

            <div className="space-y-2.5 pt-1">
              <button
                type="button"
                onClick={() => onNavigateTab('calendar')}
                className="w-full py-2.5 px-4 text-xs font-semibold bg-white dark:bg-[#142341] border border-[#0B162C] dark:border-[#263C66] text-[#0B162C] dark:text-slate-100 rounded-lg hover:bg-[#0B162C] hover:text-white dark:hover:bg-[#C9A45C] dark:hover:text-[#0B162C] transition-colors"
              >
                {t('viewAllTasks')}
              </button>
              <button
                type="button"
                onClick={() => onNavigateTab('workforce')}
                className="w-full text-center text-xs font-semibold text-[#9A7835] dark:text-[#E2C27A] hover:text-[#0B162C] dark:hover:text-white underline underline-offset-4 py-1"
              >
                {t('reviewPendingCvs')}
              </button>
            </div>
          </div>

          <div className="bg-white dark:bg-[#0F1B33] border border-[#E6E0D4] dark:border-[#1E335A] rounded-xl p-5 flex items-start gap-3.5">
            <div className="w-9 h-9 rounded-lg bg-[#FAF8F4] dark:bg-[#142341] border border-[#E6E0D4] dark:border-[#263C66] flex items-center justify-center shrink-0">
              <Lock className="w-4 h-4 text-[#0B162C] dark:text-[#E2C27A]" />
            </div>
            <div className="min-w-0 flex-1">
              <h4 className="text-sm font-semibold text-[#0B162C] dark:text-slate-100">
                {user ? `${t('authorizedStaff')}: ${user.fullName}` : t('authorizedStaff')}
              </h4>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                {user
                  ? user.role === 'admin'
                    ? 'Admin Role · Full create, update, user approval & delete control.'
                    : user.role === 'manager'
                      ? 'PM / GM / Staff · Add & update active (delete reserved for Admin).'
                      : 'Viewer Role · Read-only portal access.'
                  : t('roleRestrictedHint')}
              </p>
              {!user ? (
                <button
                  type="button"
                  onClick={onOpenAuthModal}
                  className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-[#0B162C] dark:text-[#E2C27A] hover:text-[#9A7835] dark:hover:text-white underline underline-offset-4"
                >
                  <span>{overview?.hasAdmin ? t('viewAccess') : t('claimAdminAccess')}</span>
                </button>
              ) : (
                user.role === 'admin' && (
                  <button
                    type="button"
                    onClick={() => onNavigateTab('access')}
                    className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-[#0B162C] dark:text-[#E2C27A] hover:text-[#9A7835] dark:hover:text-white underline underline-offset-4"
                  >
                    <span>{t('viewAccess')}</span>
                  </button>
                )
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Live Factory Calendar Directly Accessible Below Overview */}
      <section className="pt-2">
        <LiveCalendar
          schedules={overview?.schedules ?? []}
          shipmentMilestones={overview?.orders ?? []}
          permissions={permissions}
          onCreateSchedule={onCreateSchedule}
          onUpdateSchedule={onUpdateSchedule}
          onDeleteSchedule={onDeleteSchedule}
        />
      </section>
    </div>
  );
}
