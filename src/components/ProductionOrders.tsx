import { useMemo, useState } from 'react';
import { ClipboardCheck, Edit3, Package, Plus, Search, Trash2 } from 'lucide-react';
import type {
  OrderStatus,
  ProductionOrderItem,
  QualityLogItem,
  QualityStatus,
  RolePermissions,
} from '../types/factory';
import { ModalShell } from './ModalShell';

interface ProductionOrdersProps {
  orders: ProductionOrderItem[];
  qualityLogs: QualityLogItem[];
  permissions: RolePermissions;
  onCreateOrder: (
    data: Omit<ProductionOrderItem, 'id' | 'createdAt' | 'updatedAt'>
  ) => Promise<void>;
  onUpdateOrder: (
    id: string,
    patch: Partial<Omit<ProductionOrderItem, 'id' | 'createdAt' | 'updatedAt'>>
  ) => Promise<void>;
  onDeleteOrder: (id: string) => Promise<void>;
  onCreateQualityLog: (
    data: Omit<QualityLogItem, 'id' | 'createdAt' | 'updatedAt'>
  ) => Promise<void>;
  onUpdateQualityLog: (
    id: string,
    patch: Partial<Omit<QualityLogItem, 'id' | 'createdAt' | 'updatedAt'>>
  ) => Promise<void>;
  onDeleteQualityLog: (id: string) => Promise<void>;
}

const ORDER_STATUSES: OrderStatus[] = [
  'Planned',
  'Cutting',
  'Sewing',
  'Finishing',
  'Ready to Ship',
];

const QUALITY_STATUSES: QualityStatus[] = ['Passed', 'Rework Required', 'Hold'];

