import { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Edit3,
  Plus,
  Printer,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  type AccountingEntry,
  type AccountingEntryType,
  type FactorySettings,
  type RolePermissions,
} from '../types/factory';
import { CorporateLetterhead } from './CorporateLetterhead';
import { ModalShell } from './ModalShell';

export interface AccountingEntryInput {
  type: AccountingEntryType;
  dateKey: string;
  title: string;
  category: string;
  amountBdt: number;
  notes: string;
}

interface AccountingLedgerProps {
  entries: AccountingEntry[];
  permissions: RolePermissions;
  settings?: FactorySettings;
  onCreateEntry: (data: AccountingEntryInput) => Promise<void>;
  onUpdateEntry: (id: string, patch: Partial<AccountingEntryInput>) => Promise<void>;
  onDeleteEntry: (id: string) => Promise<void>;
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

const CUSTOM_CATEGORY_VALUE = '__CUSTOM_CATEGORY__';

function getTodayDateKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function AccountingLedger({
  entries,
  permissions,
  settings,
  onCreateEntry,
  onUpdateEntry,
  onDeleteEntry,
}: AccountingLedgerProps) {
  const now = useMemo(() => new Date(), []);
  const currentYear = now.getFullYear();
  const currentMonthStr = String(now.getMonth() + 1).padStart(2, '0');

  // Date / Month / Year & Category Filters
  const [filterYear, setFilterYear] = useState<string>(String(currentYear));
  const [filterMonth, setFilterMonth] = useState<string>(currentMonthStr);
  const [filterDate, setFilterDate] = useState<string>('');
  const [filterType, setFilterType] = useState<'all' | AccountingEntryType>('all');
  const [filterCategory, setFilterCategory] = useState<string>('All');
  const [search, setSearch] = useState<string>('');

  // Modal & Inline Delete State
  const [modalOpen, setModalOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<AccountingEntry | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Form Fields
  const [entryType, setEntryType] = useState<AccountingEntryType>('income');
  const [dateKey, setDateKey] = useState<string>(getTodayDateKey());
  const [title, setTitle] = useState<string>('');
  const [categorySelect, setCategorySelect] = useState<string>(INCOME_CATEGORIES[0]);
  const [customCategory, setCustomCategory] = useState<string>('');
  const [amountBdt, setAmountBdt] = useState<string>('');
  const [notes, setNotes] = useState<string>('');

  const canModify = permissions.canCreate || permissions.canUpdate;

  const yearOptions = useMemo(() => {
    const years = new Set<number>();
    for (let y = currentYear - 4; y <= currentYear + 4; y += 1) {
      years.add(y);
    }
    entries.forEach((e) => {
      if (Number.isFinite(e.year)) years.add(e.year);
    });
    return Array.from(years).sort((a, b) => b - a);
  }, [currentYear, entries]);

  const allCategoryOptions = useMemo(() => {
    const set = new Set<string>([...INCOME_CATEGORIES, ...EXPENSE_CATEGORIES]);
    entries.forEach((e) => {
      if (e.category) set.add(e.category);
    });
    return Array.from(set);
  }, [entries]);

  const activeFormCategories = useMemo(() => {
    const base = entryType === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
    const set = new Set<string>(base);
    entries.forEach((e) => {
      if (e.type === entryType && e.category) set.add(e.category);
    });
    return Array.from(set);
  }, [entryType, entries]);

  const filteredEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return entries.filter((e) => {
      if (filterDate) {
        if (e.dateKey !== filterDate) return false;
      } else {
        if (filterYear !== 'All' && String(e.year) !== filterYear) return false;
        if (filterMonth !== 'All') {
          const entryMonth = e.monthKey.slice(5, 7);
          if (entryMonth !== filterMonth) return false;
        }
      }
      if (filterType !== 'all' && e.type !== filterType) return false;
      if (filterCategory !== 'All' && e.category !== filterCategory) return false;
      if (q) {
        const matches =
          e.title.toLowerCase().includes(q) ||
          e.category.toLowerCase().includes(q) ||
          e.notes.toLowerCase().includes(q);
        if (!matches) return false;
      }
      return true;
    });
  }, [entries, filterDate, filterYear, filterMonth, filterType, filterCategory, search]);

