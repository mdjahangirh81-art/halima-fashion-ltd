import { useMemo, useState } from 'react';
import {
  Calendar,
  CheckCircle,
  Clock,
  ExternalLink,
  Eye,
  FileCheck2,
  Filter,
  Image as ImageIcon,
  Mail,
  MessageCircle,
  Package,
  Phone,
  Save,
  Search,
  Shield,
  Trash2,
  User as UserIcon,
  X,
} from 'lucide-react';
import type { BuyerInquiry, BuyerInquiryStatus, RolePermissions, UserAccount } from '../types/factory';
import { useLanguage } from '../lib/i18n';
import { ModalShell } from './ModalShell';

interface BuyerInquiriesAdminViewProps {
  inquiries: BuyerInquiry[];
  user: UserAccount | null;
  permissions: RolePermissions | null;
  onUpdateInquiry: (
    id: string,
    patch: Partial<Omit<BuyerInquiry, 'id' | 'createdAt' | 'updatedAt' | 'inquiryNumber'>>
  ) => Promise<void>;
  onDeleteInquiry: (id: string) => Promise<void>;
}

const STATUS_OPTIONS: BuyerInquiryStatus[] = [
  'Pending',
  'Contacted',
  'Sample Approved',
  'Order Confirmed',
  'In Production',
  'Completed',
  'Rejected',
];

function getStatusBadgeClass(status: BuyerInquiryStatus): string {
  switch (status) {
    case 'Pending':
      return 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30';
    case 'Contacted':
      return 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30';
    case 'Sample Approved':
      return 'bg-purple-500/15 text-purple-700 dark:text-purple-300 border-purple-500/30';
    case 'Order Confirmed':
      return 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30';
    case 'In Production':
      return 'bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/30';
    case 'Completed':
      return 'bg-teal-500/15 text-teal-700 dark:text-teal-300 border-teal-500/30';
    case 'Rejected':
      return 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30';
    default:
      return 'bg-slate-500/15 text-slate-700 dark:text-slate-300 border-slate-500/30';
  }
}

function formatWhatsAppLink(phone?: string, text?: string): string {
  if (!phone) return '';
  const digits = phone.replace(/\D/g, '');
  if (!digits) return '';
  const intl = digits.startsWith('0') ? `88${digits}` : digits;
  const msg = text ? `?text=${encodeURIComponent(text)}` : '';
  return `https://wa.me/${intl}${msg}`;
}

