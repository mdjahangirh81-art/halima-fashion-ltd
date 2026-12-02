import crypto from 'node:crypto';
import mongoose from 'mongoose';
import {
  DEFAULT_FACTORY_SETTINGS,
  type AccountStatus,
  type AccountingEntry,
  type AccountingEntryType,
  type AttendanceRecord,
  type BuyerInquiry,
  type BuyerInquiryStatus,
  type FactoryFeedPost,
  type FactorySettings,
  type FeedPostCategory,
  type OwnerProfile,
  type ProductionOrderItem,
  type QualityLogItem,
  type ScheduleEventItem,
  type UserAccount,
  type UserRole,
  type WorkerProfile,
} from '../types/factory.js';
import { hashPassword } from './auth.js';
import {
  connectToDatabase,
  getLastMongoError,
  isMongoConfigured,
  resetMongoRetryCooldown,
} from './mongodb.js';
import { UserModel } from '../models/User.js';
import { WorkerModel } from '../models/Worker.js';
import { ScheduleEventModel } from '../models/ScheduleEvent.js';
import { ProductionOrderModel } from '../models/ProductionOrder.js';
import { AttendanceModel } from '../models/Attendance.js';
import { AccountingEntryModel } from '../models/AccountingEntry.js';
import { FactorySettingsModel } from '../models/FactorySettings.js';
import { QualityLogModel } from '../models/QualityLog.js';
import { OwnerProfileModel } from '../models/OwnerProfile.js';
import { FactoryFeedPostModel } from '../models/FactoryFeedPost.js';
import { BuyerInquiryModel } from '../models/BuyerInquiry.js';

interface StoredUser extends UserAccount {
  passwordHash: string;
}

const memoryStore: {
  users: StoredUser[];
  workers: WorkerProfile[];
  schedules: ScheduleEventItem[];
  orders: ProductionOrderItem[];
  attendance: AttendanceRecord[];
  accounting: AccountingEntry[];
  settings: FactorySettings;
  qualityLogs: QualityLogItem[];
  owners: OwnerProfile[];
  feedPosts: FactoryFeedPost[];
  buyerInquiries: BuyerInquiry[];
} = {
  users: [],
  workers: [],
  schedules: [],
  orders: [],
  attendance: [],
  accounting: [],
  settings: { ...DEFAULT_FACTORY_SETTINGS },
  qualityLogs: [],
  owners: [],
  feedPosts: [],
  buyerInquiries: [],
};

let legacySeedPurged = false;
async function purgeLegacySystemSeedsOnce() {
  if (legacySeedPurged) return;
  await Promise.all([
    WorkerModel.deleteMany({ createdBy: 'system' }),
    ScheduleEventModel.deleteMany({ createdBy: 'system' }),
    ProductionOrderModel.deleteMany({ createdBy: 'system' }),
    AttendanceModel.deleteMany({ createdBy: 'system' }),
    AccountingEntryModel.deleteMany({ createdBy: 'system' }),
  ]);
  legacySeedPurged = true;
}

async function useMongo(): Promise<boolean> {
  if (!isMongoConfigured()) {
    return false;
  }
  try {
    const conn = await connectToDatabase();
    if (!conn) {
      return false;
    }
    await purgeLegacySystemSeedsOnce();
    return true;
  } catch {
    return false;
  }
}

function toPublicUser(doc: any): UserAccount {
  return {
    id: String(doc._id ?? doc.id),
    username: doc.username,
    email: doc.email,
    fullName: doc.fullName,
    role: doc.role,
    designation: doc.designation,
    status: doc.status,
    approvedBy: doc.approvedBy,
    createdAt: new Date(doc.createdAt).toISOString(),
    updatedAt: new Date(doc.updatedAt).toISOString(),
  };
}

function toWorker(doc: any): WorkerProfile {
  return {
    id: String(doc._id ?? doc.id),
    employeeId: doc.employeeId,
    fullName: doc.fullName,
    designation: doc.designation,
    salaryCategory: doc.salaryCategory || 'Category B',
    department: doc.department,
    lineAssignment: doc.lineAssignment,
    phone: doc.phone,
    email: doc.email || undefined,
    address: doc.address,
    nidNumber: doc.nidNumber || '',
    joiningDate: doc.joiningDate,
    experienceYears: Number(doc.experienceYears ?? 0),
    skills: Array.isArray(doc.skills) ? doc.skills : [],
    certifications: Array.isArray(doc.certifications) ? doc.certifications : [],
    education: doc.education,
    monthlyWageBdt: Number(doc.monthlyWageBdt ?? 0),
    shift: doc.shift,
    status: doc.status,
    photoUrl: doc.photoUrl || undefined,
    nidFrontPhoto: doc.nidFrontPhoto || undefined,
    nidBackPhoto: doc.nidBackPhoto || undefined,
    summary: doc.summary,
    bloodGroup: doc.bloodGroup || undefined,
    guardianName: doc.guardianName || undefined,
    dateOfBirth: doc.dateOfBirth || undefined,
    gender: doc.gender || undefined,
    emergencyContactName: doc.emergencyContactName || undefined,
    emergencyPhone: doc.emergencyPhone || undefined,
    paymentMethod: doc.paymentMethod || undefined,
    mobileBankingNumber: doc.mobileBankingNumber || undefined,
    bankName: doc.bankName || undefined,
    bankBranchName: doc.bankBranchName || undefined,
    bankAccountHolder: doc.bankAccountHolder || undefined,
    bankAccountNumber: doc.bankAccountNumber || undefined,
    nomineeName: doc.nomineeName || undefined,
    nomineeRelation: doc.nomineeRelation || undefined,
    nomineePhone: doc.nomineePhone || undefined,
    nomineeNidNumber: doc.nomineeNidNumber || undefined,
    nomineePhoto: doc.nomineePhoto || undefined,
    nomineeNidFrontPhoto: doc.nomineeNidFrontPhoto || undefined,
    nomineeNidBackPhoto: doc.nomineeNidBackPhoto || undefined,
    createdAt: new Date(doc.createdAt).toISOString(),
    updatedAt: new Date(doc.updatedAt).toISOString(),
  };
}

function toSchedule(doc: any): ScheduleEventItem {
  return {
    id: String(doc._id ?? doc.id),
    title: doc.title,
    category: doc.category,
    dateKey: doc.dateKey,
    startTime: doc.startTime,
    endTime: doc.endTime,
    lineOrBuyer: doc.lineOrBuyer,
    quantityPcs: typeof doc.quantityPcs === 'number' ? doc.quantityPcs : undefined,
    assignedLead: doc.assignedLead,
    notes: doc.notes ?? '',
    status: doc.status,
    createdAt: new Date(doc.createdAt).toISOString(),
    updatedAt: new Date(doc.updatedAt).toISOString(),
  };
}