  const summary = useMemo(() => {
    let totalIncomeBdt = 0;
    let totalExpenseBdt = 0;
    for (const e of filteredEntries) {
      if (e.type === 'income') totalIncomeBdt += e.amountBdt;
      else totalExpenseBdt += e.amountBdt;
    }
    return {
      totalIncomeBdt,
      totalExpenseBdt,
      netBalanceBdt: totalIncomeBdt - totalExpenseBdt,
      incomeCount: filteredEntries.filter((e) => e.type === 'income').length,
      expenseCount: filteredEntries.filter((e) => e.type === 'expense').length,
    };
  }, [filteredEntries]);

  const activePeriodLabel = useMemo(() => {
    if (filterDate) return `Date: ${filterDate}`;
    if (filterYear === 'All' && filterMonth === 'All') return 'All Time';
    if (filterYear !== 'All' && filterMonth === 'All') return `Year ${filterYear}`;
    if (filterYear === 'All' && filterMonth !== 'All') {
      return `${MONTH_NAMES[Number(filterMonth) - 1]} (All Years)`;
    }
    return `${MONTH_NAMES[Number(filterMonth) - 1]} ${filterYear}`;
  }, [filterDate, filterYear, filterMonth]);

  function openCreateModal(presetType: AccountingEntryType = 'income') {
    setEditingEntry(null);
    setEntryType(presetType);
    setDateKey(filterDate || getTodayDateKey());
    setTitle('');
    setCategorySelect(
      presetType === 'income' ? INCOME_CATEGORIES[0] : EXPENSE_CATEGORIES[0]
    );
    setCustomCategory('');
    setAmountBdt('');
    setNotes('');
    setFormError(null);
    setModalOpen(true);
  }

  function openEditModal(entry: AccountingEntry) {
    setEditingEntry(entry);
    setEntryType(entry.type);
    setDateKey(entry.dateKey);
    setTitle(entry.title);
    const known: readonly string[] =
      entry.type === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
    if (known.includes(entry.category)) {
      setCategorySelect(entry.category);
      setCustomCategory('');
    } else {
      setCategorySelect(CUSTOM_CATEGORY_VALUE);
      setCustomCategory(entry.category);
    }
    setAmountBdt(String(entry.amountBdt));
    setNotes(entry.notes);
    setFormError(null);
    setModalOpen(true);
  }

  function handleTypeSwitch(nextType: AccountingEntryType) {
    setEntryType(nextType);
    setCategorySelect(
      nextType === 'income' ? INCOME_CATEGORIES[0] : EXPENSE_CATEGORIES[0]
    );
    setCustomCategory('');
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);

    const resolvedCategory =
      categorySelect === CUSTOM_CATEGORY_VALUE
        ? customCategory.trim()
        : categorySelect.trim();
    const numericAmount = Number(amountBdt);