export function BuyerInquiriesAdminView({
  inquiries,
  user,
  permissions,
  onUpdateInquiry,
  onDeleteInquiry,
}: BuyerInquiriesAdminViewProps) {
  const { lang, t } = useLanguage();
  const isBn = lang === 'bn';
  const isAdmin = user?.role === 'admin';

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('All');
  const [selectedInquiry, setSelectedInquiry] = useState<BuyerInquiry | null>(null);
  const [inspectPhotoUrl, setInspectPhotoUrl] = useState<string | null>(null);
  const [notesDrafts, setNotesDrafts] = useState<Record<string, string>>({});
  const [savingNotesId, setSavingNotesId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const filteredInquiries = useMemo(() => {
    return inquiries.filter((inq) => {
      if (statusFilter !== 'All' && inq.status !== statusFilter) return false;
      if (!search.trim()) return true;
      const q = search.toLowerCase();
      return (
        inq.inquiryNumber.toLowerCase().includes(q) ||
        inq.buyerName.toLowerCase().includes(q) ||
        inq.companyName.toLowerCase().includes(q) ||
        inq.garmentCategory.toLowerCase().includes(q) ||
        (inq.country && inq.country.toLowerCase().includes(q)) ||
        (inq.email && inq.email.toLowerCase().includes(q)) ||
        (inq.phone && inq.phone.includes(q))
      );
    });
  }, [inquiries, search, statusFilter]);

  const handleStatusChange = async (inq: BuyerInquiry, newStatus: BuyerInquiryStatus) => {
    try {
      await onUpdateInquiry(inq.id, { status: newStatus });
      if (selectedInquiry?.id === inq.id) {
        setSelectedInquiry({ ...selectedInquiry, status: newStatus });
      }
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to update status');
    }
  };

  const handleSaveNotes = async (inquiryId: string) => {
    const draft = notesDrafts[inquiryId];
    if (draft === undefined) return;
    try {
      setSavingNotesId(inquiryId);
      await onUpdateInquiry(inquiryId, { adminNotes: draft });
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to save admin notes');
    } finally {
      setSavingNotesId(null);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await onDeleteInquiry(id);
      setConfirmDeleteId(null);
      if (selectedInquiry?.id === id) {
        setSelectedInquiry(null);
      }
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to delete inquiry');
    }
  };

  if (!isAdmin) {
    return (
      <div className="p-6 text-center bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-900 rounded-xl my-6">
        <Shield className="w-10 h-10 text-rose-500 mx-auto mb-2" />
        <h3 className="text-base font-bold text-rose-800 dark:text-rose-200">
          {isBn ? 'গোপনীয় বায়ার ইনবক্স - শুধুমাত্র অ্যাডমিন অনুমতিপ্রাপ্ত' : 'Confidential Buyer Inbox - Admin Access Only'}
        </h3>
        <p className="text-xs sm:text-sm text-rose-700 dark:text-rose-300 mt-1 max-w-md mx-auto">
          {isBn
            ? 'আন্তর্জাতিক ও স্থানীয় বায়ারদের অর্ডার অনুসন্ধান, দর ও স্যাম্পল তথ্য সুরক্ষিত রাখার উদ্দেশ্যে শুধুমাত্র অ্যাডমিন এই তালিকা দেখতে পারবেন।'
            : 'Buyer orders and commercial rates are strictly restricted to Factory Owner/Admin to protect trade secrets.'}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Banner & Stats */}
      <div className="bg-gradient-to-r from-[#0B162C] to-[#152545] text-white p-4 sm:p-6 rounded-xl border border-[#C9A45C]/30 shadow-lg">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded bg-[#C9A45C]/20 border border-[#C9A45C]/40 text-[#EBDDC0] text-xs font-semibold uppercase tracking-wider mb-2">
              <Shield className="w-3.5 h-3.5 text-[#C9A45C]" />
              <span>{isBn ? 'গোপনীয় বাণিজ্যিক ইনবক্স' : 'Confidential Commercial Inbox'}</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
              {t('titleBuyerInquiries')}
            </h2>
            <p className="text-xs sm:text-sm text-slate-300 mt-1">
              {t('subBuyerInquiries')}
            </p>
          </div>

          <div className="flex items-center gap-2 bg-white/10 dark:bg-black/20 backdrop-blur-xs px-3.5 py-2 rounded-lg border border-white/10 self-start sm:self-auto">
            <Package className="w-5 h-5 text-[#C9A45C]" />
            <div>
              <p className="text-[10px] text-slate-300 uppercase tracking-wider font-semibold">
                {isBn ? 'মোট অনুসন্ধান' : 'Total Inquiries'}
              </p>
              <p className="text-base sm:text-lg font-bold text-white">
                {inquiries.length} {isBn ? 'টি অর্ডার' : 'orders'}
              </p>
            </div>
          </div>
        </div>

        {/* Search & Filter Bar */}
        <div className="mt-5 pt-4 border-t border-white/15 flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={
                isBn
                  ? 'রেফারেন্স (HFL-BUY-...), বায়ারের নাম, কোম্পানি বা ক্যাটাগরি দিয়ে খুঁজুন...'
                  : 'Search by Ref (HFL-BUY-...), Buyer, Company, Category, Phone...'
              }
              className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm bg-white/15 dark:bg-black/40 border border-white/20 rounded-lg text-white placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-[#C9A45C]"
            />
          </div>

          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            <Filter className="w-4 h-4 text-slate-300 shrink-0" />
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-2 text-xs sm:text-sm bg-white/15 dark:bg-[#0B162C] border border-white/20 rounded-lg text-white focus:outline-none focus:ring-1 focus:ring-[#C9A45C]"
            >
              <option value="All" className="bg-[#0B162C] text-white">
                {isBn ? 'সকল স্ট্যাটাস' : 'All Statuses'} ({inquiries.length})
              </option>
              {STATUS_OPTIONS.map((st) => (
                <option key={st} value={st} className="bg-[#0B162C] text-white">
                  {st} ({inquiries.filter((x) => x.status === st).length})
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Inquiries List */}
      {filteredInquiries.length === 0 ? (
        <div className="p-10 text-center bg-white dark:bg-[#0F1B33] border border-slate-200 dark:border-[#243963] rounded-xl">
          <Package className="w-12 h-12 text-slate-400 mx-auto mb-3" />
          <h4 className="text-base font-semibold text-slate-800 dark:text-slate-200">
            {isBn ? 'কোনো বায়ার অর্ডার পাওয়া যায়নি' : 'No Buyer Inquiries Found'}
          </h4>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
            {isBn
              ? 'ওয়েবসাইটের "বায়ার অর্ডার" বাটনে ক্লিক করে বায়ার সরাসরি স্যাম্পল ও কোটেশন পাঠাতে পারেন।'
              : 'Buyers can submit order inquiries and samples anytime via the public "Buyer Order" button.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4">
          {filteredInquiries.map((inq) => {
            const currentNotes =
              notesDrafts[inq.id] !== undefined
                ? notesDrafts[inq.id]
                : inq.adminNotes || '';
            const isSavingThisNotes = savingNotesId === inq.id;

            return (
              <div
                key={inq.id}
                className="bg-white dark:bg-[#0F1B33] border border-slate-200 dark:border-[#243963] rounded-xl p-4 sm:p-5 shadow-sm hover:border-[#C9A45C]/50 transition-all space-y-4"
              >
                {/* Header Row */}
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 pb-3 border-b border-slate-100 dark:border-slate-800">
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <span className="px-2.5 py-1 bg-[#0B162C] text-[#C9A45C] font-mono font-bold text-xs tracking-wider rounded border border-[#C9A45C]/40">
                      {inq.inquiryNumber}
                    </span>
                    <span
                      className={`px-2.5 py-0.5 text-xs font-semibold rounded-full border ${getStatusBadgeClass(
                        inq.status
                      )}`}
                    >
                      {inq.status}
                    </span>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 inline-flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5" />
                      {new Date(inq.createdAt).toLocaleDateString(
                        isBn ? 'bn-BD' : 'en-US',
                        {
                          year: 'numeric',
                          month: 'short',
                          day: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        }
                      )}
                    </span>
                  </div>

                  {/* Actions & Status Dropdown */}
                  <div className="flex items-center gap-2 self-start sm:self-auto">
                    <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                      {isBn ? 'স্ট্যাটাস পরিবর্তন:' : 'Status:'}
                    </label>
                    <select
                      value={inq.status}
                      onChange={(e) =>
                        handleStatusChange(inq, e.target.value as BuyerInquiryStatus)
                      }
                      className="px-2.5 py-1 text-xs font-semibold bg-slate-100 dark:bg-[#0B162C] border border-slate-300 dark:border-[#243963] rounded text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-[#C9A45C]"
                    >
                      {STATUS_OPTIONS.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>

                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(inq.id)}
                      className="p-1.5 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 rounded hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                      title={t('deleteBtn')}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Content Grid */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                  {/* Col 1: Buyer Contact & Company */}
                  <div className="space-y-2.5">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-[#C9A45C] flex items-center gap-1.5">
                      <UserIcon className="w-3.5 h-3.5" />
                      {isBn ? 'বায়ার ও প্রতিষ্ঠান' : 'Buyer & Company'}
                    </h4>
                    <div className="space-y-1">
                      <p className="text-sm font-bold text-slate-900 dark:text-white">
                        {inq.buyerName}
                      </p>
                      <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
                        {inq.companyName}{' '}
                        {inq.country ? `· ${inq.country}` : ''}
                      </p>
                    </div>

                    <div className="space-y-1 text-xs text-slate-600 dark:text-slate-300">
                      <p className="flex items-center gap-1.5">
                        <Mail className="w-3.5 h-3.5 text-slate-400" />
                        <a
                          href={`mailto:${inq.email}`}
                          className="hover:text-[#C9A45C] underline underline-offset-2"
                        >
                          {inq.email}
                        </a>
                      </p>
                      <p className="flex items-center gap-1.5">
                        <Phone className="w-3.5 h-3.5 text-slate-400" />
                        <a
                          href={`tel:${inq.phone}`}
                          className="hover:text-[#C9A45C]"
                        >
                          {inq.phone}
                        </a>
                      </p>
                    </div>

                    {/* Quick WhatsApp Button */}
                    <a
                      href={formatWhatsAppLink(
                        inq.whatsapp || inq.phone,
                        `Hello ${inq.buyerName}, this is Halima Fashion Ltd. regarding your inquiry ${inq.inquiryNumber} for ${inq.garmentCategory} (${inq.quantityPcs} pcs).`
                      )}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded text-xs font-semibold transition-colors shadow-xs"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>{isBn ? 'হোয়াটসঅ্যাপে চ্যাট করুন' : 'WhatsApp Buyer'}</span>
                    </a>

                    {inq.buyerBio && (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 italic bg-slate-50 dark:bg-slate-900/40 p-2 rounded border border-slate-200 dark:border-slate-800">
                        "{inq.buyerBio}"
                      </p>
                    )}
                  </div>

                  {/* Col 2: Garment Specifications & Quantities */}
                  <div className="space-y-2.5">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-[#C9A45C] flex items-center gap-1.5">
                      <Package className="w-3.5 h-3.5" />
                      {isBn ? 'পোশাকের বিবরণ ও কোয়ান্টিটি' : 'Garment Specs & Quantity'}
                    </h4>

                    <div className="bg-slate-50 dark:bg-[#0B162C]/60 p-3 rounded-lg border border-slate-200 dark:border-[#243963] space-y-2 text-xs">
                      <div className="flex justify-between">
                        <span className="text-slate-500 dark:text-slate-400">{isBn ? 'ক্যাটাগরি:' : 'Category:'}</span>
                        <span className="font-bold text-slate-800 dark:text-slate-200">
                          {inq.garmentCategory}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500 dark:text-slate-400">{isBn ? 'পরিমাণ:' : 'Quantity:'}</span>
                        <span className="font-extrabold text-emerald-600 dark:text-emerald-400">
                          {inq.quantityPcs.toLocaleString()} pcs
                        </span>
                      </div>
                      {inq.targetPrice && (
                        <div className="flex justify-between">
                          <span className="text-slate-500 dark:text-slate-400">{isBn ? 'টার্গেট রেট:' : 'Target Price:'}</span>
                          <span className="font-semibold text-amber-600 dark:text-amber-400">
                            {inq.targetPrice}
                          </span>
                        </div>
                      )}
                      {inq.deliveryTimelineDays && (
                        <div className="flex justify-between">
                          <span className="text-slate-500 dark:text-slate-400">{isBn ? 'ডেলিভারি দিন:' : 'Delivery Days:'}</span>
                          <span className="font-medium text-slate-700 dark:text-slate-300">
                            {inq.deliveryTimelineDays} days
                          </span>
                        </div>
                      )}
                    </div>

                    {inq.fabricSpecs && (
                      <div>
                        <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
                          {isBn ? 'ফেব্রিক্স বিবরণ:' : 'Fabric Specs:'}
                        </span>
                        <p className="text-xs text-slate-700 dark:text-slate-300">
                          {inq.fabricSpecs}
                        </p>
                      </div>
                    )}

                    {inq.qualityRequirements && (
                      <div>
                        <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
                          {isBn ? 'কোয়ালিটি মানদণ্ড:' : 'Quality Standards:'}
                        </span>
                        <p className="text-xs text-slate-700 dark:text-slate-300">
                          {inq.qualityRequirements}
                        </p>
                      </div>
                    )}

                    {inq.productionInstructions && (
                      <div>
                        <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
                          {isBn ? 'প্রোডাকশন নির্দেশনা:' : 'Production Notes:'}
                        </span>
                        <p className="text-xs text-slate-700 dark:text-slate-300">
                          {inq.productionInstructions}
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Col 3: Sample Tech-Pack & Private Admin Notes */}
                  <div className="space-y-2.5">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-[#C9A45C] flex items-center gap-1.5">
                      <ImageIcon className="w-3.5 h-3.5" />
                      {isBn ? 'স্যাম্পল ছবি ও ইন্টারনাল নোট' : 'Sample Image & Admin Notes'}
                    </h4>

                    {/* Sample Image Preview */}
                    {inq.samplePhotoUrl ? (
                      <div className="relative group border border-slate-200 dark:border-[#243963] rounded-lg overflow-hidden bg-slate-100 dark:bg-black/30">
                        <img
                          src={inq.samplePhotoUrl}
                          alt="Sample / Tech-pack"
                          className="w-full h-36 object-cover object-center group-hover:scale-105 transition-transform"
                        />
                        <button
                          type="button"
                          onClick={() => setInspectPhotoUrl(inq.samplePhotoUrl || null)}
                          className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center gap-1 text-white text-xs font-semibold transition-opacity"
                        >
                          <Eye className="w-4 h-4" />
                          <span>{isBn ? 'বড় করে দেখুন' : 'Inspect Sample'}</span>
                        </button>
                      </div>
                    ) : (
                      <div className="h-24 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 flex items-center justify-center text-xs text-slate-400">
                        {isBn ? 'কোনো স্যাম্পল ছবি দেওয়া হয়নি' : 'No sample image uploaded'}
                      </div>
                    )}

                    {/* Admin Private Notes */}
                    <div className="space-y-1">
                      <div className="flex items-center justify-between">
                        <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                          {isBn ? '🔒 অ্যাডমিন প্রাইভেট নোট:' : '🔒 Admin Private Notes:'}
                        </label>
                        {notesDrafts[inq.id] !== undefined &&
                          notesDrafts[inq.id] !== (inq.adminNotes || '') && (
                            <button
                              type="button"
                              onClick={() => handleSaveNotes(inq.id)}
                              disabled={isSavingThisNotes}
                              className="text-[11px] font-bold text-amber-600 dark:text-[#C9A45C] hover:underline inline-flex items-center gap-1"
                            >
                              <Save className="w-3 h-3" />
                              <span>{isSavingThisNotes ? '...' : isBn ? 'সংরক্ষণ' : 'Save'}</span>
                            </button>
                          )}
                      </div>
                      <textarea
                        rows={2}
                        value={currentNotes}
                        onChange={(e) =>
                          setNotesDrafts({ ...notesDrafts, [inq.id]: e.target.value })
                        }
                        placeholder={
                          isBn
                            ? 'বায়ারের সাথে আলাপ, দর কষাকষি বা স্যাম্পল অনুমোদনের নোট লিখুন...'
                            : 'Write internal status notes, price negotiation, or fabric source...'
                        }
                        className="w-full px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-[#0B162C] border border-slate-300 dark:border-[#243963] rounded text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-[#C9A45C]"
                      />
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Lightbox / Modal for inspecting full resolution sample photo */}
      {inspectPhotoUrl && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setInspectPhotoUrl(null)}
          className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-w-4xl max-h-[90vh] bg-slate-900 rounded-xl overflow-hidden flex flex-col"
          >
            <div className="p-3 bg-[#0B162C] flex items-center justify-between text-white border-b border-slate-800">
              <span className="text-xs font-semibold text-[#C9A45C]">
                {isBn ? 'স্যাম্পল বা টেক-প্যাক পরিদর্শন' : 'Sample / Tech-Pack Inspection'}
              </span>
              <button
                type="button"
                onClick={() => setInspectPhotoUrl(null)}
                className="p-1 hover:bg-white/10 rounded text-slate-300 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-2 overflow-auto flex items-center justify-center">
              <img
                src={inspectPhotoUrl}
                alt="Enlarged Tech-Pack Sample"
                className="max-h-[80vh] w-auto object-contain rounded"
              />
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {confirmDeleteId && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setConfirmDeleteId(null)}
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-[#0F1B33] text-slate-900 dark:text-white rounded-xl max-w-sm w-full p-5 space-y-4 border border-rose-500/40 shadow-xl"
          >
            <div className="w-12 h-12 rounded-full bg-rose-500/20 text-rose-500 flex items-center justify-center mx-auto">
              <Trash2 className="w-6 h-6" />
            </div>
            <div className="text-center space-y-1">
              <h4 className="text-base font-bold">
                {isBn ? 'অর্ডার অনুসন্ধান মুছে ফেলবেন?' : 'Delete Order Inquiry?'}
              </h4>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {isBn
                  ? 'এই বায়ার অর্ডারটি স্থায়ীভাবে মুছে যাবে। এই কাজটি আর ফেরানো যাবে না।'
                  : 'This confidential buyer inquiry will be permanently deleted from MongoDB.'}
              </p>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteId(null)}
                className="flex-1 px-3 py-2 text-xs font-semibold bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 rounded-lg text-slate-800 dark:text-slate-200"
              >
                {t('cancelBtn')}
              </button>
              <button
                type="button"
                onClick={() => handleDelete(confirmDeleteId)}
                className="flex-1 px-3 py-2 text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white rounded-lg"
              >
                {t('deleteBtn')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