function toOrder(doc: any): ProductionOrderItem {
  return {
    id: String(doc._id ?? doc.id),
    poNumber: doc.poNumber,
    buyerName: doc.buyerName,
    styleName: doc.styleName,
    garmentType: doc.garmentType,
    lineName: doc.lineName,
    targetQty: Number(doc.targetQty ?? 0),
    completedQty: Number(doc.completedQty ?? 0),
    efficiencyPct: Number(doc.efficiencyPct ?? 0),
    shipmentDate: doc.shipmentDate,
    status: doc.status,
    merchandiser: doc.merchandiser,
    notes: doc.notes ?? '',
    createdAt: new Date(doc.createdAt).toISOString(),
    updatedAt: new Date(doc.updatedAt).toISOString(),
  };
}

function toAttendance(doc: any): AttendanceRecord {
  return {
    id: String(doc._id ?? doc.id),
    workerId: doc.workerId,
    employeeId: doc.employeeId,
    workerName: doc.workerName,
    designation: doc.designation,
    salaryCategory: doc.salaryCategory,
    dateKey: doc.dateKey,
    monthKey: doc.monthKey,
    status: doc.status,
    overtimeHours: Number(doc.overtimeHours ?? 0),
    notes: doc.notes ?? '',
    createdAt: new Date(doc.createdAt).toISOString(),
    updatedAt: new Date(doc.updatedAt).toISOString(),
  };
}

function toAccountingEntry(doc: any): AccountingEntry {
  return {
    id: String(doc._id ?? doc.id),
    type: doc.type,
    dateKey: doc.dateKey,
    monthKey: doc.monthKey,
    year: Number(doc.year ?? doc.dateKey?.slice(0, 4) ?? new Date().getFullYear()),
    title: doc.title,
    category: doc.category,
    amountBdt: Number(doc.amountBdt ?? 0),
    notes: doc.notes ?? '',
    createdBy: doc.createdBy,
    updatedBy: doc.updatedBy,
    createdAt: new Date(doc.createdAt).toISOString(),
    updatedAt: new Date(doc.updatedAt).toISOString(),
  };
}

function toFactorySettings(doc: any): FactorySettings {
  return {
    companyName: doc.companyName || DEFAULT_FACTORY_SETTINGS.companyName,
    tagline: doc.tagline || DEFAULT_FACTORY_SETTINGS.tagline,
    managerName: doc.managerName || DEFAULT_FACTORY_SETTINGS.managerName,
    managerTitle: doc.managerTitle || DEFAULT_FACTORY_SETTINGS.managerTitle,
    phones: Array.isArray(doc.phones) && doc.phones.length > 0
      ? doc.phones
      : [...DEFAULT_FACTORY_SETTINGS.phones],
    whatsappNumber: doc.whatsappNumber || DEFAULT_FACTORY_SETTINGS.whatsappNumber,
    email: doc.email || DEFAULT_FACTORY_SETTINGS.email,
    address: doc.address || DEFAULT_FACTORY_SETTINGS.address,
    country: doc.country || DEFAULT_FACTORY_SETTINGS.country,
    operatingHours: doc.operatingHours || DEFAULT_FACTORY_SETTINGS.operatingHours,
    standardShiftHours: Number(
      doc.standardShiftHours ?? DEFAULT_FACTORY_SETTINGS.standardShiftHours
    ),
    overtimeMultiplier: Number(
      doc.overtimeMultiplier ?? DEFAULT_FACTORY_SETTINGS.overtimeMultiplier
    ),
    weeklyOffDay: doc.weeklyOffDay || DEFAULT_FACTORY_SETTINGS.weeklyOffDay,
    designations:
      Array.isArray(doc.designations) && doc.designations.length > 0
        ? doc.designations
        : [...DEFAULT_FACTORY_SETTINGS.designations],
    salaryCategories:
      Array.isArray(doc.salaryCategories) && doc.salaryCategories.length > 0
        ? doc.salaryCategories
        : [...DEFAULT_FACTORY_SETTINGS.salaryCategories],
    updatedAt: doc.updatedAt ? new Date(doc.updatedAt).toISOString() : undefined,
    updatedBy: doc.updatedBy,
  };
}

function toQualityLog(doc: any): QualityLogItem {
  return {
    id: String(doc._id ?? doc.id),
    dateKey: doc.dateKey,
    poNumber: doc.poNumber,
    buyerName: doc.buyerName,
    lineName: doc.lineName,
    inspectedQty: Number(doc.inspectedQty ?? 0),
    passedQty: Number(doc.passedQty ?? 0),
    defectQty: Number(doc.defectQty ?? 0),
    defectType: doc.defectType ?? 'None',
    inspectorName: doc.inspectorName,
    status: doc.status,
    notes: doc.notes ?? '',
    createdBy: doc.createdBy,
    updatedBy: doc.updatedBy,
    createdAt: new Date(doc.createdAt).toISOString(),
    updatedAt: new Date(doc.updatedAt).toISOString(),
  };
}

function toOwnerProfile(doc: any, includeConfidential = false): OwnerProfile {
  const base: OwnerProfile = {
    id: String(doc._id ?? doc.id),
    fullName: doc.fullName,
    title: doc.title,
    phone: doc.phone || undefined,
    email: doc.email || undefined,
    whatsapp: doc.whatsapp || undefined,
    photoUrl: doc.photoUrl || undefined,
    bio: doc.bio,
    highlights: doc.highlights || undefined,
    education: doc.education || undefined,
    experienceYears:
      typeof doc.experienceYears === 'number' && Number.isFinite(doc.experienceYears)
        ? doc.experienceYears
        : undefined,
    linkedinUrl: doc.linkedinUrl || undefined,
    signatureUrl: doc.signatureUrl || undefined,
    orderIndex: Number(doc.orderIndex ?? 0),
    status: doc.status || 'Active',
    createdBy: doc.createdBy,
    updatedBy: doc.updatedBy,
    createdAt: new Date(doc.createdAt).toISOString(),
    updatedAt: new Date(doc.updatedAt).toISOString(),
  };

  if (includeConfidential) {
    if (typeof doc.sharePercentage === 'number' && Number.isFinite(doc.sharePercentage)) {
      base.sharePercentage = doc.sharePercentage;
    }
    if (doc.nidOrTinNumber) {
      base.nidOrTinNumber = doc.nidOrTinNumber;
    }
  }

  return base;
}

function toFeedPost(doc: any): FactoryFeedPost {
  const photos =
    Array.isArray(doc.photos) && doc.photos.length > 0
      ? doc.photos.filter((p: unknown) => typeof p === 'string' && p.trim().length > 0)
      : undefined;
  return {
    id: String(doc._id ?? doc.id),
    category: doc.category || 'factory_news',
    title: doc.title,
    content: doc.content,
    photoUrl: doc.photoUrl || (photos?.[0] ?? undefined),
    photos,
    caption: doc.caption || undefined,
    workerName: doc.workerName || undefined,
    workerDesignation: doc.workerDesignation || undefined,
    workerPhotoUrl: doc.workerPhotoUrl || undefined,
    badge: doc.badge || undefined,
    departmentTag: doc.departmentTag || undefined,
    isPinned: Boolean(doc.isPinned),
    eventDate: doc.eventDate || undefined,
    likesCount: Number(doc.likesCount ?? 0),
    celebrationsCount: Number(doc.celebrationsCount ?? 0),
    authorName: doc.authorName,
    authorRole: doc.authorRole,
    createdBy: doc.createdBy,
    updatedBy: doc.updatedBy,
    createdAt: new Date(doc.createdAt).toISOString(),
    updatedAt: new Date(doc.updatedAt).toISOString(),
  };
}