    if (!dateKey || !title.trim() || !resolvedCategory) {
      setFormError('Date, description/title, and category are required.');
      return;
    }
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setFormError('Please enter a valid positive BDT amount.');
      return;
    }

    setSubmitting(true);
    try {
      const payload: AccountingEntryInput = {
        type: entryType,
        dateKey,
        title: title.trim(),
        category: resolvedCategory,
        amountBdt: numericAmount,
        notes: notes.trim(),
      };
      if (editingEntry) {
        await onUpdateEntry(editingEntry.id, payload);
      } else {
        await onCreateEntry(payload);
      }
      setModalOpen(false);
    } catch (err: any) {
      setFormError(err?.message || 'Unable to save accounting entry.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleConfirmDelete(id: string) {
    if (!permissions.canDelete) return;
    await onDeleteEntry(id);
    setConfirmDeleteId(null);
  }

  function resetToCurrentMonth() {
    setFilterDate('');
    setFilterYear(String(currentYear));
    setFilterMonth(currentMonthStr);
    setFilterType('all');
    setFilterCategory('All');
    setSearch('');
  }

  function showAllTime() {
    setFilterDate('');
    setFilterYear('All');
    setFilterMonth('All');
    setFilterType('all');
    setFilterCategory('All');
    setSearch('');
  }

  return (
    <div className="space-y-6">
      {/* Printed Company Header */}
      <div className="hidden print:block">
        <CorporateLetterhead variant="cv" settings={settings} />
      </div>

      {/* Header & Actions */}
      <div className="bg-white dark:bg-[#0F1B33] border border-slate-200 dark:border-[#1E335A] rounded-xl p-6 space-y-5 no-print">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-[#9A7835] dark:text-[#E2C27A]">
              {settings?.companyName ?? 'Halima Fashion Ltd.'} · {settings?.address ?? 'BISIC, Konabari, Gazipur'} · MongoDB Ledger
            </p>
            <h2 className="font-display text-3xl font-semibold tracking-tight text-[#0B162C] dark:text-slate-100">
              Income & Expense Accounting (আয়-ব্যয়ের হিসাব)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-300 mt-0.5">
              Period: {activePeriodLabel} ·{' '}
              {permissions.canDelete
                ? 'Admin Mode (Add, Update & Delete)'
                : canModify
                  ? 'PM / GM / Staff Mode (Add & Update Only · Delete Locked)'
                  : 'Viewer Mode (Read-Only)'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {canModify && (
              <>
                <button
                  type="button"
                  onClick={() => openCreateModal('income')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#0B162C] dark:bg-[#C9A45C] text-white dark:text-[#0B162C] rounded-lg hover:bg-[#132240] dark:hover:bg-[#E2C27A] transition-colors whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5 text-[#C9A45C] dark:text-[#0B162C]" />
                  <span>Add Income (আয়)</span>
                </button>
                <button
                  type="button"
                  onClick={() => openCreateModal('expense')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold border border-[#B8924A] text-[#0B162C] dark:text-slate-100 rounded-lg hover:bg-[#FBF8F1] dark:hover:bg-[#142341] transition-colors whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5 text-red-700 dark:text-red-400" />
                  <span>Add Expense (ব্যয়)</span>
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold border border-slate-200 dark:border-[#263C66] text-[#0B162C] dark:text-slate-100 rounded-lg hover:border-[#B8924A] transition-colors whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5 text-[#9A7835] dark:text-[#E2C27A]" />
              <span>Print Statement</span>
            </button>
          </div>
        </div>

        {/* Date / Month / Year / Category Filters */}
        <div className="pt-4 border-t border-slate-100 dark:border-[#1E335A] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
          <div className="relative lg:col-span-2">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search title, category, or notes..."
              className="w-full pl-8 pr-3 py-2 text-xs bg-white dark:bg-[#0B1528] border border-slate-200 dark:border-[#263C66] text-[#0B162C] dark:text-slate-100 rounded-lg focus:outline-none focus:border-[#B8924A]"
            />
          </div>

          <select
            aria-label="Filter by Year"
            value={filterYear}
            disabled={Boolean(filterDate)}
            onChange={(e) => setFilterYear(e.target.value)}
            className="px-3 py-2 text-xs bg-white dark:bg-[#0B1528] border border-slate-200 dark:border-[#263C66] text-[#0B162C] dark:text-slate-100 rounded-lg font-mono tabular-nums focus:outline-none focus:border-[#B8924A] disabled:bg-slate-50 dark:disabled:bg-[#142341]"
          >
            <option value="All">All Years</option>
            {yearOptions.map((y) => (
              <option key={y} value={String(y)}>
                {y}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by Month"
            value={filterMonth}
            disabled={Boolean(filterDate)}
            onChange={(e) => setFilterMonth(e.target.value)}
            className="px-3 py-2 text-xs bg-white dark:bg-[#0B1528] border border-slate-200 dark:border-[#263C66] text-[#0B162C] dark:text-slate-100 rounded-lg focus:outline-none focus:border-[#B8924A] disabled:bg-slate-50 dark:disabled:bg-[#142341]"
          >
            <option value="All">All Months</option>
            {MONTH_NAMES.map((name, idx) => {
              const val = String(idx + 1).padStart(2, '0');
              return (
                <option key={val} value={val}>
                  {name}
                </option>
              );
            })}
          </select>

          <div className="relative flex items-center">
            <input
              aria-label="Filter by Exact Date"
              type="date"
              value={filterDate}
              onChange={(e) => setFilterDate(e.target.value)}
              className="w-full px-3 py-2 text-xs font-mono tabular-nums bg-white dark:bg-[#0B1528] border border-slate-200 dark:border-[#263C66] text-[#0B162C] dark:text-slate-100 rounded-lg focus:outline-none focus:border-[#B8924A]"
            />
            {filterDate && (
              <button
                type="button"
                aria-label="Clear exact date"
                onClick={() => setFilterDate('')}
                className="ml-1.5 p-1.5 text-slate-400 hover:text-[#0B162C] dark:hover:text-white"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <select
            aria-label="Filter by Type"
            value={filterType}
            onChange={(e) => setFilterType(e.target.value as 'all' | AccountingEntryType)}
            className="px-3 py-2 text-xs bg-white dark:bg-[#0B1528] border border-slate-200 dark:border-[#263C66] text-[#0B162C] dark:text-slate-100 rounded-lg focus:outline-none focus:border-[#B8924A]"
          >
            <option value="all">All (Income & Expense)</option>
            <option value="income">Income (আয়) Only</option>
            <option value="expense">Expense (ব্যয়) Only</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2">
            <span className="text-slate-500 dark:text-slate-300">Category:</span>
            <select
              aria-label="Filter by Category"
              value={filterCategory}
              onChange={(e) => setFilterCategory(e.target.value)}
              className="px-3 py-1.5 text-xs bg-white dark:bg-[#0B1528] border border-slate-200 dark:border-[#263C66] text-[#0B162C] dark:text-slate-100 rounded-lg focus:outline-none focus:border-[#B8924A]"
            >
              <option value="All">All Categories</option>
              {allCategoryOptions.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={resetToCurrentMonth}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium border border-slate-200 dark:border-[#263C66] rounded-lg text-slate-700 dark:text-slate-200 hover:border-[#B8924A]"
            >
              <RotateCcw className="w-3 h-3" />
              <span>This Month</span>
            </button>
            <button
              type="button"
              onClick={showAllTime}
              className="px-2.5 py-1.5 text-[11px] font-medium border border-slate-200 dark:border-[#263C66] rounded-lg text-slate-700 dark:text-slate-200 hover:border-[#B8924A]"
            >
              All Time
            </button>
          </div>
        </div>
      </div>

      {/* Automatic Summary KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-[#0F1B33] border border-slate-200 dark:border-[#1E335A] rounded-xl p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs text-slate-500 dark:text-slate-300">Total Income (মোট আয়)</p>
            <ArrowDownLeft className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
          </div>
          <p className="text-2xl font-mono tabular-nums font-semibold text-emerald-700 dark:text-emerald-400 mt-1">
            +৳{summary.totalIncomeBdt.toLocaleString()}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
            {summary.incomeCount} income entries
          </p>
        </div>

        <div className="bg-white dark:bg-[#0F1B33] border border-slate-200 dark:border-[#1E335A] rounded-xl p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs text-slate-500 dark:text-slate-300">Total Expense (মোট ব্যয়)</p>
            <ArrowUpRight className="w-4 h-4 text-red-700 dark:text-red-400" />
          </div>
          <p className="text-2xl font-mono tabular-nums font-semibold text-red-700 dark:text-red-400 mt-1">
            -৳{summary.totalExpenseBdt.toLocaleString()}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
            {summary.expenseCount} expense entries
          </p>
        </div>

        <div className="bg-white dark:bg-[#0F1B33] border border-slate-200 dark:border-[#1E335A] rounded-xl p-5">
          <p className="text-xs text-slate-500 dark:text-slate-300">Net Balance (নিট ব্যালেন্স)</p>
          <p
            className={`text-2xl font-mono tabular-nums font-semibold mt-1 ${
              summary.netBalanceBdt >= 0
                ? 'text-[#0B162C] dark:text-slate-100'
                : 'text-red-700 dark:text-red-400'
            }`}
          >
            {summary.netBalanceBdt >= 0 ? '৳' : '-৳'}
            {Math.abs(summary.netBalanceBdt).toLocaleString()}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
            {summary.netBalanceBdt >= 0 ? 'Net Surplus' : 'Net Deficit'} · {activePeriodLabel}
          </p>
        </div>

        <div className="bg-white dark:bg-[#0F1B33] border border-slate-200 dark:border-[#1E335A] rounded-xl p-5">
          <p className="text-xs text-slate-500 dark:text-slate-300">Filtered Transactions</p>
          <p className="text-2xl font-mono tabular-nums font-semibold text-[#0B162C] dark:text-slate-100 mt-1">
            {filteredEntries.length}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
            Saved permanently in MongoDB
          </p>
        </div>
      </div>

      {/* Ledger Table */}
      <div className="bg-white dark:bg-[#0F1B33] border border-slate-200 dark:border-[#1E335A] rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-[#1E335A] flex items-center justify-between">
          <div>
            <h3 className="font-display text-2xl font-semibold text-[#0B162C] dark:text-slate-100">
              Ledger Statement · {activePeriodLabel}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-300">
              {permissions.canDelete
                ? 'Administrator can add, edit, or delete entries.'
                : canModify
                  ? 'PM / GM / Authorized Staff can add and update entries (delete restricted to Admin).'
                  : 'Read-only ledger view.'}
            </p>
          </div>
        </div>

        {/* Mobile Stacked Ledger Cards */}
        <div className="md:hidden divide-y divide-slate-100 dark:divide-[#1E335A]">
          {filteredEntries.map((entry) => {
            const isIncome = entry.type === 'income';
            return (
              <div key={entry.id} className="p-4 space-y-2.5 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400">
                      {entry.dateKey} ·{' '}
                      <span
                        className={`font-sans font-semibold ${
                          isIncome
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-red-700 dark:text-red-400'
                        }`}
                      >
                        {isIncome ? 'Income (আয়)' : 'Expense (ব্যয়)'}
                      </span>
                    </p>
                    <p className="text-sm font-semibold text-[#0B162C] dark:text-slate-100 mt-0.5">
                      {entry.title}
                    </p>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300">{entry.category}</p>
                  </div>
                  <p
                    className={`font-mono tabular-nums text-sm font-semibold shrink-0 ${
                      isIncome
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-red-700 dark:text-red-400'
                    }`}
                  >
                    {isIncome ? '+' : '-'}৳{entry.amountBdt.toLocaleString()}
                  </p>
                </div>

                {entry.notes && (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">{entry.notes}</p>
                )}

                {(canModify || permissions.canDelete) && (
                  <div className="pt-2 flex items-center justify-end gap-2">
                    {canModify && (
                      <button
                        type="button"
                        onClick={() => openEditModal(entry)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium border border-slate-200 dark:border-[#263C66] rounded-lg text-[#0B162C] dark:text-slate-100"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Edit</span>
                      </button>
                    )}
                    {permissions.canDelete &&
                      (confirmDeleteId === entry.id ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void handleConfirmDelete(entry.id)}
                            className="px-3 py-1.5 text-xs font-semibold bg-red-600 text-white rounded-lg"
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2 py-1.5 text-xs text-slate-600 dark:text-slate-300"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(entry.id)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-red-700 dark:text-red-400 border border-red-200 dark:border-red-900/50 rounded-lg"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Delete</span>
                        </button>
                      ))}
                  </div>
                )}
              </div>
            );
          })}
          {filteredEntries.length === 0 && (
            <div className="py-10 px-4 text-center text-xs text-slate-500 dark:text-slate-400">
              No income or expense entries found for {activePeriodLabel}.
            </div>
          )}
        </div>

        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#F8F9FB] dark:bg-[#142341] border-b border-slate-200 dark:border-[#1E335A] text-[11px] font-semibold text-slate-500 dark:text-slate-300 uppercase tracking-wider">
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4">Type</th>
                <th className="py-3 px-4">Description & Notes</th>
                <th className="py-3 px-4">Category</th>
                <th className="py-3 px-4 text-right">Amount (BDT)</th>
                {(canModify || permissions.canDelete) && (
                  <th className="py-3 px-4 text-right no-print">Actions</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-[#1E335A] text-xs">
              {filteredEntries.map((entry) => {
                const isIncome = entry.type === 'income';
                return (
                  <tr key={entry.id} className="hover:bg-slate-50/70 dark:hover:bg-[#142341]/70 transition-colors">
                    <td className="py-3.5 px-4 font-mono tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {entry.dateKey}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span
                        className={`font-semibold ${
                          isIncome
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-red-700 dark:text-red-400'
                        }`}
                      >
                        {isIncome ? 'Income (আয়)' : 'Expense (ব্যয়)'}
                      </span>
                    </td>
                    <td className="py-3.5 px-4">
                      <p className="font-semibold text-[#0B162C] dark:text-slate-100">{entry.title}</p>
                      {entry.notes && (
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          {entry.notes}
                        </p>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-slate-700 dark:text-slate-200">{entry.category}</td>
                    <td
                      className={`py-3.5 px-4 text-right font-mono tabular-nums font-semibold whitespace-nowrap ${
                        isIncome
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-red-700 dark:text-red-400'
                      }`}
                    >
                      {isIncome ? '+' : '-'}৳{entry.amountBdt.toLocaleString()}
                    </td>

                    {(canModify || permissions.canDelete) && (
                      <td className="py-3.5 px-4 text-right whitespace-nowrap no-print">
                        <div className="inline-flex items-center justify-end gap-2">
                          {canModify && (
                            <button
                              type="button"
                              aria-label={`Edit ${entry.title}`}
                              onClick={() => openEditModal(entry)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium border border-slate-200 dark:border-[#263C66] rounded-lg text-[#0B162C] dark:text-slate-100 hover:border-[#B8924A] transition-colors"
                            >
                              <Edit3 className="w-3 h-3" />
                              <span>Edit</span>
                            </button>
                          )}

                          {permissions.canDelete && (
                            confirmDeleteId === entry.id ? (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => void handleConfirmDelete(entry.id)}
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
                                aria-label={`Delete ${entry.title}`}
                                onClick={() => setConfirmDeleteId(entry.id)}
                                className="p-1.5 text-slate-400 hover:text-red-700 dark:hover:text-red-400 border border-transparent hover:border-red-200 dark:hover:border-red-900/50 rounded-lg transition-colors"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                );
              })}

              {filteredEntries.length === 0 && (
                <tr>
                  <td
                    colSpan={canModify || permissions.canDelete ? 6 : 5}
                    className="py-12 text-center text-xs text-slate-500 dark:text-slate-400"
                  >
                    No income or expense entries found for {activePeriodLabel}.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Entry Modal */}
      <ModalShell
        open={Boolean(modalOpen && canModify)}
        onClose={() => setModalOpen(false)}
        subtitle="Halima Fashion Ltd. · Accounting Ledger"
        title={editingEntry ? 'Update Ledger Entry' : 'New Income / Expense Entry'}
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={handleSubmit} className="flex-1 min-h-0 flex flex-col text-xs">
          <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 space-y-4">
            {formError && (
              <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-300">
                {formError}
              </div>
            )}

            <div>
              <label className="block font-semibold text-[#0B162C] dark:text-slate-200 mb-1.5">
                Transaction Type
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => handleTypeSwitch('income')}
                  className={`py-2.5 px-3 rounded-lg border font-semibold transition-colors ${
                    entryType === 'income'
                      ? 'bg-emerald-700 border-emerald-700 text-white'
                      : 'bg-white dark:bg-[#0B1528] border-slate-200 dark:border-[#263C66] text-slate-700 dark:text-slate-200 hover:border-[#B8924A]'
                  }`}
                >
                  Income (আয়)
                </button>
                <button
                  type="button"
                  onClick={() => handleTypeSwitch('expense')}
                  className={`py-2.5 px-3 rounded-lg border font-semibold transition-colors ${
                    entryType === 'expense'
                      ? 'bg-red-700 border-red-700 text-white'
                      : 'bg-white dark:bg-[#0B1528] border-slate-200 dark:border-[#263C66] text-slate-700 dark:text-slate-200 hover:border-[#B8924A]'
                  }`}
                >
                  Expense (ব্যয়)
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-[#0B162C] dark:text-slate-200 mb-1">
                  Date
                </label>
                <input
                  type="date"
                  required
                  value={dateKey}
                  onChange={(e) => setDateKey(e.target.value)}
                  className="w-full px-3 py-2 font-mono tabular-nums bg-white dark:bg-[#0B1528] border border-slate-200 dark:border-[#263C66] text-[#0B162C] dark:text-slate-100 rounded-lg focus:outline-none focus:border-[#B8924A]"
                />
              </div>

              <div>
                <label className="block font-semibold text-[#0B162C] dark:text-slate-200 mb-1">
                  Amount (BDT ৳)
                </label>
                <input
                  type="number"
                  required
                  min={1}
                  step="any"
                  value={amountBdt}
                  onChange={(e) => setAmountBdt(e.target.value)}
                  placeholder="e.g. 125000"
                  className="w-full px-3 py-2 font-mono tabular-nums bg-white dark:bg-[#0B1528] border border-slate-200 dark:border-[#263C66] text-[#0B162C] dark:text-slate-100 rounded-lg focus:outline-none focus:border-[#B8924A]"
                />
              </div>
            </div>

            <div>
              <label className="block font-semibold text-[#0B162C] dark:text-slate-200 mb-1">
                Description / Title
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={
                  entryType === 'income'
                    ? 'e.g. Buyer Export LC Payment / Subcontract Bill'
                    : 'e.g. Knit Fabric Purchase / Electricity Bill'
                }
                className="w-full px-3 py-2 bg-white dark:bg-[#0B1528] border border-slate-200 dark:border-[#263C66] text-[#0B162C] dark:text-slate-100 rounded-lg focus:outline-none focus:border-[#B8924A]"
              />
            </div>

            <div>
              <label className="block font-semibold text-[#0B162C] dark:text-slate-200 mb-1">
                Category
              </label>
              <select
                value={categorySelect}
                onChange={(e) => setCategorySelect(e.target.value)}
                className="w-full px-3 py-2 bg-white dark:bg-[#0B1528] border border-slate-200 dark:border-[#263C66] text-[#0B162C] dark:text-slate-100 rounded-lg focus:outline-none focus:border-[#B8924A]"
              >
                {activeFormCategories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
                <option value={CUSTOM_CATEGORY_VALUE}>+ Custom Category...</option>
              </select>
              {categorySelect === CUSTOM_CATEGORY_VALUE && (
                <input
                  type="text"
                  required
                  value={customCategory}
                  onChange={(e) => setCustomCategory(e.target.value)}
                  placeholder="Enter custom category name"
                  className="mt-2 w-full px-3 py-2 bg-white dark:bg-[#0B1528] border border-slate-200 dark:border-[#263C66] text-[#0B162C] dark:text-slate-100 rounded-lg focus:outline-none focus:border-[#B8924A]"
                />
              )}
            </div>

            <div>
              <label className="block font-semibold text-[#0B162C] dark:text-slate-200 mb-1">
                Notes (Optional)
              </label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Voucher no, bank reference, or remarks..."
                className="w-full px-3 py-2 bg-white dark:bg-[#0B1528] border border-slate-200 dark:border-[#263C66] text-[#0B162C] dark:text-slate-100 rounded-lg focus:outline-none focus:border-[#B8924A]"
              />
            </div>
          </div>

          <div className="shrink-0 border-t border-slate-200 dark:border-[#1E335A] bg-slate-50 dark:bg-[#0B1528] px-4 sm:px-6 py-3.5 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2.5 font-semibold border border-slate-200 dark:border-[#263C66] bg-white dark:bg-[#142341] text-slate-700 dark:text-slate-200 rounded-lg hover:text-[#0B162C] dark:hover:text-white min-h-[40px]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2.5 font-semibold bg-[#0B162C] dark:bg-[#C9A45C] text-white dark:text-[#0B162C] rounded-lg hover:bg-[#132240] dark:hover:bg-[#E2C27A] disabled:opacity-50 transition-colors min-h-[40px]"
            >
              {submitting
                ? 'Saving...'
                : editingEntry
                  ? 'Save Changes'
                  : 'Save Entry'}
            </button>
          </div>
        </form>
      </ModalShell>
    </div>
  );
}
