import { useMemo, useState } from 'react';
import {
  Briefcase,
  Edit3,
  ImagePlus,
  Mail,
  MessageCircle,
  Phone,
  Plus,
  Shield,
  Trash2,
  User as UserIcon,
  UserCheck,
} from 'lucide-react';
import type { OwnerProfile, RolePermissions, UserAccount } from '../types/factory';
import { useLanguage } from '../lib/i18n';
import { ModalShell } from './ModalShell';

interface OwnersDirectoryProps {
  owners: OwnerProfile[];
  user: UserAccount | null;
  permissions: RolePermissions | null;
  onCreateOwner: (
    data: Omit<OwnerProfile, 'id' | 'createdAt' | 'updatedAt' | 'createdBy' | 'updatedBy'>
  ) => Promise<void>;
  onUpdateOwner: (
    id: string,
    patch: Partial<Omit<OwnerProfile, 'id' | 'createdAt' | 'updatedAt' | 'createdBy' | 'updatedBy'>>
  ) => Promise<void>;
  onDeleteOwner: (id: string) => Promise<void>;
}

async function compressOwnerImage(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose a valid JPG, PNG, or WebP image file.');
  }
  if (file.size > 10 * 1024 * 1024) {
    throw new Error('Image file must be under 10 MB.');
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image format.'));
      img.onload = () => {
        const maxDim = 1200;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width >= height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable.'));
          return;
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.85));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

function formatWhatsAppLink(raw?: string): string {
  if (!raw) return '';
  const digits = raw.replace(/\D/g, '');
  if (!digits) return '';
  const intl = digits.startsWith('0') ? `88${digits}` : digits;
  return `https://wa.me/${intl}`;
}

