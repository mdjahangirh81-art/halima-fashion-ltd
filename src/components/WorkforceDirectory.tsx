import { useMemo, useRef, useState } from 'react';
import {
  CreditCard,
  Edit3,
  FileText,
  ImagePlus,
  Plus,
  Printer,
  Search,
  Trash2,
  User as UserIcon,
  ZoomIn,
} from 'lucide-react';
import {
  BLOOD_GROUPS,
  DEFAULT_FACTORY_SETTINGS,
  GARMENT_DESIGNATIONS,
  GENDER_OPTIONS,
  NOMINEE_RELATIONS,
  SALARY_CATEGORIES,
  SALARY_PAYMENT_METHODS,
  type BloodGroup,
  type Department,
  type FactorySettings,
  type GenderType,
  type RolePermissions,
  type SalaryPaymentMethod,
  type ShiftType,
  type WorkerProfile,
  type WorkerStatus,
} from '../types/factory';
import { CorporateLetterhead } from './CorporateLetterhead';
import { ModalShell } from './ModalShell';

interface WorkforceDirectoryProps {
  workers: WorkerProfile[];
  permissions: RolePermissions;
  designations?: string[];
  salaryCategories?: string[];
  settings?: FactorySettings;
  onCreateWorker: (
    data: Omit<WorkerProfile, 'id' | 'createdAt' | 'updatedAt'>
  ) => Promise<void>;
  onUpdateWorker: (
    id: string,
    patch: Partial<Omit<WorkerProfile, 'id' | 'createdAt' | 'updatedAt'>>
  ) => Promise<void>;
  onDeleteWorker: (id: string) => Promise<void>;
}

const DEPARTMENTS: Department[] = [
  'Administration',
  'Merchandising',
  'Cutting',
  'Sewing',
  'Quality Assurance',
  'Finishing & Ironing',
];

const SHIFTS: ShiftType[] = ['Day', 'Night', 'General'];
const STATUSES: WorkerStatus[] = ['Active', 'On Leave', 'Inactive'];
const CUSTOM_OPTION = '__CUSTOM__';

/**
 * Compresses an uploaded image file to a crisp JPEG data URI (max 1000px edge)
 * so Profile Photo, NID Front, and NID Back persist reliably in MongoDB.
 */
