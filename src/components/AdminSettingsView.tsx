import { useEffect, useState } from 'react';
import {
  Award,
  Building2,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  DollarSign,
  MessageCircle,
  Package,
  Plus,
  Save,
  Shield,
  ShoppingBag,
  Tag,
  Trash2,
  UserCheck,
  Users,
} from 'lucide-react';
import type { FactorySettings } from '../types/factory';
import { useLanguage } from '../lib/i18n';
import type { DashboardTabTarget } from './DashboardOverview';

interface AdminSettingsViewProps {
  settings: FactorySettings;
  counts: {
    workers: number;
    orders: number;
    qualityLogs: number;
    accounting: number;
    schedules: number;
    users: number;
    owners?: number;
    feedPosts?: number;
    buyerInquiries?: number;
  };
  onSaveSettings: (patch: Partial<FactorySettings>) => Promise<void>;
  onNavigateTab: (tab: DashboardTabTarget) => void;
}

function formatWhatsAppUrl(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return '';
  const intl = digits.startsWith('0') ? `88${digits}` : digits;
  return `https://wa.me/${intl}`;
}

export function AdminSettingsView({
  settings,
  counts,
  onSaveSettings,
  onNavigateTab,
}: AdminSettingsViewProps) {
  const { lang } = useLanguage();

  const [companyName, setCompanyName] = useState(settings.companyName);
  const [tagline, setTagline] = useState(settings.tagline);
  const [managerName, setManagerName] = useState(settings.managerName);
  const [managerTitle, setManagerTitle] = useState(settings.managerTitle);
  const [phonesText, setPhonesText] = useState(settings.phones.join(', '));
  const [whatsappNumber, setWhatsappNumber] = useState(settings.whatsappNumber);
  const [email, setEmail] = useState(settings.email);
  const [address, setAddress] = useState(settings.address);
  const [country, setCountry] = useState(settings.country);
  const [operatingHours, setOperatingHours] = useState(settings.operatingHours);
  const [standardShiftHours, setStandardShiftHours] = useState(
    String(settings.standardShiftHours)
  );
  const [overtimeMultiplier, setOvertimeMultiplier] = useState(
    String(settings.overtimeMultiplier)
  );
  const [weeklyOffDay, setWeeklyOffDay] = useState(settings.weeklyOffDay);
  const [designations, setDesignations] = useState<string[]>(settings.designations);
  const [salaryCategories, setSalaryCategories] = useState<string[]>(
    settings.salaryCategories
  );

  const [newDesignation, setNewDesignation] = useState('');
  const [newCategory, setNewCategory] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  useEffect(() => {
    setCompanyName(settings.companyName);
    setTagline(settings.tagline);
    setManagerName(settings.managerName);
    setManagerTitle(settings.managerTitle);
    setPhonesText(settings.phones.join(', '));
    setWhatsappNumber(settings.whatsappNumber);
    setEmail(settings.email);
    setAddress(settings.address);
    setCountry(settings.country);
    setOperatingHours(settings.operatingHours);
    setStandardShiftHours(String(settings.standardShiftHours));
    setOvertimeMultiplier(String(settings.overtimeMultiplier));
    setWeeklyOffDay(settings.weeklyOffDay);
    setDesignations(settings.designations);
    setSalaryCategories(settings.salaryCategories);
  }, [settings]);

  function handleAddDesignation() {
    const clean = newDesignation.trim();
    if (!clean) return;
    if (!designations.some((d) => d.toLowerCase() === clean.toLowerCase())) {
      setDesignations((prev) => [...prev, clean]);
    }
    setNewDesignation('');
  }

  function handleRemoveDesignation(target: string) {
    if (designations.length <= 1) return;
    setDesignations((prev) => prev.filter((d) => d !== target));
  }

  function handleAddCategory() {
    const clean = newCategory.trim();
    if (!clean) return;
    if (!salaryCategories.some((c) => c.toLowerCase() === clean.toLowerCase())) {
      setSalaryCategories((prev) => [...prev, clean]);
    }
    setNewCategory('');
  }

  function handleRemoveCategory(target: string) {
    if (salaryCategories.length <= 1) return;
    setSalaryCategories((prev) => prev.filter((c) => c !== target));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSavedNotice(null);
    setSaving(true);
    try {
      const phones = phonesText
        .split(',')
        .map((p) => p.trim())
        .filter(Boolean);

      await onSaveSettings({
        companyName: companyName.trim(),
        tagline: tagline.trim(),
        managerName: managerName.trim(),
        managerTitle: managerTitle.trim(),
        phones,
        whatsappNumber: whatsappNumber.trim(),
        email: email.trim(),
        address: address.trim(),
        country: country.trim(),
        operatingHours: operatingHours.trim(),
        standardShiftHours: Math.max(1, Math.min(16, Number(standardShiftHours) || 8)),
        overtimeMultiplier: Math.max(1, Math.min(5, Number(overtimeMultiplier) || 2)),
        weeklyOffDay: weeklyOffDay.trim(),
        designations,
        salaryCategories,
      });

      setSavedNotice(
        lang === 'bn'
          ? 'ফ্যাক্টরি সেটিংস স্থায়ীভাবে MongoDB-তে সংরক্ষিত হয়েছে।'
          : 'Factory profile, WhatsApp, OT rules, and designations saved permanently to MongoDB.'
      );
    } catch (err: any) {
      setError(err?.message || 'Failed to save Admin settings.');
    } finally {
      setSaving(false);
    }
  }

  const waLink = formatWhatsAppUrl(whatsappNumber);

  const hubLinks: Array<{
    tab: DashboardTabTarget;
    title: string;
    desc: string;
    countLabel: string;
    icon: typeof Users;
  }> = [
    {
      tab: 'workforce',
      title: lang === 'bn' ? 'কর্মী সিভি, ছবি ও এনআইডি (NID)' : 'Worker CVs, Photos & NID Front/Back',
      desc:
        lang === 'bn'
          ? 'সকল কর্মীর প্রোফাইল, বেতন গ্রেড এবং সিভি প্রিন্ট/সম্পাদনা করুন'
          : 'Add, edit, or delete worker profiles, NID scans & printable CVs',
      countLabel: `${counts.workers}`,
      icon: Users,
    },
    {
      tab: 'attendance',
      title: lang === 'bn' ? 'হাজিরা, ওভারটাইম ও ছুটি অনুমোদন' : 'Attendance, OT & Leave Approvals',
      desc:
        lang === 'bn'
          ? 'দৈনিক হাজিরা, অনুপস্থিত টগল, ছুটি ও মাসিক ওটি হিসাব'
          : 'Monthly calendar attendance, overtime hours & leave tracking',
      countLabel: `${counts.workers}`,
      icon: ClipboardCheck,
    },
    {
      tab: 'production',
      title:
        lang === 'bn'
          ? 'উৎপাদন টার্গেট বনাম বাস্তব ও কোয়ালিটি লগ'
          : 'Production Target vs. Actual & Quality Logs',
      desc:
        lang === 'bn'
          ? 'বায়ার অর্ডার, লাইন এফিসিয়েন্সি ও কোয়ালিটি ইন্সপেকশন লগ'
          : 'Order output progress, shipment stages & QC defect logs',
      countLabel: `${counts.orders} · ${counts.qualityLogs} QC`,
      icon: Package,
    },
    {
      tab: 'accounting',
      title: lang === 'bn' ? 'আয়-ব্যয়ের হিসাব (অ্যাকাউন্টিং)' : 'Income & Expense Accounting',
      desc:
        lang === 'bn'
          ? 'ফ্যাক্টরির সকল আয়, ব্যয় এবং নিট ব্যালেন্স লেজার'
          : 'Factory income, expenses, LC realizations & net balance',
      countLabel: `${counts.accounting}`,
      icon: DollarSign,
    },
    {
      tab: 'access',
      title: lang === 'bn' ? 'স্টাফ অ্যাকাউন্ট ও রোল কন্ট্রোল' : 'Staff Accounts & Role Control',
      desc:
        lang === 'bn'
          ? 'অ্যাডমিন, PM/GM/Staff ও Viewer অনুমোদন ও নিয়ন্ত্রণ'
          : 'Approve staff logins and enforce strict Admin/PM/Viewer rights',
      countLabel: `${counts.users}`,
      icon: Shield,
    },
    {
      tab: 'calendar',
      title: lang === 'bn' ? 'লাইভ ফ্যাক্টরি ক্যালেন্ডার' : 'Live Factory Calendar',
      desc:
        lang === 'bn'
          ? 'বায়ার ইন্সপেকশন ও শিপমেন্ট শিডিউল পরিচালনা'
          : 'Inspections, line target reviews & dispatch milestones',
      countLabel: `${counts.schedules}`,
      icon: Calendar,
    },
    {
      tab: 'owners',
      title:
        lang === 'bn'
          ? 'মালিক ও ব্যবস্থাপনা পরিচালকবৃন্দ (১-৫+ জন)'
          : 'Managing Directors & Owners (1 to 5+ MDs)',
      desc:
        lang === 'bn'
          ? 'মালিক/পরিচালকদের ছবি আপলোড, বায়োডাটা, অর্জন ও প্রোফাইল ব্যবস্থাপনা'
          : 'Add 1 to 5+ owners/MDs with portrait photos, career bio-data & vision',
      countLabel: `${counts.owners ?? 0}`,
      icon: UserCheck,
    },
    {
      tab: 'feed',
      title:
        lang === 'bn'
          ? 'ফ্যাক্টরি ফিড ও কর্মী সম্মাননা পোস্ট'
          : 'Factory Feed & Operator Recognitions',
      desc:
        lang === 'bn'
          ? 'ফেসবুক স্টাইল পোস্ট, হাই-রেজ ছবি, লাইক এবং অপারেটর অ্যাওয়ার্ড'
          : 'Rich posts with high-res photos, like counter & operator spotlight cards',
      countLabel: `${counts.feedPosts ?? 0}`,
      icon: Award,
    },
    {
      tab: 'buyerInquiries',
      title:
        lang === 'bn'
          ? 'গোপনীয় বায়ার অর্ডার ও স্যাম্পল ইনবক্স'
          : 'Confidential Buyer Orders & Samples',
      desc:
        lang === 'bn'
          ? 'বায়ারদের সরাসরি অর্ডার অনুসন্ধান, স্যাম্পল টেকপ্যাক ও দর কষাকষি'
          : 'Strict Admin-only commercial inbox for tech-packs, rates & orders',
      countLabel: `${counts.buyerInquiries ?? 0}`,
      icon: ShoppingBag,
    },
  ];

  return (
    <div className="space-y-6">
      {/* A-Z Factory Operations Quick Control Cards */}
      <section className="bg-white dark:bg-[#0F1B33] border border-[#E6E0D4] dark:border-[#1E3258] rounded-xl p-5 space-y-4">
        <div>
          <p className="text-xs font-medium text-[#9A7835] dark:text-[#E2C27A]">
            {lang === 'bn'
              ? 'সম্পূর্ণ এ-টু-জেড অ্যাডমিন কন্ট্রোল'
              : 'A–Z Factory Operations Control Hub (Admin Full Rights)'}
          </p>
          <h2 className="font-display text-2xl font-semibold text-[#0B162C] dark:text-slate-100 mt-0.5">
            {lang === 'bn'
              ? 'কারখানার সকল মডিউল পরিচালনা'
              : 'Manage All Modules & Records'}
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {hubLinks.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.tab}
                type="button"
                onClick={() => onNavigateTab(item.tab)}
                className="text-left p-4 rounded-xl bg-[#FAF8F4] dark:bg-[#142341] border border-[#E6E0D4] dark:border-[#243963] hover:border-[#B8924A] dark:hover:border-[#C9A45C] transition-colors flex items-start gap-3"
              >
                <div className="w-9 h-9 rounded-lg bg-white dark:bg-[#0B162C] border border-[#E6E0D4] dark:border-[#243963] flex items-center justify-center shrink-0">
                  <Icon className="w-4 h-4 text-[#0B162C] dark:text-[#E2C27A]" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-[#0B162C] dark:text-slate-100 truncate">
                      {item.title}
                    </p>
                    <span className="text-[11px] font-mono tabular-nums text-[#9A7835] dark:text-[#E2C27A] shrink-0">
                      {item.countLabel}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-1 line-clamp-2">
                    {item.desc}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Factory Profile, WhatsApp & OT Rules Form */}
      <form
        onSubmit={handleSubmit}
        className="bg-white dark:bg-[#0F1B33] border border-[#E6E0D4] dark:border-[#1E3258] rounded-xl p-5 sm:p-6 space-y-6"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#EFECE4] dark:border-[#1E3258]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-[#0B162C] dark:bg-[#17284A] flex items-center justify-center shrink-0">
              <Building2 className="w-5 h-5 text-[#C9A45C]" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-[#0B162C] dark:text-slate-100">
                {lang === 'bn'
                  ? 'কোম্পানি প্রোফাইল, হোয়াটসঅ্যাপ ও ওটি নিয়ম'
                  : 'Company Profile, WhatsApp & Operating Rules'}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-300">
                {lang === 'bn'
                  ? 'এখান থেকে পরিবর্তন করলে হেডার, সিভি এবং সব রিপোর্টে স্বয়ংক্রিয়ভাবে আপডেট হবে'
                  : 'Changes saved here update the portal header, CVs, WhatsApp links, and reports across MongoDB'}
              </p>
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs font-semibold bg-[#0B162C] dark:bg-[#C9A45C] text-white dark:text-[#0B162C] rounded-lg hover:bg-[#132240] dark:hover:bg-[#DEC07D] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
          >
            <Save className="w-4 h-4" />
            <span>
              {saving
                ? lang === 'bn'
                  ? 'সংরক্ষণ হচ্ছে...'
                  : 'Saving...'
                : lang === 'bn'
                  ? 'সব সেটিংস সংরক্ষণ করুন'
                  : 'Save All Settings'}
            </span>
          </button>
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-200">
            {error}
          </div>
        )}
        {savedNotice && (
          <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{savedNotice}</span>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
              Company Name
            </label>
            <input
              type="text"
              required
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-[#263C66] bg-white dark:bg-[#0B1528] text-[#0B162C] dark:text-slate-100 rounded-lg focus:outline-none focus:border-[#0B162C] dark:focus:border-[#C9A45C]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
              Corporate Tagline
            </label>
            <input
              type="text"
              required
              value={tagline}
              onChange={(e) => setTagline(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-[#263C66] bg-white dark:bg-[#0B1528] text-[#0B162C] dark:text-slate-100 rounded-lg focus:outline-none focus:border-[#0B162C] dark:focus:border-[#C9A45C]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
              Manager / Contact Person
            </label>
            <input
              type="text"
              required
              value={managerName}
              onChange={(e) => setManagerName(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-[#263C66] bg-white dark:bg-[#0B1528] text-[#0B162C] dark:text-slate-100 rounded-lg focus:outline-none focus:border-[#0B162C] dark:focus:border-[#C9A45C]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
              Manager Title
            </label>
            <input
              type="text"
              required
              value={managerTitle}
              onChange={(e) => setManagerTitle(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-[#263C66] bg-white dark:bg-[#0B1528] text-[#0B162C] dark:text-slate-100 rounded-lg focus:outline-none focus:border-[#0B162C] dark:focus:border-[#C9A45C]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
              Phone Numbers (comma separated)
            </label>
            <input
              type="text"
              required
              value={phonesText}
              onChange={(e) => setPhonesText(e.target.value)}
              placeholder="01334-291387, 01345-774991"
              className="w-full px-3 py-2 text-sm font-mono border border-slate-200 dark:border-[#263C66] bg-white dark:bg-[#0B1528] text-[#0B162C] dark:text-slate-100 rounded-lg focus:outline-none focus:border-[#0B162C] dark:focus:border-[#C9A45C]"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                Dedicated WhatsApp Number
              </label>
              {waLink && (
                <a
                  href={waLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
                >
                  <MessageCircle className="w-3 h-3" />
                  <span>Open WhatsApp</span>
                </a>
              )}
            </div>
            <input
              type="text"
              required
              value={whatsappNumber}
              onChange={(e) => setWhatsappNumber(e.target.value)}
              placeholder="01334-291387"
              className="w-full px-3 py-2 text-sm font-mono border border-slate-200 dark:border-[#263C66] bg-white dark:bg-[#0B1528] text-[#0B162C] dark:text-slate-100 rounded-lg focus:outline-none focus:border-[#0B162C] dark:focus:border-[#C9A45C]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
              Email Address
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-[#263C66] bg-white dark:bg-[#0B1528] text-[#0B162C] dark:text-slate-100 rounded-lg focus:outline-none focus:border-[#0B162C] dark:focus:border-[#C9A45C]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
              Factory Address
            </label>
            <input
              type="text"
              required
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-[#263C66] bg-white dark:bg-[#0B1528] text-[#0B162C] dark:text-slate-100 rounded-lg focus:outline-none focus:border-[#0B162C] dark:focus:border-[#C9A45C]"
            />
          </div>
        </div>

        {/* Operating Hours & OT Rules */}
        <div className="pt-4 border-t border-[#EFECE4] dark:border-[#1E3258] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
              Factory Operating Hours
            </label>
            <input
              type="text"
              required
              value={operatingHours}
              onChange={(e) => setOperatingHours(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-[#263C66] bg-white dark:bg-[#0B1528] text-[#0B162C] dark:text-slate-100 rounded-lg focus:outline-none focus:border-[#0B162C] dark:focus:border-[#C9A45C]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
              Shift Hours / Day
            </label>
            <input
              type="number"
              min={1}
              max={16}
              required
              value={standardShiftHours}
              onChange={(e) => setStandardShiftHours(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono border border-slate-200 dark:border-[#263C66] bg-white dark:bg-[#0B1528] text-[#0B162C] dark:text-slate-100 rounded-lg focus:outline-none focus:border-[#0B162C] dark:focus:border-[#C9A45C]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
              OT Rate Multiplier (x)
            </label>
            <input
              type="number"
              min={1}
              max={5}
              step="0.25"
              required
              value={overtimeMultiplier}
              onChange={(e) => setOvertimeMultiplier(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono border border-slate-200 dark:border-[#263C66] bg-white dark:bg-[#0B1528] text-[#0B162C] dark:text-slate-100 rounded-lg focus:outline-none focus:border-[#0B162C] dark:focus:border-[#C9A45C]"
            />
          </div>
        </div>

        {/* Designations & Categories Management */}
        <div className="pt-4 border-t border-[#EFECE4] dark:border-[#1E3258] grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-[#0B162C] dark:text-slate-100 flex items-center gap-1.5">
                <Tag className="w-3.5 h-3.5 text-[#9A7835] dark:text-[#E2C27A]" />
                <span>Factory Designations ({designations.length})</span>
              </p>
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={newDesignation}
                onChange={(e) => setNewDesignation(e.target.value)}
                placeholder="Add new designation (e.g. Sample Man)"
                className="flex-1 px-3 py-2 text-xs border border-slate-200 dark:border-[#263C66] bg-white dark:bg-[#0B1528] text-[#0B162C] dark:text-slate-100 rounded-lg"
              />
              <button
                type="button"
                onClick={handleAddDesignation}
                className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold bg-[#0B162C] dark:bg-[#1E3258] text-white rounded-lg hover:bg-[#132240] whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add</span>
              </button>
            </div>
            <div className="divide-y divide-[#EFECE4] dark:divide-[#1E3258] border border-[#E6E0D4] dark:border-[#243963] rounded-lg max-h-60 overflow-y-auto">
              {designations.map((d) => (
                <div
                  key={d}
                  className="px-3 py-2 flex items-center justify-between gap-2 text-xs text-[#0B162C] dark:text-slate-200"
                >
                  <span className="font-medium truncate">{d}</span>
                  <button
                    type="button"
                    onClick={() => handleRemoveDesignation(d)}
                    disabled={designations.length <= 1}
                    aria-label={`Remove ${d}`}
                    className="p-1 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 rounded disabled:opacity-40"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-[#0B162C] dark:text-slate-100 flex items-center gap-1.5">
                <Tag className="w-3.5 h-3.5 text-[#9A7835] dark:text-[#E2C27A]" />
                <span>Salary Categories ({salaryCategories.length})</span>
              </p>
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value)}
                placeholder="Add category (e.g. Category E)"
                className="flex-1 px-3 py-2 text-xs border border-slate-200 dark:border-[#263C66] bg-white dark:bg-[#0B1528] text-[#0B162C] dark:text-slate-100 rounded-lg"
              />
              <button
                type="button"
                onClick={handleAddCategory}
                className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold bg-[#0B162C] dark:bg-[#1E3258] text-white rounded-lg hover:bg-[#132240] whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add</span>
              </button>
            </div>
            <div className="divide-y divide-[#EFECE4] dark:divide-[#1E3258] border border-[#E6E0D4] dark:border-[#243963] rounded-lg max-h-60 overflow-y-auto">
              {salaryCategories.map((c) => (
                <div
                  key={c}
                  className="px-3 py-2 flex items-center justify-between gap-2 text-xs text-[#0B162C] dark:text-slate-200"
                >
                  <span className="font-mono font-medium truncate">{c}</span>
                  <button
                    type="button"
                    onClick={() => handleRemoveCategory(c)}
                    disabled={salaryCategories.length <= 1}
                    aria-label={`Remove ${c}`}
                    className="p-1 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 rounded disabled:opacity-40"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                Weekly Off Day
              </label>
              <select
                value={weeklyOffDay}
                onChange={(e) => setWeeklyOffDay(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-[#263C66] bg-white dark:bg-[#0B1528] text-[#0B162C] dark:text-slate-100 rounded-lg"
              >
                {['Friday', 'Saturday', 'Sunday'].map((day) => (
                  <option key={day} value={day}>
                    {day}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>
      </form>
    </div>
  );
}
