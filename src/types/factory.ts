export type UserRole = 'admin' | 'manager' | 'viewer';
export type AccountStatus = 'pending' | 'active' | 'suspended';

export const COMPANY_INFO = {
  name: 'Halima Fashion Ltd.',
  contactPerson: 'MD. NILOY ISLAM',
  contactTitle: 'Manager',
  phones: ['01334-291387', '01345-774991'],
  email: 'kmd838474@gmail.com',
  location: 'BISIC, Konabari, Gazipur',
  country: 'Bangladesh',
} as const;

export interface RolePermissions {
  canRead: boolean;
  canCreate: boolean;
  canUpdate: boolean;
  canDelete: boolean;
  canManageUsers: boolean;
}

export function getRolePermissions(role: UserRole): RolePermissions {
  if (role === 'admin') {
    return {
      canRead: true,
      canCreate: true,
      canUpdate: true,
      canDelete: true,
      canManageUsers: true,
    };
  }
  if (role === 'manager') {
    return {
      canRead: true,
      canCreate: true,
      canUpdate: true,
      canDelete: false,
      canManageUsers: false,
    };
  }
  return {
    canRead: true,
    canCreate: false,
    canUpdate: false,
    canDelete: false,
    canManageUsers: false,
  };
}

export interface UserAccount {
  id: string;
  username: string;
  email: string;
  fullName: string;
  role: UserRole;
  designation: string;
  status: AccountStatus;
  approvedBy?: string;
  createdAt: string;
  updatedAt: string;
}

export const GARMENT_DESIGNATIONS = [
  'Helper',
  'Operator',
  'Iron Man',
  'Cutting Man',
  'Scissor Man',
  'Mechanic',
  'Supervisor',
  'Line Chief',
  'PM',
  'GM',
  'Bua',
  'Bundle Man',
  'Folder Man',
  'Packet Man',
  'Store Man',
  'Quality Inspector/Controller',
  'Electrician',
] as const;

export const SALARY_CATEGORIES = [
  'Category A',
  'Category B',
  'Category C',
  'Category D',
] as const;

export interface FactorySettings {
  companyName: string;
  tagline: string;
  managerName: string;
  managerTitle: string;
  phones: string[];
  whatsappNumber: string;
  email: string;
  address: string;
  country: string;
  operatingHours: string;
  standardShiftHours: number;
  overtimeMultiplier: number;
  weeklyOffDay: string;
  designations: string[];
  salaryCategories: string[];
  updatedAt?: string;
  updatedBy?: string;
}

export const DEFAULT_FACTORY_SETTINGS: FactorySettings = {
  companyName: COMPANY_INFO.name,
  tagline: 'People · Production · Progress',
  managerName: COMPANY_INFO.contactPerson,
  managerTitle: COMPANY_INFO.contactTitle,
  phones: [...COMPANY_INFO.phones],
  whatsappNumber: COMPANY_INFO.phones[0],
  email: COMPANY_INFO.email,
  address: COMPANY_INFO.location,
  country: COMPANY_INFO.country,
  operatingHours: '08:00 AM – 05:00 PM (Sat–Thu)',
  standardShiftHours: 8,
  overtimeMultiplier: 2,
  weeklyOffDay: 'Friday',
  designations: [...GARMENT_DESIGNATIONS],
  salaryCategories: [...SALARY_CATEGORIES],
};

export type QualityStatus = 'Passed' | 'Rework Required' | 'Hold';

export interface QualityLogItem {
  id: string;
  dateKey: string;
  poNumber: string;
  buyerName: string;
  lineName: string;
  inspectedQty: number;
  passedQty: number;
  defectQty: number;
  defectType: string;
  inspectorName: string;
  status: QualityStatus;
  notes: string;
  createdBy?: string;
  updatedBy?: string;
  createdAt: string;
  updatedAt: string;
}

export type Department =
  | 'Cutting'
  | 'Sewing'
  | 'Finishing & Ironing'
  | 'Quality Assurance'
  | 'Merchandising'
  | 'Administration';

export type ShiftType = 'Day' | 'Night' | 'General';
export type WorkerStatus = 'Active' | 'On Leave' | 'Inactive';

export const BLOOD_GROUPS = [
  'A+',
  'A-',
  'B+',
  'B-',
  'O+',
  'O-',
  'AB+',
  'AB-',
  'Unknown',
] as const;
export type BloodGroup = (typeof BLOOD_GROUPS)[number];

export const GENDER_OPTIONS = ['Male', 'Female', 'Other'] as const;
export type GenderType = (typeof GENDER_OPTIONS)[number];