export function ProductionOrders({
  orders,
  qualityLogs,
  permissions,
  onCreateOrder,
  onUpdateOrder,
  onDeleteOrder,
  onCreateQualityLog,
  onUpdateQualityLog,
  onDeleteQualityLog,
}: ProductionOrdersProps) {
  const [subTab, setSubTab] = useState<'orders' | 'quality'>('orders');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | OrderStatus>('All');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingOrder, setEditingOrder] = useState<ProductionOrderItem | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [poNumber, setPoNumber] = useState('');
  const [buyerName, setBuyerName] = useState('');
  const [styleName, setStyleName] = useState('');
  const [garmentType, setGarmentType] = useState('Knit Polo Shirt');
  const [lineName, setLineName] = useState('Line A-01');
  const [targetQty, setTargetQty] = useState('5000');
  const [completedQty, setCompletedQty] = useState('0');
  const [efficiencyPct, setEfficiencyPct] = useState('82');
  const [shipmentDate, setShipmentDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [status, setStatus] = useState<OrderStatus>('Planned');
  const [merchandiser, setMerchandiser] = useState('MD. NILOY ISLAM');
  const [notes, setNotes] = useState('');

  // Quality Inspection Logs state
  const [qcSearch, setQcSearch] = useState('');
  const [qcStatusFilter, setQcStatusFilter] = useState<'All' | QualityStatus>('All');
  const [confirmDeleteQcId, setConfirmDeleteQcId] = useState<string | null>(null);
  const [qcModalOpen, setQcModalOpen] = useState(false);
  const [editingQc, setEditingQc] = useState<QualityLogItem | null>(null);
  const [qcSubmitting, setQcSubmitting] = useState(false);
  const [qcFormError, setQcFormError] = useState<string | null>(null);

  const [qcDateKey, setQcDateKey] = useState(() => new Date().toISOString().slice(0, 10));
  const [qcPoNumber, setQcPoNumber] = useState('');
  const [qcBuyerName, setQcBuyerName] = useState('');
  const [qcLineName, setQcLineName] = useState('Line A-01');
  const [qcInspectedQty, setQcInspectedQty] = useState('500');
  const [qcPassedQty, setQcPassedQty] = useState('490');
  const [qcDefectQty, setQcDefectQty] = useState('10');
  const [qcDefectType, setQcDefectType] = useState('Skip Stitch / Spot');
  const [qcInspectorName, setQcInspectorName] = useState('');
  const [qcStatus, setQcStatus] = useState<QualityStatus>('Passed');
  const [qcNotes, setQcNotes] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((o) => {
      if (statusFilter !== 'All' && o.status !== statusFilter) return false;
      if (!q) return true;
      return (
        o.poNumber.toLowerCase().includes(q) ||
        o.buyerName.toLowerCase().includes(q) ||
        o.styleName.toLowerCase().includes(q) ||
        o.lineName.toLowerCase().includes(q)
      );
    });
  }, [orders, search, statusFilter]);

  const orderTotals = useMemo(() => {
    let target = 0;
    let completed = 0;
    let effSum = 0;
    for (const o of orders) {
      target += o.targetQty || 0;
      completed += o.completedQty || 0;
      effSum += o.efficiencyPct || 0;
    }
    const completionPct = target > 0 ? Math.round((completed / target) * 100) : 0;
    const avgEff = orders.length > 0 ? Math.round(effSum / orders.length) : 0;
    return { target, completed, completionPct, avgEff };
  }, [orders]);

  const filteredQcLogs = useMemo(() => {
    const q = qcSearch.trim().toLowerCase();
    return qualityLogs.filter((log) => {
      if (qcStatusFilter !== 'All' && log.status !== qcStatusFilter) return false;
      if (!q) return true;
      return (
        log.poNumber.toLowerCase().includes(q) ||
        log.buyerName.toLowerCase().includes(q) ||
        log.lineName.toLowerCase().includes(q) ||
        log.inspectorName.toLowerCase().includes(q) ||
        log.defectType.toLowerCase().includes(q)
      );
    });
  }, [qualityLogs, qcSearch, qcStatusFilter]);

  const qcTotals = useMemo(() => {
    let inspected = 0;
    let passed = 0;
    let defects = 0;
    for (const log of qualityLogs) {
      inspected += log.inspectedQty || 0;
      passed += log.passedQty || 0;
      defects += log.defectQty || 0;
    }
    const passRate = inspected > 0 ? ((passed / inspected) * 100).toFixed(1) : '0.0';
    return { inspected, passed, defects, passRate };
  }, [qualityLogs]);

  function openCreateModal() {
    setEditingOrder(null);
    setPoNumber(`HFL-PO-${new Date().getFullYear()}-${4870 + orders.length}`);
    setBuyerName('');
    setStyleName('');
    setGarmentType('Knit Polo Shirt');
    setLineName('Line A-01');
    setTargetQty('5000');
    setCompletedQty('0');
    setEfficiencyPct('82');
    setShipmentDate(new Date().toISOString().slice(0, 10));
    setStatus('Planned');
    setMerchandiser('MD. NILOY ISLAM');
    setNotes('');
    setFormError(null);
    setModalOpen(true);
  }

  function openEditModal(o: ProductionOrderItem) {
    setEditingOrder(o);
    setPoNumber(o.poNumber);
    setBuyerName(o.buyerName);
    setStyleName(o.styleName);
    setGarmentType(o.garmentType);
    setLineName(o.lineName);
    setTargetQty(String(o.targetQty));
    setCompletedQty(String(o.completedQty));
    setEfficiencyPct(String(o.efficiencyPct));
    setShipmentDate(o.shipmentDate);
    setStatus(o.status);
    setMerchandiser(o.merchandiser);
    setNotes(o.notes);
    setFormError(null);
    setModalOpen(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    setSubmitting(true);
    try {
      const payload = {
        poNumber: poNumber.trim(),
        buyerName: buyerName.trim(),
        styleName: styleName.trim(),
        garmentType: garmentType.trim(),
        lineName: lineName.trim(),
        targetQty: Number(targetQty) || 1000,
        completedQty: Number(completedQty) || 0,
        efficiencyPct: Number(efficiencyPct) || 80,
        shipmentDate,
        status,
        merchandiser: merchandiser.trim(),
        notes: notes.trim(),
      };
      if (editingOrder) {
        await onUpdateOrder(editingOrder.id, payload);
      } else {
        await onCreateOrder(payload);
      }
      setModalOpen(false);
    } catch (err: any) {
      setFormError(err?.message || 'Unable to save production order.');
    } finally {
      setSubmitting(false);
    }
  }

  function openCreateQcModal() {
    setEditingQc(null);
    const defaultOrder = orders[0];
    setQcDateKey(new Date().toISOString().slice(0, 10));
    setQcPoNumber(defaultOrder?.poNumber ?? '');
    setQcBuyerName(defaultOrder?.buyerName ?? '');
    setQcLineName(defaultOrder?.lineName ?? 'Line A-01');
    setQcInspectedQty('500');
    setQcPassedQty('490');
    setQcDefectQty('10');
    setQcDefectType('None');
    setQcInspectorName('');
    setQcStatus('Passed');
    setQcNotes('');
    setQcFormError(null);
    setQcModalOpen(true);
  }

  function openEditQcModal(log: QualityLogItem) {
    setEditingQc(log);
    setQcDateKey(log.dateKey);
    setQcPoNumber(log.poNumber);
    setQcBuyerName(log.buyerName);
    setQcLineName(log.lineName);
    setQcInspectedQty(String(log.inspectedQty));
    setQcPassedQty(String(log.passedQty));
    setQcDefectQty(String(log.defectQty));
    setQcDefectType(log.defectType);
    setQcInspectorName(log.inspectorName);
    setQcStatus(log.status);
    setQcNotes(log.notes);
    setQcFormError(null);
    setQcModalOpen(true);
  }

  async function handleQcSubmit(e: React.FormEvent) {
    e.preventDefault();
    setQcFormError(null);
    setQcSubmitting(true);
    try {
      const payload = {
        dateKey: qcDateKey,
        poNumber: qcPoNumber.trim(),
        buyerName: qcBuyerName.trim(),
        lineName: qcLineName.trim(),
        inspectedQty: Number(qcInspectedQty) || 0,
        passedQty: Number(qcPassedQty) || 0,
        defectQty: Number(qcDefectQty) || 0,
        defectType: qcDefectType.trim() || 'None',
        inspectorName: qcInspectorName.trim(),
        status: qcStatus,
        notes: qcNotes.trim(),
      };
      if (editingQc) {
        await onUpdateQualityLog(editingQc.id, payload);
      } else {
        await onCreateQualityLog(payload);
      }
      setQcModalOpen(false);
    } catch (err: any) {
      setQcFormError(err?.message || 'Unable to save quality inspection log.');
    } finally {
      setQcSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Top Sub-Navigation + Header */}
      <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#9A7835] dark:text-[#E2C27A]">
            Garment Manufacturing, Target vs. Actual & Quality Assurance
          </p>
          <h2 className="font-display text-3xl font-semibold text-[#0B162C] dark:text-slate-100 mt-0.5">
            {subTab === 'orders'
              ? 'Buyer Orders & Line Output'
              : 'Quality Inspection Logs (QC)'}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-300 mt-1 tabular-nums">
            {subTab === 'orders'
              ? `${orders.length} active purchase orders · ${orderTotals.completed.toLocaleString()} / ${orderTotals.target.toLocaleString()} pcs (${orderTotals.completionPct}%)`
              : `${qualityLogs.length} quality inspection logs · ${qcTotals.passRate}% pass rate (${qcTotals.defects.toLocaleString()} defects logged)`}
          </p>
        </div>

        <div className="inline-flex items-center gap-1 p-1 bg-white dark:bg-[#0F1B33] border border-slate-200 dark:border-[#1E335A] rounded-xl self-start">
          <button
            type="button"
            onClick={() => setSubTab('orders')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
              subTab === 'orders'
                ? 'bg-[#0B162C] dark:bg-[#C9A45C] text-white dark:text-[#0B162C]'
                : 'text-slate-600 dark:text-slate-300 hover:text-[#0B162C] dark:hover:text-white'
            }`}
          >
            <Package className="w-3.5 h-3.5" />
            <span>Target vs. Actual ({orders.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('quality')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
              subTab === 'quality'
                ? 'bg-[#0B162C] dark:bg-[#C9A45C] text-white dark:text-[#0B162C]'
                : 'text-slate-600 dark:text-slate-300 hover:text-[#0B162C] dark:hover:text-white'
            }`}
          >
            <ClipboardCheck className="w-3.5 h-3.5" />
            <span>Quality Logs ({qualityLogs.length})</span>
          </button>
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-[#0F1B33] border border-slate-200 dark:border-[#1E335A] rounded-xl p-4">
          <p className="text-[11px] text-slate-500 dark:text-slate-400">Target Output</p>
          <p className="text-xl font-mono tabular-nums font-semibold text-[#0B162C] dark:text-slate-100 mt-0.5">
            {orderTotals.target.toLocaleString()} pcs
          </p>
        </div>
        <div className="bg-white dark:bg-[#0F1B33] border border-slate-200 dark:border-[#1E335A] rounded-xl p-4">
          <p className="text-[11px] text-slate-500 dark:text-slate-400">Actual Completed</p>
          <p className="text-xl font-mono tabular-nums font-semibold text-emerald-700 dark:text-emerald-400 mt-0.5">
            {orderTotals.completed.toLocaleString()} pcs
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
            {orderTotals.completionPct}% achieved · {orderTotals.avgEff}% avg eff
          </p>
        </div>
        <div className="bg-white dark:bg-[#0F1B33] border border-slate-200 dark:border-[#1E335A] rounded-xl p-4">
          <p className="text-[11px] text-slate-500 dark:text-slate-400">QC Inspected / Pass</p>
          <p className="text-xl font-mono tabular-nums font-semibold text-[#0B162C] dark:text-slate-100 mt-0.5">
            {qcTotals.passRate}%
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
            {qcTotals.passed.toLocaleString()} / {qcTotals.inspected.toLocaleString()} pcs
          </p>
        </div>
        <div className="bg-white dark:bg-[#0F1B33] border border-slate-200 dark:border-[#1E335A] rounded-xl p-4">
          <p className="text-[11px] text-slate-500 dark:text-slate-400">Defects / Rework</p>
          <p className="text-xl font-mono tabular-nums font-semibold text-amber-700 dark:text-amber-400 mt-0.5">
            {qcTotals.defects.toLocaleString()} pcs
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
            {qualityLogs.filter((l) => l.status !== 'Passed').length} logs needing review
          </p>
        </div>
      </div>

      {/* TAB 1: BUYER ORDERS (TARGET VS ACTUAL) */}
      {subTab === 'orders' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="relative flex-1 sm:max-w-xs">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search PO, buyer, style..."
                className="pl-8 pr-3 py-2 text-xs border border-slate-200 dark:border-[#263C66] bg-white dark:bg-[#0B1528] text-[#0B162C] dark:text-slate-100 rounded-lg w-full focus:outline-none focus:border-[#0B162C] dark:focus:border-[#C9A45C]"
              />
            </div>
            {permissions.canCreate && (
              <button
                type="button"
                onClick={openCreateModal}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-semibold bg-[#0B162C] dark:bg-[#C9A45C] text-white dark:text-[#0B162C] rounded-lg hover:bg-[#132240] dark:hover:bg-[#E2C27A] transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5 text-[#C9A45C] dark:text-[#0B162C]" />
                <span>New Production Order</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-[#0F1B33] border border-transparent dark:border-[#1E335A] rounded-lg max-w-full overflow-x-auto">
            <button
              type="button"
              onClick={() => setStatusFilter('All')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                statusFilter === 'All'
                  ? 'bg-white dark:bg-[#1A2D52] text-[#0B162C] dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-[#0B162C] dark:hover:text-white'
              }`}
            >
              All Orders
            </button>
            {ORDER_STATUSES.map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  statusFilter === st
                    ? 'bg-white dark:bg-[#1A2D52] text-[#0B162C] dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-[#0B162C] dark:hover:text-white'
                }`}
              >
                {st}
              </button>
            ))}
          </div>

          {/* Mobile Stacked Order Cards */}
          <div className="md:hidden space-y-3">
            {filtered.map((o) => {
              const pct = Math.min(100, Math.round((o.completedQty / Math.max(1, o.targetQty)) * 100));
              return (
                <div
                  key={o.id}
                  className="bg-white dark:bg-[#0F1B33] border border-slate-200 dark:border-[#1E335A] rounded-xl p-4 space-y-3 text-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-mono tabular-nums font-semibold text-[#9A7835] dark:text-[#E2C27A]">
                        {o.poNumber} · {o.lineName}
                      </p>
                      <p className="text-sm font-semibold text-[#0B162C] dark:text-slate-100 mt-0.5">
                        {o.buyerName}
                      </p>
                      <p className="text-slate-600 dark:text-slate-300">
                        {o.styleName} · {o.garmentType}
                      </p>
                    </div>
                    <span className="font-semibold text-[#0B162C] dark:text-slate-100 shrink-0">
                      {o.status}
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100 dark:border-[#1E335A] font-mono tabular-nums">
                    <div>
                      <p className="text-[10px] text-slate-400">Output</p>
                      <p className="font-semibold text-[#0B162C] dark:text-slate-100">
                        {o.completedQty.toLocaleString()} / {o.targetQty.toLocaleString()}
                      </p>
                      <p className="text-[10px] text-[#9A7835] dark:text-[#E2C27A]">{pct}%</p>
                    </div>
                    <div>
                      <p className="text-[10px] text-slate-400">Efficiency</p>
                      <p className="font-semibold text-[#0B162C] dark:text-slate-100">
                        {o.efficiencyPct}%
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] text-slate-400">Shipment</p>
                      <p className="font-semibold text-[#0B162C] dark:text-slate-100">
                        {o.shipmentDate}
                      </p>
                    </div>
                  </div>

                  {(permissions.canUpdate || permissions.canDelete) && (
                    <div className="pt-2 border-t border-slate-100 dark:border-[#1E335A] flex items-center justify-end gap-2">
                      {permissions.canUpdate && (
                        <button
                          type="button"
                          onClick={() => openEditModal(o)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium border border-slate-200 dark:border-[#263C66] rounded-lg text-[#0B162C] dark:text-slate-100"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>Edit</span>
                        </button>
                      )}
                      {permissions.canDelete &&
                        (confirmDeleteId === o.id ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={async () => {
                                await onDeleteOrder(o.id);
                                setConfirmDeleteId(null);
                              }}
                              className="px-2.5 py-1.5 text-xs font-semibold bg-red-600 text-white rounded-lg"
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
                            onClick={() => setConfirmDeleteId(o.id)}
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
            {filtered.length === 0 && (
              <div className="bg-white dark:bg-[#0F1B33] border border-slate-200 dark:border-[#1E335A] rounded-xl p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                No production orders match your filter.
              </div>
            )}
          </div>

          <div className="hidden md:block bg-white dark:bg-[#0F1B33] border border-slate-200 dark:border-[#1E335A] rounded-xl overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[820px]">
              <thead>
                <tr className="border-b border-slate-200 dark:border-[#1E335A] bg-slate-50/70 dark:bg-[#142341] text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  <th className="py-3 px-4">PO Number</th>
                  <th className="py-3 px-4">Buyer & Style</th>
                  <th className="py-3 px-4">Line</th>
                  <th className="py-3 px-4 text-right">Output / Target</th>
                  <th className="py-3 px-4 text-right">Efficiency</th>
                  <th className="py-3 px-4">Shipment Date</th>
                  <th className="py-3 px-4">Stage</th>
                  {(permissions.canUpdate || permissions.canDelete) && (
                    <th className="py-3 px-4 text-right">Actions</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[#1E335A] text-xs">
                {filtered.map((o) => {
                  const pct = Math.min(100, Math.round((o.completedQty / Math.max(1, o.targetQty)) * 100));
                  return (
                    <tr key={o.id} className="hover:bg-slate-50/70 dark:hover:bg-[#142341]/70 transition-colors">
                      <td className="py-3.5 px-4 font-mono tabular-nums font-semibold text-[#0B162C] dark:text-slate-100">
                        {o.poNumber}
                      </td>
                      <td className="py-3.5 px-4">
                        <p className="font-semibold text-[#0B162C] dark:text-slate-100">{o.buyerName}</p>
                        <p className="text-slate-500 dark:text-slate-400">
                          {o.styleName} · {o.garmentType}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 text-slate-700 dark:text-slate-200">{o.lineName}</td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums">
                        <span className="font-semibold text-[#0B162C] dark:text-slate-100">
                          {o.completedQty.toLocaleString()}
                        </span>
                        <span className="text-slate-400"> / {o.targetQty.toLocaleString()}</span>
                        <span className="block text-[11px] text-[#9A7835] dark:text-[#E2C27A]">
                          {pct}% complete
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums font-semibold text-[#0B162C] dark:text-slate-100">
                        {o.efficiencyPct}%
                      </td>
                      <td className="py-3.5 px-4 font-mono tabular-nums text-slate-700 dark:text-slate-200">
                        {o.shipmentDate}
                      </td>
                      <td className="py-3.5 px-4 font-medium text-[#0B162C] dark:text-slate-100">
                        {o.status}
                      </td>
                      {(permissions.canUpdate || permissions.canDelete) && (
                        <td className="py-3.5 px-4 text-right">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            {permissions.canUpdate && (
                              <button
                                type="button"
                                onClick={() => openEditModal(o)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 hover:text-[#0B162C] dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#1A2D52] rounded-md"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                                <span>Edit</span>
                              </button>
                            )}
                            {permissions.canDelete &&
                              (confirmDeleteId === o.id ? (
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      await onDeleteOrder(o.id);
                                      setConfirmDeleteId(null);
                                    }}
                                    className="px-2 py-1 text-[11px] font-semibold bg-red-600 text-white rounded"
                                  >
                                    Confirm
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(null)}
                                    className="px-1.5 py-1 text-[11px] text-slate-500 dark:text-slate-300"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(o.id)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-md"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  <span>Delete</span>
                                </button>
                              ))}
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={8} className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
                      No production orders match your filter.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: QUALITY INSPECTION LOGS */}
      {subTab === 'quality' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="relative flex-1 sm:max-w-xs">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={qcSearch}
                onChange={(e) => setQcSearch(e.target.value)}
                placeholder="Search PO, buyer, inspector, defect..."
                className="pl-8 pr-3 py-2 text-xs border border-slate-200 dark:border-[#263C66] bg-white dark:bg-[#0B1528] text-[#0B162C] dark:text-slate-100 rounded-lg w-full focus:outline-none focus:border-[#0B162C] dark:focus:border-[#C9A45C]"
              />
            </div>

            {permissions.canCreate && (
              <button
                type="button"
                onClick={openCreateQcModal}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-semibold bg-[#0B162C] dark:bg-[#C9A45C] text-white dark:text-[#0B162C] rounded-lg hover:bg-[#132240] dark:hover:bg-[#E2C27A] transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5 text-[#C9A45C] dark:text-[#0B162C]" />
                <span>Add Quality Inspection Log</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-[#0F1B33] border border-transparent dark:border-[#1E335A] rounded-lg w-fit max-w-full overflow-x-auto">
            {(['All', ...QUALITY_STATUSES] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setQcStatusFilter(st)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  qcStatusFilter === st
                    ? 'bg-white dark:bg-[#1A2D52] text-[#0B162C] dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-[#0B162C] dark:hover:text-white'
                }`}
              >
                {st}
              </button>
            ))}
          </div>

          {/* Mobile Quality Cards */}
          <div className="md:hidden space-y-3">
            {filteredQcLogs.map((log) => (
              <div
                key={log.id}
                className="bg-white dark:bg-[#0F1B33] border border-slate-200 dark:border-[#1E335A] rounded-xl p-4 space-y-2.5 text-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-mono tabular-nums text-[#9A7835] dark:text-[#E2C27A] font-semibold">
                      {log.dateKey} · {log.poNumber}
                    </p>
                    <p className="text-sm font-semibold text-[#0B162C] dark:text-slate-100 mt-0.5">
                      {log.buyerName} ({log.lineName})
                    </p>
                    <p className="text-slate-500 dark:text-slate-400">
                      Inspector: {log.inspectorName} · Defect: {log.defectType}
                    </p>
                  </div>
                  <span
                    className={`font-semibold shrink-0 ${
                      log.status === 'Passed'
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : log.status === 'Rework Required'
                          ? 'text-amber-700 dark:text-amber-400'
                          : 'text-red-700 dark:text-red-400'
                    }`}
                  >
                    {log.status}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100 dark:border-[#1E335A] font-mono tabular-nums">
                  <div>
                    <p className="text-[10px] text-slate-400">Inspected</p>
                    <p className="font-semibold text-[#0B162C] dark:text-slate-100">{log.inspectedQty}</p>
                  </div>
                  <div>
                    <p className="text-[10px] text-slate-400">Passed</p>
                    <p className="font-semibold text-emerald-700 dark:text-emerald-400">{log.passedQty}</p>
                  </div>
                  <div>
                    <p className="text-[10px] text-slate-400">Defects</p>
                    <p className="font-semibold text-red-700 dark:text-red-400">{log.defectQty}</p>
                  </div>
                </div>

                {(permissions.canUpdate || permissions.canDelete) && (
                  <div className="pt-2 border-t border-slate-100 dark:border-[#1E335A] flex items-center justify-end gap-2">
                    {permissions.canUpdate && (
                      <button
                        type="button"
                        onClick={() => openEditQcModal(log)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium border border-slate-200 dark:border-[#263C66] rounded-lg text-[#0B162C] dark:text-slate-100"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Edit</span>
                      </button>
                    )}
                    {permissions.canDelete &&
                      (confirmDeleteQcId === log.id ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={async () => {
                              await onDeleteQualityLog(log.id);
                              setConfirmDeleteQcId(null);
                            }}
                            className="px-2.5 py-1.5 text-xs font-semibold bg-red-600 text-white rounded-lg"
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteQcId(null)}
                            className="px-2 py-1.5 text-xs text-slate-600 dark:text-slate-300"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteQcId(log.id)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-red-700 dark:text-red-400 border border-red-200 dark:border-red-900/50 rounded-lg"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Delete</span>
                        </button>
                      ))}
                  </div>
                )}
              </div>
            ))}
            {filteredQcLogs.length === 0 && (
              <div className="bg-white dark:bg-[#0F1B33] border border-slate-200 dark:border-[#1E335A] rounded-xl p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                No quality inspection logs recorded yet.
              </div>
            )}
          </div>

          {/* Desktop Quality Logs Table */}
          <div className="hidden md:block bg-white dark:bg-[#0F1B33] border border-slate-200 dark:border-[#1E335A] rounded-xl overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[820px]">
              <thead>
                <tr className="border-b border-slate-200 dark:border-[#1E335A] bg-slate-50/70 dark:bg-[#142341] text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  <th className="py-3 px-4">Date & PO</th>
                  <th className="py-3 px-4">Buyer & Line</th>
                  <th className="py-3 px-4 text-right">Inspected</th>
                  <th className="py-3 px-4 text-right">Passed / Defect</th>
                  <th className="py-3 px-4">Defect & Inspector</th>
                  <th className="py-3 px-4">Status</th>
                  {(permissions.canUpdate || permissions.canDelete) && (
                    <th className="py-3 px-4 text-right">Actions</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[#1E335A] text-xs">
                {filteredQcLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/70 dark:hover:bg-[#142341]/70">
                    <td className="py-3.5 px-4 font-mono tabular-nums">
                      <p className="font-semibold text-[#0B162C] dark:text-slate-100">{log.poNumber}</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">{log.dateKey}</p>
                    </td>
                    <td className="py-3.5 px-4">
                      <p className="font-semibold text-[#0B162C] dark:text-slate-100">{log.buyerName}</p>
                      <p className="text-slate-500 dark:text-slate-400">{log.lineName}</p>
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-[#0B162C] dark:text-slate-100">
                      {log.inspectedQty.toLocaleString()}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums">
                      <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                        {log.passedQty.toLocaleString()}
                      </span>
                      <span className="text-slate-400"> / </span>
                      <span className="text-red-700 dark:text-red-400 font-semibold">
                        {log.defectQty.toLocaleString()}
                      </span>
                    </td>
                    <td className="py-3.5 px-4">
                      <p className="font-medium text-[#0B162C] dark:text-slate-100">{log.defectType}</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        QA: {log.inspectorName}
                      </p>
                    </td>
                    <td className="py-3.5 px-4">
                      <span
                        className={`font-semibold ${
                          log.status === 'Passed'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : log.status === 'Rework Required'
                              ? 'text-amber-700 dark:text-amber-400'
                              : 'text-red-700 dark:text-red-400'
                        }`}
                      >
                        {log.status}
                      </span>
                    </td>
                    {(permissions.canUpdate || permissions.canDelete) && (
                      <td className="py-3.5 px-4 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          {permissions.canUpdate && (
                            <button
                              type="button"
                              onClick={() => openEditQcModal(log)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#1A2D52] rounded-md"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              <span>Edit</span>
                            </button>
                          )}
                          {permissions.canDelete &&
                            (confirmDeleteQcId === log.id ? (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await onDeleteQualityLog(log.id);
                                    setConfirmDeleteQcId(null);
                                  }}
                                  className="px-2 py-1 text-[11px] font-semibold bg-red-600 text-white rounded"
                                >
                                  Confirm
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteQcId(null)}
                                  className="px-1.5 py-1 text-[11px] text-slate-500 dark:text-slate-300"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteQcId(log.id)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-md"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>Delete</span>
                              </button>
                            ))}
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
                {filteredQcLogs.length === 0 && (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
                      No quality inspection logs recorded yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Production Order Modal */}
      <ModalShell
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        subtitle="Production Order Entry"
        title={editingOrder ? 'Update Production Order' : 'New Buyer Order'}
        maxWidthClass="max-w-xl"
      >
        <form onSubmit={handleSubmit} className="flex-1 min-h-0 flex flex-col">
          <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 space-y-4">
            {formError && (
              <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-xs text-red-700 dark:text-red-300">
                {formError}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  PO Number
                </label>
                <input
                  type="text"
                  required
                  disabled={Boolean(editingOrder)}
                  value={poNumber}
                  onChange={(e) => setPoNumber(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-200 dark:border-[#263C66] bg-white dark:bg-[#0B1528] text-[#0B162C] dark:text-slate-100 rounded-lg disabled:bg-slate-50 dark:disabled:bg-[#142341]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Buyer Name
                </label>
                <input
                  type="text"
                  required
                  value={buyerName}
                  onChange={(e) => setBuyerName(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-[#263C66] bg-white dark:bg-[#0B1528] text-[#0B162C] dark:text-slate-100 rounded-lg"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Style Name
                </label>
                <input
                  type="text"
                  required
                  value={styleName}
                  onChange={(e) => setStyleName(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-[#263C66] bg-white dark:bg-[#0B1528] text-[#0B162C] dark:text-slate-100 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Garment Type
                </label>
                <input
                  type="text"
                  required
                  value={garmentType}
                  onChange={(e) => setGarmentType(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-[#263C66] bg-white dark:bg-[#0B1528] text-[#0B162C] dark:text-slate-100 rounded-lg"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Sewing Line
                </label>
                <input
                  type="text"
                  required
                  value={lineName}
                  onChange={(e) => setLineName(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-[#263C66] bg-white dark:bg-[#0B1528] text-[#0B162C] dark:text-slate-100 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Target Qty
                </label>
                <input
                  type="number"
                  min={1}
                  required
                  value={targetQty}
                  onChange={(e) => setTargetQty(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-200 dark:border-[#263C66] bg-white dark:bg-[#0B1528] text-[#0B162C] dark:text-slate-100 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Completed Qty
                </label>
                <input
                  type="number"
                  min={0}
                  required
                  value={completedQty}
                  onChange={(e) => setCompletedQty(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-200 dark:border-[#263C66] bg-white dark:bg-[#0B1528] text-[#0B162C] dark:text-slate-100 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Efficiency %
                </label>
                <input
                  type="number"
                  min={0}
                  max={150}
                  required
                  value={efficiencyPct}
                  onChange={(e) => setEfficiencyPct(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-200 dark:border-[#263C66] bg-white dark:bg-[#0B1528] text-[#0B162C] dark:text-slate-100 rounded-lg"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Shipment Date
                </label>
                <input
                  type="date"
                  required
                  value={shipmentDate}
                  onChange={(e) => setShipmentDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-200 dark:border-[#263C66] bg-white dark:bg-[#0B1528] text-[#0B162C] dark:text-slate-100 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Stage
                </label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as OrderStatus)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-[#263C66] rounded-lg bg-white dark:bg-[#0B1528] text-[#0B162C] dark:text-slate-100"
                >
                  {ORDER_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Merchandiser
                </label>
                <input
                  type="text"
                  required
                  value={merchandiser}
                  onChange={(e) => setMerchandiser(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-[#263C66] bg-white dark:bg-[#0B1528] text-[#0B162C] dark:text-slate-100 rounded-lg"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                Production Notes
              </label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-[#263C66] bg-white dark:bg-[#0B1528] text-[#0B162C] dark:text-slate-100 rounded-lg"
              />
            </div>
          </div>

          <div className="shrink-0 px-4 sm:px-6 py-3.5 bg-[#F8F9FB] dark:bg-[#0B1528] border-t border-slate-200 dark:border-[#1E335A] flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-[#142341] border border-slate-200 dark:border-[#263C66] rounded-lg hover:bg-slate-50 min-h-[38px]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2.5 text-xs font-semibold bg-[#0B162C] dark:bg-[#C9A45C] text-white dark:text-[#0B162C] rounded-lg hover:bg-[#132240] dark:hover:bg-[#E2C27A] disabled:opacity-60 min-h-[38px]"
            >
              {submitting ? 'Saving...' : editingOrder ? 'Save Order' : 'Create Order'}
            </button>
          </div>
        </form>
      </ModalShell>

      {/* Quality Inspection Log Modal */}
      <ModalShell
        open={qcModalOpen}
        onClose={() => setQcModalOpen(false)}
        subtitle="Quality Assurance Inspection"
        title={editingQc ? 'Update Quality Inspection Log' : 'New Quality Inspection Log'}
        maxWidthClass="max-w-xl"
      >
        <form onSubmit={handleQcSubmit} className="flex-1 min-h-0 flex flex-col">
          <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 space-y-4">
            {qcFormError && (
              <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-xs text-red-700 dark:text-red-300">
                {qcFormError}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Inspection Date
                </label>
                <input
                  type="date"
                  required
                  value={qcDateKey}
                  onChange={(e) => setQcDateKey(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-200 dark:border-[#263C66] bg-white dark:bg-[#0B1528] text-[#0B162C] dark:text-slate-100 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  PO Number
                </label>
                <input
                  type="text"
                  required
                  value={qcPoNumber}
                  onChange={(e) => setQcPoNumber(e.target.value)}
                  placeholder="HFL-PO-2026-4870"
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-200 dark:border-[#263C66] bg-white dark:bg-[#0B1528] text-[#0B162C] dark:text-slate-100 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Line
                </label>
                <input
                  type="text"
                  required
                  value={qcLineName}
                  onChange={(e) => setQcLineName(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-[#263C66] bg-white dark:bg-[#0B1528] text-[#0B162C] dark:text-slate-100 rounded-lg"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Buyer Name
                </label>
                <input
                  type="text"
                  required
                  value={qcBuyerName}
                  onChange={(e) => setQcBuyerName(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-[#263C66] bg-white dark:bg-[#0B1528] text-[#0B162C] dark:text-slate-100 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Quality Inspector Name
                </label>
                <input
                  type="text"
                  required
                  value={qcInspectorName}
                  onChange={(e) => setQcInspectorName(e.target.value)}
                  placeholder="Quality Inspector / Controller"
                  className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-[#263C66] bg-white dark:bg-[#0B1528] text-[#0B162C] dark:text-slate-100 rounded-lg"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Inspected Qty
                </label>
                <input
                  type="number"
                  min={1}
                  required
                  value={qcInspectedQty}
                  onChange={(e) => setQcInspectedQty(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-200 dark:border-[#263C66] bg-white dark:bg-[#0B1528] text-[#0B162C] dark:text-slate-100 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Passed Qty
                </label>
                <input
                  type="number"
                  min={0}
                  required
                  value={qcPassedQty}
                  onChange={(e) => setQcPassedQty(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-200 dark:border-[#263C66] bg-white dark:bg-[#0B1528] text-[#0B162C] dark:text-slate-100 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Defect Qty
                </label>
                <input
                  type="number"
                  min={0}
                  required
                  value={qcDefectQty}
                  onChange={(e) => setQcDefectQty(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-200 dark:border-[#263C66] bg-white dark:bg-[#0B1528] text-[#0B162C] dark:text-slate-100 rounded-lg"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Primary Defect Type
                </label>
                <input
                  type="text"
                  value={qcDefectType}
                  onChange={(e) => setQcDefectType(e.target.value)}
                  placeholder="e.g. Skip Stitch, Stain, None"
                  className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-[#263C66] bg-white dark:bg-[#0B1528] text-[#0B162C] dark:text-slate-100 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  QC Decision Status
                </label>
                <select
                  value={qcStatus}
                  onChange={(e) => setQcStatus(e.target.value as QualityStatus)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-[#263C66] rounded-lg bg-white dark:bg-[#0B1528] text-[#0B162C] dark:text-slate-100"
                >
                  {QUALITY_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                Inspection Notes
              </label>
              <textarea
                rows={2}
                value={qcNotes}
                onChange={(e) => setQcNotes(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-[#263C66] bg-white dark:bg-[#0B1528] text-[#0B162C] dark:text-slate-100 rounded-lg"
              />
            </div>
          </div>

          <div className="shrink-0 px-4 sm:px-6 py-3.5 bg-[#F8F9FB] dark:bg-[#0B1528] border-t border-slate-200 dark:border-[#1E335A] flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setQcModalOpen(false)}
              className="px-4 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-[#142341] border border-slate-200 dark:border-[#263C66] rounded-lg hover:bg-slate-50 min-h-[38px]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={qcSubmitting}
              className="px-5 py-2.5 text-xs font-semibold bg-[#0B162C] dark:bg-[#C9A45C] text-white dark:text-[#0B162C] rounded-lg hover:bg-[#132240] dark:hover:bg-[#E2C27A] disabled:opacity-60 min-h-[38px]"
            >
              {qcSubmitting ? 'Saving...' : editingQc ? 'Save QC Log' : 'Create QC Log'}
            </button>
          </div>
        </form>
      </ModalShell>
    </div>
  );
}
