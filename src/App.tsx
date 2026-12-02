import { useCallback, useEffect, useState } from 'react';
import {
  Award,
  Bell,
  Calendar,
  ClipboardCheck,
  DollarSign,
  Download,
  Factory,
  Home,
  Languages,
  LogOut,
  Menu,
  MessageCircle,
  Moon,
  MoreHorizontal,
  Package,
  Settings,
  Shield,
  ShoppingBag,
  Sun,
  UserCheck,
  Users,
} from 'lucide-react';
import { api, type AuthSessionResponse, type OverviewResponse } from './lib/api';
import { LanguageProvider, useLanguage, type Language } from './lib/i18n';
import {
  DEFAULT_FACTORY_SETTINGS,
  type AccountingEntry,
  type AttendanceRecord,
  type BuyerInquiry,
  type FactoryFeedPost,
  type FactorySettings,
  type OwnerProfile,
  type ProductionOrderItem,
  type QualityLogItem,
  type RolePermissions,
  type ScheduleEventItem,
  type UserAccount,
  type WorkerProfile,
} from './types/factory';
import { BrandLogo } from './components/BrandLogo';
import { CorporateLetterhead } from './components/CorporateLetterhead';
import {
  DashboardOverview,
  type DashboardTabTarget,
} from './components/DashboardOverview';
import { LiveCalendar } from './components/LiveCalendar';
import { AuthPanel } from './components/AuthPanel';
import { WorkforceDirectory } from './components/WorkforceDirectory';
import { ProductionOrders } from './components/ProductionOrders';
import { AccessControlView } from './components/AccessControlView';
import { AttendanceManager, type AttendanceEntryInput } from './components/AttendanceManager';
import { AccountingLedger, type AccountingEntryInput } from './components/AccountingLedger';
import { AdminSettingsView } from './components/AdminSettingsView';
import { OwnersDirectory } from './components/OwnersDirectory';
import { FactoryFeed } from './components/FactoryFeed';
import { BuyerOrderModal } from './components/BuyerOrderModal';
import { BuyerInquiriesAdminView } from './components/BuyerInquiriesAdminView';
import { ModalShell } from './components/ModalShell';

type ActiveTab = DashboardTabTarget;
type ThemeMode = 'light' | 'dark';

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

function getCurrentMonthKey(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

function getCurrentMonthRangeLabel(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth();
  const lastDay = new Date(y, m + 1, 0).getDate();
  const mon = MONTH_SHORT[m];
  return `1 ${mon} ${y} – ${lastDay} ${mon} ${y}`;
}

function escapeCsvCell(value: unknown): string {
  const text = String(value ?? '');
  return `"${text.replace(/"/g, '""')}"`;
}

function downloadCsvFile(filename: string, headers: string[], rows: unknown[][]) {
  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) => row.map(escapeCsvCell).join(',')),
  ];
  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function buildWhatsAppHref(num: string): string {
  const digits = num.replace(/\D/g, '');
  if (!digits) return '';
  return `https://wa.me/${digits.startsWith('0') ? `88${digits}` : digits}`;
}

const ROLE_DISPLAY: Record<UserAccount['role'], string> = {
  admin: 'Admin',
  manager: 'PM / GM / Staff',
  viewer: 'Viewer',
};

export default function App() {
  const [lang, setLang] = useState<Language>('en');

  return (
    <LanguageProvider lang={lang} setLang={setLang}>
      <AppContent />
    </LanguageProvider>
  );
}