export const SALARY_PAYMENT_METHODS = [
  'Cash',
  'Bank Transfer',
  'bKash',
  'Nagad',
  'Rocket',
  'Upay',
  'Other Mobile Banking',
] as const;
export type SalaryPaymentMethod = (typeof SALARY_PAYMENT_METHODS)[number];

export const NOMINEE_RELATIONS = [
  'Spouse',
  'Father',
  'Mother',
  'Son',
  'Daughter',
  'Brother',
  'Sister',
  'Other',
] as const;
export type NomineeRelation = (typeof NOMINEE_RELATIONS)[number];

export interface WorkerProfile {
  id: string;
  employeeId: string;
  fullName: string;
  designation: string;
  salaryCategory: string;
  department: Department;
  lineAssignment: string;
  phone: string;
  email?: string;
  address: string;
  nidNumber: string;
  joiningDate: string;
  experienceYears: number;
  skills: string[];
  certifications: string[];
  education: string;
  monthlyWageBdt: number;
  shift: ShiftType;
  status: WorkerStatus;
  photoUrl?: string;
  nidFrontPhoto?: string;
  nidBackPhoto?: string;
  summary: string;
  // Personal & Emergency Details
  bloodGroup?: BloodGroup;
  guardianName?: string;
  dateOfBirth?: string;
  gender?: GenderType;
  emergencyContactName?: string;
  emergencyPhone?: string;
  // Salary Payment & Banking Information
  paymentMethod?: SalaryPaymentMethod;
  mobileBankingNumber?: string;
  bankName?: string;
  bankBranchName?: string;
  bankAccountHolder?: string;
  bankAccountNumber?: string;
  // Nominee Information & Documents
  nomineeName?: string;
  nomineeRelation?: string;
  nomineePhone?: string;
  nomineeNidNumber?: string;
  nomineePhoto?: string;
  nomineeNidFrontPhoto?: string;
  nomineeNidBackPhoto?: string;
  createdAt: string;
  updatedAt: string;
}

export type ScheduleCategory =
  | 'Buyer Inspection'
  | 'Shipment Dispatch'
  | 'Line Target Review'
  | 'Compliance Audit'
  | 'Fabric In-House'
  | 'Staff Briefing'
  | 'Holiday';

export type ScheduleStatus = 'Scheduled' | 'In Progress' | 'Completed';

export interface ScheduleEventItem {
  id: string;
  title: string;
  category: ScheduleCategory;
  dateKey: string; // YYYY-MM-DD
  startTime: string;
  endTime: string;
  lineOrBuyer: string;
  quantityPcs?: number;
  assignedLead: string;
  notes: string;
  status: ScheduleStatus;
  createdAt: string;
  updatedAt: string;
}

export type OrderStatus =
  | 'Planned'
  | 'Cutting'
  | 'Sewing'
  | 'Finishing'
  | 'Ready to Ship';