async function compressImageToDataUrl(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose a valid JPG, PNG, or WebP image file.');
  }
  if (file.size > 10 * 1024 * 1024) {
    throw new Error('Image file must be under 10 MB.');
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read selected image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid or unsupported image file.'));
      img.onload = () => {
        const maxDim = 1000;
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
          reject(new Error('Unable to process image in browser.'));
          return;
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function WorkforceDirectory({
  workers,
  permissions,
  designations,
  salaryCategories,
  settings = DEFAULT_FACTORY_SETTINGS,
  onCreateWorker,
  onUpdateWorker,
  onDeleteWorker,
}: WorkforceDirectoryProps) {
  const baseDesignations: readonly string[] = designations?.length
    ? designations
    : GARMENT_DESIGNATIONS;
  const baseCategories: readonly string[] = salaryCategories?.length
    ? salaryCategories
    : SALARY_CATEGORIES;

  const [search, setSearch] = useState('');
  const [designationFilter, setDesignationFilter] = useState<string>('All');
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [selectedWorkerId, setSelectedWorkerId] = useState<string | null>(
    () => workers[0]?.id ?? null
  );
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [lightboxImage, setLightboxImage] = useState<{ src: string; title: string } | null>(
    null
  );

  const cvCardRef = useRef<HTMLDivElement | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingWorker, setEditingWorker] = useState<WorkerProfile | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [employeeId, setEmployeeId] = useState('');
  const [fullName, setFullName] = useState('');
  const [designationSelect, setDesignationSelect] = useState<string>(
    baseDesignations[1] ?? baseDesignations[0] ?? 'Operator'
  );
  const [customDesignation, setCustomDesignation] = useState('');
  const [categorySelect, setCategorySelect] = useState<string>(
    baseCategories[2] ?? baseCategories[0] ?? 'Category C'
  );
  const [customCategory, setCustomCategory] = useState('');
  const [department, setDepartment] = useState<Department>('Sewing');
  const [lineAssignment, setLineAssignment] = useState('Line A-01');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState(settings.address || 'BISIC, Konabari, Gazipur');
  const [nidNumber, setNidNumber] = useState('');
  const [joiningDate, setJoiningDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [experienceYears, setExperienceYears] = useState('3');
  const [monthlyWageBdt, setMonthlyWageBdt] = useState('16500');
  const [shift, setShift] = useState<ShiftType>('Day');
  const [status, setStatus] = useState<WorkerStatus>('Active');
  const [education, setEducation] = useState('S.S.C. / Technical Trade Certificate');
  const [skillsText, setSkillsText] = useState('');
  const [certificationsText, setCertificationsText] = useState('');
  const [summary, setSummary] = useState('');
  const [photoUrl, setPhotoUrl] = useState<string>('');
  const [nidFrontPhoto, setNidFrontPhoto] = useState<string>('');
  const [nidBackPhoto, setNidBackPhoto] = useState<string>('');

  // Personal & Emergency Details
  const [bloodGroup, setBloodGroup] = useState<BloodGroup | ''>('');
  const [guardianName, setGuardianName] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [gender, setGender] = useState<GenderType | ''>('');
  const [emergencyContactName, setEmergencyContactName] = useState('');
  const [emergencyPhone, setEmergencyPhone] = useState('');

  // Salary Payment & Banking Information
  const [paymentMethod, setPaymentMethod] = useState<SalaryPaymentMethod | ''>('');
  const [mobileBankingNumber, setMobileBankingNumber] = useState('');
  const [bankName, setBankName] = useState('');
  const [bankBranchName, setBankBranchName] = useState('');
  const [bankAccountHolder, setBankAccountHolder] = useState('');
  const [bankAccountNumber, setBankAccountNumber] = useState('');

  // Nominee Information & Documents
  const [nomineeName, setNomineeName] = useState('');
  const [nomineeRelation, setNomineeRelation] = useState('');
  const [nomineePhone, setNomineePhone] = useState('');
  const [nomineeNidNumber, setNomineeNidNumber] = useState('');
  const [nomineePhoto, setNomineePhoto] = useState<string>('');
  const [nomineeNidFrontPhoto, setNomineeNidFrontPhoto] = useState<string>('');
  const [nomineeNidBackPhoto, setNomineeNidBackPhoto] = useState<string>('');

  const availableDesignations = useMemo(() => {
    const set = new Set<string>(baseDesignations);
    for (const w of workers) {
      if (w.designation) set.add(w.designation);
    }
    return Array.from(set);
  }, [baseDesignations, workers]);

  const availableCategories = useMemo(() => {
    const set = new Set<string>(baseCategories);
    for (const w of workers) {
      if (w.salaryCategory) set.add(w.salaryCategory);
    }
    return Array.from(set);
  }, [baseCategories, workers]);

  const filteredWorkers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return workers.filter((w) => {
      if (designationFilter !== 'All' && w.designation !== designationFilter) return false;
      if (categoryFilter !== 'All' && w.salaryCategory !== categoryFilter) return false;
      if (!q) return true;
      return (
        w.fullName.toLowerCase().includes(q) ||
        w.nidNumber.toLowerCase().includes(q) ||
        w.phone.toLowerCase().includes(q) ||
        w.employeeId.toLowerCase().includes(q)
      );
    });
  }, [workers, search, designationFilter, categoryFilter]);

  const activeWorker =
    filteredWorkers.find((w) => w.id === selectedWorkerId) ?? filteredWorkers[0] ?? null;

  const hasActiveFilters =
    Boolean(search.trim()) || designationFilter !== 'All' || categoryFilter !== 'All';

  function openCreateModal() {
    setEditingWorker(null);
    setEmployeeId(`HFL-${1090 + workers.length}`);
    setFullName('');
    setDesignationSelect(
      baseDesignations.includes('Operator') ? 'Operator' : baseDesignations[0] ?? 'Operator'
    );
    setCustomDesignation('');
    setCategorySelect(
      baseCategories.includes('Category C') ? 'Category C' : baseCategories[0] ?? 'Category C'
    );
    setCustomCategory('');
    setDepartment('Sewing');
    setLineAssignment('Line A-01');
    setPhone('');
    setEmail('');
    setAddress(settings.address || 'BISIC, Konabari, Gazipur');
    setNidNumber('');
    setJoiningDate(new Date().toISOString().slice(0, 10));
    setExperienceYears('3');
    setMonthlyWageBdt('16500');
    setShift('Day');
    setStatus('Active');
    setEducation('Technical Garment Training');
    setSkillsText('Single Needle Lockstitch, Quality Check');
    setCertificationsText('Factory Safety Orientation');
    setSummary('');
    setPhotoUrl('');
    setNidFrontPhoto('');
    setNidBackPhoto('');
    setBloodGroup('');
    setGuardianName('');
    setDateOfBirth('');
    setGender('');
    setEmergencyContactName('');
    setEmergencyPhone('');
    setPaymentMethod('');
    setMobileBankingNumber('');
    setBankName('');
    setBankBranchName('');
    setBankAccountHolder('');
    setBankAccountNumber('');
    setNomineeName('');
    setNomineeRelation('');
    setNomineePhone('');
    setNomineeNidNumber('');
    setNomineePhoto('');
    setNomineeNidFrontPhoto('');
    setNomineeNidBackPhoto('');
    setFormError(null);
    setModalOpen(true);
  }

  function openEditModal(w: WorkerProfile) {
    setEditingWorker(w);
    setEmployeeId(w.employeeId);
    setFullName(w.fullName);

    const isStandardDesignation = baseDesignations.includes(w.designation);
    setDesignationSelect(isStandardDesignation ? w.designation : CUSTOM_OPTION);
    setCustomDesignation(isStandardDesignation ? '' : w.designation);

    const isStandardCategory = baseCategories.includes(w.salaryCategory);
    setCategorySelect(isStandardCategory ? w.salaryCategory : CUSTOM_OPTION);
    setCustomCategory(isStandardCategory ? '' : w.salaryCategory);

    setDepartment(w.department);
    setLineAssignment(w.lineAssignment);
    setPhone(w.phone);
    setEmail(w.email ?? '');
    setAddress(w.address);
    setNidNumber(w.nidNumber);
    setJoiningDate(w.joiningDate);
    setExperienceYears(String(w.experienceYears));
    setMonthlyWageBdt(String(w.monthlyWageBdt));
    setShift(w.shift);
    setStatus(w.status);
    setEducation(w.education);
    setSkillsText(w.skills.join(', '));
    setCertificationsText(w.certifications.join(', '));
    setSummary(w.summary);
    setPhotoUrl(w.photoUrl ?? '');
    setNidFrontPhoto(w.nidFrontPhoto ?? '');
    setNidBackPhoto(w.nidBackPhoto ?? '');
    setBloodGroup(w.bloodGroup ?? '');
    setGuardianName(w.guardianName ?? '');
    setDateOfBirth(w.dateOfBirth ?? '');
    setGender(w.gender ?? '');
    setEmergencyContactName(w.emergencyContactName ?? '');
    setEmergencyPhone(w.emergencyPhone ?? '');
    setPaymentMethod(w.paymentMethod ?? '');
    setMobileBankingNumber(w.mobileBankingNumber ?? '');
    setBankName(w.bankName ?? '');
    setBankBranchName(w.bankBranchName ?? '');
    setBankAccountHolder(w.bankAccountHolder ?? '');
    setBankAccountNumber(w.bankAccountNumber ?? '');
    setNomineeName(w.nomineeName ?? '');
    setNomineeRelation(w.nomineeRelation ?? '');
    setNomineePhone(w.nomineePhone ?? '');
    setNomineeNidNumber(w.nomineeNidNumber ?? '');
    setNomineePhoto(w.nomineePhoto ?? '');
    setNomineeNidFrontPhoto(w.nomineeNidFrontPhoto ?? '');
    setNomineeNidBackPhoto(w.nomineeNidBackPhoto ?? '');
    setFormError(null);
    setModalOpen(true);
  }

  async function handleImagePick(
    file: File | undefined,
    setter: (dataUrl: string) => void
  ) {
    if (!file) return;
    setFormError(null);
    try {
      const compressed = await compressImageToDataUrl(file);
      setter(compressed);
    } catch (err: any) {
      setFormError(err?.message || 'Unable to load image.');
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);

    const finalDesignation =
      designationSelect === CUSTOM_OPTION ? customDesignation.trim() : designationSelect;
    const finalCategory =
      categorySelect === CUSTOM_OPTION ? customCategory.trim() : categorySelect;

    if (!finalDesignation) {
      setFormError('Please select or enter a garment designation.');
      return;
    }
    if (!finalCategory) {
      setFormError('Please select or enter a salary category.');
      return;
    }

    setSubmitting(true);
    try {
      const isEditing = Boolean(editingWorker);
      const optStr = (value: string) => (isEditing ? value.trim() : value.trim() || undefined);

      const payload: Omit<WorkerProfile, 'id' | 'createdAt' | 'updatedAt'> = {
        employeeId: employeeId.trim(),
        fullName: fullName.trim(),
        designation: finalDesignation,
        salaryCategory: finalCategory,
        department,
        lineAssignment: lineAssignment.trim(),
        phone: phone.trim(),
        email: optStr(email),
        address: address.trim(),
        nidNumber: nidNumber.trim(),
        joiningDate,
        experienceYears: Number(experienceYears) || 0,
        monthlyWageBdt: Number(monthlyWageBdt) || 0,
        shift,
        status,
        education: education.trim(),
        skills: skillsText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        certifications: certificationsText
          .split(',')
          .map((c) => c.trim())
          .filter(Boolean),
        photoUrl: optStr(photoUrl),
        nidFrontPhoto: optStr(nidFrontPhoto),
        nidBackPhoto: optStr(nidBackPhoto),
        summary:
          summary.trim() ||
          `${finalDesignation} (${finalCategory}) at ${settings.companyName}.`,
        bloodGroup: (isEditing ? bloodGroup : bloodGroup || undefined) as BloodGroup | undefined,
        guardianName: optStr(guardianName),
        dateOfBirth: optStr(dateOfBirth),
        gender: (isEditing ? gender : gender || undefined) as GenderType | undefined,
        emergencyContactName: optStr(emergencyContactName),
        emergencyPhone: optStr(emergencyPhone),
        paymentMethod: (isEditing
          ? paymentMethod
          : paymentMethod || undefined) as SalaryPaymentMethod | undefined,
        mobileBankingNumber: optStr(mobileBankingNumber),
        bankName: optStr(bankName),
        bankBranchName: optStr(bankBranchName),
        bankAccountHolder: optStr(bankAccountHolder),
        bankAccountNumber: optStr(bankAccountNumber),
        nomineeName: optStr(nomineeName),
        nomineeRelation: optStr(nomineeRelation),
        nomineePhone: optStr(nomineePhone),
        nomineeNidNumber: optStr(nomineeNidNumber),
        nomineePhoto: optStr(nomineePhoto),
        nomineeNidFrontPhoto: optStr(nomineeNidFrontPhoto),
        nomineeNidBackPhoto: optStr(nomineeNidBackPhoto),
      };

      if (editingWorker) {
        await onUpdateWorker(editingWorker.id, payload);
      } else {
        await onCreateWorker(payload);
      }
      setModalOpen(false);
    } catch (err: any) {
      setFormError(err?.message || 'Unable to save worker profile.');
    } finally {
      setSubmitting(false);
    }
  }

  const inputClass =
    'w-full px-3 py-2 text-sm border border-slate-200 dark:border-[#263C66] bg-white dark:bg-[#0B1528] text-[#0B162C] dark:text-slate-100 rounded-lg focus:outline-none focus:border-[#0B162C] dark:focus:border-[#C9A45C]';

  return (
    <div className="space-y-6">
      {/* Header & Primary Action */}
      <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4 no-print">
        <div>
          <p className="text-xs font-medium text-[#9A7835] dark:text-[#E2C27A]">
            Workforce Registry, NID Records &amp; Official Bio-Data
          </p>
          <h2 className="font-display text-3xl font-semibold text-[#0B162C] dark:text-slate-100 mt-0.5">
            Factory Personnel Directory &amp; CVs
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-300 mt-1 tabular-nums">
            Showing {filteredWorkers.length} of {workers.length} personnel · Search by name, NID, or phone and filter by designation or salary grade
          </p>
        </div>

        {permissions.canCreate && (
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold bg-[#0B162C] dark:bg-[#C9A45C] text-white dark:text-[#0B162C] rounded-lg hover:bg-[#132240] dark:hover:bg-[#DEC07D] transition-colors whitespace-nowrap shrink-0 self-start md:self-auto"
          >
            <Plus className="w-3.5 h-3.5 text-[#C9A45C] dark:text-[#0B162C]" />
            <span>Add Worker Bio-Data</span>
          </button>
        )}
      </div>

      {/* Instant Search + Designation + Salary Category Filter Bar */}
      <div className="bg-white dark:bg-[#0F1B33] border border-slate-200 dark:border-[#1E3258] rounded-xl p-4 space-y-3 no-print">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
          <div className="md:col-span-5 relative">
            <Search className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by worker name, NID number, or phone..."
              className="w-full pl-9 pr-3 py-2 text-xs border border-slate-200 dark:border-[#263C66] bg-white dark:bg-[#0B1528] text-[#0B162C] dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded-lg focus:outline-none focus:border-[#0B162C] dark:focus:border-[#C9A45C]"
            />
          </div>

          <div className="md:col-span-4">
            <select
              aria-label="Filter by Designation"
              value={designationFilter}
              onChange={(e) => setDesignationFilter(e.target.value)}
              className="w-full px-3 py-2 text-xs font-medium border border-slate-200 dark:border-[#263C66] rounded-lg bg-white dark:bg-[#0B1528] text-[#0B162C] dark:text-slate-100 focus:outline-none focus:border-[#0B162C] dark:focus:border-[#C9A45C]"
            >
              <option value="All">All Designations ({workers.length})</option>
              {availableDesignations.map((desig) => {
                const count = workers.filter((w) => w.designation === desig).length;
                return (
                  <option key={desig} value={desig}>
                    {desig} ({count})
                  </option>
                );
              })}
            </select>
          </div>

          <div className="md:col-span-3 flex items-center justify-between gap-2">
            <select
              aria-label="Filter by Salary Category"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="w-full px-3 py-2 text-xs font-medium border border-slate-200 dark:border-[#263C66] rounded-lg bg-white dark:bg-[#0B1528] text-[#0B162C] dark:text-slate-100 focus:outline-none focus:border-[#0B162C] dark:focus:border-[#C9A45C]"
            >
              <option value="All">All Salary Categories</option>
              {availableCategories.map((cat) => {
                const count = workers.filter((w) => w.salaryCategory === cat).length;
                return (
                  <option key={cat} value={cat}>
                    {cat} ({count})
                  </option>
                );
              })}
            </select>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setDesignationFilter('All');
                  setCategoryFilter('All');
                }}
                className="px-3 py-2 text-xs font-semibold text-[#9A7835] dark:text-[#E2C27A] hover:text-[#0B162C] dark:hover:text-white whitespace-nowrap shrink-0"
              >
                Reset
              </button>
            )}
          </div>
        </div>

        {/* Quick Salary Category Segmented Selector */}
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-[#142341] rounded-lg w-fit">
          <button
            type="button"
            onClick={() => setCategoryFilter('All')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              categoryFilter === 'All'
                ? 'bg-white dark:bg-[#0B162C] text-[#0B162C] dark:text-[#EBDDC0] shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:text-[#0B162C] dark:hover:text-white'
            }`}
          >
            All Categories
          </button>
          {availableCategories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                categoryFilter === cat
                  ? 'bg-white dark:bg-[#0B162C] text-[#0B162C] dark:text-[#EBDDC0] shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-[#0B162C] dark:hover:text-white'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Roster List */}
        <div className="xl:col-span-5 bg-white dark:bg-[#0F1B33] border border-slate-200 dark:border-[#1E3258] rounded-xl overflow-hidden no-print">
          {filteredWorkers.length === 0 ? (
            <div className="p-8 text-center space-y-2">
              <FileText className="w-7 h-7 text-slate-300 dark:text-slate-600 mx-auto" />
              <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                No matching worker profiles
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Adjust your search (name, NID, or phone) or change the designation/category filter.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-[#1E3258] max-h-[340px] xl:max-h-[820px] overflow-y-auto">
              {filteredWorkers.map((w) => {
                const isActive = activeWorker?.id === w.id;
                return (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => {
                      setSelectedWorkerId(w.id);
                      if (typeof window !== 'undefined' && window.innerWidth < 1280) {
                        window.setTimeout(() => {
                          cvCardRef.current?.scrollIntoView({
                            behavior: 'smooth',
                            block: 'start',
                          });
                        }, 60);
                      }
                    }}
                    className={`w-full text-left px-4 py-3.5 flex items-center gap-3.5 transition-colors ${
                      isActive
                        ? 'bg-[#0B162C]/[0.05] dark:bg-[#17284A]'
                        : 'hover:bg-slate-50 dark:hover:bg-[#142341]'
                    }`}
                  >
                    <div className="w-12 h-12 rounded-lg overflow-hidden bg-slate-100 dark:bg-[#142341] border border-slate-200 dark:border-[#263C66] shrink-0 flex items-center justify-center">
                      {w.photoUrl ? (
                        <img
                          src={w.photoUrl}
                          alt={w.fullName}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <UserIcon className="w-5 h-5 text-slate-400 dark:text-slate-500" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-semibold text-[#0B162C] dark:text-slate-100 truncate">
                          {w.fullName}
                        </p>
                        <span className="text-[11px] font-mono tabular-nums text-[#9A7835] dark:text-[#E2C27A] shrink-0">
                          {w.employeeId}
                        </span>
                      </div>
                      <p className="text-xs text-slate-700 dark:text-slate-300 truncate">
                        {w.designation} · {w.salaryCategory} ·{' '}
                        <span className="font-mono tabular-nums">
                          BDT {w.monthlyWageBdt.toLocaleString()}
                        </span>
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 font-mono tabular-nums truncate">
                        NID: {w.nidNumber} · {w.phone}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Printable Luxury CV / Bio-Data Sheet */}
        <div ref={cvCardRef} className="xl:col-span-7 scroll-mt-20">
          {activeWorker ? (
            <div className="bg-white dark:bg-[#0F1B33] border border-slate-200 dark:border-[#1E3258] rounded-xl overflow-hidden print-only-cv">
              <CorporateLetterhead variant="cv" settings={settings} />

              <div className="p-6 sm:p-8 space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-5 pb-6 border-b border-slate-200 dark:border-[#1E3258]">
                  <div className="flex items-start gap-4">
                    <div className="w-24 h-24 rounded-xl overflow-hidden bg-slate-100 dark:bg-[#142341] border border-slate-200 dark:border-[#263C66] shrink-0 flex items-center justify-center">
                      {activeWorker.photoUrl ? (
                        <img
                          src={activeWorker.photoUrl}
                          alt={activeWorker.fullName}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <UserIcon className="w-9 h-9 text-slate-400 dark:text-slate-500" />
                      )}
                    </div>
                    <div>
                      <p className="text-xs font-mono tabular-nums text-[#9A7835] dark:text-[#E2C27A]">
                        Employee ID: {activeWorker.employeeId} · {activeWorker.salaryCategory} ·{' '}
                        {activeWorker.status}
                      </p>
                      <h3 className="font-display text-2xl sm:text-3xl font-semibold text-[#0B162C] dark:text-slate-100 mt-0.5">
                        {activeWorker.fullName}
                      </h3>
                      <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                        {activeWorker.designation}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                        {activeWorker.department} · {activeWorker.lineAssignment} ·{' '}
                        {activeWorker.shift} Shift
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 no-print">
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-slate-200 dark:border-[#263C66] bg-white dark:bg-[#142341] text-[#0B162C] dark:text-slate-100 rounded-lg hover:border-[#B8924A] dark:hover:border-[#C9A45C] transition-colors"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>Print CV</span>
                    </button>

                    {permissions.canUpdate && (
                      <button
                        type="button"
                        onClick={() => openEditModal(activeWorker)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-slate-200 dark:border-[#263C66] bg-white dark:bg-[#142341] text-[#0B162C] dark:text-slate-100 rounded-lg hover:bg-slate-50 dark:hover:bg-[#1C2F56] transition-colors"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Edit / Photos</span>
                      </button>
                    )}

                    {permissions.canDelete &&
                      (confirmDeleteId === activeWorker.id ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={async () => {
                              await onDeleteWorker(activeWorker.id);
                              setConfirmDeleteId(null);
                              setSelectedWorkerId(null);
                            }}
                            className="px-3 py-1.5 text-xs font-semibold bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors"
                          >
                            Confirm Delete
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
                          onClick={() => setConfirmDeleteId(activeWorker.id)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-red-700 dark:text-red-400 border border-red-200 dark:border-red-900/60 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Delete</span>
                        </button>
                      ))}
                  </div>
                </div>

                {/* Bio-Data Key Details */}
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4 pb-6 border-b border-slate-100 dark:border-[#1E3258] text-xs">
                  <div>
                    <p className="text-slate-500 dark:text-slate-400">NID Number</p>
                    <p className="font-mono tabular-nums font-semibold text-[#0B162C] dark:text-slate-100 mt-0.5">
                      {activeWorker.nidNumber || 'Not Provided'}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-500 dark:text-slate-400">Salary Category</p>
                    <p className="font-semibold text-[#0B162C] dark:text-slate-100 mt-0.5">
                      {activeWorker.salaryCategory}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-500 dark:text-slate-400">Monthly Salary</p>
                    <p className="font-mono tabular-nums font-semibold text-[#0B162C] dark:text-slate-100 mt-0.5">
                      BDT {activeWorker.monthlyWageBdt.toLocaleString()}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-500 dark:text-slate-400">Phone Number</p>
                    <p className="font-mono tabular-nums font-semibold text-[#0B162C] dark:text-slate-100 mt-0.5">
                      {activeWorker.phone}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-500 dark:text-slate-400">Joining Date</p>
                    <p className="font-mono tabular-nums font-semibold text-[#0B162C] dark:text-slate-100 mt-0.5">
                      {activeWorker.joiningDate}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-500 dark:text-slate-400">Experience</p>
                    <p className="font-mono tabular-nums font-semibold text-[#0B162C] dark:text-slate-100 mt-0.5">
                      {activeWorker.experienceYears} Years
                    </p>
                  </div>
                </div>

                {/* Personal & Emergency Details */}
                <div className="pb-6 border-b border-slate-100 dark:border-[#1E3258] space-y-3">
                  <h4 className="text-xs font-semibold text-[#9A7835] dark:text-[#E2C27A] uppercase tracking-wider">
                    Personal &amp; Emergency Details
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4 text-xs">
                    <div>
                      <p className="text-slate-500 dark:text-slate-400">Father&apos;s / Husband&apos;s Name</p>
                      <p className="font-semibold text-[#0B162C] dark:text-slate-100 mt-0.5">
                        {activeWorker.guardianName || 'Not Provided'}
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-500 dark:text-slate-400">Date of Birth</p>
                      <p className="font-mono tabular-nums font-semibold text-[#0B162C] dark:text-slate-100 mt-0.5">
                        {activeWorker.dateOfBirth || 'Not Provided'}
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-500 dark:text-slate-400">Gender &amp; Blood Group</p>
                      <p className="font-semibold text-[#0B162C] dark:text-slate-100 mt-0.5">
                        {activeWorker.gender || 'Not Specified'} ·{' '}
                        <span className="font-mono text-[#9A7835] dark:text-[#E2C27A]">
                          {activeWorker.bloodGroup || 'Unknown'}
                        </span>
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-500 dark:text-slate-400">Emergency Contact Name</p>
                      <p className="font-semibold text-[#0B162C] dark:text-slate-100 mt-0.5">
                        {activeWorker.emergencyContactName || 'Not Provided'}
                      </p>
                    </div>
                    <div className="sm:col-span-2">
                      <p className="text-slate-500 dark:text-slate-400">Emergency Phone Number</p>
                      <p className="font-mono tabular-nums font-semibold text-[#0B162C] dark:text-slate-100 mt-0.5">
                        {activeWorker.emergencyPhone || 'Not Provided'}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Salary Payment & Banking Information */}
                <div className="pb-6 border-b border-slate-100 dark:border-[#1E3258] space-y-3">
                  <h4 className="text-xs font-semibold text-[#9A7835] dark:text-[#E2C27A] uppercase tracking-wider">
                    Salary Payment &amp; Banking Information
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4 text-xs">
                    <div>
                      <p className="text-slate-500 dark:text-slate-400">Payment Method</p>
                      <p className="font-semibold text-[#0B162C] dark:text-slate-100 mt-0.5">
                        {activeWorker.paymentMethod || 'Not Specified'}
                      </p>
                    </div>
                    {(activeWorker.mobileBankingNumber ||
                      (activeWorker.paymentMethod &&
                        activeWorker.paymentMethod !== 'Cash' &&
                        activeWorker.paymentMethod !== 'Bank Transfer')) && (
                      <div className="sm:col-span-2">
                        <p className="text-slate-500 dark:text-slate-400">Mobile Banking Number</p>
                        <p className="font-mono tabular-nums font-semibold text-[#0B162C] dark:text-slate-100 mt-0.5">
                          {activeWorker.mobileBankingNumber || 'Not Provided'}
                        </p>
                      </div>
                    )}
                    {(activeWorker.paymentMethod === 'Bank Transfer' ||
                      activeWorker.bankName ||
                      activeWorker.bankAccountNumber ||
                      activeWorker.bankAccountHolder ||
                      activeWorker.bankBranchName) && (
                      <>
                        <div>
                          <p className="text-slate-500 dark:text-slate-400">Bank Name</p>
                          <p className="font-semibold text-[#0B162C] dark:text-slate-100 mt-0.5">
                            {activeWorker.bankName || 'Not Provided'}
                          </p>
                        </div>
                        <div>
                          <p className="text-slate-500 dark:text-slate-400">Branch Name</p>
                          <p className="font-semibold text-[#0B162C] dark:text-slate-100 mt-0.5">
                            {activeWorker.bankBranchName || 'Not Provided'}
                          </p>
                        </div>
                        <div>
                          <p className="text-slate-500 dark:text-slate-400">Account Holder Name</p>
                          <p className="font-semibold text-[#0B162C] dark:text-slate-100 mt-0.5">
                            {activeWorker.bankAccountHolder || 'Not Provided'}
                          </p>
                        </div>
                        <div className="sm:col-span-2">
                          <p className="text-slate-500 dark:text-slate-400">Bank Account Number</p>
                          <p className="font-mono tabular-nums font-semibold text-[#0B162C] dark:text-slate-100 mt-0.5">
                            {activeWorker.bankAccountNumber || 'Not Provided'}
                          </p>
                        </div>
                      </>
                    )}
                  </div>
                </div>

                {/* Address & Summary */}
                <div className="space-y-4 text-sm">
                  <div>
                    <h4 className="text-xs font-semibold text-[#9A7835] dark:text-[#E2C27A] uppercase tracking-wider">
                      Address &amp; Contact
                    </h4>
                    <p className="text-xs text-slate-700 dark:text-slate-300 mt-1">
                      {activeWorker.address}
                      {activeWorker.email ? ` · Email: ${activeWorker.email}` : ''}
                    </p>
                  </div>

                  <div>
                    <h4 className="text-xs font-semibold text-[#9A7835] dark:text-[#E2C27A] uppercase tracking-wider">
                      Professional Bio-Data Summary
                    </h4>
                    <p className="text-slate-700 dark:text-slate-300 leading-relaxed mt-1.5 text-sm">
                      {activeWorker.summary}
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-1">
                    <div>
                      <h4 className="text-xs font-semibold text-[#9A7835] dark:text-[#E2C27A] uppercase tracking-wider">
                        Core Garment Skills
                      </h4>
                      <ul className="mt-2 space-y-1 text-xs text-slate-700 dark:text-slate-300">
                        {activeWorker.skills.map((skill) => (
                          <li key={skill}>· {skill}</li>
                        ))}
                      </ul>
                    </div>

                    <div>
                      <h4 className="text-xs font-semibold text-[#9A7835] dark:text-[#E2C27A] uppercase tracking-wider">
                        Education &amp; Certifications
                      </h4>
                      <p className="text-xs font-medium text-[#0B162C] dark:text-slate-100 mt-2">
                        {activeWorker.education}
                      </p>
                      <ul className="mt-1.5 space-y-1 text-xs text-slate-600 dark:text-slate-300">
                        {activeWorker.certifications.map((cert) => (
                          <li key={cert}>· {cert}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </div>

                {/* National Identity Card (NID) Front & Back Verification Images */}
                <div className="pt-5 border-t border-slate-200 dark:border-[#1E3258] space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-xs font-semibold text-[#9A7835] dark:text-[#E2C27A] uppercase tracking-wider">
                      National ID (NID) Documents · {activeWorker.nidNumber}
                    </h4>
                    {permissions.canUpdate && (
                      <button
                        type="button"
                        onClick={() => openEditModal(activeWorker)}
                        className="text-xs font-medium text-[#0B162C] dark:text-[#E2C27A] hover:text-[#9A7835] dark:hover:underline no-print"
                      >
                        Update Photos
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="border border-slate-200 dark:border-[#243963] rounded-lg overflow-hidden bg-slate-50 dark:bg-[#0B1528]">
                      <div className="px-3 py-2 border-b border-slate-200 dark:border-[#243963] bg-white dark:bg-[#142341] flex items-center justify-between text-[11px] font-semibold text-slate-600 dark:text-slate-200">
                        <span>NID Front Side</span>
                        {activeWorker.nidFrontPhoto && (
                          <button
                            type="button"
                            onClick={() =>
                              setLightboxImage({
                                src: activeWorker.nidFrontPhoto!,
                                title: `${activeWorker.fullName} — NID Front`,
                              })
                            }
                            className="inline-flex items-center gap-1 text-[#0B162C] dark:text-[#E2C27A] hover:text-[#9A7835] no-print"
                          >
                            <ZoomIn className="w-3.5 h-3.5" />
                            <span>Inspect</span>
                          </button>
                        )}
                      </div>
                      <div className="h-44 flex items-center justify-center p-2">
                        {activeWorker.nidFrontPhoto ? (
                          <img
                            src={activeWorker.nidFrontPhoto}
                            alt={`${activeWorker.fullName} NID Front`}
                            referrerPolicy="no-referrer"
                            className="max-h-full max-w-full object-contain rounded"
                          />
                        ) : (
                          <div className="text-center text-xs text-slate-400 dark:text-slate-500 space-y-1">
                            <CreditCard className="w-6 h-6 mx-auto text-slate-300 dark:text-slate-600" />
                            <p>No NID Front photo uploaded</p>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="border border-slate-200 dark:border-[#243963] rounded-lg overflow-hidden bg-slate-50 dark:bg-[#0B1528]">
                      <div className="px-3 py-2 border-b border-slate-200 dark:border-[#243963] bg-white dark:bg-[#142341] flex items-center justify-between text-[11px] font-semibold text-slate-600 dark:text-slate-200">
                        <span>NID Back Side</span>
                        {activeWorker.nidBackPhoto && (
                          <button
                            type="button"
                            onClick={() =>
                              setLightboxImage({
                                src: activeWorker.nidBackPhoto!,
                                title: `${activeWorker.fullName} — NID Back`,
                              })
                            }
                            className="inline-flex items-center gap-1 text-[#0B162C] dark:text-[#E2C27A] hover:text-[#9A7835] no-print"
                          >
                            <ZoomIn className="w-3.5 h-3.5" />
                            <span>Inspect</span>
                          </button>
                        )}
                      </div>
                      <div className="h-44 flex items-center justify-center p-2">
                        {activeWorker.nidBackPhoto ? (
                          <img
                            src={activeWorker.nidBackPhoto}
                            alt={`${activeWorker.fullName} NID Back`}
                            referrerPolicy="no-referrer"
                            className="max-h-full max-w-full object-contain rounded"
                          />
                        ) : (
                          <div className="text-center text-xs text-slate-400 dark:text-slate-500 space-y-1">
                            <CreditCard className="w-6 h-6 mx-auto text-slate-300 dark:text-slate-600" />
                            <p>No NID Back photo uploaded</p>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Nominee Information & Verification Documents */}
                <div className="pt-5 border-t border-slate-200 dark:border-[#1E3258] space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-xs font-semibold text-[#9A7835] dark:text-[#E2C27A] uppercase tracking-wider">
                      Nominee Information &amp; Verification Documents
                    </h4>
                    {permissions.canUpdate && (
                      <button
                        type="button"
                        onClick={() => openEditModal(activeWorker)}
                        className="text-xs font-medium text-[#0B162C] dark:text-[#E2C27A] hover:text-[#9A7835] dark:hover:underline no-print"
                      >
                        Update Nominee
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4 text-xs">
                    <div>
                      <p className="text-slate-500 dark:text-slate-400">Nominee Full Name</p>
                      <p className="font-semibold text-[#0B162C] dark:text-slate-100 mt-0.5">
                        {activeWorker.nomineeName || 'Not Provided'}
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-500 dark:text-slate-400">Relationship</p>
                      <p className="font-semibold text-[#0B162C] dark:text-slate-100 mt-0.5">
                        {activeWorker.nomineeRelation || 'Not Provided'}
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-500 dark:text-slate-400">Nominee Phone</p>
                      <p className="font-mono tabular-nums font-semibold text-[#0B162C] dark:text-slate-100 mt-0.5">
                        {activeWorker.nomineePhone || 'Not Provided'}
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-500 dark:text-slate-400">Nominee NID Number</p>
                      <p className="font-mono tabular-nums font-semibold text-[#0B162C] dark:text-slate-100 mt-0.5">
                        {activeWorker.nomineeNidNumber || 'Not Provided'}
                      </p>
                    </div>
                  </div>

                  {(activeWorker.nomineePhoto ||
                    activeWorker.nomineeNidFrontPhoto ||
                    activeWorker.nomineeNidBackPhoto) && (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      {/* Nominee Photo */}
                      <div className="border border-slate-200 dark:border-[#243963] rounded-lg overflow-hidden bg-slate-50 dark:bg-[#0B1528]">
                        <div className="px-3 py-2 border-b border-slate-200 dark:border-[#243963] bg-white dark:bg-[#142341] flex items-center justify-between text-[11px] font-semibold text-slate-600 dark:text-slate-200">
                          <span>Nominee Photo</span>
                          {activeWorker.nomineePhoto && (
                            <button
                              type="button"
                              onClick={() =>
                                setLightboxImage({
                                  src: activeWorker.nomineePhoto!,
                                  title: `${activeWorker.nomineeName || activeWorker.fullName} — Nominee Photo`,
                                })
                              }
                              className="inline-flex items-center gap-1 text-[#0B162C] dark:text-[#E2C27A] hover:text-[#9A7835] no-print"
                            >
                              <ZoomIn className="w-3.5 h-3.5" />
                              <span>Inspect</span>
                            </button>
                          )}
                        </div>
                        <div className="h-40 flex items-center justify-center p-2">
                          {activeWorker.nomineePhoto ? (
                            <img
                              src={activeWorker.nomineePhoto}
                              alt={`${activeWorker.nomineeName || 'Nominee'} Photo`}
                              referrerPolicy="no-referrer"
                              className="max-h-full max-w-full object-contain rounded"
                            />
                          ) : (
                            <div className="text-center text-xs text-slate-400 dark:text-slate-500 space-y-1">
                              <UserIcon className="w-6 h-6 mx-auto text-slate-300 dark:text-slate-600" />
                              <p>No nominee photo</p>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Nominee NID Front */}
                      <div className="border border-slate-200 dark:border-[#243963] rounded-lg overflow-hidden bg-slate-50 dark:bg-[#0B1528]">
                        <div className="px-3 py-2 border-b border-slate-200 dark:border-[#243963] bg-white dark:bg-[#142341] flex items-center justify-between text-[11px] font-semibold text-slate-600 dark:text-slate-200">
                          <span>Nominee NID Front</span>
                          {activeWorker.nomineeNidFrontPhoto && (
                            <button
                              type="button"
                              onClick={() =>
                                setLightboxImage({
                                  src: activeWorker.nomineeNidFrontPhoto!,
                                  title: `${activeWorker.nomineeName || activeWorker.fullName} — Nominee NID Front`,
                                })
                              }
                              className="inline-flex items-center gap-1 text-[#0B162C] dark:text-[#E2C27A] hover:text-[#9A7835] no-print"
                            >
                              <ZoomIn className="w-3.5 h-3.5" />
                              <span>Inspect</span>
                            </button>
                          )}
                        </div>
                        <div className="h-40 flex items-center justify-center p-2">
                          {activeWorker.nomineeNidFrontPhoto ? (
                            <img
                              src={activeWorker.nomineeNidFrontPhoto}
                              alt={`${activeWorker.nomineeName || 'Nominee'} NID Front`}
                              referrerPolicy="no-referrer"
                              className="max-h-full max-w-full object-contain rounded"
                            />
                          ) : (
                            <div className="text-center text-xs text-slate-400 dark:text-slate-500 space-y-1">
                              <CreditCard className="w-6 h-6 mx-auto text-slate-300 dark:text-slate-600" />
                              <p>No NID front</p>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Nominee NID Back */}
                      <div className="border border-slate-200 dark:border-[#243963] rounded-lg overflow-hidden bg-slate-50 dark:bg-[#0B1528]">
                        <div className="px-3 py-2 border-b border-slate-200 dark:border-[#243963] bg-white dark:bg-[#142341] flex items-center justify-between text-[11px] font-semibold text-slate-600 dark:text-slate-200">
                          <span>Nominee NID Back</span>
                          {activeWorker.nomineeNidBackPhoto && (
                            <button
                              type="button"
                              onClick={() =>
                                setLightboxImage({
                                  src: activeWorker.nomineeNidBackPhoto!,
                                  title: `${activeWorker.nomineeName || activeWorker.fullName} — Nominee NID Back`,
                                })
                              }
                              className="inline-flex items-center gap-1 text-[#0B162C] dark:text-[#E2C27A] hover:text-[#9A7835] no-print"
                            >
                              <ZoomIn className="w-3.5 h-3.5" />
                              <span>Inspect</span>
                            </button>
                          )}
                        </div>
                        <div className="h-40 flex items-center justify-center p-2">
                          {activeWorker.nomineeNidBackPhoto ? (
                            <img
                              src={activeWorker.nomineeNidBackPhoto}
                              alt={`${activeWorker.nomineeName || 'Nominee'} NID Back`}
                              referrerPolicy="no-referrer"
                              className="max-h-full max-w-full object-contain rounded"
                            />
                          ) : (
                            <div className="text-center text-xs text-slate-400 dark:text-slate-500 space-y-1">
                              <CreditCard className="w-6 h-6 mx-auto text-slate-300 dark:text-slate-600" />
                              <p>No NID back</p>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="bg-white dark:bg-[#0F1B33] border border-slate-200 dark:border-[#1E3258] rounded-xl p-12 text-center text-sm text-slate-500 dark:text-slate-400">
              Select a worker from the directory to view their official {settings.companyName} Bio-Data &amp; CV.
            </div>
          )}
        </div>
      </div>

      {/* Add / Edit Worker Modal */}
      <ModalShell
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        subtitle={`${settings.companyName} · Worker Bio-Data & NID Upload`}
        title={
          editingWorker ? 'Update Worker Bio-Data & Photos' : 'Register New Worker Bio-Data'
        }
        maxWidthClass="max-w-3xl"
      >
        <form onSubmit={handleSubmit} className="flex-1 min-h-0 flex flex-col">
          <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 space-y-5">
            {formError && (
              <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-200">
                {formError}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Employee ID
                </label>
                <input
                  type="text"
                  required
                  disabled={Boolean(editingWorker)}
                  value={employeeId}
                  onChange={(e) => setEmployeeId(e.target.value)}
                  className={`${inputClass} font-mono disabled:bg-slate-50 dark:disabled:bg-[#142341] disabled:text-slate-500`}
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className={inputClass}
                />
              </div>
            </div>

            {/* Designation + Salary Category + Salary */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Designation
                </label>
                <select
                  value={designationSelect}
                  onChange={(e) => setDesignationSelect(e.target.value)}
                  className={inputClass}
                >
                  {availableDesignations.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                  <option value={CUSTOM_OPTION}>Other / Custom Designation...</option>
                </select>
                {designationSelect === CUSTOM_OPTION && (
                  <input
                    type="text"
                    required
                    value={customDesignation}
                    onChange={(e) => setCustomDesignation(e.target.value)}
                    placeholder="Enter custom designation"
                    className={`mt-2 ${inputClass}`}
                  />
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Salary &amp; Grade Category
                </label>
                <select
                  value={categorySelect}
                  onChange={(e) => setCategorySelect(e.target.value)}
                  className={inputClass}
                >
                  {availableCategories.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                  <option value={CUSTOM_OPTION}>Other / Custom Category...</option>
                </select>
                {categorySelect === CUSTOM_OPTION && (
                  <input
                    type="text"
                    required
                    value={customCategory}
                    onChange={(e) => setCustomCategory(e.target.value)}
                    placeholder="e.g. Category E / Executive"
                    className={`mt-2 ${inputClass}`}
                  />
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Monthly Salary (BDT)
                </label>
                <input
                  type="number"
                  min={0}
                  required
                  value={monthlyWageBdt}
                  onChange={(e) => setMonthlyWageBdt(e.target.value)}
                  className={`${inputClass} font-mono`}
                />
              </div>
            </div>

            {/* NID, Phone, Joining Date */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  NID Number
                </label>
                <input
                  type="text"
                  required
                  value={nidNumber}
                  onChange={(e) => setNidNumber(e.target.value)}
                  placeholder="10 / 13 / 17-digit NID"
                  className={`${inputClass} font-mono`}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Phone Number
                </label>
                <input
                  type="text"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="01XXX-XXXXXX"
                  className={`${inputClass} font-mono`}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Joining Date
                </label>
                <input
                  type="date"
                  required
                  value={joiningDate}
                  onChange={(e) => setJoiningDate(e.target.value)}
                  className={`${inputClass} font-mono`}
                />
              </div>
            </div>

            {/* Department, Line, Shift, Status */}
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-3">
              <div className="md:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Department
                </label>
                <select
                  value={department}
                  onChange={(e) => setDepartment(e.target.value as Department)}
                  className={inputClass}
                >
                  {DEPARTMENTS.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Line / Bay
                </label>
                <input
                  type="text"
                  required
                  value={lineAssignment}
                  onChange={(e) => setLineAssignment(e.target.value)}
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Shift
                </label>
                <select
                  value={shift}
                  onChange={(e) => setShift(e.target.value as ShiftType)}
                  className={inputClass}
                >
                  {SHIFTS.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Status
                </label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as WorkerStatus)}
                  className={inputClass}
                >
                  {STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Address
                </label>
                <input
                  type="text"
                  required
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Experience (Years)
                </label>
                <input
                  type="number"
                  min={0}
                  max={60}
                  value={experienceYears}
                  onChange={(e) => setExperienceYears(e.target.value)}
                  className={`${inputClass} font-mono`}
                />
              </div>
            </div>

            {/* Photo & NID Upload Section */}
            <div className="pt-2 border-t border-slate-200 dark:border-[#1E3258] space-y-3">
              <div>
                <h4 className="text-xs font-semibold text-[#9A7835] dark:text-[#E2C27A] uppercase tracking-wider">
                  Profile Photo &amp; NID Document Uploads (Stored in MongoDB)
                </h4>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Upload or replace JPG/PNG/WebP images anytime. Images are optimized automatically for reliable storage.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {/* Profile Photo */}
                <div className="border border-slate-200 dark:border-[#243963] rounded-lg p-3 space-y-2 bg-slate-50/50 dark:bg-[#142341]/60">
                  <div className="flex items-center justify-between text-xs font-semibold text-[#0B162C] dark:text-slate-100">
                    <span>Profile Photo</span>
                    {photoUrl && (
                      <button
                        type="button"
                        onClick={() => setPhotoUrl('')}
                        className="text-[11px] text-slate-500 dark:text-slate-400 hover:text-red-700 dark:hover:text-red-400"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                  <div className="h-28 rounded-md bg-white dark:bg-[#0B1528] border border-slate-200 dark:border-[#263C66] flex items-center justify-center overflow-hidden">
                    {photoUrl ? (
                      <img
                        src={photoUrl}
                        alt="Profile preview"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <UserIcon className="w-7 h-7 text-slate-300 dark:text-slate-600" />
                    )}
                  </div>
                  <label className="inline-flex w-full items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold border border-slate-200 dark:border-[#263C66] bg-white dark:bg-[#0B1528] text-[#0B162C] dark:text-slate-100 rounded-md hover:border-[#B8924A] dark:hover:border-[#C9A45C] cursor-pointer">
                    <ImagePlus className="w-3.5 h-3.5 text-[#9A7835] dark:text-[#E2C27A]" />
                    <span>{photoUrl ? 'Replace Photo' : 'Upload Photo'}</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="sr-only"
                      onChange={(e) => {
                        void handleImagePick(e.target.files?.[0], setPhotoUrl);
                        e.target.value = '';
                      }}
                    />
                  </label>
                </div>

                {/* NID Front Photo */}
                <div className="border border-slate-200 dark:border-[#243963] rounded-lg p-3 space-y-2 bg-slate-50/50 dark:bg-[#142341]/60">
                  <div className="flex items-center justify-between text-xs font-semibold text-[#0B162C] dark:text-slate-100">
                    <span>NID Front Photo</span>
                    {nidFrontPhoto && (
                      <button
                        type="button"
                        onClick={() => setNidFrontPhoto('')}
                        className="text-[11px] text-slate-500 dark:text-slate-400 hover:text-red-700 dark:hover:text-red-400"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                  <div className="h-28 rounded-md bg-white dark:bg-[#0B1528] border border-slate-200 dark:border-[#263C66] flex items-center justify-center overflow-hidden">
                    {nidFrontPhoto ? (
                      <img
                        src={nidFrontPhoto}
                        alt="NID Front preview"
                        className="h-full w-full object-contain"
                      />
                    ) : (
                      <CreditCard className="w-7 h-7 text-slate-300 dark:text-slate-600" />
                    )}
                  </div>
                  <label className="inline-flex w-full items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold border border-slate-200 dark:border-[#263C66] bg-white dark:bg-[#0B1528] text-[#0B162C] dark:text-slate-100 rounded-md hover:border-[#B8924A] dark:hover:border-[#C9A45C] cursor-pointer">
                    <ImagePlus className="w-3.5 h-3.5 text-[#9A7835] dark:text-[#E2C27A]" />
                    <span>{nidFrontPhoto ? 'Replace NID Front' : 'Upload NID Front'}</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="sr-only"
                      onChange={(e) => {
                        void handleImagePick(e.target.files?.[0], setNidFrontPhoto);
                        e.target.value = '';
                      }}
                    />
                  </label>
                </div>

                {/* NID Back Photo */}
                <div className="border border-slate-200 dark:border-[#243963] rounded-lg p-3 space-y-2 bg-slate-50/50 dark:bg-[#142341]/60">
                  <div className="flex items-center justify-between text-xs font-semibold text-[#0B162C] dark:text-slate-100">
                    <span>NID Back Photo</span>
                    {nidBackPhoto && (
                      <button
                        type="button"
                        onClick={() => setNidBackPhoto('')}
                        className="text-[11px] text-slate-500 dark:text-slate-400 hover:text-red-700 dark:hover:text-red-400"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                  <div className="h-28 rounded-md bg-white dark:bg-[#0B1528] border border-slate-200 dark:border-[#263C66] flex items-center justify-center overflow-hidden">
                    {nidBackPhoto ? (
                      <img
                        src={nidBackPhoto}
                        alt="NID Back preview"
                        className="h-full w-full object-contain"
                      />
                    ) : (
                      <CreditCard className="w-7 h-7 text-slate-300 dark:text-slate-600" />
                    )}
                  </div>
                  <label className="inline-flex w-full items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold border border-slate-200 dark:border-[#263C66] bg-white dark:bg-[#0B1528] text-[#0B162C] dark:text-slate-100 rounded-md hover:border-[#B8924A] dark:hover:border-[#C9A45C] cursor-pointer">
                    <ImagePlus className="w-3.5 h-3.5 text-[#9A7835] dark:text-[#E2C27A]" />
                    <span>{nidBackPhoto ? 'Replace NID Back' : 'Upload NID Back'}</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="sr-only"
                      onChange={(e) => {
                        void handleImagePick(e.target.files?.[0], setNidBackPhoto);
                        e.target.value = '';
                      }}
                    />
                  </label>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Education
                </label>
                <input
                  type="text"
                  required
                  value={education}
                  onChange={(e) => setEducation(e.target.value)}
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Email (optional)
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className={inputClass}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Skills (comma-separated)
                </label>
                <input
                  type="text"
                  value={skillsText}
                  onChange={(e) => setSkillsText(e.target.value)}
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Certifications (comma-separated)
                </label>
                <input
                  type="text"
                  value={certificationsText}
                  onChange={(e) => setCertificationsText(e.target.value)}
                  className={inputClass}
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                CV / Bio-Data Summary
              </label>
              <textarea
                rows={2}
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                className={inputClass}
              />
            </div>

            {/* 1. Personal & Emergency Details */}
            <div className="pt-4 border-t border-slate-200 dark:border-[#1E3258] space-y-3">
              <div>
                <h4 className="text-xs font-semibold text-[#9A7835] dark:text-[#E2C27A] uppercase tracking-wider">
                  1. Personal &amp; Emergency Details
                </h4>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Guardian information, blood group, date of birth, and emergency contact details.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                    Father&apos;s / Husband&apos;s Name
                  </label>
                  <input
                    type="text"
                    value={guardianName}
                    onChange={(e) => setGuardianName(e.target.value)}
                    placeholder="Enter Father's or Husband's full name"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                    Blood Group
                  </label>
                  <select
                    value={bloodGroup}
                    onChange={(e) => setBloodGroup(e.target.value as BloodGroup | '')}
                    className={inputClass}
                  >
                    <option value="">Select Blood Group</option>
                    {BLOOD_GROUPS.map((bg) => (
                      <option key={bg} value={bg}>
                        {bg}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                    Date of Birth
                  </label>
                  <input
                    type="date"
                    value={dateOfBirth}
                    onChange={(e) => setDateOfBirth(e.target.value)}
                    className={`${inputClass} font-mono`}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                    Gender
                  </label>
                  <select
                    value={gender}
                    onChange={(e) => setGender(e.target.value as GenderType | '')}
                    className={inputClass}
                  >
                    <option value="">Select Gender</option>
                    {GENDER_OPTIONS.map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                    Emergency Contact Name
                  </label>
                  <input
                    type="text"
                    value={emergencyContactName}
                    onChange={(e) => setEmergencyContactName(e.target.value)}
                    placeholder="Contact person name"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                    Emergency Phone Number
                  </label>
                  <input
                    type="text"
                    value={emergencyPhone}
                    onChange={(e) => setEmergencyPhone(e.target.value)}
                    placeholder="01XXX-XXXXXX"
                    className={`${inputClass} font-mono`}
                  />
                </div>
              </div>
            </div>

            {/* 2. Salary Payment & Banking Information */}
            <div className="pt-4 border-t border-slate-200 dark:border-[#1E3258] space-y-3">
              <div>
                <h4 className="text-xs font-semibold text-[#9A7835] dark:text-[#E2C27A] uppercase tracking-wider">
                  2. Salary Payment &amp; Banking Information
                </h4>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Choose preferred salary disbursement method and provide mobile banking or bank account details.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                    Payment Method
                  </label>
                  <select
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value as SalaryPaymentMethod | '')}
                    className={inputClass}
                  >
                    <option value="">Select Payment Method</option>
                    {SALARY_PAYMENT_METHODS.map((pm) => (
                      <option key={pm} value={pm}>
                        {pm}
                      </option>
                    ))}
                  </select>
                </div>

                {(paymentMethod === 'bKash' ||
                  paymentMethod === 'Nagad' ||
                  paymentMethod === 'Rocket' ||
                  paymentMethod === 'Upay' ||
                  paymentMethod === 'Other Mobile Banking' ||
                  Boolean(mobileBankingNumber)) && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                      {paymentMethod &&
                      paymentMethod !== 'Cash' &&
                      paymentMethod !== 'Bank Transfer'
                        ? `${paymentMethod} Number`
                        : 'Mobile Banking Number'}
                    </label>
                    <input
                      type="text"
                      value={mobileBankingNumber}
                      onChange={(e) => setMobileBankingNumber(e.target.value)}
                      placeholder="01XXX-XXXXXX"
                      className={`${inputClass} font-mono`}
                    />
                  </div>
                )}
              </div>

              {(paymentMethod === 'Bank Transfer' ||
                Boolean(bankName || bankBranchName || bankAccountHolder || bankAccountNumber)) && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded-lg bg-slate-50/70 dark:bg-[#142341]/50 border border-slate-200 dark:border-[#243963]">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                      Bank Name
                    </label>
                    <input
                      type="text"
                      value={bankName}
                      onChange={(e) => setBankName(e.target.value)}
                      placeholder="e.g. Dutch-Bangla Bank / Islami Bank"
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                      Branch Name
                    </label>
                    <input
                      type="text"
                      value={bankBranchName}
                      onChange={(e) => setBankBranchName(e.target.value)}
                      placeholder="e.g. Konabari / Gazipur Branch"
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                      Account Holder Name
                    </label>
                    <input
                      type="text"
                      value={bankAccountHolder}
                      onChange={(e) => setBankAccountHolder(e.target.value)}
                      placeholder="Name on bank account"
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                      Bank Account Number
                    </label>
                    <input
                      type="text"
                      value={bankAccountNumber}
                      onChange={(e) => setBankAccountNumber(e.target.value)}
                      placeholder="Enter account number"
                      className={`${inputClass} font-mono`}
                    />
                  </div>
                </div>
              )}
            </div>

            {/* 3. Nominee Information & Document Uploads */}
            <div className="pt-4 border-t border-slate-200 dark:border-[#1E3258] space-y-3">
              <div>
                <h4 className="text-xs font-semibold text-[#9A7835] dark:text-[#E2C27A] uppercase tracking-wider">
                  3. Nominee Information &amp; Document Uploads (Stored in MongoDB)
                </h4>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Provide nominee details and upload JPG/PNG/WebP photos with automatic optimization.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
                <div className="sm:col-span-2 md:col-span-1">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                    Nominee Full Name
                  </label>
                  <input
                    type="text"
                    value={nomineeName}
                    onChange={(e) => setNomineeName(e.target.value)}
                    placeholder="Full name"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                    Relationship
                  </label>
                  <select
                    value={nomineeRelation}
                    onChange={(e) => setNomineeRelation(e.target.value)}
                    className={inputClass}
                  >
                    <option value="">Select Relationship</option>
                    {NOMINEE_RELATIONS.map((rel) => (
                      <option key={rel} value={rel}>
                        {rel}
                      </option>
                    ))}
                    {nomineeRelation &&
                      !(NOMINEE_RELATIONS as readonly string[]).includes(nomineeRelation) && (
                        <option value={nomineeRelation}>{nomineeRelation}</option>
                      )}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                    Nominee Phone
                  </label>
                  <input
                    type="text"
                    value={nomineePhone}
                    onChange={(e) => setNomineePhone(e.target.value)}
                    placeholder="01XXX-XXXXXX"
                    className={`${inputClass} font-mono`}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                    Nominee NID Number
                  </label>
                  <input
                    type="text"
                    value={nomineeNidNumber}
                    onChange={(e) => setNomineeNidNumber(e.target.value)}
                    placeholder="NID number"
                    className={`${inputClass} font-mono`}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {/* Nominee Photo */}
                <div className="border border-slate-200 dark:border-[#243963] rounded-lg p-3 space-y-2 bg-slate-50/50 dark:bg-[#142341]/60">
                  <div className="flex items-center justify-between text-xs font-semibold text-[#0B162C] dark:text-slate-100">
                    <span>Nominee Photo</span>
                    {nomineePhoto && (
                      <button
                        type="button"
                        onClick={() => setNomineePhoto('')}
                        className="text-[11px] text-slate-500 dark:text-slate-400 hover:text-red-700 dark:hover:text-red-400"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                  <div className="h-28 rounded-md bg-white dark:bg-[#0B1528] border border-slate-200 dark:border-[#263C66] flex items-center justify-center overflow-hidden">
                    {nomineePhoto ? (
                      <img
                        src={nomineePhoto}
                        alt="Nominee preview"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <UserIcon className="w-7 h-7 text-slate-300 dark:text-slate-600" />
                    )}
                  </div>
                  <label className="inline-flex w-full items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold border border-slate-200 dark:border-[#263C66] bg-white dark:bg-[#0B1528] text-[#0B162C] dark:text-slate-100 rounded-md hover:border-[#B8924A] dark:hover:border-[#C9A45C] cursor-pointer">
                    <ImagePlus className="w-3.5 h-3.5 text-[#9A7835] dark:text-[#E2C27A]" />
                    <span>{nomineePhoto ? 'Replace Photo' : 'Upload Photo'}</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="sr-only"
                      onChange={(e) => {
                        void handleImagePick(e.target.files?.[0], setNomineePhoto);
                        e.target.value = '';
                      }}
                    />
                  </label>
                </div>

                {/* Nominee NID Front Photo */}
                <div className="border border-slate-200 dark:border-[#243963] rounded-lg p-3 space-y-2 bg-slate-50/50 dark:bg-[#142341]/60">
                  <div className="flex items-center justify-between text-xs font-semibold text-[#0B162C] dark:text-slate-100">
                    <span>Nominee NID Front</span>
                    {nomineeNidFrontPhoto && (
                      <button
                        type="button"
                        onClick={() => setNomineeNidFrontPhoto('')}
                        className="text-[11px] text-slate-500 dark:text-slate-400 hover:text-red-700 dark:hover:text-red-400"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                  <div className="h-28 rounded-md bg-white dark:bg-[#0B1528] border border-slate-200 dark:border-[#263C66] flex items-center justify-center overflow-hidden">
                    {nomineeNidFrontPhoto ? (
                      <img
                        src={nomineeNidFrontPhoto}
                        alt="Nominee NID Front preview"
                        className="h-full w-full object-contain"
                      />
                    ) : (
                      <CreditCard className="w-7 h-7 text-slate-300 dark:text-slate-600" />
                    )}
                  </div>
                  <label className="inline-flex w-full items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold border border-slate-200 dark:border-[#263C66] bg-white dark:bg-[#0B1528] text-[#0B162C] dark:text-slate-100 rounded-md hover:border-[#B8924A] dark:hover:border-[#C9A45C] cursor-pointer">
                    <ImagePlus className="w-3.5 h-3.5 text-[#9A7835] dark:text-[#E2C27A]" />
                    <span>{nomineeNidFrontPhoto ? 'Replace NID Front' : 'Upload NID Front'}</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="sr-only"
                      onChange={(e) => {
                        void handleImagePick(e.target.files?.[0], setNomineeNidFrontPhoto);
                        e.target.value = '';
                      }}
                    />
                  </label>
                </div>

                {/* Nominee NID Back Photo */}
                <div className="border border-slate-200 dark:border-[#243963] rounded-lg p-3 space-y-2 bg-slate-50/50 dark:bg-[#142341]/60">
                  <div className="flex items-center justify-between text-xs font-semibold text-[#0B162C] dark:text-slate-100">
                    <span>Nominee NID Back</span>
                    {nomineeNidBackPhoto && (
                      <button
                        type="button"
                        onClick={() => setNomineeNidBackPhoto('')}
                        className="text-[11px] text-slate-500 dark:text-slate-400 hover:text-red-700 dark:hover:text-red-400"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                  <div className="h-28 rounded-md bg-white dark:bg-[#0B1528] border border-slate-200 dark:border-[#263C66] flex items-center justify-center overflow-hidden">
                    {nomineeNidBackPhoto ? (
                      <img
                        src={nomineeNidBackPhoto}
                        alt="Nominee NID Back preview"
                        className="h-full w-full object-contain"
                      />
                    ) : (
                      <CreditCard className="w-7 h-7 text-slate-300 dark:text-slate-600" />
                    )}
                  </div>
                  <label className="inline-flex w-full items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold border border-slate-200 dark:border-[#263C66] bg-white dark:bg-[#0B1528] text-[#0B162C] dark:text-slate-100 rounded-md hover:border-[#B8924A] dark:hover:border-[#C9A45C] cursor-pointer">
                    <ImagePlus className="w-3.5 h-3.5 text-[#9A7835] dark:text-[#E2C27A]" />
                    <span>{nomineeNidBackPhoto ? 'Replace NID Back' : 'Upload NID Back'}</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="sr-only"
                      onChange={(e) => {
                        void handleImagePick(e.target.files?.[0], setNomineeNidBackPhoto);
                        e.target.value = '';
                      }}
                    />
                  </label>
                </div>
              </div>
            </div>
          </div>

          <div className="shrink-0 px-4 sm:px-6 py-3.5 bg-[#F8F9FB] dark:bg-[#142341] border-t border-slate-200 dark:border-[#1E3258] flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-[#0B1528] border border-slate-200 dark:border-[#263C66] rounded-lg hover:bg-slate-50 dark:hover:bg-[#17284A] min-h-[38px]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2.5 text-xs font-semibold bg-[#0B162C] dark:bg-[#C9A45C] text-white dark:text-[#0B162C] rounded-lg hover:bg-[#132240] dark:hover:bg-[#DEC07D] disabled:opacity-60 min-h-[38px]"
            >
              {submitting
                ? 'Saving...'
                : editingWorker
                ? 'Save Changes'
                : 'Create Bio-Data'}
            </button>
          </div>
        </form>
      </ModalShell>

      {/* Document & Photo Lightbox Modal */}
      <ModalShell
        open={Boolean(lightboxImage)}
        onClose={() => setLightboxImage(null)}
        subtitle={`${settings.companyName} · Document & Photo Inspection`}
        title={lightboxImage?.title ?? 'Document Preview'}
        maxWidthClass="max-w-3xl"
      >
        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 bg-slate-50 dark:bg-[#0B1528] flex items-center justify-center">
          {lightboxImage && (
            <img
              src={lightboxImage.src}
              alt={lightboxImage.title}
              referrerPolicy="no-referrer"
              className="max-h-[65vh] max-w-full object-contain rounded border border-slate-200 dark:border-[#263C66] bg-white"
            />
          )}
        </div>
      </ModalShell>
    </div>
  );
}