function toBuyerInquiry(doc: any): BuyerInquiry {
  return {
    id: String(doc._id ?? doc.id),
    inquiryNumber: doc.inquiryNumber,
    buyerName: doc.buyerName,
    companyName: doc.companyName,
    email: doc.email,
    phone: doc.phone,
    whatsapp: doc.whatsapp || undefined,
    country: doc.country || 'Bangladesh',
    garmentCategory: doc.garmentCategory,
    quantityPcs: Number(doc.quantityPcs ?? 0),
    targetPrice: doc.targetPrice || undefined,
    fabricSpecs: doc.fabricSpecs || undefined,
    qualityRequirements: doc.qualityRequirements || undefined,
    deliveryTimelineDays: Number(doc.deliveryTimelineDays ?? 30),
    targetDeliveryDate: doc.targetDeliveryDate || undefined,
    samplePhotoUrl: doc.samplePhotoUrl || undefined,
    buyerBio: doc.buyerBio || undefined,
    productionInstructions: doc.productionInstructions || undefined,
    status: doc.status || 'Pending',
    adminNotes: doc.adminNotes || undefined,
    reviewedBy: doc.reviewedBy || undefined,
    createdAt: new Date(doc.createdAt).toISOString(),
    updatedAt: new Date(doc.updatedAt).toISOString(),
  };
}