export interface ProductionOrderItem {
  id: string;
  poNumber: string;
  buyerName: string;
  styleName: string;
  garmentType: string;
  lineName: string;
  targetQty: number;
  completedQty: number;
  efficiencyPct: number;
  shipmentDate: string; // YYYY-MM-DD
  status: OrderStatus;
  merchandiser: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export type AttendanceStatus =
  | 'Present'
  | 'Absent'
  | 'Leave'
  | 'Weekly Off'
  | 'Holiday';

export interface AttendanceRecord {
  id: string;
  workerId: string;
  employeeId: string;
  workerName: string;
  designation: string;
  salaryCategory: string;
  dateKey: string; // YYYY-MM-DD
  monthKey: string; // YYYY-MM
  status: AttendanceStatus;
  overtimeHours: number;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export type AccountingEntryType = 'income' | 'expense';

export const INCOME_CATEGORIES = [
  'Buyer LC / Export Realization',
  'CM / Subcontract Income',
  'Sample & Excess Stock Sale',
  'Scrap & Carton Wastage Sale',
  'Capital Injection / Other Income',
] as const;

export const EXPENSE_CATEGORIES = [
  'Worker Payroll & Overtime',
  'Fabric & Yarn Purchase',
  'Trims & Accessories',
  'Electricity, Gas & Boiler',
  'Factory Rent & Compliance',
  'Machine Parts & Maintenance',
  'Transport, C&F & Freight',
  'Administrative & Petty Cash',
] as const;

export interface AccountingEntry {
  id: string;
  type: AccountingEntryType;
  dateKey: string; // YYYY-MM-DD
  monthKey: string; // YYYY-MM
  year: number;
  title: string;
  category: string;
  amountBdt: number;
  notes: string;
  createdBy?: string;
  updatedBy?: string;
  createdAt: string;
  updatedAt: string;
}

// --- MANAGING DIRECTORS / OWNERS DIRECTORY ---
export interface OwnerProfile {
  id: string;
  fullName: string;
  title: string; // e.g. Managing Director, Chairman, Director, Founder, Partner
  phone?: string;
  email?: string;
  whatsapp?: string;
  photoUrl?: string;
  bio: string; // Detailed bio-data / background / career history
  highlights?: string; // Achievements / Good notes / vision
  // Public / Buyer-Facing Governance Fields
  education?: string; // e.g. MBA, B.Sc. in Textile Engineering
  experienceYears?: number; // Years in garments / textile industry
  linkedinUrl?: string; // LinkedIn or Corporate Profile URL
  signatureUrl?: string; // Compressed digital signature image data URI
  // Confidential Admin-Only Corporate Record Fields (stripped for non-admin callers)
  sharePercentage?: number; // Ownership / Share Percentage (%)
  nidOrTinNumber?: string; // NID / Passport / TIN Number
  orderIndex: number; // Sorting sequence
  status: 'Active' | 'Honorary' | 'Advisor';
  createdBy?: string;
  updatedBy?: string;
  createdAt: string;
  updatedAt: string;
}

// --- FACEBOOK-STYLE FACTORY FEED & OPERATOR RECOGNITION ---
export type FeedPostCategory =
  | 'operator_spotlight'
  | 'owner_update'
  | 'milestone'
  | 'operational_notice'
  | 'factory_news';

export const FEED_DEPARTMENTS = [
  'All Factory',
  'Cutting',
  'Sewing Line A',
  'Sewing Line B',
  'Finishing',
  'Quality Control',
  'Admin & HR',
] as const;

export interface FactoryFeedPost {
  id: string;
  category: FeedPostCategory;
  title: string; // Post title / headline
  content: string; // Detailed story, description, good/bad work appraisal, updates
  photoUrl?: string; // Cover / primary high-resolution photo (backward compatible)
  photos?: string[]; // Up to 4 auto-compressed photos per post
  caption?: string; // Short photo caption
  workerName?: string; // Optional worker / operator highlighted
  workerDesignation?: string;
  workerPhotoUrl?: string;
  badge?: string; // e.g. "Best Operator of the Month", "Line Efficiency Record"
  departmentTag?: string; // Optional Department / Production Line tag
  isPinned?: boolean; // Pin post to top / Urgent Notice
  eventDate?: string; // Optional Event / Achievement Date (YYYY-MM-DD)
  likesCount: number;
  celebrationsCount?: number; // Celebrate / Acknowledge counter
  authorName: string;
  authorRole: string;
  createdBy?: string;
  updatedBy?: string;
  createdAt: string;
  updatedAt: string;
}

// --- CONFIDENTIAL BUYER ORDER & SAMPLE PORTAL ---
export type BuyerInquiryStatus =
  | 'Pending'
  | 'Contacted'
  | 'Sample Approved'
  | 'Order Confirmed'
  | 'In Production'
  | 'Completed'
  | 'Rejected';

export const GARMENT_ORDER_CATEGORIES = [
  'T-Shirt / Genji (গেঞ্জি)',
  'Polo Shirt (পোলো শার্ট)',
  'Pant / Trouser (প্যান্ট)',
  'Woven Shirt (শার্ট)',
  'Jacket / Windbreaker (জ্যাকেট)',
  'Hoodie / Sweatshirt (হুডি)',
  'Kids Wear (বাচ্চাদের পোশাক)',
  'Denim / Jeans (ডেনিম)',
  'Other / Custom Garment (অন্যান্য)',
] as const;

export interface BuyerInquiry {
  id: string;
  inquiryNumber: string; // e.g. HFL-BUY-2026-101
  buyerName: string;
  companyName: string;
  email: string;
  phone: string;
  whatsapp?: string;
  country?: string;
  garmentCategory: string; // e.g. T-Shirt, Polo, Pant, Custom
  quantityPcs: number;
  targetPrice?: string; // e.g. "$3.50/pc" or "350 BDT"
  fabricSpecs?: string; // e.g. "100% Combed Cotton 180 GSM Single Jersey"
  qualityRequirements?: string; // e.g. "AQL 1.5, Pre-shrunk, OEKO-TEX Standard 100"
  deliveryTimelineDays?: number; // e.g. 45
  targetDeliveryDate?: string;
  samplePhotoUrl?: string; // Sample image or tech-pack scan
  buyerBio?: string; // Buyer / Company background bio-data
  productionInstructions?: string; // Detailed instructions
  status: BuyerInquiryStatus;
  adminNotes?: string; // Private internal notes for Admin
  reviewedBy?: string;
  createdAt: string;
  updatedAt: string;
}