export function OwnersDirectory({
  owners,
  user,
  permissions,
  onCreateOwner,
  onUpdateOwner,
  onDeleteOwner,
}: OwnersDirectoryProps) {
  const { lang, t } = useLanguage();
  const isAdmin = user?.role === 'admin';

  const [modalOpen, setModalOpen] = useState(false);
  const [editingOwner, setEditingOwner] = useState<OwnerProfile | null>(null);
  const [bioModalOwner, setBioModalOwner] = useState<OwnerProfile | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [fullName, setFullName] = useState('');
  const [title, setTitle] = useState('Managing Director (MD)');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [photoUrl, setPhotoUrl] = useState('');
  const [bio, setBio] = useState('');
  const [highlights, setHighlights] = useState('');
  const [status, setStatus] = useState<'Active' | 'Honorary' | 'Advisor'>('Active');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const sortedOwners = useMemo(() => {
    return [...owners].sort((a, b) => a.orderIndex - b.orderIndex);
  }, [owners]);

  function openCreateModal() {
    setEditingOwner(null);
    setFullName('');
    setTitle('Managing Director (MD)');
    setPhone('01334-291387');
    setEmail('kmd838474@gmail.com');
    setWhatsapp('01334-291387');
    setPhotoUrl('');
    setBio('');
    setHighlights('');
    setStatus('Active');
    setError(null);
    setModalOpen(true);
  }

  function openEditModal(owner: OwnerProfile) {
    setEditingOwner(owner);
    setFullName(owner.fullName);
    setTitle(owner.title);
    setPhone(owner.phone || '');
    setEmail(owner.email || '');
    setWhatsapp(owner.whatsapp || '');
    setPhotoUrl(owner.photoUrl || '');
    setBio(owner.bio);
    setHighlights(owner.highlights || '');
    setStatus(owner.status);
    setError(null);
    setModalOpen(true);
  }

  async function handleImageSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setError(null);
      const dataUrl = await compressOwnerImage(file);
      setPhotoUrl(dataUrl);
    } catch (err: any) {
      setError(err?.message || 'Failed to process owner image.');
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!fullName.trim() || !title.trim() || !bio.trim()) {
      setError('Please provide full name, title/designation, and bio-data.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const payload = {
        fullName: fullName.trim(),
        title: title.trim(),
        phone: phone.trim() || undefined,
        email: email.trim() || undefined,
        whatsapp: whatsapp.trim() || undefined,
        photoUrl: photoUrl.trim() || undefined,
        bio: bio.trim(),
        highlights: highlights.trim() || undefined,
        orderIndex: editingOwner ? editingOwner.orderIndex : owners.length,
        status,
      };

      if (editingOwner) {
        await onUpdateOwner(editingOwner.id, payload);
      } else {
        await onCreateOwner(payload);
      }
      setModalOpen(false);
    } catch (err: any) {
      setError(err?.message || 'Failed to save owner profile.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Top Banner & Action */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-[#E6E0D4] dark:border-[#1E3258]">
        <div>
          <p className="text-xs font-medium text-[#9A7835] dark:text-[#E2C27A]">
            {lang === 'bn' ? 'কোম্পানি মালিকানা ও নির্বাহী পরিচালনা পরিষদ' : 'Corporate Governance & Ownership'}
          </p>
          <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#0B162C] dark:text-slate-100 mt-0.5">
            {lang === 'bn' ? 'মালিক ও ব্যবস্থাপনা পরিচালকবৃন্দ' : 'Managing Directors & Owners'}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-300 mt-1">
            {lang === 'bn'
              ? 'আমাদের সকল মালিক, এমডি এবং পরিচালকদের পরিচিতি, কর্মজীবন ও দিকনির্দেশনা'
              : 'Official bio-data, leadership vision, and executive background of factory ownership'}
          </p>
        </div>

        {isAdmin && (
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold bg-[#0B162C] dark:bg-[#C9A45C] text-white dark:text-[#0B162C] rounded-lg hover:bg-[#132240] dark:hover:bg-[#DEC07D] transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
          >
            <Plus className="w-4 h-4 text-[#C9A45C] dark:text-[#0B162C]" />
            <span>{t('addOwnerBtn')}</span>
          </button>
        )}
      </div>

      {/* Owners Grid */}
      {sortedOwners.length === 0 ? (
        <div className="bg-white dark:bg-[#0F1B33] border border-[#E6E0D4] dark:border-[#1E3258] rounded-xl p-10 text-center space-y-3">
          <Briefcase className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto" />
          <h3 className="text-base font-semibold text-[#0B162C] dark:text-slate-100">
            {lang === 'bn' ? 'কোনো মালিক/এমডি প্রোফাইল যুক্ত নেই' : 'No Owner Profiles Added Yet'}
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            {isAdmin
              ? lang === 'bn'
                ? 'এডমিন প্যানেল থেকে উপরের "+" বাটনে ক্লিক করে ১, ২, ৩ বা ততোধিক মালিক/এমডির ছবি ও বায়োডাটা যুক্ত করুন।'
                : 'Click "+ Add Owner / MD" above to add 1, 2, 3, 4, or more company owners and their bio-data.'
              : lang === 'bn'
                ? 'শীঘ্রই কোম্পানি মালিকদের তথ্য প্রকাশিত হবে।'
                : 'Executive leadership profiles will be published here.'}
          </p>
          {isAdmin && (
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#0B162C] dark:bg-[#C9A45C] text-white dark:text-[#0B162C] rounded-lg"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{t('addOwnerBtn')}</span>
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {sortedOwners.map((owner) => {
            const waLink = formatWhatsAppLink(owner.whatsapp || owner.phone);
            return (
              <div
                key={owner.id}
                className="bg-white dark:bg-[#0F1B33] border border-[#E6E0D4] dark:border-[#1E3258] rounded-xl overflow-hidden flex flex-col hover:border-[#B8924A] dark:hover:border-[#C9A45C] transition-colors group"
              >
                {/* Photo & Badge */}
                <div className="relative h-64 bg-slate-100 dark:bg-[#0B162C] overflow-hidden flex items-center justify-center">
                  {owner.photoUrl ? (
                    <img
                      src={owner.photoUrl}
                      alt={owner.fullName}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover object-top transition-transform duration-300 group-hover:scale-102"
                    />
                  ) : (
                    <UserIcon className="w-20 h-20 text-slate-300 dark:text-slate-600" />
                  )}
                  <div className="absolute top-3 left-3">
                    <span className="px-2.5 py-1 text-[11px] font-semibold bg-[#0B162C]/90 text-[#EBDDC0] rounded-md backdrop-blur-xs border border-white/10">
                      {owner.title}
                    </span>
                  </div>
                  {owner.status !== 'Active' && (
                    <div className="absolute top-3 right-3">
                      <span className="px-2 py-0.5 text-[10px] font-medium bg-amber-500/90 text-white rounded">
                        {owner.status}
                      </span>
                    </div>
                  )}
                </div>

                {/* Content */}
                <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-display text-xl font-semibold text-[#0B162C] dark:text-slate-100 leading-tight">
                        {owner.fullName}
                      </h3>
                      <span className="text-xs text-[#9A7835] dark:text-[#E2C27A] font-medium shrink-0">
                        {owner.title}
                      </span>
                    </div>

                    <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-3 leading-relaxed">
                      {owner.bio}
                    </p>

                    {owner.highlights && (
                      <div className="p-2.5 rounded-lg bg-[#FAF8F4] dark:bg-[#142341] border border-[#EFECE4] dark:border-[#243963] text-[11px] text-[#9A7835] dark:text-[#E2C27A]">
                        <span className="font-semibold">{lang === 'bn' ? 'বিশেষ অর্জন:' : 'Key Note:'}</span>{' '}
                        {owner.highlights}
                      </div>
                    )}
                  </div>

                  {/* Contact Strip & Bio-Data Trigger */}
                  <div className="pt-3 border-t border-slate-100 dark:border-[#1E3258] space-y-3 text-xs">
                    <div className="flex flex-wrap items-center gap-3 text-slate-600 dark:text-slate-300">
                      {owner.phone && (
                        <a
                          href={`tel:${owner.phone.replace(/-/g, '')}`}
                          className="inline-flex items-center gap-1 hover:text-[#0B162C] dark:hover:text-white font-mono tabular-nums"
                        >
                          <Phone className="w-3.5 h-3.5 text-[#9A7835] dark:text-[#E2C27A]" />
                          <span>{owner.phone}</span>
                        </a>
                      )}
                      {waLink && (
                        <a
                          href={waLink}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 hover:underline font-medium"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          <span>WhatsApp</span>
                        </a>
                      )}
                      {owner.email && (
                        <a
                          href={`mailto:${owner.email}`}
                          className="inline-flex items-center gap-1 hover:text-[#0B162C] dark:hover:text-white truncate max-w-[200px]"
                        >
                          <Mail className="w-3.5 h-3.5 text-[#9A7835] dark:text-[#E2C27A]" />
                          <span className="truncate">{owner.email}</span>
                        </a>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setBioModalOwner(owner)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#FAF8F4] dark:bg-[#142341] text-[#0B162C] dark:text-slate-100 border border-[#E6E0D4] dark:border-[#243963] rounded-lg hover:border-[#B8924A] dark:hover:border-[#C9A45C] transition-colors"
                      >
                        <UserCheck className="w-3.5 h-3.5 text-[#9A7835] dark:text-[#E2C27A]" />
                        <span>{lang === 'bn' ? 'সম্পূর্ণ বায়োডাটা পড়ুন' : 'Read Full Bio-Data'}</span>
                      </button>

                      {isAdmin && (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditModal(owner)}
                            aria-label={`Edit ${owner.fullName}`}
                            className="p-1.5 text-slate-500 hover:text-[#0B162C] dark:hover:text-white rounded border border-transparent hover:border-slate-200"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>

                          {confirmDeleteId === owner.id ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={async () => {
                                  await onDeleteOwner(owner.id);
                                  setConfirmDeleteId(null);
                                }}
                                className="px-2 py-1 text-[11px] font-semibold bg-red-600 text-white rounded hover:bg-red-700"
                              >
                                {t('deleteBtn')}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-1.5 py-1 text-[11px] text-slate-500"
                              >
                                {t('cancelBtn')}
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(owner.id)}
                              aria-label={`Delete ${owner.fullName}`}
                              className="p-1.5 text-red-600 hover:text-red-700 rounded border border-transparent hover:border-red-200"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Full Bio-Data Modal */}
      <ModalShell
        open={Boolean(bioModalOwner)}
        onClose={() => setBioModalOwner(null)}
        subtitle="Halima Fashion Ltd. · Executive Ownership Bio-Data"
        title={bioModalOwner?.fullName ?? 'Owner Bio-Data'}
        maxWidthClass="max-w-2xl"
      >
        {bioModalOwner && (
          <div className="flex-1 min-h-0 overflow-y-auto p-5 sm:p-6 space-y-6">
            <div className="flex flex-col sm:flex-row items-center sm:items-start gap-5 pb-5 border-b border-[#EFECE4] dark:border-[#1E3258]">
              <div className="w-28 h-28 rounded-xl overflow-hidden bg-slate-100 dark:bg-[#0B162C] border border-[#E6E0D4] dark:border-[#243963] shrink-0 flex items-center justify-center">
                {bioModalOwner.photoUrl ? (
                  <img
                    src={bioModalOwner.photoUrl}
                    alt={bioModalOwner.fullName}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <UserIcon className="w-12 h-12 text-slate-400" />
                )}
              </div>
              <div className="text-center sm:text-left space-y-1">
                <span className="px-2.5 py-0.5 text-xs font-semibold bg-[#0B162C] dark:bg-[#C9A45C] text-[#EBDDC0] dark:text-[#0B162C] rounded-md">
                  {bioModalOwner.title}
                </span>
                <h3 className="font-display text-2xl font-semibold text-[#0B162C] dark:text-slate-100">
                  {bioModalOwner.fullName}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Status: {bioModalOwner.status} · Halima Fashion Ltd. Executive Leadership
                </p>
                <div className="pt-2 flex flex-wrap justify-center sm:justify-start items-center gap-3 text-xs text-slate-600 dark:text-slate-300">
                  {bioModalOwner.phone && <span>Phone: {bioModalOwner.phone}</span>}
                  {bioModalOwner.whatsapp && <span>WhatsApp: {bioModalOwner.whatsapp}</span>}
                  {bioModalOwner.email && <span>Email: {bioModalOwner.email}</span>}
                </div>
              </div>
            </div>

            <div className="space-y-4">
              <div>
                <h4 className="text-xs font-semibold text-[#9A7835] dark:text-[#E2C27A] uppercase tracking-wider">
                  {lang === 'bn' ? 'জীবনবৃত্তান্ত ও কর্মজীবন (Bio-Data)' : 'Biography & Executive Background'}
                </h4>
                <div className="mt-2 text-sm text-slate-700 dark:text-slate-200 leading-relaxed whitespace-pre-line">
                  {bioModalOwner.bio}
                </div>
              </div>

              {bioModalOwner.highlights && (
                <div className="p-4 rounded-xl bg-[#FAF8F4] dark:bg-[#142341] border border-[#EFECE4] dark:border-[#243963]">
                  <h4 className="text-xs font-semibold text-[#9A7835] dark:text-[#E2C27A] uppercase tracking-wider">
                    {lang === 'bn' ? 'দৃষ্টিভঙ্গি ও অর্জন' : 'Vision, Philosophy & Achievements'}
                  </h4>
                  <p className="mt-1.5 text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-relaxed whitespace-pre-line">
                    {bioModalOwner.highlights}
                  </p>
                </div>
              )}
            </div>
          </div>
        )}
      </ModalShell>

      {/* Add / Edit Owner Modal (Admin Only) */}
      <ModalShell
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        subtitle="Halima Fashion Ltd. · Owner Profile Management"
        title={editingOwner ? 'Update Owner / MD Profile' : 'Add New Owner / MD Profile'}
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handleSubmit} className="flex-1 min-h-0 flex flex-col">
          <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 space-y-4">
            {error && (
              <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-200">
                {error}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Full Name *
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g. MD. NILOY ISLAM"
                  className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-[#263C66] bg-white dark:bg-[#0B1528] text-[#0B162C] dark:text-slate-100 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Designation / Title *
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Managing Director (MD), Chairman, Director"
                  className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-[#263C66] bg-white dark:bg-[#0B1528] text-[#0B162C] dark:text-slate-100 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Phone Number
                </label>
                <input
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="01334-291387"
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-200 dark:border-[#263C66] bg-white dark:bg-[#0B1528] text-[#0B162C] dark:text-slate-100 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  WhatsApp Number
                </label>
                <input
                  type="text"
                  value={whatsapp}
                  onChange={(e) => setWhatsapp(e.target.value)}
                  placeholder="01334-291387"
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-200 dark:border-[#263C66] bg-white dark:bg-[#0B1528] text-[#0B162C] dark:text-slate-100 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Email Address
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="owner@halimafashion.com"
                  className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-[#263C66] bg-white dark:bg-[#0B1528] text-[#0B162C] dark:text-slate-100 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Status
                </label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as any)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-[#263C66] bg-white dark:bg-[#0B1528] text-[#0B162C] dark:text-slate-100 rounded-lg"
                >
                  <option value="Active">Active Director</option>
                  <option value="Honorary">Honorary / Founder</option>
                  <option value="Advisor">Advisor</option>
                </select>
              </div>
            </div>

            {/* Profile Photo Upload */}
            <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-[#1E3258]">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                Owner / MD Portrait Photo
              </label>
              <div className="flex items-center gap-4">
                <div className="w-20 h-20 rounded-xl overflow-hidden bg-slate-100 dark:bg-[#0B1528] border border-slate-200 dark:border-[#263C66] shrink-0 flex items-center justify-center">
                  {photoUrl ? (
                    <img src={photoUrl} alt="Preview" className="w-full h-full object-cover" />
                  ) : (
                    <UserIcon className="w-8 h-8 text-slate-400" />
                  )}
                </div>
                <div className="space-y-1.5 flex-1">
                  <label className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold bg-white dark:bg-[#142341] border border-slate-200 dark:border-[#263C66] text-[#0B162C] dark:text-slate-100 rounded-lg hover:border-[#B8924A] cursor-pointer">
                    <ImagePlus className="w-4 h-4 text-[#9A7835] dark:text-[#E2C27A]" />
                    <span>{photoUrl ? 'Change Portrait' : 'Upload Portrait'}</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="sr-only"
                      onChange={handleImageSelect}
                    />
                  </label>
                  {photoUrl && (
                    <button
                      type="button"
                      onClick={() => setPhotoUrl('')}
                      className="block text-[11px] text-red-600 dark:text-red-400 hover:underline"
                    >
                      Remove photo
                    </button>
                  )}
                  <p className="text-[11px] text-slate-500">
                    JPG/PNG/WebP, automatically compressed for fast loading.
                  </p>
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                Bio-Data & Background Story *
              </label>
              <textarea
                required
                rows={4}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Write full background, experience in garment manufacturing, education, and career profile..."
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-[#263C66] bg-white dark:bg-[#0B1528] text-[#0B162C] dark:text-slate-100 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                Vision & Key Highlights (Optional)
              </label>
              <textarea
                rows={2}
                value={highlights}
                onChange={(e) => setHighlights(e.target.value)}
                placeholder="e.g. Vision for Halima Fashion Ltd., special achievements, expansion plans..."
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-[#263C66] bg-white dark:bg-[#0B1528] text-[#0B162C] dark:text-slate-100 rounded-lg"
              />
            </div>
          </div>

          <div className="shrink-0 px-4 sm:px-6 py-3.5 bg-[#FAF8F4] dark:bg-[#142341] border-t border-[#E6E0D4] dark:border-[#1E3258] flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-[#0B1528] border border-slate-200 dark:border-[#263C66] rounded-lg"
            >
              {t('cancelBtn')}
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2 text-xs font-semibold bg-[#0B162C] dark:bg-[#C9A45C] text-white dark:text-[#0B162C] rounded-lg hover:bg-[#132240] dark:hover:bg-[#DEC07D] disabled:opacity-60"
            >
              {submitting
                ? 'Saving...'
                : editingOwner
                ? 'Save Changes'
                : 'Save Owner Profile'}
            </button>
          </div>
        </form>
      </ModalShell>
    </div>
  );
}