function AppContent() {
  const { lang, toggleLang, t } = useLanguage();
  const [theme, setTheme] = useState<ThemeMode>('light');
  const [activeTab, setActiveTab] = useState<ActiveTab>('overview');
  const [overview, setOverview] = useState<OverviewResponse | null>(null);
  const [settings, setSettings] = useState<FactorySettings>(DEFAULT_FACTORY_SETTINGS);
  const [loadingOverview, setLoadingOverview] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Session held strictly in React memory (never persisted in localStorage/sessionStorage)
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<UserAccount | null>(null);
  const [permissions, setPermissions] = useState<RolePermissions | null>(null);

  const [workers, setWorkers] = useState<WorkerProfile[]>([]);
  const [orders, setOrders] = useState<ProductionOrderItem[]>([]);
  const [qualityLogs, setQualityLogs] = useState<QualityLogItem[]>([]);
  const [users, setUsers] = useState<UserAccount[]>([]);
  const [attendanceMonthKey, setAttendanceMonthKey] = useState<string>(() => getCurrentMonthKey());
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [accounting, setAccounting] = useState<AccountingEntry[]>([]);
  const [owners, setOwners] = useState<OwnerProfile[]>([]);
  const [feedPosts, setFeedPosts] = useState<FactoryFeedPost[]>([]);
  const [buyerInquiries, setBuyerInquiries] = useState<BuyerInquiry[]>([]);
  const [buyerOrderModalOpen, setBuyerOrderModalOpen] = useState(false);
  const [loadingAttendance, setLoadingAttendance] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Sync Tailwind dark mode class cleanly on document root
  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.classList.toggle('dark', theme === 'dark');
    }
  }, [theme]);

  const loadOverview = useCallback(async (retry = false) => {
    try {
      setError(null);
      const [data, ownersRes, feedRes] = await Promise.all([
        api.getOverview(retry),
        api.listOwners().catch(() => ({ owners: [] })),
        api.listFeedPosts().catch(() => ({ posts: [] })),
      ]);
      setOverview(data);
      if (data.settings) {
        setSettings(data.settings);
      }
      setOwners(ownersRes.owners || []);
      setFeedPosts(feedRes.posts || []);
    } catch (err: any) {
      setError(err?.message || 'Unable to connect to Halima Fashion Ltd. portal.');
    } finally {
      setLoadingOverview(false);
    }
  }, []);

  const loadProtectedData = useCallback(
    async (activeToken: string, activeUser: UserAccount, monthKeyOverride?: string) => {
      const targetMonth = monthKeyOverride ?? attendanceMonthKey;
      const [workersRes, ordersRes, qualityRes, attendanceRes, accountingRes] = await Promise.all([
        api.listWorkers(activeToken),
        api.listOrders(activeToken),
        api.listQualityLogs(activeToken),
        api.listAttendance(activeToken, targetMonth),
        api.listAccounting(activeToken),
      ]);
      setWorkers(workersRes.workers);
      setOrders(ordersRes.orders);
      setQualityLogs(qualityRes.logs);
      setAttendance(attendanceRes.records);
      setAccounting(accountingRes.entries);
      if (activeUser.role === 'admin') {
        const [usersRes, inqRes, adminOwnersRes] = await Promise.all([
          api.listUsers(activeToken),
          api.listBuyerInquiries(activeToken).catch(() => ({ inquiries: [] })),
          api.listOwners(activeToken).catch(() => ({ owners: [] })),
        ]);
        setUsers(usersRes.users);
        setBuyerInquiries(inqRes.inquiries || []);
        if (adminOwnersRes.owners?.length) {
          setOwners(adminOwnersRes.owners);
        }
      } else {
        setUsers([]);
        setBuyerInquiries([]);
      }
    },
    [attendanceMonthKey]
  );

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  async function handleAuthenticated(session: AuthSessionResponse) {
    setToken(session.token);
    setUser(session.user);
    setPermissions(session.permissions);
    setAuthModalOpen(false);
    await Promise.all([loadOverview(), loadProtectedData(session.token, session.user)]);
  }

  function handleSignOut() {
    setToken(null);
    setUser(null);
    setPermissions(null);
    setWorkers([]);
    setOrders([]);
    setQualityLogs([]);
    setUsers([]);
    setAttendance([]);
    setAccounting([]);
    setBuyerInquiries([]);
    setOwners((prev) =>
      prev.map(({ sharePercentage: _s, nidOrTinNumber: _n, ...publicOwner }) => publicOwner)
    );
    if (activeTab === 'access' || activeTab === 'settings' || activeTab === 'buyerInquiries') {
      setActiveTab('overview');
    }
  }

  function selectTab(next: ActiveTab) {
    setActiveTab(next);
    setMobileMenuOpen(false);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  function handleExportActiveReport() {
    if (activeTab === 'accounting' && accounting.length > 0) {
      downloadCsvFile(
        `halima-accounts-${attendanceMonthKey}.csv`,
        ['Date', 'Type', 'Title', 'Category', 'Amount (BDT)', 'Notes'],
        accounting.map((e) => [e.dateKey, e.type, e.title, e.category, e.amountBdt, e.notes])
      );
      return;
    }
    if (activeTab === 'attendance' && attendance.length > 0) {
      downloadCsvFile(
        `halima-attendance-${attendanceMonthKey}.csv`,
        ['Date', 'Employee ID', 'Name', 'Designation', 'Category', 'Status', 'Overtime Hours', 'Notes'],
        attendance.map((a) => [
          a.dateKey,
          a.employeeId,
          a.workerName,
          a.designation,
          a.salaryCategory,
          a.status,
          a.overtimeHours,
          a.notes,
        ])
      );
      return;
    }
    if ((activeTab === 'workforce' || activeTab === 'overview') && user && workers.length > 0) {
      downloadCsvFile(
        `halima-workers-${new Date().toISOString().slice(0, 10)}.csv`,
        ['Employee ID', 'Full Name', 'Designation', 'Department', 'Line', 'Category', 'Phone', 'Wage (BDT)', 'Status'],
        workers.map((w) => [
          w.employeeId,
          w.fullName,
          w.designation,
          w.department,
          w.lineAssignment,
          w.salaryCategory,
          w.phone,
          w.monthlyWageBdt,
          w.status,
        ])
      );
      return;
    }
    if (orders.length > 0 || (overview?.orders.length ?? 0) > 0) {
      const list = orders.length > 0 ? orders : overview?.orders ?? [];
      downloadCsvFile(
        `halima-orders-${new Date().toISOString().slice(0, 10)}.csv`,
        ['PO Number', 'Buyer', 'Style', 'Line', 'Target Qty', 'Completed Qty', 'Efficiency %', 'Shipment Date', 'Status'],
        list.map((o) => [
          o.poNumber,
          o.buyerName,
          o.styleName,
          o.lineName,
          o.targetQty,
          o.completedQty,
          o.efficiencyPct,
          o.shipmentDate,
          o.status,
        ])
      );
      return;
    }
    if (typeof window !== 'undefined') {
      window.print();
    }
  }

  // Admin Settings handler
  async function handleSaveSettings(patch: Partial<FactorySettings>) {
    if (!token) return;
    const res = await api.updateSettings(token, patch);
    setSettings(res.settings);
    await loadOverview();
  }

  // Calendar CRUD handlers
  async function handleCreateSchedule(
    data: Omit<ScheduleEventItem, 'id' | 'createdAt' | 'updatedAt'>
  ) {
    if (!token) return;
    await api.createSchedule(token, data);
    await loadOverview();
  }

  async function handleUpdateSchedule(
    id: string,
    patch: Partial<Omit<ScheduleEventItem, 'id' | 'createdAt' | 'updatedAt'>>
  ) {
    if (!token) return;
    await api.updateSchedule(token, id, patch);
    await loadOverview();
  }

  async function handleDeleteSchedule(id: string) {
    if (!token) return;
    await api.deleteSchedule(token, id);
    await loadOverview();
  }

  // Workforce CRUD handlers
  async function handleCreateWorker(
    data: Omit<WorkerProfile, 'id' | 'createdAt' | 'updatedAt'>
  ) {
    if (!token || !user) return;
    await api.createWorker(token, data);
    await Promise.all([loadOverview(), loadProtectedData(token, user)]);
  }

  async function handleUpdateWorker(
    id: string,
    patch: Partial<Omit<WorkerProfile, 'id' | 'createdAt' | 'updatedAt'>>
  ) {
    if (!token || !user) return;
    await api.updateWorker(token, id, patch);
    await Promise.all([loadOverview(), loadProtectedData(token, user)]);
  }

  async function handleDeleteWorker(id: string) {
    if (!token || !user) return;
    await api.deleteWorker(token, id);
    await Promise.all([loadOverview(), loadProtectedData(token, user)]);
  }

  // Orders CRUD handlers
  async function handleCreateOrder(
    data: Omit<ProductionOrderItem, 'id' | 'createdAt' | 'updatedAt'>
  ) {
    if (!token || !user) return;
    await api.createOrder(token, data);
    await Promise.all([loadOverview(), loadProtectedData(token, user)]);
  }

  async function handleUpdateOrder(
    id: string,
    patch: Partial<Omit<ProductionOrderItem, 'id' | 'createdAt' | 'updatedAt'>>
  ) {
    if (!token || !user) return;
    await api.updateOrder(token, id, patch);
    await Promise.all([loadOverview(), loadProtectedData(token, user)]);
  }

  async function handleDeleteOrder(id: string) {
    if (!token || !user) return;
    await api.deleteOrder(token, id);
    await Promise.all([loadOverview(), loadProtectedData(token, user)]);
  }

  // Quality Inspection Logs CRUD handlers
  async function handleCreateQualityLog(
    data: Omit<QualityLogItem, 'id' | 'createdAt' | 'updatedAt'>
  ) {
    if (!token || !user) return;
    await api.createQualityLog(token, data);
    const res = await api.listQualityLogs(token);
    setQualityLogs(res.logs);
  }

  async function handleUpdateQualityLog(
    id: string,
    patch: Partial<Omit<QualityLogItem, 'id' | 'createdAt' | 'updatedAt'>>
  ) {
    if (!token || !user) return;
    await api.updateQualityLog(token, id, patch);
    const res = await api.listQualityLogs(token);
    setQualityLogs(res.logs);
  }

  async function handleDeleteQualityLog(id: string) {
    if (!token || !user) return;
    await api.deleteQualityLog(token, id);
    const res = await api.listQualityLogs(token);
    setQualityLogs(res.logs);
  }

  // Admin Users handlers
  async function handleCreateUser(body: Parameters<typeof api.createUser>[1]) {
    if (!token || !user) return;
    await api.createUser(token, body);
    await loadProtectedData(token, user);
  }

  async function handleUpdateUser(
    id: string,
    patch: Parameters<typeof api.updateUser>[2]
  ) {
    if (!token || !user) return;
    await api.updateUser(token, id, patch);
    await loadProtectedData(token, user);
  }

  async function handleDeleteUser(id: string) {
    if (!token || !user) return;
    await api.deleteUser(token, id);
    await loadProtectedData(token, user);
  }

  // Attendance & Overtime handlers
  async function handleChangeAttendanceMonth(nextMonthKey: string) {
    setAttendanceMonthKey(nextMonthKey);
    if (!token) return;
    setLoadingAttendance(true);
    try {
      const res = await api.listAttendance(token, nextMonthKey);
      setAttendance(res.records);
    } finally {
      setLoadingAttendance(false);
    }
  }

  async function handleUpsertAttendance(entry: AttendanceEntryInput) {
    if (!token) return;
    await api.upsertAttendance(token, entry);
    const res = await api.listAttendance(token, attendanceMonthKey);
    setAttendance(res.records);
    await loadOverview();
  }

  async function handleBulkUpsertAttendance(entries: AttendanceEntryInput[]) {
    if (!token) return;
    await api.bulkUpsertAttendance(token, entries);
    const res = await api.listAttendance(token, attendanceMonthKey);
    setAttendance(res.records);
    await loadOverview();
  }

  async function handleDeleteAttendance(id: string) {
    if (!token) return;
    await api.deleteAttendance(token, id);
    const res = await api.listAttendance(token, attendanceMonthKey);
    setAttendance(res.records);
    await loadOverview();
  }

  // Company Income & Expense Accounting handlers
  async function handleCreateAccounting(data: AccountingEntryInput) {
    if (!token) return;
    await api.createAccounting(token, data);
    const res = await api.listAccounting(token);
    setAccounting(res.entries);
  }

  async function handleUpdateAccounting(id: string, patch: Partial<AccountingEntryInput>) {
    if (!token) return;
    await api.updateAccounting(token, id, patch);
    const res = await api.listAccounting(token);
    setAccounting(res.entries);
  }

  async function handleDeleteAccounting(id: string) {
    if (!token) return;
    await api.deleteAccounting(token, id);
    const res = await api.listAccounting(token);
    setAccounting(res.entries);
  }

  // Managing Directors / Owners handlers
  async function handleCreateOwner(
    data: Omit<OwnerProfile, 'id' | 'createdAt' | 'updatedAt' | 'createdBy' | 'updatedBy'>
  ) {
    if (!token) return;
    await api.createOwner(token, data);
    const res = await api.listOwners(token);
    setOwners(res.owners);
  }

  async function handleUpdateOwner(
    id: string,
    patch: Partial<Omit<OwnerProfile, 'id' | 'createdAt' | 'updatedAt' | 'createdBy' | 'updatedBy'>>
  ) {
    if (!token) return;
    await api.updateOwner(token, id, patch);
    const res = await api.listOwners(token);
    setOwners(res.owners);
  }

  async function handleDeleteOwner(id: string) {
    if (!token) return;
    await api.deleteOwner(token, id);
    const res = await api.listOwners(token);
    setOwners(res.owners);
  }

  // Factory Feed handlers
  async function handleCreateFeedPost(
    data: Omit<
      FactoryFeedPost,
      | 'id'
      | 'createdAt'
      | 'updatedAt'
      | 'createdBy'
      | 'updatedBy'
      | 'likesCount'
      | 'celebrationsCount'
      | 'authorName'
      | 'authorRole'
    >
  ) {
    if (!token) return;
    await api.createFeedPost(token, data);
    const res = await api.listFeedPosts();
    setFeedPosts(res.posts);
  }

  async function handleUpdateFeedPost(
    id: string,
    patch: Partial<
      Omit<FactoryFeedPost, 'id' | 'createdAt' | 'updatedAt' | 'createdBy' | 'updatedBy'>
    >
  ) {
    if (!token) return;
    await api.updateFeedPost(token, id, patch);
    const res = await api.listFeedPosts();
    setFeedPosts(res.posts);
  }

  async function handleDeleteFeedPost(id: string) {
    if (!token) return;
    await api.deleteFeedPost(token, id);
    const res = await api.listFeedPosts();
    setFeedPosts(res.posts);
  }

  async function handleLikeFeedPost(id: string) {
    const res = await api.likeFeedPost(id);
    setFeedPosts((prev) =>
      prev.map((p) => (p.id === id ? { ...p, likesCount: res.likesCount } : p))
    );
  }

  async function handleCelebrateFeedPost(id: string) {
    const res = await api.celebrateFeedPost(id);
    setFeedPosts((prev) =>
      prev.map((p) => (p.id === id ? { ...p, celebrationsCount: res.celebrationsCount } : p))
    );
  }

  // Buyer Inquiries handlers (Admin Only)
  async function handleUpdateBuyerInquiry(
    id: string,
    patch: Partial<Omit<BuyerInquiry, 'id' | 'createdAt' | 'updatedAt' | 'inquiryNumber'>>
  ) {
    if (!token) return;
    await api.updateBuyerInquiry(token, id, patch);
    const res = await api.listBuyerInquiries(token);
    setBuyerInquiries(res.inquiries);
  }

  async function handleDeleteBuyerInquiry(id: string) {
    if (!token) return;
    await api.deleteBuyerInquiry(token, id);
    const res = await api.listBuyerInquiries(token);
    setBuyerInquiries(res.inquiries);
  }

  const TAB_TITLES: Record<ActiveTab, { title: string; subtitle: string }> = {
    overview: { title: t('titleOverview'), subtitle: t('subOverview') },
    owners: { title: t('titleOwners'), subtitle: t('subOwners') },
    feed: { title: t('titleFeed'), subtitle: t('subFeed') },
    workforce: { title: t('titleWorkforce'), subtitle: t('subWorkforce') },
    attendance: { title: t('titleAttendance'), subtitle: t('subAttendance') },
    accounting: { title: t('titleAccounting'), subtitle: t('subAccounting') },
    production: { title: t('titleProduction'), subtitle: t('subProduction') },
    calendar: { title: t('titleCalendar'), subtitle: t('subCalendar') },
    buyerInquiries: { title: t('titleBuyerInquiries'), subtitle: t('subBuyerInquiries') },
    access: { title: t('titleAccess'), subtitle: t('subAccess') },
    settings: { title: t('titleSettings'), subtitle: t('subSettings') },
  };

  const sidebarItems: Array<{
    id: ActiveTab;
    label: string;
    icon: typeof Home;
  }> = [
    { id: 'overview', label: t('navOverview'), icon: Home },
    { id: 'owners', label: t('navOwners'), icon: UserCheck },
    { id: 'feed', label: t('navFeed'), icon: Award },
    { id: 'workforce', label: t('navWorkforce'), icon: Users },
    { id: 'attendance', label: t('navAttendance'), icon: ClipboardCheck },
    { id: 'accounting', label: t('navAccounting'), icon: DollarSign },
    { id: 'production', label: t('navProduction'), icon: Package },
    { id: 'calendar', label: t('navCalendar'), icon: Calendar },
    ...(user?.role === 'admin'
      ? [
          { id: 'buyerInquiries' as const, label: t('navBuyerInquiries'), icon: ShoppingBag },
          { id: 'access' as const, label: t('navAccess'), icon: Shield },
          { id: 'settings' as const, label: t('navSettings'), icon: Settings },
        ]
      : []),
  ];

  const activeHeaderMeta = TAB_TITLES[activeTab];
  const monthRangeLabel = getCurrentMonthRangeLabel();
  const pendingAlertsCount =
    (overview?.metrics.pendingCvReviewCount ?? 0) +
    (overview?.schedules.filter((s) => s.status !== 'Completed').length ?? 0);
  const waHref = buildWhatsAppHref(settings.whatsappNumber);

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-[#F6F3EC] dark:bg-[#081020] text-[#0B162C] dark:text-slate-100 overflow-x-hidden transition-colors">
      {/* Desktop Dark Navy Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 bg-[#0B162C] text-white sticky top-0 h-screen border-r border-[#1E3258] no-print">
        <div className="px-5 py-5 border-b border-white/10">
          <button
            type="button"
            onClick={() => selectTab('overview')}
            className="flex items-center gap-3 text-left w-full"
          >
            <BrandLogo size="md" framed />
            <div className="min-w-0">
              <p className="font-display text-lg font-semibold leading-tight text-white truncate">
                {settings.companyName}
              </p>
              <p className="text-[11px] text-[#C9A45C] truncate">{settings.tagline}</p>
            </div>
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {sidebarItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => selectTab(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-sm rounded-lg transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-[#17284A] text-[#EBDDC0] font-semibold'
                    : 'text-slate-300 hover:bg-white/5 hover:text-white font-medium'
                }`}
              >
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    isActive ? 'text-[#C9A45C]' : 'text-slate-400'
                  }`}
                />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Corporate Footer & Auth Block inside Sidebar */}
        <div className="p-4 border-t border-white/10 space-y-3 text-xs">
          <div className="space-y-1 text-slate-300">
            <p className="font-semibold text-white">{settings.managerName}</p>
            <p className="text-[11px] text-[#C9A45C]">
              {settings.managerTitle} · {settings.address}
            </p>
            <p className="text-[11px] font-mono tabular-nums text-slate-400">
              {settings.phones.join(' / ')}
            </p>
            {waHref && (
              <a
                href={waHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-[11px] text-emerald-400 hover:underline font-medium"
              >
                <MessageCircle className="w-3 h-3" />
                <span>WhatsApp: {settings.whatsappNumber}</span>
              </a>
            )}
          </div>

          {user ? (
            <div className="pt-2 border-t border-white/10 space-y-2">
              <div>
                <p className="text-xs font-semibold text-white truncate">{user.fullName}</p>
                <p className="text-[11px] text-[#C9A45C]">{ROLE_DISPLAY[user.role]}</p>
              </div>
              <button
                type="button"
                onClick={handleSignOut}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold bg-white/10 hover:bg-white/20 text-white rounded-lg transition-colors"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>{t('signOut')}</span>
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setAuthModalOpen(true)}
              className="w-full py-2.5 px-3 text-xs font-semibold bg-[#B8924A] text-[#0B162C] rounded-lg hover:bg-[#C9A45C] transition-colors"
            >
              {overview?.hasAdmin ? t('staffSignIn') : `${t('claimAdmin')} / ${t('signIn')}`}
            </button>
          )}
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Mobile Top Bar */}
        <header className="lg:hidden sticky top-0 z-40 bg-[#FAF8F4] dark:bg-[#0D172B] text-[#0B162C] dark:text-slate-100 h-14 px-3 flex items-center justify-between gap-2 border-b border-[#E6E0D4] dark:border-[#1E3258] no-print">
          <button
            type="button"
            onClick={() => selectTab('overview')}
            className="flex items-center gap-2 min-w-0 text-left"
          >
            <BrandLogo size="sm" framed={false} />
            <div className="min-w-0">
              <p className="font-display text-[15px] font-semibold leading-tight text-[#0B162C] dark:text-slate-100 truncate">
                {settings.companyName}
              </p>
              <p className="hidden sm:block text-[10px] text-slate-500 dark:text-slate-400 leading-tight truncate">
                {settings.tagline}
              </p>
            </div>
          </button>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setBuyerOrderModalOpen(true)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-bold bg-[#C9A45C] hover:bg-[#B38F46] text-[#060D1A] rounded-lg shadow-xs whitespace-nowrap shrink-0"
            >
              <ShoppingBag className="w-3.5 h-3.5" />
              <span>{t('buyerOrderBtn')}</span>
            </button>

            <button
              type="button"
              onClick={toggleLang}
              aria-label="Switch Language"
              className="px-2 py-1.5 text-[11px] font-semibold bg-white dark:bg-[#142341] border border-[#E6E0D4] dark:border-[#263C66] text-[#0B162C] dark:text-slate-100 rounded-lg whitespace-nowrap shrink-0"
            >
              {lang === 'en' ? 'বাং' : 'EN'}
            </button>

            <button
              type="button"
              onClick={() => setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))}
              aria-label={theme === 'light' ? 'Switch to Dark Mode' : 'Switch to Light Mode'}
              className="p-1.5 bg-white dark:bg-[#142341] border border-[#E6E0D4] dark:border-[#263C66] text-[#0B162C] dark:text-[#E2C27A] rounded-lg shrink-0"
            >
              {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            </button>

            {user ? (
              <button
                type="button"
                onClick={handleSignOut}
                aria-label={t('signOut')}
                className="px-2 py-1.5 text-[11px] font-semibold bg-white dark:bg-[#142341] border border-[#E6E0D4] dark:border-[#263C66] text-[#0B162C] dark:text-slate-100 rounded-lg whitespace-nowrap shrink-0"
              >
                {t('signOut')}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className="px-2.5 py-1.5 text-[11px] font-semibold bg-[#0B162C] dark:bg-[#C9A45C] text-white dark:text-[#0B162C] rounded-lg whitespace-nowrap shrink-0"
              >
                {t('signIn')}
              </button>
            )}

            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="p-1.5 text-[#0B162C] dark:text-slate-100 hover:bg-[#EFECE4] dark:hover:bg-[#17284A] rounded-lg shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>
          </div>
        </header>

        {/* Desktop Workspace Header Bar */}
        <header className="hidden lg:block bg-[#FAF8F4] dark:bg-[#0D172B] border-b border-[#E6E0D4] dark:border-[#1E3258] px-6 xl:px-8 py-4 no-print">
          <div className="flex items-start justify-between gap-6">
            <div className="min-w-0">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {t('welcomeBack')}, {user ? user.fullName : settings.companyName}
              </p>
              <h1 className="font-display text-3xl xl:text-[34px] font-semibold tracking-tight text-[#0B162C] dark:text-slate-100 leading-tight mt-0.5 truncate">
                {activeHeaderMeta.title}
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                {activeHeaderMeta.subtitle}
              </p>
            </div>

            <div className="flex flex-col items-end gap-3 shrink-0">
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setBuyerOrderModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold bg-[#C9A45C] hover:bg-[#B38F46] text-[#060D1A] rounded-lg shadow-xs whitespace-nowrap transition-transform active:scale-95"
                >
                  <ShoppingBag className="w-3.5 h-3.5" />
                  <span>{t('buyerOrderBtn')}</span>
                </button>

                <button
                  type="button"
                  onClick={toggleLang}
                  aria-label="Toggle Language"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-white dark:bg-[#142341] border border-[#E6E0D4] dark:border-[#263C66] text-[#0B162C] dark:text-slate-100 rounded-lg hover:border-[#B8924A] dark:hover:border-[#C9A45C] transition-colors whitespace-nowrap shrink-0"
                >
                  <Languages className="w-3.5 h-3.5 text-[#9A7835] dark:text-[#E2C27A]" />
                  <span>{lang === 'en' ? 'EN / বাং' : 'বাং / EN'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))}
                  aria-label={theme === 'light' ? 'Switch to Dark Mode' : 'Switch to Light Mode'}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-white dark:bg-[#142341] border border-[#E6E0D4] dark:border-[#263C66] text-[#0B162C] dark:text-slate-100 rounded-lg hover:border-[#B8924A] dark:hover:border-[#C9A45C] transition-colors whitespace-nowrap shrink-0"
                >
                  {theme === 'light' ? (
                    <>
                      <Moon className="w-3.5 h-3.5 text-[#9A7835]" />
                      <span>{t('darkMode')}</span>
                    </>
                  ) : (
                    <>
                      <Sun className="w-3.5 h-3.5 text-[#E2C27A]" />
                      <span>{t('lightMode')}</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => selectTab('calendar')}
                  aria-label="Open factory calendar and tasks"
                  className="relative p-2 rounded-lg text-[#0B162C] dark:text-slate-200 hover:bg-[#EFECE4] dark:hover:bg-[#142341] transition-colors"
                >
                  <Bell className="w-4 h-4" />
                  {pendingAlertsCount > 0 && (
                    <span className="sr-only">{pendingAlertsCount} active items</span>
                  )}
                </button>

                <div className="flex items-center gap-2.5 pl-1">
                  <BrandLogo size="sm" framed={false} />
                  <div>
                    <p className="font-display text-base font-semibold text-[#0B162C] dark:text-slate-100 leading-tight">
                      {settings.companyName}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-tight">
                      {user ? `${user.fullName} · ${ROLE_DISPLAY[user.role]}` : settings.tagline}
                    </p>
                  </div>
                </div>

                {user ? (
                  <button
                    type="button"
                    onClick={handleSignOut}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-white dark:bg-[#142341] border border-[#E6E0D4] dark:border-[#263C66] text-[#0B162C] dark:text-slate-100 rounded-lg hover:border-[#B8924A] dark:hover:border-[#C9A45C] transition-colors whitespace-nowrap shrink-0"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>{t('signOut')}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setAuthModalOpen(true)}
                    className="px-3.5 py-1.5 text-xs font-semibold bg-[#0B162C] dark:bg-[#C9A45C] text-white dark:text-[#0B162C] rounded-lg hover:bg-[#132240] dark:hover:bg-[#DEC07D] transition-colors whitespace-nowrap shrink-0"
                  >
                    {overview?.hasAdmin ? t('staffSignIn') : t('claimAdmin')}
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => selectTab('calendar')}
                  className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium bg-white dark:bg-[#142341] border border-[#E6E0D4] dark:border-[#263C66] text-[#0B162C] dark:text-slate-100 rounded-lg hover:border-[#B8924A] dark:hover:border-[#C9A45C] transition-colors whitespace-nowrap tabular-nums"
                >
                  <Calendar className="w-3.5 h-3.5 text-[#9A7835] dark:text-[#E2C27A]" />
                  <span>{monthRangeLabel}</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportActiveReport}
                  className="inline-flex items-center gap-2 px-3.5 py-1.5 text-xs font-semibold bg-[#0B162C] dark:bg-[#C9A45C] text-white dark:text-[#0B162C] rounded-lg hover:bg-[#132240] dark:hover:bg-[#DEC07D] transition-colors whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5 text-[#C9A45C] dark:text-[#0B162C]" />
                  <span>{t('exportBtn')}</span>
                </button>
              </div>
            </div>
          </div>
        </header>

        {/* Mobile Context Heading */}
        <div className="lg:hidden px-3.5 pt-4 pb-1 no-print">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {t('welcomeBack')}, {user ? user.fullName : settings.companyName}
          </p>
          <h1 className="font-display text-2xl font-semibold text-[#0B162C] dark:text-slate-100 leading-tight mt-0.5">
            {activeHeaderMeta.title}
          </h1>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
            {monthRangeLabel} · {settings.address}
          </p>
        </div>

        {/* Main Content Viewport */}
        <main className="flex-1 max-w-7xl w-full mx-auto px-3.5 sm:px-6 lg:px-8 pt-3 sm:pt-5 pb-24 lg:pb-10 space-y-5">
          {/* Corporate Contact Ribbon */}
          <CorporateLetterhead variant="banner" settings={settings} />

          {overview?.storageWarning && (
            <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 no-print">
              <div>
                <span className="font-semibold">{t('dbNotice')}</span>{' '}
                {overview.storageWarning}
              </div>
              <button
                type="button"
                onClick={() => void loadOverview(true)}
                className="px-3 py-1.5 text-[11px] font-semibold bg-white dark:bg-[#142341] border border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-100 rounded-lg hover:border-[#B8924A] transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
              >
                {t('retryDb')}
              </button>
            </div>
          )}

          {error && (
            <div className="p-4 rounded-xl bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-200 no-print">
              {error}
            </div>
          )}

          {activeTab === 'overview' && (
            <div className="space-y-6">
              <DashboardOverview
                overview={overview}
                loadingOverview={loadingOverview}
                theme={theme}
                user={user}
                permissions={permissions}
                workers={workers}
                orders={orders}
                attendance={attendance}
                accounting={accounting}
                users={users}
                owners={owners}
                feedPosts={feedPosts}
                onOpenBuyerOrderModal={() => setBuyerOrderModalOpen(true)}
                onNavigateTab={selectTab}
                onOpenAuthModal={() => setAuthModalOpen(true)}
                onCreateSchedule={handleCreateSchedule}
                onUpdateSchedule={handleUpdateSchedule}
                onDeleteSchedule={handleDeleteSchedule}
              />

              {!user && overview && (
                <section className="pt-2">
                  <AuthPanel
                    hasAdmin={overview.hasAdmin}
                    bootstrapPasscodeRequired={overview.bootstrapPasscodeRequired}
                    onAuthenticated={handleAuthenticated}
                  />
                </section>
              )}
            </div>
          )}

          {activeTab === 'owners' && (
            <OwnersDirectory
              owners={owners}
              user={user}
              permissions={permissions}
              onCreateOwner={handleCreateOwner}
              onUpdateOwner={handleUpdateOwner}
              onDeleteOwner={handleDeleteOwner}
            />
          )}

          {activeTab === 'feed' && (
            <FactoryFeed
              posts={feedPosts}
              workers={workers}
              user={user}
              permissions={permissions}
              onCreatePost={handleCreateFeedPost}
              onUpdatePost={handleUpdateFeedPost}
              onDeletePost={handleDeleteFeedPost}
              onLikePost={handleLikeFeedPost}
              onCelebratePost={handleCelebrateFeedPost}
            />
          )}

          {activeTab === 'calendar' && (
            <LiveCalendar
              schedules={overview?.schedules ?? []}
              shipmentMilestones={overview?.orders ?? []}
              permissions={permissions}
              onCreateSchedule={handleCreateSchedule}
              onUpdateSchedule={handleUpdateSchedule}
              onDeleteSchedule={handleDeleteSchedule}
            />
          )}

          {activeTab === 'workforce' &&
            (user && permissions ? (
              <WorkforceDirectory
                workers={workers}
                permissions={permissions}
                designations={settings.designations}
                salaryCategories={settings.salaryCategories}
                settings={settings}
                onCreateWorker={handleCreateWorker}
                onUpdateWorker={handleUpdateWorker}
                onDeleteWorker={handleDeleteWorker}
              />
            ) : (
              overview && (
                <div className="space-y-4">
                  <div className="text-center max-w-lg mx-auto">
                    <Factory className="w-7 h-7 text-[#9A7835] dark:text-[#E2C27A] mx-auto" />
                    <h2 className="font-display text-2xl font-semibold text-[#0B162C] dark:text-slate-100 mt-2">
                      Staff Sign-In Required for Personnel CVs
                    </h2>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                      Confidential employee records, contact numbers, and wage data require an active Admin, PM/GM/Authorized Staff, or Viewer session.
                    </p>
                  </div>
                  <AuthPanel
                    hasAdmin={overview.hasAdmin}
                    bootstrapPasscodeRequired={overview.bootstrapPasscodeRequired}
                    onAuthenticated={handleAuthenticated}
                  />
                </div>
              )
            ))}

          {activeTab === 'attendance' &&
            (user && permissions ? (
              <AttendanceManager
                workers={workers}
                records={attendance}
                monthKey={attendanceMonthKey}
                loadingMonth={loadingAttendance}
                permissions={permissions}
                designations={settings.designations}
                salaryCategories={settings.salaryCategories}
                settings={settings}
                onChangeMonth={handleChangeAttendanceMonth}
                onUpsertAttendance={handleUpsertAttendance}
                onBulkUpsertAttendance={handleBulkUpsertAttendance}
                onDeleteAttendance={handleDeleteAttendance}
              />
            ) : (
              overview && (
                <div className="space-y-4">
                  <div className="text-center max-w-lg mx-auto">
                    <Factory className="w-7 h-7 text-[#9A7835] dark:text-[#E2C27A] mx-auto" />
                    <h2 className="font-display text-2xl font-semibold text-[#0B162C] dark:text-slate-100 mt-2">
                      Staff Sign-In Required for Attendance &amp; Overtime
                    </h2>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                      Monthly attendance sheets, absent logs, overtime hours, and payroll summaries require an approved Admin, PM/GM/Authorized Staff, or Viewer session.
                    </p>
                  </div>
                  <AuthPanel
                    hasAdmin={overview.hasAdmin}
                    bootstrapPasscodeRequired={overview.bootstrapPasscodeRequired}
                    onAuthenticated={handleAuthenticated}
                  />
                </div>
              )
            ))}

          {activeTab === 'accounting' &&
            (user && permissions ? (
              <AccountingLedger
                entries={accounting}
                permissions={permissions}
                settings={settings}
                onCreateEntry={handleCreateAccounting}
                onUpdateEntry={handleUpdateAccounting}
                onDeleteEntry={handleDeleteAccounting}
              />
            ) : (
              overview && (
                <div className="space-y-4">
                  <div className="text-center max-w-lg mx-auto">
                    <Factory className="w-7 h-7 text-[#9A7835] dark:text-[#E2C27A] mx-auto" />
                    <h2 className="font-display text-2xl font-semibold text-[#0B162C] dark:text-slate-100 mt-2">
                      Staff Sign-In Required for Company Accounts
                    </h2>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                      Company income, factory expenses, LC realizations, and net balance statements require an approved Admin, PM/GM/Authorized Staff, or Viewer session.
                    </p>
                  </div>
                  <AuthPanel
                    hasAdmin={overview.hasAdmin}
                    bootstrapPasscodeRequired={overview.bootstrapPasscodeRequired}
                    onAuthenticated={handleAuthenticated}
                  />
                </div>
              )
            ))}

          {activeTab === 'production' &&
            (user && permissions ? (
              <ProductionOrders
                orders={orders}
                qualityLogs={qualityLogs}
                permissions={permissions}
                onCreateOrder={handleCreateOrder}
                onUpdateOrder={handleUpdateOrder}
                onDeleteOrder={handleDeleteOrder}
                onCreateQualityLog={handleCreateQualityLog}
                onUpdateQualityLog={handleUpdateQualityLog}
                onDeleteQualityLog={handleDeleteQualityLog}
              />
            ) : (
              overview && (
                <div className="space-y-4">
                  <div className="text-center max-w-lg mx-auto">
                    <Factory className="w-7 h-7 text-[#9A7835] dark:text-[#E2C27A] mx-auto" />
                    <h2 className="font-display text-2xl font-semibold text-[#0B162C] dark:text-slate-100 mt-2">
                      Staff Sign-In Required for Order Ledger
                    </h2>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                      Sign in with your approved {settings.companyName} credentials to inspect or update production orders and quality logs.
                    </p>
                  </div>
                  <AuthPanel
                    hasAdmin={overview.hasAdmin}
                    bootstrapPasscodeRequired={overview.bootstrapPasscodeRequired}
                    onAuthenticated={handleAuthenticated}
                  />
                </div>
              )
            ))}

          {activeTab === 'buyerInquiries' && user?.role === 'admin' && (
            <BuyerInquiriesAdminView
              inquiries={buyerInquiries}
              user={user}
              permissions={permissions}
              onUpdateInquiry={handleUpdateBuyerInquiry}
              onDeleteInquiry={handleDeleteBuyerInquiry}
            />
          )}

          {activeTab === 'access' && user?.role === 'admin' && (
            <AccessControlView
              currentUser={user}
              users={users}
              onCreateUser={handleCreateUser}
              onUpdateUser={handleUpdateUser}
              onDeleteUser={handleDeleteUser}
            />
          )}

          {activeTab === 'settings' && user?.role === 'admin' && (
            <AdminSettingsView
              settings={settings}
              counts={{
                workers: workers.length,
                orders: orders.length,
                qualityLogs: qualityLogs.length,
                accounting: accounting.length,
                schedules: overview?.schedules.length ?? 0,
                users: users.length,
                owners: owners.length,
                feedPosts: feedPosts.length,
                buyerInquiries: buyerInquiries.length,
              }}
              onSaveSettings={handleSaveSettings}
              onNavigateTab={selectTab}
            />
          )}
        </main>

        {/* Clean Corporate Footer */}
        <footer className="hidden lg:block bg-[#FAF8F4] dark:bg-[#0D172B] border-t border-[#E6E0D4] dark:border-[#1E3258] no-print">
          <div className="max-w-7xl mx-auto px-6 lg:px-8 py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
            <p>
              © {new Date().getFullYear()} {settings.companyName} · {settings.address}, {settings.country}
            </p>
            <div className="flex flex-wrap items-center gap-3 tabular-nums">
              <span>
                {t('managerLabel')}: {settings.managerName} · {settings.phones.join(' / ')} ·{' '}
                {settings.email}
              </span>
              {waHref && (
                <a
                  href={waHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 hover:underline font-medium"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>{settings.whatsappNumber}</span>
                </a>
              )}
            </div>
          </div>
        </footer>
      </div>

      {/* Mobile Fixed Bottom Tab Bar */}
      <nav
        aria-label="Mobile Primary Navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 h-14 bg-white/95 dark:bg-[#0F1B33]/95 backdrop-blur-sm border-t border-[#E6E0D4] dark:border-[#1E3258] grid grid-cols-5 items-center px-1 no-print"
      >
        <button
          type="button"
          onClick={() => selectTab('overview')}
          className={`flex flex-col items-center justify-center gap-0.5 py-1 ${
            activeTab === 'overview'
              ? 'text-[#0B162C] dark:text-[#E2C27A] font-semibold'
              : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          <Home
            className={`w-4 h-4 ${
              activeTab === 'overview'
                ? 'text-[#0B162C] dark:text-[#E2C27A]'
                : 'text-slate-400 dark:text-slate-500'
            }`}
          />
          <span className="text-[10px] leading-none whitespace-nowrap">{t('navOverview')}</span>
        </button>

        <button
          type="button"
          onClick={() => selectTab('workforce')}
          className={`flex flex-col items-center justify-center gap-0.5 py-1 ${
            activeTab === 'workforce'
              ? 'text-[#0B162C] dark:text-[#E2C27A] font-semibold'
              : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          <Users
            className={`w-4 h-4 ${
              activeTab === 'workforce'
                ? 'text-[#0B162C] dark:text-[#E2C27A]'
                : 'text-slate-400 dark:text-slate-500'
            }`}
          />
          <span className="text-[10px] leading-none whitespace-nowrap">{t('navWorkersShort')}</span>
        </button>

        <button
          type="button"
          onClick={() => selectTab('attendance')}
          className={`flex flex-col items-center justify-center gap-0.5 py-1 ${
            activeTab === 'attendance'
              ? 'text-[#0B162C] dark:text-[#E2C27A] font-semibold'
              : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          <ClipboardCheck
            className={`w-4 h-4 ${
              activeTab === 'attendance'
                ? 'text-[#0B162C] dark:text-[#E2C27A]'
                : 'text-slate-400 dark:text-slate-500'
            }`}
          />
          <span className="text-[10px] leading-none whitespace-nowrap">{t('navAttendance')}</span>
        </button>

        <button
          type="button"
          onClick={() => selectTab('accounting')}
          className={`flex flex-col items-center justify-center gap-0.5 py-1 ${
            activeTab === 'accounting'
              ? 'text-[#0B162C] dark:text-[#E2C27A] font-semibold'
              : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          <DollarSign
            className={`w-4 h-4 ${
              activeTab === 'accounting'
                ? 'text-[#0B162C] dark:text-[#E2C27A]'
                : 'text-slate-400 dark:text-slate-500'
            }`}
          />
          <span className="text-[10px] leading-none whitespace-nowrap">{t('navAccountsShort')}</span>
        </button>

        <button
          type="button"
          onClick={() => setMobileMenuOpen(true)}
          className={`flex flex-col items-center justify-center gap-0.5 py-1 ${
            activeTab === 'calendar' ||
            activeTab === 'production' ||
            activeTab === 'access' ||
            activeTab === 'settings'
              ? 'text-[#0B162C] dark:text-[#E2C27A] font-semibold'
              : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          <MoreHorizontal className="w-4 h-4 text-slate-500 dark:text-slate-400" />
          <span className="text-[10px] leading-none whitespace-nowrap">{t('navMore')}</span>
        </button>
      </nav>

      {/* Mobile More Navigation Drawer */}
      <ModalShell
        open={mobileMenuOpen}
        onClose={() => setMobileMenuOpen(false)}
        subtitle={settings.companyName}
        title={t('factoryModulesAccount')}
        maxWidthClass="max-w-md"
      >
        <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-4">
          <div className="space-y-1.5">
            {sidebarItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => selectTab(item.id)}
                  className={`w-full flex items-center gap-3 px-4 py-3 text-sm rounded-xl border transition-colors ${
                    isActive
                      ? 'bg-[#0B162C] dark:bg-[#C9A45C] border-[#0B162C] dark:border-[#C9A45C] text-white dark:text-[#0B162C] font-semibold'
                      : 'bg-white dark:bg-[#142341] border-[#E6E0D4] dark:border-[#243963] text-[#0B162C] dark:text-slate-100 hover:bg-[#FAF8F4] dark:hover:bg-[#1A2D54]'
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      isActive
                        ? 'text-[#C9A45C] dark:text-[#0B162C]'
                        : 'text-[#9A7835] dark:text-[#E2C27A]'
                    }`}
                  />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>

          <div className="p-4 rounded-xl bg-[#FAF8F4] dark:bg-[#142341] border border-[#E6E0D4] dark:border-[#243963] space-y-2 text-xs">
            <div className="flex items-center gap-3">
              <BrandLogo size="sm" framed={false} />
              <div>
                <p className="font-semibold text-[#0B162C] dark:text-slate-100">
                  {settings.companyName}
                </p>
                <p className="text-slate-500 dark:text-slate-400">{settings.address}</p>
              </div>
            </div>
            <p className="text-slate-700 dark:text-slate-300">
              {t('managerLabel')}: <span className="font-semibold">{settings.managerName}</span>
            </p>
            <p className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
              {settings.phones.join(' / ')}
            </p>
            {waHref && (
              <a
                href={waHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400 font-medium hover:underline"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>
                  {t('whatsappLabel')}: {settings.whatsappNumber}
                </span>
              </a>
            )}
            <p className="text-slate-600 dark:text-slate-300">{settings.email}</p>
          </div>

          {user ? (
            <button
              type="button"
              onClick={() => {
                handleSignOut();
                setMobileMenuOpen(false);
              }}
              className="w-full py-3 px-4 text-xs font-semibold border border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-400 rounded-xl hover:bg-red-50 dark:hover:bg-red-950/40"
            >
              {t('signOut')} ({user.fullName} · {ROLE_DISPLAY[user.role]})
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                setAuthModalOpen(true);
              }}
              className="w-full py-3 px-4 text-xs font-semibold bg-[#0B162C] dark:bg-[#C9A45C] text-white dark:text-[#0B162C] rounded-xl hover:bg-[#132240] dark:hover:bg-[#DEC07D]"
            >
              {overview?.hasAdmin ? t('staffSignIn') : `${t('claimAdmin')} / ${t('signIn')}`}
            </button>
          )}
        </div>
      </ModalShell>

      {/* Sign In / Claim Admin Modal */}
      <ModalShell
        open={Boolean(authModalOpen && overview)}
        onClose={() => setAuthModalOpen(false)}
        subtitle={settings.companyName}
        title={overview?.hasAdmin ? t('staffSignIn') : t('claimAdminAccess')}
        maxWidthClass="max-w-xl"
      >
        <div className="flex-1 min-h-0 overflow-y-auto p-3 sm:p-4">
          {overview && (
            <AuthPanel
              hasAdmin={overview.hasAdmin}
              bootstrapPasscodeRequired={overview.bootstrapPasscodeRequired}
              onAuthenticated={handleAuthenticated}
            />
          )}
        </div>
      </ModalShell>

      {/* Public Confidential Buyer Order & Sample Inquiries Modal */}
      <BuyerOrderModal
        open={buyerOrderModalOpen}
        onClose={() => setBuyerOrderModalOpen(false)}
      />
    </div>
  );
}