export const repository = {
  async getStorageMode(): Promise<'mongodb' | 'preview'> {
    return (await useMongo()) ? 'mongodb' : 'preview';
  },

  retryDatabaseConnection(): void {
    resetMongoRetryCooldown();
  },

  getConnectionWarning(): string | null {
    return getLastMongoError();
  },

  async hasActiveAdmin(): Promise<boolean> {
    if (await useMongo()) {
      const count = await UserModel.countDocuments({ role: 'admin', status: 'active' });
      return count > 0;
    }
    return memoryStore.users.some((u) => u.role === 'admin' && u.status === 'active');
  },

  async findUserByIdentifier(identifier: string): Promise<(UserAccount & { passwordHash: string }) | null> {
    const clean = identifier.trim().toLowerCase();
    if (!clean) return null;
    if (await useMongo()) {
      const doc = await UserModel.findOne({
        $or: [{ username: clean }, { email: clean }],
      }).lean();
      if (!doc) return null;
      return { ...toPublicUser(doc), passwordHash: doc.passwordHash };
    }
    const found = memoryStore.users.find(
      (u) => u.username.toLowerCase() === clean || u.email.toLowerCase() === clean
    );
    return found ? { ...found } : null;
  },

  async findUserById(id: string): Promise<UserAccount | null> {
    if (await useMongo()) {
      if (!mongoose.isValidObjectId(id)) return null;
      const doc = await UserModel.findById(id).lean();
      return doc ? toPublicUser(doc) : null;
    }
    const found = memoryStore.users.find((u) => u.id === id);
    if (!found) return null;
    const { passwordHash: _ignored, ...pub } = found;
    return pub;
  },

  async listUsers(): Promise<UserAccount[]> {
    if (await useMongo()) {
      const docs = await UserModel.find().sort({ createdAt: -1 }).lean();
      return docs.map(toPublicUser);
    }
    return memoryStore.users
      .map(({ passwordHash: _ignored, ...pub }) => pub)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },

  async createUser(input: {
    username: string;
    email: string;
    fullName: string;
    password: string;
    role: UserRole;
    designation: string;
    status: AccountStatus;
    approvedBy?: string;
  }): Promise<UserAccount> {
    const username = input.username.trim().toLowerCase();
    const email = input.email.trim().toLowerCase();
    const passwordHash = hashPassword(input.password);
    const now = new Date().toISOString();

    if (await useMongo()) {
      const existing = await UserModel.findOne({
        $or: [{ username }, { email }],
      }).lean();
      if (existing) {
        throw new Error('USERNAME_OR_EMAIL_EXISTS');
      }
      const created = await UserModel.create({
        username,
        email,
        fullName: input.fullName.trim(),
        passwordHash,
        role: input.role,
        designation: input.designation.trim(),
        status: input.status,
        approvedBy: input.approvedBy,
      });
      return toPublicUser(created.toObject());
    }

    const exists = memoryStore.users.some(
      (u) => u.username.toLowerCase() === username || u.email.toLowerCase() === email
    );
    if (exists) {
      throw new Error('USERNAME_OR_EMAIL_EXISTS');
    }
    const created: StoredUser = {
      id: crypto.randomUUID(),
      username,
      email,
      fullName: input.fullName.trim(),
      passwordHash,
      role: input.role,
      designation: input.designation.trim(),
      status: input.status,
      approvedBy: input.approvedBy,
      createdAt: now,
      updatedAt: now,
    };
    memoryStore.users.unshift(created);
    const { passwordHash: _ignored, ...pub } = created;
    return pub;
  },

  async upsertAdminByPasscode(input: {
    username: string;
    email: string;
    fullName: string;
    password: string;
  }): Promise<UserAccount> {
    const username = input.username.trim().toLowerCase();
    const email = input.email.trim().toLowerCase();
    const passwordHash = hashPassword(input.password);
    const now = new Date().toISOString();

    if (await useMongo()) {
      const existing = await UserModel.findOne({
        $or: [{ username }, { email }],
      });
      if (existing) {
        existing.fullName = input.fullName.trim() || existing.fullName;
        existing.email = email;
        existing.passwordHash = passwordHash;
        existing.role = 'admin';
        existing.designation = 'Factory Administrator';
        existing.status = 'active';
        existing.approvedBy = 'Bootstrap Passcode Recovery';
        await existing.save();
        return toPublicUser(existing.toObject());
      }
      const created = await UserModel.create({
        username,
        email,
        fullName: input.fullName.trim(),
        passwordHash,
        role: 'admin',
        designation: 'Factory Administrator',
        status: 'active',
        approvedBy: 'Bootstrap Passcode Recovery',
      });
      return toPublicUser(created.toObject());
    }

    const idx = memoryStore.users.findIndex(
      (u) => u.username.toLowerCase() === username || u.email.toLowerCase() === email
    );
    if (idx !== -1) {
      memoryStore.users[idx] = {
        ...memoryStore.users[idx],
        fullName: input.fullName.trim() || memoryStore.users[idx].fullName,
        email,
        passwordHash,
        role: 'admin',
        designation: 'Factory Administrator',
        status: 'active',
        approvedBy: 'Bootstrap Passcode Recovery',
        updatedAt: now,
      };
      const { passwordHash: _ignored, ...pub } = memoryStore.users[idx];
      return pub;
    }

    const created: StoredUser = {
      id: crypto.randomUUID(),
      username,
      email,
      fullName: input.fullName.trim(),
      passwordHash,
      role: 'admin',
      designation: 'Factory Administrator',
      status: 'active',
      approvedBy: 'Bootstrap Passcode Recovery',
      createdAt: now,
      updatedAt: now,
    };
    memoryStore.users.unshift(created);
    const { passwordHash: _ignored, ...pub } = created;
    return pub;
  },

  async updateUser(
    id: string,
    patch: {
      fullName?: string;
      email?: string;
      role?: UserRole;
      designation?: string;
      status?: AccountStatus;
      password?: string;
      approvedBy?: string;
    }
  ): Promise<UserAccount | null> {
    const updateFields: Record<string, unknown> = {};
    if (patch.fullName !== undefined) updateFields.fullName = patch.fullName.trim();
    if (patch.email !== undefined) updateFields.email = patch.email.trim().toLowerCase();
    if (patch.role !== undefined) updateFields.role = patch.role;
    if (patch.designation !== undefined) updateFields.designation = patch.designation.trim();
    if (patch.status !== undefined) updateFields.status = patch.status;
    if (patch.approvedBy !== undefined) updateFields.approvedBy = patch.approvedBy;
    if (patch.password && patch.password.length >= 6) {
      updateFields.passwordHash = hashPassword(patch.password);
    }

    if (await useMongo()) {
      if (!mongoose.isValidObjectId(id)) return null;
      const updated = await UserModel.findByIdAndUpdate(
        id,
        { $set: updateFields },
        { new: true, runValidators: true }
      ).lean();
      return updated ? toPublicUser(updated) : null;
    }

    const idx = memoryStore.users.findIndex((u) => u.id === id);
    if (idx === -1) return null;
    memoryStore.users[idx] = {
      ...memoryStore.users[idx],
      ...updateFields,
      updatedAt: new Date().toISOString(),
    } as StoredUser;
    const { passwordHash: _ignored, ...pub } = memoryStore.users[idx];
    return pub;
  },

  async deleteUser(id: string): Promise<boolean> {
    if (await useMongo()) {
      if (!mongoose.isValidObjectId(id)) return false;
      const res = await UserModel.findByIdAndDelete(id);
      return Boolean(res);
    }
    const before = memoryStore.users.length;
    memoryStore.users = memoryStore.users.filter((u) => u.id !== id);
    return memoryStore.users.length < before;
  },

  // Workers
  async listWorkers(filters?: {
    search?: string;
    designation?: string;
    salaryCategory?: string;
  }): Promise<WorkerProfile[]> {
    const search = filters?.search?.trim() ?? '';
    const designation = filters?.designation?.trim() ?? '';
    const salaryCategory = filters?.salaryCategory?.trim() ?? '';

    if (await useMongo()) {
      const query: Record<string, unknown> = {};
      if (designation && designation !== 'All') {
        query.designation = designation;
      }
      if (salaryCategory && salaryCategory !== 'All') {
        query.salaryCategory = salaryCategory;
      }
      if (search) {
        const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const rx = new RegExp(escaped, 'i');
        query.$or = [
          { fullName: rx },
          { nidNumber: rx },
          { phone: rx },
          { employeeId: rx },
        ];
      }
      const docs = await WorkerModel.find(query).sort({ employeeId: 1 }).lean();
      return docs.map(toWorker);
    }

    const q = search.toLowerCase();
    return [...memoryStore.workers]
      .filter((w) => {
        if (designation && designation !== 'All' && w.designation !== designation) return false;
        if (salaryCategory && salaryCategory !== 'All' && w.salaryCategory !== salaryCategory) {
          return false;
        }
        if (!q) return true;
        return (
          w.fullName.toLowerCase().includes(q) ||
          w.nidNumber.toLowerCase().includes(q) ||
          w.phone.toLowerCase().includes(q) ||
          w.employeeId.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.employeeId.localeCompare(b.employeeId));
  },

  async createWorker(
    data: Omit<WorkerProfile, 'id' | 'createdAt' | 'updatedAt'>,
    actor: string
  ): Promise<WorkerProfile> {
    const now = new Date().toISOString();
    if (await useMongo()) {
      const existing = await WorkerModel.findOne({ employeeId: data.employeeId.trim() }).lean();
      if (existing) throw new Error('EMPLOYEE_ID_EXISTS');
      const created = await WorkerModel.create({
        ...data,
        createdBy: actor,
        updatedBy: actor,
      });
      return toWorker(created.toObject());
    }
    if (memoryStore.workers.some((w) => w.employeeId === data.employeeId.trim())) {
      throw new Error('EMPLOYEE_ID_EXISTS');
    }
    const created: WorkerProfile = {
      ...data,
      id: crypto.randomUUID(),
      createdAt: now,
      updatedAt: now,
    };
    memoryStore.workers.push(created);
    return created;
  },

  async updateWorker(
    id: string,
    patch: Partial<Omit<WorkerProfile, 'id' | 'createdAt' | 'updatedAt'>>,
    actor: string
  ): Promise<WorkerProfile | null> {
    if (await useMongo()) {
      if (!mongoose.isValidObjectId(id)) return null;
      const updated = await WorkerModel.findByIdAndUpdate(
        id,
        { $set: { ...patch, updatedBy: actor } },
        { new: true, runValidators: true }
      ).lean();
      return updated ? toWorker(updated) : null;
    }
    const idx = memoryStore.workers.findIndex((w) => w.id === id);
    if (idx === -1) return null;
    memoryStore.workers[idx] = {
      ...memoryStore.workers[idx],
      ...patch,
      updatedAt: new Date().toISOString(),
    };
    return memoryStore.workers[idx];
  },

  async deleteWorker(id: string): Promise<boolean> {
    if (await useMongo()) {
      if (!mongoose.isValidObjectId(id)) return false;
      const res = await WorkerModel.findByIdAndDelete(id);
      return Boolean(res);
    }
    const before = memoryStore.workers.length;
    memoryStore.workers = memoryStore.workers.filter((w) => w.id !== id);
    return memoryStore.workers.length < before;
  },

  // Schedules
  async listSchedules(): Promise<ScheduleEventItem[]> {
    if (await useMongo()) {
      const docs = await ScheduleEventModel.find().sort({ dateKey: 1, startTime: 1 }).lean();
      return docs.map(toSchedule);
    }
    return [...memoryStore.schedules].sort((a, b) =>
      `${a.dateKey}T${a.startTime}`.localeCompare(`${b.dateKey}T${b.startTime}`)
    );
  },

  async createSchedule(
    data: Omit<ScheduleEventItem, 'id' | 'createdAt' | 'updatedAt'>,
    actor: string
  ): Promise<ScheduleEventItem> {
    const now = new Date().toISOString();
    if (await useMongo()) {
      const created = await ScheduleEventModel.create({
        ...data,
        createdBy: actor,
        updatedBy: actor,
      });
      return toSchedule(created.toObject());
    }
    const created: ScheduleEventItem = {
      ...data,
      id: crypto.randomUUID(),
      createdAt: now,
      updatedAt: now,
    };
    memoryStore.schedules.push(created);
    return created;
  },

  async updateSchedule(
    id: string,
    patch: Partial<Omit<ScheduleEventItem, 'id' | 'createdAt' | 'updatedAt'>>,
    actor: string
  ): Promise<ScheduleEventItem | null> {
    if (await useMongo()) {
      if (!mongoose.isValidObjectId(id)) return null;
      const updated = await ScheduleEventModel.findByIdAndUpdate(
        id,
        { $set: { ...patch, updatedBy: actor } },
        { new: true, runValidators: true }
      ).lean();
      return updated ? toSchedule(updated) : null;
    }
    const idx = memoryStore.schedules.findIndex((s) => s.id === id);
    if (idx === -1) return null;
    memoryStore.schedules[idx] = {
      ...memoryStore.schedules[idx],
      ...patch,
      updatedAt: new Date().toISOString(),
    };
    return memoryStore.schedules[idx];
  },

  async deleteSchedule(id: string): Promise<boolean> {
    if (await useMongo()) {
      if (!mongoose.isValidObjectId(id)) return false;
      const res = await ScheduleEventModel.findByIdAndDelete(id);
      return Boolean(res);
    }
    const before = memoryStore.schedules.length;
    memoryStore.schedules = memoryStore.schedules.filter((s) => s.id !== id);
    return memoryStore.schedules.length < before;
  },

  // Production Orders
  async listOrders(): Promise<ProductionOrderItem[]> {
    if (await useMongo()) {
      const docs = await ProductionOrderModel.find().sort({ shipmentDate: 1 }).lean();
      return docs.map(toOrder);
    }
    return [...memoryStore.orders].sort((a, b) => a.shipmentDate.localeCompare(b.shipmentDate));
  },

  async createOrder(
    data: Omit<ProductionOrderItem, 'id' | 'createdAt' | 'updatedAt'>,
    actor: string
  ): Promise<ProductionOrderItem> {
    const now = new Date().toISOString();
    if (await useMongo()) {
      const existing = await ProductionOrderModel.findOne({ poNumber: data.poNumber.trim() }).lean();
      if (existing) throw new Error('PO_NUMBER_EXISTS');
      const created = await ProductionOrderModel.create({
        ...data,
        createdBy: actor,
        updatedBy: actor,
      });
      return toOrder(created.toObject());
    }
    if (memoryStore.orders.some((o) => o.poNumber === data.poNumber.trim())) {
      throw new Error('PO_NUMBER_EXISTS');
    }
    const created: ProductionOrderItem = {
      ...data,
      id: crypto.randomUUID(),
      createdAt: now,
      updatedAt: now,
    };
    memoryStore.orders.push(created);
    return created;
  },

  async updateOrder(
    id: string,
    patch: Partial<Omit<ProductionOrderItem, 'id' | 'createdAt' | 'updatedAt'>>,
    actor: string
  ): Promise<ProductionOrderItem | null> {
    if (await useMongo()) {
      if (!mongoose.isValidObjectId(id)) return null;
      const updated = await ProductionOrderModel.findByIdAndUpdate(
        id,
        { $set: { ...patch, updatedBy: actor } },
        { new: true, runValidators: true }
      ).lean();
      return updated ? toOrder(updated) : null;
    }
    const idx = memoryStore.orders.findIndex((o) => o.id === id);
    if (idx === -1) return null;
    memoryStore.orders[idx] = {
      ...memoryStore.orders[idx],
      ...patch,
      updatedAt: new Date().toISOString(),
    };
    return memoryStore.orders[idx];
  },

  async deleteOrder(id: string): Promise<boolean> {
    if (await useMongo()) {
      if (!mongoose.isValidObjectId(id)) return false;
      const res = await ProductionOrderModel.findByIdAndDelete(id);
      return Boolean(res);
    }
    const before = memoryStore.orders.length;
    memoryStore.orders = memoryStore.orders.filter((o) => o.id !== id);
    return memoryStore.orders.length < before;
  },

  // Attendance & Overtime
  async listAttendance(filters?: {
    monthKey?: string;
    dateKey?: string;
    workerId?: string;
  }): Promise<AttendanceRecord[]> {
    const monthKey = filters?.monthKey?.trim() ?? '';
    const dateKey = filters?.dateKey?.trim() ?? '';
    const workerId = filters?.workerId?.trim() ?? '';

    if (await useMongo()) {
      const query: Record<string, unknown> = {};
      if (monthKey) query.monthKey = monthKey;
      if (dateKey) query.dateKey = dateKey;
      if (workerId) query.workerId = workerId;
      const docs = await AttendanceModel.find(query)
        .sort({ dateKey: 1, employeeId: 1 })
        .lean();
      return docs.map(toAttendance);
    }

    return [...memoryStore.attendance]
      .filter((a) => {
        if (monthKey && a.monthKey !== monthKey) return false;
        if (dateKey && a.dateKey !== dateKey) return false;
        if (workerId && a.workerId !== workerId) return false;
        return true;
      })
      .sort((a, b) => `${a.dateKey}_${a.employeeId}`.localeCompare(`${b.dateKey}_${b.employeeId}`));
  },

  async upsertAttendance(
    data: Omit<AttendanceRecord, 'id' | 'createdAt' | 'updatedAt'>,
    actor: string
  ): Promise<AttendanceRecord> {
    const now = new Date().toISOString();
    if (await useMongo()) {
      const updated = await AttendanceModel.findOneAndUpdate(
        { workerId: data.workerId, dateKey: data.dateKey },
        {
          $set: {
            employeeId: data.employeeId,
            workerName: data.workerName,
            designation: data.designation,
            salaryCategory: data.salaryCategory,
            monthKey: data.monthKey,
            status: data.status,
            overtimeHours: data.overtimeHours,
            notes: data.notes,
            updatedBy: actor,
          },
          $setOnInsert: {
            workerId: data.workerId,
            dateKey: data.dateKey,
            createdBy: actor,
          },
        },
        { upsert: true, new: true, runValidators: true }
      ).lean();
      return toAttendance(updated);
    }

    const idx = memoryStore.attendance.findIndex(
      (a) => a.workerId === data.workerId && a.dateKey === data.dateKey
    );
    if (idx >= 0) {
      memoryStore.attendance[idx] = {
        ...memoryStore.attendance[idx],
        ...data,
        updatedAt: now,
      };
      return memoryStore.attendance[idx];
    }
    const created: AttendanceRecord = {
      ...data,
      id: crypto.randomUUID(),
      createdAt: now,
      updatedAt: now,
    };
    memoryStore.attendance.push(created);
    return created;
  },

  async updateAttendanceById(
    id: string,
    patch: Partial<Pick<AttendanceRecord, 'status' | 'overtimeHours' | 'notes'>>,
    actor: string
  ): Promise<AttendanceRecord | null> {
    if (await useMongo()) {
      if (!mongoose.isValidObjectId(id)) return null;
      const updated = await AttendanceModel.findByIdAndUpdate(
        id,
        { $set: { ...patch, updatedBy: actor } },
        { new: true, runValidators: true }
      ).lean();
      return updated ? toAttendance(updated) : null;
    }

    const idx = memoryStore.attendance.findIndex((a) => a.id === id);
    if (idx === -1) return null;
    memoryStore.attendance[idx] = {
      ...memoryStore.attendance[idx],
      ...patch,
      updatedAt: new Date().toISOString(),
    };
    return memoryStore.attendance[idx];
  },

  async deleteAttendance(id: string): Promise<boolean> {
    if (await useMongo()) {
      if (!mongoose.isValidObjectId(id)) return false;
      const res = await AttendanceModel.findByIdAndDelete(id);
      return Boolean(res);
    }
    const before = memoryStore.attendance.length;
    memoryStore.attendance = memoryStore.attendance.filter((a) => a.id !== id);
    return memoryStore.attendance.length < before;
  },

  // Company Income & Expense Accounting Ledger
  async listAccountingEntries(filters?: {
    dateKey?: string;
    monthKey?: string;
    year?: number;
    type?: AccountingEntryType;
    category?: string;
    search?: string;
  }): Promise<AccountingEntry[]> {
    const dateKey = filters?.dateKey?.trim() ?? '';
    const monthKey = filters?.monthKey?.trim() ?? '';
    const year = filters?.year;
    const type = filters?.type;
    const category = filters?.category?.trim() ?? '';
    const search = filters?.search?.trim() ?? '';

    if (await useMongo()) {
      const query: Record<string, unknown> = {};
      if (dateKey) query.dateKey = dateKey;
      else if (monthKey) query.monthKey = monthKey;
      else if (year && Number.isFinite(year)) query.year = year;
      if (type) query.type = type;
      if (category && category !== 'All') query.category = category;
      if (search) {
        const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const regex = new RegExp(escaped, 'i');
        query.$or = [{ title: regex }, { category: regex }, { notes: regex }];
      }
      const docs = await AccountingEntryModel.find(query)
        .sort({ dateKey: -1, createdAt: -1 })
        .lean();
      return docs.map(toAccountingEntry);
    }

    const q = search.toLowerCase();
    return [...memoryStore.accounting]
      .filter((entry) => {
        if (dateKey && entry.dateKey !== dateKey) return false;
        if (!dateKey && monthKey && entry.monthKey !== monthKey) return false;
        if (!dateKey && !monthKey && year && entry.year !== year) return false;
        if (type && entry.type !== type) return false;
        if (category && category !== 'All' && entry.category !== category) return false;
        if (
          q &&
          !entry.title.toLowerCase().includes(q) &&
          !entry.category.toLowerCase().includes(q) &&
          !entry.notes.toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => b.dateKey.localeCompare(a.dateKey) || b.createdAt.localeCompare(a.createdAt));
  },

  async createAccountingEntry(
    data: Omit<AccountingEntry, 'id' | 'createdAt' | 'updatedAt' | 'createdBy' | 'updatedBy'>,
    actor: string
  ): Promise<AccountingEntry> {
    const now = new Date().toISOString();
    if (await useMongo()) {
      const doc = await AccountingEntryModel.create({
        ...data,
        createdBy: actor,
        updatedBy: actor,
      });
      return toAccountingEntry(doc);
    }
    const created: AccountingEntry = {
      ...data,
      id: crypto.randomUUID(),
      createdBy: actor,
      updatedBy: actor,
      createdAt: now,
      updatedAt: now,
    };
    memoryStore.accounting.unshift(created);
    return created;
  },

  async updateAccountingEntry(
    id: string,
    patch: Partial<
      Omit<AccountingEntry, 'id' | 'createdAt' | 'updatedAt' | 'createdBy' | 'updatedBy'>
    >,
    actor: string
  ): Promise<AccountingEntry | null> {
    if (await useMongo()) {
      if (!mongoose.isValidObjectId(id)) return null;
      const updated = await AccountingEntryModel.findByIdAndUpdate(
        id,
        { $set: { ...patch, updatedBy: actor } },
        { new: true, runValidators: true }
      ).lean();
      return updated ? toAccountingEntry(updated) : null;
    }

    const idx = memoryStore.accounting.findIndex((e) => e.id === id);
    if (idx === -1) return null;
    memoryStore.accounting[idx] = {
      ...memoryStore.accounting[idx],
      ...patch,
      updatedBy: actor,
      updatedAt: new Date().toISOString(),
    };
    return memoryStore.accounting[idx];
  },

  async deleteAccountingEntry(id: string): Promise<boolean> {
    if (await useMongo()) {
      if (!mongoose.isValidObjectId(id)) return false;
      const res = await AccountingEntryModel.findByIdAndDelete(id);
      return Boolean(res);
    }
    const before = memoryStore.accounting.length;
    memoryStore.accounting = memoryStore.accounting.filter((e) => e.id !== id);
    return memoryStore.accounting.length < before;
  },

  // Factory Settings (Admin-editable, stored permanently in MongoDB)
  async getFactorySettings(): Promise<FactorySettings> {
    if (await useMongo()) {
      const existing = await FactorySettingsModel.findOne({ key: 'primary' }).lean();
      if (existing) {
        return toFactorySettings(existing);
      }
      const created = await FactorySettingsModel.create({
        key: 'primary',
        ...DEFAULT_FACTORY_SETTINGS,
        updatedBy: 'system',
      });
      return toFactorySettings(created.toObject());
    }
    return { ...memoryStore.settings };
  },

  async updateFactorySettings(
    patch: Partial<FactorySettings>,
    actor: string
  ): Promise<FactorySettings> {
    const cleanPatch: Record<string, unknown> = { updatedBy: actor };
    if (patch.companyName !== undefined) cleanPatch.companyName = patch.companyName;
    if (patch.tagline !== undefined) cleanPatch.tagline = patch.tagline;
    if (patch.managerName !== undefined) cleanPatch.managerName = patch.managerName;
    if (patch.managerTitle !== undefined) cleanPatch.managerTitle = patch.managerTitle;
    if (patch.phones !== undefined) cleanPatch.phones = patch.phones;
    if (patch.whatsappNumber !== undefined) cleanPatch.whatsappNumber = patch.whatsappNumber;
    if (patch.email !== undefined) cleanPatch.email = patch.email;
    if (patch.address !== undefined) cleanPatch.address = patch.address;
    if (patch.country !== undefined) cleanPatch.country = patch.country;
    if (patch.operatingHours !== undefined) cleanPatch.operatingHours = patch.operatingHours;
    if (patch.standardShiftHours !== undefined) {
      cleanPatch.standardShiftHours = patch.standardShiftHours;
    }
    if (patch.overtimeMultiplier !== undefined) {
      cleanPatch.overtimeMultiplier = patch.overtimeMultiplier;
    }
    if (patch.weeklyOffDay !== undefined) cleanPatch.weeklyOffDay = patch.weeklyOffDay;
    if (patch.designations !== undefined) cleanPatch.designations = patch.designations;
    if (patch.salaryCategories !== undefined) {
      cleanPatch.salaryCategories = patch.salaryCategories;
    }

    if (await useMongo()) {
      const updated = await FactorySettingsModel.findOneAndUpdate(
        { key: 'primary' },
        {
          $set: cleanPatch,
          $setOnInsert: { key: 'primary' },
        },
        { upsert: true, new: true, runValidators: true }
      ).lean();
      return toFactorySettings(updated);
    }

    memoryStore.settings = {
      ...memoryStore.settings,
      ...patch,
      updatedBy: actor,
      updatedAt: new Date().toISOString(),
    };
    return { ...memoryStore.settings };
  },

  // Garment Quality Inspection Logs
  async listQualityLogs(): Promise<QualityLogItem[]> {
    if (await useMongo()) {
      const docs = await QualityLogModel.find().sort({ dateKey: -1, createdAt: -1 }).lean();
      return docs.map(toQualityLog);
    }
    return [...memoryStore.qualityLogs].sort(
      (a, b) => b.dateKey.localeCompare(a.dateKey) || b.createdAt.localeCompare(a.createdAt)
    );
  },

  async createQualityLog(
    data: Omit<QualityLogItem, 'id' | 'createdAt' | 'updatedAt' | 'createdBy' | 'updatedBy'>,
    actor: string
  ): Promise<QualityLogItem> {
    const now = new Date().toISOString();
    if (await useMongo()) {
      const doc = await QualityLogModel.create({
        ...data,
        createdBy: actor,
        updatedBy: actor,
      });
      return toQualityLog(doc.toObject());
    }
    const created: QualityLogItem = {
      ...data,
      id: crypto.randomUUID(),
      createdBy: actor,
      updatedBy: actor,
      createdAt: now,
      updatedAt: now,
    };
    memoryStore.qualityLogs.unshift(created);
    return created;
  },

  async updateQualityLog(
    id: string,
    patch: Partial<Omit<QualityLogItem, 'id' | 'createdAt' | 'updatedAt' | 'createdBy' | 'updatedBy'>>,
    actor: string
  ): Promise<QualityLogItem | null> {
    if (await useMongo()) {
      if (!mongoose.isValidObjectId(id)) return null;
      const updated = await QualityLogModel.findByIdAndUpdate(
        id,
        { $set: { ...patch, updatedBy: actor } },
        { new: true, runValidators: true }
      ).lean();
      return updated ? toQualityLog(updated) : null;
    }
    const idx = memoryStore.qualityLogs.findIndex((q) => q.id === id);
    if (idx === -1) return null;
    memoryStore.qualityLogs[idx] = {
      ...memoryStore.qualityLogs[idx],
      ...patch,
      updatedBy: actor,
      updatedAt: new Date().toISOString(),
    };
    return memoryStore.qualityLogs[idx];
  },

  async deleteQualityLog(id: string): Promise<boolean> {
    if (await useMongo()) {
      if (!mongoose.isValidObjectId(id)) return false;
      const res = await QualityLogModel.findByIdAndDelete(id);
      return Boolean(res);
    }
    const before = memoryStore.qualityLogs.length;
    memoryStore.qualityLogs = memoryStore.qualityLogs.filter((q) => q.id !== id);
    return memoryStore.qualityLogs.length < before;
  },

  // --- MANAGING DIRECTORS / OWNERS ---
  async listOwners(options?: { includeConfidential?: boolean }): Promise<OwnerProfile[]> {
    const includeConfidential = Boolean(options?.includeConfidential);
    if (await useMongo()) {
      const docs = await OwnerProfileModel.find().sort({ orderIndex: 1, createdAt: 1 }).lean();
      return docs.map((doc) => toOwnerProfile(doc, includeConfidential));
    }
    return [...memoryStore.owners]
      .sort((a, b) => a.orderIndex - b.orderIndex)
      .map((o) => toOwnerProfile(o, includeConfidential));
  },

  async createOwner(
    data: Omit<OwnerProfile, 'id' | 'createdAt' | 'updatedAt' | 'createdBy' | 'updatedBy'>,
    actor: string
  ): Promise<OwnerProfile> {
    const now = new Date().toISOString();
    if (await useMongo()) {
      const doc = await OwnerProfileModel.create({
        ...data,
        createdBy: actor,
        updatedBy: actor,
      });
      return toOwnerProfile(doc.toObject(), true);
    }
    const created: OwnerProfile = {
      ...data,
      id: crypto.randomUUID(),
      createdBy: actor,
      updatedBy: actor,
      createdAt: now,
      updatedAt: now,
    };
    memoryStore.owners.push(created);
    return toOwnerProfile(created, true);
  },

  async updateOwner(
    id: string,
    patch: Partial<Omit<OwnerProfile, 'id' | 'createdAt' | 'updatedAt' | 'createdBy' | 'updatedBy'>> & {
      experienceYears?: number | null;
      sharePercentage?: number | null;
    },
    actor: string
  ): Promise<OwnerProfile | null> {
    const setFields: Record<string, unknown> = { updatedBy: actor };
    const unsetFields: Record<string, 1> = {};
    for (const [key, val] of Object.entries(patch)) {
      if (val === null) {
        unsetFields[key] = 1;
      } else if (val !== undefined) {
        setFields[key] = val;
      }
    }

    if (await useMongo()) {
      if (!mongoose.isValidObjectId(id)) return null;
      const updateOp: Record<string, unknown> = { $set: setFields };
      if (Object.keys(unsetFields).length > 0) {
        updateOp.$unset = unsetFields;
      }
      const updated = await OwnerProfileModel.findByIdAndUpdate(id, updateOp, {
        new: true,
        runValidators: true,
      }).lean();
      return updated ? toOwnerProfile(updated, true) : null;
    }
    const idx = memoryStore.owners.findIndex((o) => o.id === id);
    if (idx === -1) return null;
    const next: Record<string, unknown> = {
      ...memoryStore.owners[idx],
      ...setFields,
      updatedBy: actor,
      updatedAt: new Date().toISOString(),
    };
    for (const key of Object.keys(unsetFields)) {
      delete next[key];
    }
    memoryStore.owners[idx] = next as unknown as OwnerProfile;
    return toOwnerProfile(memoryStore.owners[idx], true);
  },

  async deleteOwner(id: string): Promise<boolean> {
    if (await useMongo()) {
      if (!mongoose.isValidObjectId(id)) return false;
      const res = await OwnerProfileModel.findByIdAndDelete(id);
      return Boolean(res);
    }
    const before = memoryStore.owners.length;
    memoryStore.owners = memoryStore.owners.filter((o) => o.id !== id);
    return memoryStore.owners.length < before;
  },

  // --- FACTORY FEED POSTS ---
  async listFeedPosts(category?: string, departmentTag?: string): Promise<FactoryFeedPost[]> {
    if (await useMongo()) {
      const filter: Record<string, any> = {};
      if (category && category !== 'All') {
        filter.category = category;
      }
      if (departmentTag && departmentTag !== 'All') {
        filter.departmentTag = departmentTag;
      }
      const docs = await FactoryFeedPostModel.find(filter)
        .sort({ isPinned: -1, createdAt: -1 })
        .lean();
      return docs.map(toFeedPost);
    }
    let list = [...memoryStore.feedPosts];
    if (category && category !== 'All') {
      list = list.filter((p) => p.category === category);
    }
    if (departmentTag && departmentTag !== 'All') {
      list = list.filter((p) => p.departmentTag === departmentTag);
    }
    return list.sort((a, b) => {
      const pinDiff = (b.isPinned ? 1 : 0) - (a.isPinned ? 1 : 0);
      if (pinDiff !== 0) return pinDiff;
      return b.createdAt.localeCompare(a.createdAt);
    });
  },

  async createFeedPost(
    data: Omit<FactoryFeedPost, 'id' | 'createdAt' | 'updatedAt' | 'createdBy' | 'updatedBy'>,
    actor: string
  ): Promise<FactoryFeedPost> {
    const now = new Date().toISOString();
    if (await useMongo()) {
      const doc = await FactoryFeedPostModel.create({
        ...data,
        createdBy: actor,
        updatedBy: actor,
      });
      return toFeedPost(doc.toObject());
    }
    const created: FactoryFeedPost = {
      ...data,
      id: crypto.randomUUID(),
      createdBy: actor,
      updatedBy: actor,
      createdAt: now,
      updatedAt: now,
    };
    memoryStore.feedPosts.unshift(created);
    return created;
  },

  async updateFeedPost(
    id: string,
    patch: Partial<Omit<FactoryFeedPost, 'id' | 'createdAt' | 'updatedAt' | 'createdBy' | 'updatedBy'>>,
    actor: string
  ): Promise<FactoryFeedPost | null> {
    if (await useMongo()) {
      if (!mongoose.isValidObjectId(id)) return null;
      const updated = await FactoryFeedPostModel.findByIdAndUpdate(
        id,
        { $set: { ...patch, updatedBy: actor } },
        { new: true, runValidators: true }
      ).lean();
      return updated ? toFeedPost(updated) : null;
    }
    const idx = memoryStore.feedPosts.findIndex((p) => p.id === id);
    if (idx === -1) return null;
    memoryStore.feedPosts[idx] = {
      ...memoryStore.feedPosts[idx],
      ...patch,
      updatedBy: actor,
      updatedAt: new Date().toISOString(),
    };
    return memoryStore.feedPosts[idx];
  },

  async deleteFeedPost(id: string): Promise<boolean> {
    if (await useMongo()) {
      if (!mongoose.isValidObjectId(id)) return false;
      const res = await FactoryFeedPostModel.findByIdAndDelete(id);
      return Boolean(res);
    }
    const before = memoryStore.feedPosts.length;
    memoryStore.feedPosts = memoryStore.feedPosts.filter((p) => p.id !== id);
    return memoryStore.feedPosts.length < before;
  },

  async likeFeedPost(id: string): Promise<number | null> {
    if (await useMongo()) {
      if (!mongoose.isValidObjectId(id)) return null;
      const updated = await FactoryFeedPostModel.findByIdAndUpdate(
        id,
        { $inc: { likesCount: 1 } },
        { new: true }
      ).lean();
      return updated ? updated.likesCount : null;
    }
    const post = memoryStore.feedPosts.find((p) => p.id === id);
    if (!post) return null;
    post.likesCount += 1;
    return post.likesCount;
  },

  async celebrateFeedPost(id: string): Promise<number | null> {
    if (await useMongo()) {
      if (!mongoose.isValidObjectId(id)) return null;
      const updated = await FactoryFeedPostModel.findByIdAndUpdate(
        id,
        { $inc: { celebrationsCount: 1 } },
        { new: true }
      ).lean();
      return updated ? Number(updated.celebrationsCount ?? 0) : null;
    }
    const post = memoryStore.feedPosts.find((p) => p.id === id);
    if (!post) return null;
    post.celebrationsCount = Number(post.celebrationsCount ?? 0) + 1;
    return post.celebrationsCount;
  },

  // --- CONFIDENTIAL BUYER INQUIRIES & ORDERS ---
  async listBuyerInquiries(status?: string): Promise<BuyerInquiry[]> {
    if (await useMongo()) {
      const filter: Record<string, any> = {};
      if (status && status !== 'All') {
        filter.status = status;
      }
      const docs = await BuyerInquiryModel.find(filter).sort({ createdAt: -1 }).lean();
      return docs.map(toBuyerInquiry);
    }
    let list = [...memoryStore.buyerInquiries];
    if (status && status !== 'All') {
      list = list.filter((i) => i.status === status);
    }
    return list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },

  async createBuyerInquiry(
    data: Omit<BuyerInquiry, 'id' | 'createdAt' | 'updatedAt' | 'inquiryNumber'>
  ): Promise<BuyerInquiry> {
    const now = new Date().toISOString();
    const count = (await useMongo())
      ? await BuyerInquiryModel.countDocuments()
      : memoryStore.buyerInquiries.length;
    const inquiryNumber = `HFL-BUY-${new Date().getFullYear()}-${String(count + 1).padStart(3, '0')}`;

    if (await useMongo()) {
      const doc = await BuyerInquiryModel.create({
        ...data,
        inquiryNumber,
      });
      return toBuyerInquiry(doc.toObject());
    }
    const created: BuyerInquiry = {
      ...data,
      id: crypto.randomUUID(),
      inquiryNumber,
      createdAt: now,
      updatedAt: now,
    };
    memoryStore.buyerInquiries.unshift(created);
    return created;
  },

  async updateBuyerInquiry(
    id: string,
    patch: Partial<Omit<BuyerInquiry, 'id' | 'createdAt' | 'updatedAt' | 'inquiryNumber'>>,
    actor: string
  ): Promise<BuyerInquiry | null> {
    if (await useMongo()) {
      if (!mongoose.isValidObjectId(id)) return null;
      const updated = await BuyerInquiryModel.findByIdAndUpdate(
        id,
        { $set: { ...patch, reviewedBy: actor } },
        { new: true, runValidators: true }
      ).lean();
      return updated ? toBuyerInquiry(updated) : null;
    }
    const idx = memoryStore.buyerInquiries.findIndex((i) => i.id === id);
    if (idx === -1) return null;
    memoryStore.buyerInquiries[idx] = {
      ...memoryStore.buyerInquiries[idx],
      ...patch,
      reviewedBy: actor,
      updatedAt: new Date().toISOString(),
    };
    return memoryStore.buyerInquiries[idx];
  },

  async deleteBuyerInquiry(id: string): Promise<boolean> {
    if (await useMongo()) {
      if (!mongoose.isValidObjectId(id)) return false;
      const res = await BuyerInquiryModel.findByIdAndDelete(id);
      return Boolean(res);
    }
    const before = memoryStore.buyerInquiries.length;
    memoryStore.buyerInquiries = memoryStore.buyerInquiries.filter((i) => i.id !== id);
    return memoryStore.buyerInquiries.length < before;
  },
};
