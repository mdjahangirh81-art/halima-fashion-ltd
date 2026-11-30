// server.ts
import "dotenv/config";
import express from "express";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

// src/lib/auth.ts
import crypto from "node:crypto";
var EPHEMERAL_FALLBACK_SECRET = crypto.randomBytes(32).toString("hex");
function getSessionSecret() {
  const configured = process.env.SESSION_SECRET?.trim();
  if (configured && configured.length >= 16) {
    return configured;
  }
  return EPHEMERAL_FALLBACK_SECRET;
}
function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}
function verifyPassword(password, storedHash) {
  const parts = storedHash.split(":");
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const storedKey = Buffer.from(keyHex, "hex");
  if (derived.length !== storedKey.length) return false;
  return crypto.timingSafeEqual(derived, storedKey);
}
function signSessionToken(payload, ttlHours = 12) {
  const fullPayload = {
    ...payload,
    exp: Date.now() + ttlHours * 60 * 60 * 1e3
  };
  const encoded = Buffer.from(JSON.stringify(fullPayload), "utf8").toString("base64url");
  const signature = crypto.createHmac("sha256", getSessionSecret()).update(encoded).digest("base64url");
  return `${encoded}.${signature}`;
}
function verifySessionToken(token) {
  const dotIdx = token.indexOf(".");
  if (dotIdx <= 0) return null;
  const encoded = token.slice(0, dotIdx);
  const providedSig = token.slice(dotIdx + 1);
  if (!encoded || !providedSig) return null;
  const expectedSig = crypto.createHmac("sha256", getSessionSecret()).update(encoded).digest("base64url");
  const a = Buffer.from(providedSig, "utf8");
  const b = Buffer.from(expectedSig, "utf8");
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8"));
    if (!parsed.userId || !parsed.role || typeof parsed.exp !== "number") {
      return null;
    }
    if (Date.now() > parsed.exp) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}
function verifyAdminBootstrapPasscode(candidate) {
  const configured = process.env.ADMIN_BOOTSTRAP_PASSCODE?.trim();
  if (!configured) return false;
  const a = Buffer.from(candidate, "utf8");
  const b = Buffer.from(configured, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

// src/lib/repository.ts
import crypto2 from "node:crypto";
import mongoose13 from "mongoose";

// src/types/factory.ts
var COMPANY_INFO = {
  name: "Halima Fashion Ltd.",
  contactPerson: "MD. NILOY ISLAM",
  contactTitle: "Manager",
  phones: ["01334-291387", "01345-774991"],
  email: "kmd838474@gmail.com",
  location: "BISIC, Konabari, Gazipur",
  country: "Bangladesh"
};
function getRolePermissions(role) {
  if (role === "admin") {
    return {
      canRead: true,
      canCreate: true,
      canUpdate: true,
      canDelete: true,
      canManageUsers: true
    };
  }
  if (role === "manager") {
    return {
      canRead: true,
      canCreate: true,
      canUpdate: true,
      canDelete: false,
      canManageUsers: false
    };
  }
  return {
    canRead: true,
    canCreate: false,
    canUpdate: false,
    canDelete: false,
    canManageUsers: false
  };
}
var GARMENT_DESIGNATIONS = [
  "Helper",
  "Operator",
  "Iron Man",
  "Cutting Man",
  "Scissor Man",
  "Mechanic",
  "Supervisor",
  "Line Chief",
  "PM",
  "GM",
  "Bua",
  "Bundle Man",
  "Folder Man",
  "Packet Man",
  "Store Man",
  "Quality Inspector/Controller",
  "Electrician"
];
var SALARY_CATEGORIES = [
  "Category A",
  "Category B",
  "Category C",
  "Category D"
];
var DEFAULT_FACTORY_SETTINGS = {
  companyName: COMPANY_INFO.name,
  tagline: "People \xB7 Production \xB7 Progress",
  managerName: COMPANY_INFO.contactPerson,
  managerTitle: COMPANY_INFO.contactTitle,
  phones: [...COMPANY_INFO.phones],
  whatsappNumber: COMPANY_INFO.phones[0],
  email: COMPANY_INFO.email,
  address: COMPANY_INFO.location,
  country: COMPANY_INFO.country,
  operatingHours: "08:00 AM \u2013 05:00 PM (Sat\u2013Thu)",
  standardShiftHours: 8,
  overtimeMultiplier: 2,
  weeklyOffDay: "Friday",
  designations: [...GARMENT_DESIGNATIONS],
  salaryCategories: [...SALARY_CATEGORIES]
};

// src/lib/mongodb.ts
import mongoose from "mongoose";
var cached = globalThis.__mongooseCache ?? {
  conn: null,
  promise: null,
  lastErrorMessage: null,
  lastFailureAt: 0,
  lastUri: null
};
globalThis.__mongooseCache = cached;
var RETRY_COOLDOWN_MS = 1e4;
function encodeCredentialPart(part) {
  return part.replace(/(%(?![0-9A-Fa-f]{2})|[@:/?#[\]\s])/g, (m) => encodeURIComponent(m));
}
function inspectAndNormalizeMongoUri(raw) {
  let uri = raw.trim();
  if (/^MONGODB_URI\s*=/i.test(uri)) {
    uri = uri.replace(/^MONGODB_URI\s*=/i, "").trim();
  }
  if (uri.startsWith('"') && uri.endsWith('"') || uri.startsWith("'") && uri.endsWith("'") || uri.startsWith("`") && uri.endsWith("`")) {
    uri = uri.slice(1, -1).trim();
  }
  if (!uri || !uri.startsWith("mongodb://") && !uri.startsWith("mongodb+srv://")) {
    return { uri: null, hasAngleBracketPassword: false, hasExplicitDbName: false };
  }
  const schemeIdx = uri.indexOf("://");
  const schemeEnd = schemeIdx + 3;
  const pathStart = uri.indexOf("/", schemeEnd);
  const queryStart = uri.indexOf("?", schemeEnd);
  const authorityEnd = pathStart !== -1 && queryStart !== -1 ? Math.min(pathStart, queryStart) : pathStart !== -1 ? pathStart : queryStart !== -1 ? queryStart : uri.length;
  const pathSlice = pathStart !== -1 ? uri.slice(pathStart + 1, queryStart !== -1 && queryStart > pathStart ? queryStart : uri.length) : "";
  const hasExplicitDbName = pathSlice.trim().length > 0;
  const authority = uri.slice(schemeEnd, authorityEnd);
  const lastAt = authority.lastIndexOf("@");
  if (lastAt === -1) {
    return { uri, hasAngleBracketPassword: false, hasExplicitDbName };
  }
  const userinfo = authority.slice(0, lastAt);
  const host = authority.slice(lastAt + 1);
  const colonIdx = userinfo.indexOf(":");
  if (colonIdx === -1) {
    return { uri, hasAngleBracketPassword: false, hasExplicitDbName };
  }
  const rawUser = userinfo.slice(0, colonIdx);
  const rawPass = userinfo.slice(colonIdx + 1);
  const hasAngleBracketPassword = /^<.*>$/.test(rawPass) || rawPass.includes("<db_password>");
  const encodedUser = encodeCredentialPart(rawUser);
  const encodedPass = encodeCredentialPart(rawPass);
  const normalized = `${uri.slice(0, schemeEnd)}${encodedUser}:${encodedPass}@${host}${uri.slice(authorityEnd)}`;
  return { uri: normalized, hasAngleBracketPassword, hasExplicitDbName };
}
function getMongoUri() {
  const raw = process.env.MONGODB_URI;
  if (!raw) return null;
  return inspectAndNormalizeMongoUri(raw).uri;
}
function isMongoConfigured() {
  return Boolean(getMongoUri());
}
function getLastMongoError() {
  return cached.lastErrorMessage;
}
function resetMongoRetryCooldown() {
  cached.lastFailureAt = 0;
  cached.lastErrorMessage = null;
}
function formatMongoError(error, hasAngleBracketPassword) {
  const msg = error instanceof Error ? error.message : String(error);
  if (hasAngleBracketPassword) {
    return "MONGODB_URI still includes <...> around the password. Replace <db_password> with your actual MongoDB Atlas user password (without < or >) in Settings \u2192 Secrets, then click Apply changes.";
  }
  if (/bad auth|authentication failed/i.test(msg)) {
    return "MongoDB Atlas rejected the Database Access username or password in MONGODB_URI. Verify the password under Atlas \u2192 Database Access \u2192 Database Users (use alphanumeric characters or URL-encoded symbols without < > brackets), update MONGODB_URI in Settings \u2192 Secrets, and click Apply changes.";
  }
  if (/enotfound|querysrv|timed out|econnrefused|server selection/i.test(msg)) {
    return "Unable to reach MongoDB Atlas cluster. Check your MONGODB_URI host and Atlas Network Access allowlist (0.0.0.0/0).";
  }
  return "MongoDB connection unavailable. Verify your MONGODB_URI secret.";
}
async function connectToDatabase() {
  const raw = process.env.MONGODB_URI;
  if (!raw) {
    cached.lastErrorMessage = null;
    return null;
  }
  const { uri, hasAngleBracketPassword, hasExplicitDbName } = inspectAndNormalizeMongoUri(raw);
  if (!uri) {
    cached.lastErrorMessage = "MONGODB_URI must start with mongodb:// or mongodb+srv:// in Settings \u2192 Secrets.";
    return null;
  }
  if (cached.lastUri && cached.lastUri !== uri) {
    cached.conn = null;
    cached.promise = null;
    cached.lastErrorMessage = null;
    cached.lastFailureAt = 0;
  }
  cached.lastUri = uri;
  if (cached.conn && mongoose.connection.readyState === 1) {
    cached.lastErrorMessage = null;
    return cached.conn;
  }
  if (cached.lastErrorMessage && Date.now() - cached.lastFailureAt < RETRY_COOLDOWN_MS) {
    return null;
  }
  const hasExplicitAuthSource = /[?&]authSource=/i.test(uri);
  if (!cached.promise) {
    cached.promise = mongoose.connect(uri, {
      ...hasExplicitDbName ? {} : { dbName: process.env.MONGODB_DB?.trim() || "halima_fashion" },
      ...hasExplicitAuthSource ? {} : { authSource: "admin" },
      bufferCommands: false,
      maxPoolSize: 10,
      serverSelectionTimeoutMS: 5e3
    }).then((mongooseInstance) => {
      cached.lastErrorMessage = null;
      return mongooseInstance;
    });
  }
  try {
    cached.conn = await cached.promise;
    return cached.conn;
  } catch (error) {
    cached.promise = null;
    cached.conn = null;
    cached.lastFailureAt = Date.now();
    cached.lastErrorMessage = formatMongoError(error, hasAngleBracketPassword);
    return null;
  }
}

// src/models/User.ts
import mongoose2, { Schema } from "mongoose";
var UserSchema = new Schema(
  {
    username: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
      minlength: 3,
      maxlength: 48
    },
    email: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
      maxlength: 120
    },
    fullName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120
    },
    passwordHash: {
      type: String,
      required: true
    },
    role: {
      type: String,
      enum: ["admin", "manager", "viewer"],
      default: "viewer",
      required: true
    },
    designation: {
      type: String,
      required: true,
      trim: true,
      default: "Standard Staff",
      maxlength: 100
    },
    status: {
      type: String,
      enum: ["pending", "active", "suspended"],
      default: "pending",
      required: true
    },
    approvedBy: {
      type: String,
      trim: true
    }
  },
  { timestamps: true }
);
var UserModel = mongoose2.models.User || mongoose2.model("User", UserSchema);

// src/models/Worker.ts
import mongoose3, { Schema as Schema2 } from "mongoose";
var WorkerSchema = new Schema2(
  {
    employeeId: { type: String, required: true, unique: true, trim: true },
    fullName: { type: String, required: true, trim: true, maxlength: 120, index: true },
    designation: { type: String, required: true, trim: true, maxlength: 120, index: true },
    salaryCategory: {
      type: String,
      required: true,
      trim: true,
      default: "Category B",
      maxlength: 60,
      index: true
    },
    department: {
      type: String,
      enum: [
        "Cutting",
        "Sewing",
        "Finishing & Ironing",
        "Quality Assurance",
        "Merchandising",
        "Administration"
      ],
      required: true
    },
    lineAssignment: { type: String, required: true, trim: true, maxlength: 60 },
    phone: { type: String, required: true, trim: true, maxlength: 40, index: true },
    email: { type: String, trim: true, maxlength: 120 },
    address: { type: String, required: true, trim: true, maxlength: 240 },
    nidNumber: { type: String, required: true, trim: true, maxlength: 40, index: true },
    joiningDate: { type: String, required: true, trim: true },
    experienceYears: { type: Number, required: true, min: 0, max: 60 },
    skills: { type: [String], default: [] },
    certifications: { type: [String], default: [] },
    education: { type: String, required: true, trim: true, maxlength: 200 },
    monthlyWageBdt: { type: Number, required: true, min: 0 },
    shift: {
      type: String,
      enum: ["Day", "Night", "General"],
      default: "Day",
      required: true
    },
    status: {
      type: String,
      enum: ["Active", "On Leave", "Inactive"],
      default: "Active",
      required: true
    },
    photoUrl: { type: String },
    nidFrontPhoto: { type: String },
    nidBackPhoto: { type: String },
    summary: { type: String, required: true, trim: true, maxlength: 1e3 },
    createdBy: { type: String, required: true },
    updatedBy: { type: String, required: true }
  },
  { timestamps: true }
);
var WorkerModel = mongoose3.models.Worker || mongoose3.model("Worker", WorkerSchema);

// src/models/ScheduleEvent.ts
import mongoose4, { Schema as Schema3 } from "mongoose";
var ScheduleEventSchema = new Schema3(
  {
    title: { type: String, required: true, trim: true, maxlength: 160 },
    category: {
      type: String,
      enum: [
        "Buyer Inspection",
        "Shipment Dispatch",
        "Line Target Review",
        "Compliance Audit",
        "Fabric In-House",
        "Staff Briefing",
        "Holiday"
      ],
      required: true
    },
    dateKey: {
      type: String,
      required: true,
      match: /^\d{4}-\d{2}-\d{2}$/,
      index: true
    },
    startTime: { type: String, required: true, trim: true },
    endTime: { type: String, required: true, trim: true },
    lineOrBuyer: { type: String, required: true, trim: true, maxlength: 120 },
    quantityPcs: { type: Number, min: 0 },
    assignedLead: { type: String, required: true, trim: true, maxlength: 120 },
    notes: { type: String, default: "", trim: true, maxlength: 800 },
    status: {
      type: String,
      enum: ["Scheduled", "In Progress", "Completed"],
      default: "Scheduled",
      required: true
    },
    createdBy: { type: String, required: true },
    updatedBy: { type: String, required: true }
  },
  { timestamps: true }
);
var ScheduleEventModel = mongoose4.models.ScheduleEvent || mongoose4.model("ScheduleEvent", ScheduleEventSchema);

// src/models/ProductionOrder.ts
import mongoose5, { Schema as Schema4 } from "mongoose";
var ProductionOrderSchema = new Schema4(
  {
    poNumber: { type: String, required: true, unique: true, trim: true },
    buyerName: { type: String, required: true, trim: true, maxlength: 120 },
    styleName: { type: String, required: true, trim: true, maxlength: 140 },
    garmentType: { type: String, required: true, trim: true, maxlength: 100 },
    lineName: { type: String, required: true, trim: true, maxlength: 60 },
    targetQty: { type: Number, required: true, min: 1 },
    completedQty: { type: Number, required: true, min: 0, default: 0 },
    efficiencyPct: { type: Number, required: true, min: 0, max: 150, default: 80 },
    shipmentDate: {
      type: String,
      required: true,
      match: /^\d{4}-\d{2}-\d{2}$/
    },
    status: {
      type: String,
      enum: ["Planned", "Cutting", "Sewing", "Finishing", "Ready to Ship"],
      default: "Planned",
      required: true
    },
    merchandiser: { type: String, required: true, trim: true, maxlength: 120 },
    notes: { type: String, default: "", trim: true, maxlength: 800 },
    createdBy: { type: String, required: true },
    updatedBy: { type: String, required: true }
  },
  { timestamps: true }
);
var ProductionOrderModel = mongoose5.models.ProductionOrder || mongoose5.model("ProductionOrder", ProductionOrderSchema);

// src/models/Attendance.ts
import mongoose6, { Schema as Schema5 } from "mongoose";
var AttendanceSchema = new Schema5(
  {
    workerId: { type: String, required: true, trim: true, index: true },
    employeeId: { type: String, required: true, trim: true, index: true },
    workerName: { type: String, required: true, trim: true, maxlength: 120 },
    designation: { type: String, required: true, trim: true, maxlength: 120 },
    salaryCategory: { type: String, required: true, trim: true, maxlength: 60 },
    dateKey: {
      type: String,
      required: true,
      match: /^\d{4}-\d{2}-\d{2}$/,
      index: true
    },
    monthKey: {
      type: String,
      required: true,
      match: /^\d{4}-\d{2}$/,
      index: true
    },
    status: {
      type: String,
      enum: ["Present", "Absent", "Leave", "Weekly Off", "Holiday"],
      default: "Present",
      required: true
    },
    overtimeHours: { type: Number, required: true, min: 0, max: 16, default: 0 },
    notes: { type: String, default: "", trim: true, maxlength: 400 },
    createdBy: { type: String, required: true },
    updatedBy: { type: String, required: true }
  },
  { timestamps: true }
);
AttendanceSchema.index({ workerId: 1, dateKey: 1 }, { unique: true });
var AttendanceModel = mongoose6.models.Attendance || mongoose6.model("Attendance", AttendanceSchema);

// src/models/AccountingEntry.ts
import mongoose7, { Schema as Schema6 } from "mongoose";
var AccountingEntrySchema = new Schema6(
  {
    type: {
      type: String,
      enum: ["income", "expense"],
      required: true,
      index: true
    },
    dateKey: { type: String, required: true, trim: true, index: true },
    monthKey: { type: String, required: true, trim: true, index: true },
    year: { type: Number, required: true, index: true },
    title: { type: String, required: true, trim: true },
    category: { type: String, required: true, trim: true, index: true },
    amountBdt: { type: Number, required: true, min: 0 },
    notes: { type: String, default: "", trim: true },
    createdBy: { type: String, required: true },
    updatedBy: { type: String, required: true }
  },
  { timestamps: true }
);
AccountingEntrySchema.index({ dateKey: -1, createdAt: -1 });
var AccountingEntryModel = mongoose7.models.AccountingEntry || mongoose7.model("AccountingEntry", AccountingEntrySchema);

// src/models/FactorySettings.ts
import mongoose8, { Schema as Schema7 } from "mongoose";
var FactorySettingsSchema = new Schema7(
  {
    key: { type: String, required: true, unique: true, default: "primary" },
    companyName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 140,
      default: DEFAULT_FACTORY_SETTINGS.companyName
    },
    tagline: {
      type: String,
      required: true,
      trim: true,
      maxlength: 160,
      default: DEFAULT_FACTORY_SETTINGS.tagline
    },
    managerName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
      default: DEFAULT_FACTORY_SETTINGS.managerName
    },
    managerTitle: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
      default: DEFAULT_FACTORY_SETTINGS.managerTitle
    },
    phones: {
      type: [String],
      default: DEFAULT_FACTORY_SETTINGS.phones
    },
    whatsappNumber: {
      type: String,
      required: true,
      trim: true,
      maxlength: 40,
      default: DEFAULT_FACTORY_SETTINGS.whatsappNumber
    },
    email: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
      default: DEFAULT_FACTORY_SETTINGS.email
    },
    address: {
      type: String,
      required: true,
      trim: true,
      maxlength: 220,
      default: DEFAULT_FACTORY_SETTINGS.address
    },
    country: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
      default: DEFAULT_FACTORY_SETTINGS.country
    },
    operatingHours: {
      type: String,
      required: true,
      trim: true,
      maxlength: 140,
      default: DEFAULT_FACTORY_SETTINGS.operatingHours
    },
    standardShiftHours: {
      type: Number,
      required: true,
      min: 1,
      max: 16,
      default: DEFAULT_FACTORY_SETTINGS.standardShiftHours
    },
    overtimeMultiplier: {
      type: Number,
      required: true,
      min: 1,
      max: 5,
      default: DEFAULT_FACTORY_SETTINGS.overtimeMultiplier
    },
    weeklyOffDay: {
      type: String,
      required: true,
      trim: true,
      maxlength: 40,
      default: DEFAULT_FACTORY_SETTINGS.weeklyOffDay
    },
    designations: {
      type: [String],
      default: DEFAULT_FACTORY_SETTINGS.designations
    },
    salaryCategories: {
      type: [String],
      default: DEFAULT_FACTORY_SETTINGS.salaryCategories
    },
    updatedBy: { type: String, required: true, default: "admin" }
  },
  { timestamps: true }
);
var FactorySettingsModel = mongoose8.models.FactorySettings || mongoose8.model("FactorySettings", FactorySettingsSchema);

// src/models/QualityLog.ts
import mongoose9, { Schema as Schema8 } from "mongoose";
var QualityLogSchema = new Schema8(
  {
    dateKey: {
      type: String,
      required: true,
      match: /^\d{4}-\d{2}-\d{2}$/,
      index: true
    },
    poNumber: { type: String, required: true, trim: true, maxlength: 60 },
    buyerName: { type: String, required: true, trim: true, maxlength: 120 },
    lineName: { type: String, required: true, trim: true, maxlength: 60 },
    inspectedQty: { type: Number, required: true, min: 1 },
    passedQty: { type: Number, required: true, min: 0 },
    defectQty: { type: Number, required: true, min: 0 },
    defectType: { type: String, default: "None", trim: true, maxlength: 140 },
    inspectorName: { type: String, required: true, trim: true, maxlength: 120 },
    status: {
      type: String,
      enum: ["Passed", "Rework Required", "Hold"],
      default: "Passed",
      required: true
    },
    notes: { type: String, default: "", trim: true, maxlength: 600 },
    createdBy: { type: String, required: true },
    updatedBy: { type: String, required: true }
  },
  { timestamps: true }
);
QualityLogSchema.index({ dateKey: -1, createdAt: -1 });
var QualityLogModel = mongoose9.models.QualityLog || mongoose9.model("QualityLog", QualityLogSchema);

// src/models/OwnerProfile.ts
import mongoose10, { Schema as Schema9 } from "mongoose";
var OwnerProfileSchema = new Schema9(
  {
    fullName: { type: String, required: true, trim: true, maxlength: 140 },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    phone: { type: String, default: "", trim: true, maxlength: 60 },
    email: { type: String, default: "", trim: true, maxlength: 120 },
    whatsapp: { type: String, default: "", trim: true, maxlength: 60 },
    photoUrl: { type: String, default: "", trim: true },
    bio: { type: String, required: true, trim: true, maxlength: 5e3 },
    highlights: { type: String, default: "", trim: true, maxlength: 2e3 },
    orderIndex: { type: Number, default: 0 },
    status: {
      type: String,
      enum: ["Active", "Honorary", "Advisor"],
      default: "Active",
      required: true
    },
    createdBy: { type: String, required: true },
    updatedBy: { type: String, required: true }
  },
  { timestamps: true }
);
OwnerProfileSchema.index({ orderIndex: 1, createdAt: 1 });
var OwnerProfileModel = mongoose10.models.OwnerProfile || mongoose10.model("OwnerProfile", OwnerProfileSchema);

// src/models/FactoryFeedPost.ts
import mongoose11, { Schema as Schema10 } from "mongoose";
var FactoryFeedPostSchema = new Schema10(
  {
    category: {
      type: String,
      enum: [
        "operator_spotlight",
        "owner_update",
        "milestone",
        "operational_notice",
        "factory_news"
      ],
      default: "factory_news",
      required: true,
      index: true
    },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    content: { type: String, required: true, trim: true, maxlength: 8e3 },
    photoUrl: { type: String, default: "", trim: true },
    caption: { type: String, default: "", trim: true, maxlength: 400 },
    workerName: { type: String, default: "", trim: true, maxlength: 120 },
    workerDesignation: { type: String, default: "", trim: true, maxlength: 100 },
    workerPhotoUrl: { type: String, default: "", trim: true },
    badge: { type: String, default: "", trim: true, maxlength: 100 },
    likesCount: { type: Number, default: 0, min: 0 },
    authorName: { type: String, required: true, trim: true, maxlength: 120 },
    authorRole: { type: String, required: true, trim: true, maxlength: 60 },
    createdBy: { type: String, required: true },
    updatedBy: { type: String, required: true }
  },
  { timestamps: true }
);
FactoryFeedPostSchema.index({ createdAt: -1 });
var FactoryFeedPostModel = mongoose11.models.FactoryFeedPost || mongoose11.model("FactoryFeedPost", FactoryFeedPostSchema);

// src/models/BuyerInquiry.ts
import mongoose12, { Schema as Schema11 } from "mongoose";
var BuyerInquirySchema = new Schema11(
  {
    inquiryNumber: { type: String, required: true, unique: true, index: true },
    buyerName: { type: String, required: true, trim: true, maxlength: 140 },
    companyName: { type: String, required: true, trim: true, maxlength: 160 },
    email: { type: String, required: true, trim: true, maxlength: 120 },
    phone: { type: String, required: true, trim: true, maxlength: 60 },
    whatsapp: { type: String, default: "", trim: true, maxlength: 60 },
    country: { type: String, default: "Bangladesh", trim: true, maxlength: 80 },
    garmentCategory: { type: String, required: true, trim: true, maxlength: 100 },
    quantityPcs: { type: Number, required: true, min: 1 },
    targetPrice: { type: String, default: "", trim: true, maxlength: 80 },
    fabricSpecs: { type: String, default: "", trim: true, maxlength: 500 },
    qualityRequirements: { type: String, default: "", trim: true, maxlength: 500 },
    deliveryTimelineDays: { type: Number, default: 30, min: 1 },
    targetDeliveryDate: { type: String, default: "", trim: true },
    samplePhotoUrl: { type: String, default: "", trim: true },
    buyerBio: { type: String, default: "", trim: true, maxlength: 2e3 },
    productionInstructions: { type: String, default: "", trim: true, maxlength: 4e3 },
    status: {
      type: String,
      enum: [
        "Pending",
        "Contacted",
        "Sample Approved",
        "Order Confirmed",
        "In Production",
        "Completed",
        "Rejected"
      ],
      default: "Pending",
      required: true,
      index: true
    },
    adminNotes: { type: String, default: "", trim: true, maxlength: 2e3 },
    reviewedBy: { type: String, default: "", trim: true, maxlength: 120 }
  },
  { timestamps: true }
);
BuyerInquirySchema.index({ createdAt: -1, status: 1 });
var BuyerInquiryModel = mongoose12.models.BuyerInquiry || mongoose12.model("BuyerInquiry", BuyerInquirySchema);

// src/lib/repository.ts
var memoryStore = {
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
  buyerInquiries: []
};
var legacySeedPurged = false;
async function purgeLegacySystemSeedsOnce() {
  if (legacySeedPurged) return;
  await Promise.all([
    WorkerModel.deleteMany({ createdBy: "system" }),
    ScheduleEventModel.deleteMany({ createdBy: "system" }),
    ProductionOrderModel.deleteMany({ createdBy: "system" }),
    AttendanceModel.deleteMany({ createdBy: "system" }),
    AccountingEntryModel.deleteMany({ createdBy: "system" })
  ]);
  legacySeedPurged = true;
}
async function useMongo() {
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
function toPublicUser(doc) {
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
    updatedAt: new Date(doc.updatedAt).toISOString()
  };
}
function toWorker(doc) {
  return {
    id: String(doc._id ?? doc.id),
    employeeId: doc.employeeId,
    fullName: doc.fullName,
    designation: doc.designation,
    salaryCategory: doc.salaryCategory || "Category B",
    department: doc.department,
    lineAssignment: doc.lineAssignment,
    phone: doc.phone,
    email: doc.email,
    address: doc.address,
    nidNumber: doc.nidNumber || "",
    joiningDate: doc.joiningDate,
    experienceYears: Number(doc.experienceYears ?? 0),
    skills: Array.isArray(doc.skills) ? doc.skills : [],
    certifications: Array.isArray(doc.certifications) ? doc.certifications : [],
    education: doc.education,
    monthlyWageBdt: Number(doc.monthlyWageBdt ?? 0),
    shift: doc.shift,
    status: doc.status,
    photoUrl: doc.photoUrl,
    nidFrontPhoto: doc.nidFrontPhoto,
    nidBackPhoto: doc.nidBackPhoto,
    summary: doc.summary,
    createdAt: new Date(doc.createdAt).toISOString(),
    updatedAt: new Date(doc.updatedAt).toISOString()
  };
}
function toSchedule(doc) {
  return {
    id: String(doc._id ?? doc.id),
    title: doc.title,
    category: doc.category,
    dateKey: doc.dateKey,
    startTime: doc.startTime,
    endTime: doc.endTime,
    lineOrBuyer: doc.lineOrBuyer,
    quantityPcs: typeof doc.quantityPcs === "number" ? doc.quantityPcs : void 0,
    assignedLead: doc.assignedLead,
    notes: doc.notes ?? "",
    status: doc.status,
    createdAt: new Date(doc.createdAt).toISOString(),
    updatedAt: new Date(doc.updatedAt).toISOString()
  };
}
function toOrder(doc) {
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
    notes: doc.notes ?? "",
    createdAt: new Date(doc.createdAt).toISOString(),
    updatedAt: new Date(doc.updatedAt).toISOString()
  };
}
function toAttendance(doc) {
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
    notes: doc.notes ?? "",
    createdAt: new Date(doc.createdAt).toISOString(),
    updatedAt: new Date(doc.updatedAt).toISOString()
  };
}
function toAccountingEntry(doc) {
  return {
    id: String(doc._id ?? doc.id),
    type: doc.type,
    dateKey: doc.dateKey,
    monthKey: doc.monthKey,
    year: Number(doc.year ?? doc.dateKey?.slice(0, 4) ?? (/* @__PURE__ */ new Date()).getFullYear()),
    title: doc.title,
    category: doc.category,
    amountBdt: Number(doc.amountBdt ?? 0),
    notes: doc.notes ?? "",
    createdBy: doc.createdBy,
    updatedBy: doc.updatedBy,
    createdAt: new Date(doc.createdAt).toISOString(),
    updatedAt: new Date(doc.updatedAt).toISOString()
  };
}
function toFactorySettings(doc) {
  return {
    companyName: doc.companyName || DEFAULT_FACTORY_SETTINGS.companyName,
    tagline: doc.tagline || DEFAULT_FACTORY_SETTINGS.tagline,
    managerName: doc.managerName || DEFAULT_FACTORY_SETTINGS.managerName,
    managerTitle: doc.managerTitle || DEFAULT_FACTORY_SETTINGS.managerTitle,
    phones: Array.isArray(doc.phones) && doc.phones.length > 0 ? doc.phones : [...DEFAULT_FACTORY_SETTINGS.phones],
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
    designations: Array.isArray(doc.designations) && doc.designations.length > 0 ? doc.designations : [...DEFAULT_FACTORY_SETTINGS.designations],
    salaryCategories: Array.isArray(doc.salaryCategories) && doc.salaryCategories.length > 0 ? doc.salaryCategories : [...DEFAULT_FACTORY_SETTINGS.salaryCategories],
    updatedAt: doc.updatedAt ? new Date(doc.updatedAt).toISOString() : void 0,
    updatedBy: doc.updatedBy
  };
}
function toQualityLog(doc) {
  return {
    id: String(doc._id ?? doc.id),
    dateKey: doc.dateKey,
    poNumber: doc.poNumber,
    buyerName: doc.buyerName,
    lineName: doc.lineName,
    inspectedQty: Number(doc.inspectedQty ?? 0),
    passedQty: Number(doc.passedQty ?? 0),
    defectQty: Number(doc.defectQty ?? 0),
    defectType: doc.defectType ?? "None",
    inspectorName: doc.inspectorName,
    status: doc.status,
    notes: doc.notes ?? "",
    createdBy: doc.createdBy,
    updatedBy: doc.updatedBy,
    createdAt: new Date(doc.createdAt).toISOString(),
    updatedAt: new Date(doc.updatedAt).toISOString()
  };
}
function toOwnerProfile(doc) {
  return {
    id: String(doc._id ?? doc.id),
    fullName: doc.fullName,
    title: doc.title,
    phone: doc.phone || void 0,
    email: doc.email || void 0,
    whatsapp: doc.whatsapp || void 0,
    photoUrl: doc.photoUrl || void 0,
    bio: doc.bio,
    highlights: doc.highlights || void 0,
    orderIndex: Number(doc.orderIndex ?? 0),
    status: doc.status || "Active",
    createdBy: doc.createdBy,
    updatedBy: doc.updatedBy,
    createdAt: new Date(doc.createdAt).toISOString(),
    updatedAt: new Date(doc.updatedAt).toISOString()
  };
}
function toFeedPost(doc) {
  return {
    id: String(doc._id ?? doc.id),
    category: doc.category || "factory_news",
    title: doc.title,
    content: doc.content,
    photoUrl: doc.photoUrl || void 0,
    caption: doc.caption || void 0,
    workerName: doc.workerName || void 0,
    workerDesignation: doc.workerDesignation || void 0,
    workerPhotoUrl: doc.workerPhotoUrl || void 0,
    badge: doc.badge || void 0,
    likesCount: Number(doc.likesCount ?? 0),
    authorName: doc.authorName,
    authorRole: doc.authorRole,
    createdBy: doc.createdBy,
    updatedBy: doc.updatedBy,
    createdAt: new Date(doc.createdAt).toISOString(),
    updatedAt: new Date(doc.updatedAt).toISOString()
  };
}
function toBuyerInquiry(doc) {
  return {
    id: String(doc._id ?? doc.id),
    inquiryNumber: doc.inquiryNumber,
    buyerName: doc.buyerName,
    companyName: doc.companyName,
    email: doc.email,
    phone: doc.phone,
    whatsapp: doc.whatsapp || void 0,
    country: doc.country || "Bangladesh",
    garmentCategory: doc.garmentCategory,
    quantityPcs: Number(doc.quantityPcs ?? 0),
    targetPrice: doc.targetPrice || void 0,
    fabricSpecs: doc.fabricSpecs || void 0,
    qualityRequirements: doc.qualityRequirements || void 0,
    deliveryTimelineDays: Number(doc.deliveryTimelineDays ?? 30),
    targetDeliveryDate: doc.targetDeliveryDate || void 0,
    samplePhotoUrl: doc.samplePhotoUrl || void 0,
    buyerBio: doc.buyerBio || void 0,
    productionInstructions: doc.productionInstructions || void 0,
    status: doc.status || "Pending",
    adminNotes: doc.adminNotes || void 0,
    reviewedBy: doc.reviewedBy || void 0,
    createdAt: new Date(doc.createdAt).toISOString(),
    updatedAt: new Date(doc.updatedAt).toISOString()
  };
}
var repository = {
  async getStorageMode() {
    return await useMongo() ? "mongodb" : "preview";
  },
  retryDatabaseConnection() {
    resetMongoRetryCooldown();
  },
  getConnectionWarning() {
    return getLastMongoError();
  },
  async hasActiveAdmin() {
    if (await useMongo()) {
      const count = await UserModel.countDocuments({ role: "admin", status: "active" });
      return count > 0;
    }
    return memoryStore.users.some((u) => u.role === "admin" && u.status === "active");
  },
  async findUserByIdentifier(identifier) {
    const clean = identifier.trim().toLowerCase();
    if (!clean) return null;
    if (await useMongo()) {
      const doc = await UserModel.findOne({
        $or: [{ username: clean }, { email: clean }]
      }).lean();
      if (!doc) return null;
      return { ...toPublicUser(doc), passwordHash: doc.passwordHash };
    }
    const found = memoryStore.users.find(
      (u) => u.username.toLowerCase() === clean || u.email.toLowerCase() === clean
    );
    return found ? { ...found } : null;
  },
  async findUserById(id) {
    if (await useMongo()) {
      if (!mongoose13.isValidObjectId(id)) return null;
      const doc = await UserModel.findById(id).lean();
      return doc ? toPublicUser(doc) : null;
    }
    const found = memoryStore.users.find((u) => u.id === id);
    if (!found) return null;
    const { passwordHash: _ignored, ...pub } = found;
    return pub;
  },
  async listUsers() {
    if (await useMongo()) {
      const docs = await UserModel.find().sort({ createdAt: -1 }).lean();
      return docs.map(toPublicUser);
    }
    return memoryStore.users.map(({ passwordHash: _ignored, ...pub }) => pub).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },
  async createUser(input) {
    const username = input.username.trim().toLowerCase();
    const email = input.email.trim().toLowerCase();
    const passwordHash = hashPassword(input.password);
    const now = (/* @__PURE__ */ new Date()).toISOString();
    if (await useMongo()) {
      const existing = await UserModel.findOne({
        $or: [{ username }, { email }]
      }).lean();
      if (existing) {
        throw new Error("USERNAME_OR_EMAIL_EXISTS");
      }
      const created2 = await UserModel.create({
        username,
        email,
        fullName: input.fullName.trim(),
        passwordHash,
        role: input.role,
        designation: input.designation.trim(),
        status: input.status,
        approvedBy: input.approvedBy
      });
      return toPublicUser(created2.toObject());
    }
    const exists = memoryStore.users.some(
      (u) => u.username.toLowerCase() === username || u.email.toLowerCase() === email
    );
    if (exists) {
      throw new Error("USERNAME_OR_EMAIL_EXISTS");
    }
    const created = {
      id: crypto2.randomUUID(),
      username,
      email,
      fullName: input.fullName.trim(),
      passwordHash,
      role: input.role,
      designation: input.designation.trim(),
      status: input.status,
      approvedBy: input.approvedBy,
      createdAt: now,
      updatedAt: now
    };
    memoryStore.users.unshift(created);
    const { passwordHash: _ignored, ...pub } = created;
    return pub;
  },
  async upsertAdminByPasscode(input) {
    const username = input.username.trim().toLowerCase();
    const email = input.email.trim().toLowerCase();
    const passwordHash = hashPassword(input.password);
    const now = (/* @__PURE__ */ new Date()).toISOString();
    if (await useMongo()) {
      const existing = await UserModel.findOne({
        $or: [{ username }, { email }]
      });
      if (existing) {
        existing.fullName = input.fullName.trim() || existing.fullName;
        existing.email = email;
        existing.passwordHash = passwordHash;
        existing.role = "admin";
        existing.designation = "Factory Administrator";
        existing.status = "active";
        existing.approvedBy = "Bootstrap Passcode Recovery";
        await existing.save();
        return toPublicUser(existing.toObject());
      }
      const created2 = await UserModel.create({
        username,
        email,
        fullName: input.fullName.trim(),
        passwordHash,
        role: "admin",
        designation: "Factory Administrator",
        status: "active",
        approvedBy: "Bootstrap Passcode Recovery"
      });
      return toPublicUser(created2.toObject());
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
        role: "admin",
        designation: "Factory Administrator",
        status: "active",
        approvedBy: "Bootstrap Passcode Recovery",
        updatedAt: now
      };
      const { passwordHash: _ignored2, ...pub2 } = memoryStore.users[idx];
      return pub2;
    }
    const created = {
      id: crypto2.randomUUID(),
      username,
      email,
      fullName: input.fullName.trim(),
      passwordHash,
      role: "admin",
      designation: "Factory Administrator",
      status: "active",
      approvedBy: "Bootstrap Passcode Recovery",
      createdAt: now,
      updatedAt: now
    };
    memoryStore.users.unshift(created);
    const { passwordHash: _ignored, ...pub } = created;
    return pub;
  },
  async updateUser(id, patch) {
    const updateFields = {};
    if (patch.fullName !== void 0) updateFields.fullName = patch.fullName.trim();
    if (patch.email !== void 0) updateFields.email = patch.email.trim().toLowerCase();
    if (patch.role !== void 0) updateFields.role = patch.role;
    if (patch.designation !== void 0) updateFields.designation = patch.designation.trim();
    if (patch.status !== void 0) updateFields.status = patch.status;
    if (patch.approvedBy !== void 0) updateFields.approvedBy = patch.approvedBy;
    if (patch.password && patch.password.length >= 6) {
      updateFields.passwordHash = hashPassword(patch.password);
    }
    if (await useMongo()) {
      if (!mongoose13.isValidObjectId(id)) return null;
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
      updatedAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    const { passwordHash: _ignored, ...pub } = memoryStore.users[idx];
    return pub;
  },
  async deleteUser(id) {
    if (await useMongo()) {
      if (!mongoose13.isValidObjectId(id)) return false;
      const res = await UserModel.findByIdAndDelete(id);
      return Boolean(res);
    }
    const before = memoryStore.users.length;
    memoryStore.users = memoryStore.users.filter((u) => u.id !== id);
    return memoryStore.users.length < before;
  },
  // Workers
  async listWorkers(filters) {
    const search = filters?.search?.trim() ?? "";
    const designation = filters?.designation?.trim() ?? "";
    const salaryCategory = filters?.salaryCategory?.trim() ?? "";
    if (await useMongo()) {
      const query = {};
      if (designation && designation !== "All") {
        query.designation = designation;
      }
      if (salaryCategory && salaryCategory !== "All") {
        query.salaryCategory = salaryCategory;
      }
      if (search) {
        const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        const rx = new RegExp(escaped, "i");
        query.$or = [
          { fullName: rx },
          { nidNumber: rx },
          { phone: rx },
          { employeeId: rx }
        ];
      }
      const docs = await WorkerModel.find(query).sort({ employeeId: 1 }).lean();
      return docs.map(toWorker);
    }
    const q = search.toLowerCase();
    return [...memoryStore.workers].filter((w) => {
      if (designation && designation !== "All" && w.designation !== designation) return false;
      if (salaryCategory && salaryCategory !== "All" && w.salaryCategory !== salaryCategory) {
        return false;
      }
      if (!q) return true;
      return w.fullName.toLowerCase().includes(q) || w.nidNumber.toLowerCase().includes(q) || w.phone.toLowerCase().includes(q) || w.employeeId.toLowerCase().includes(q);
    }).sort((a, b) => a.employeeId.localeCompare(b.employeeId));
  },
  async createWorker(data, actor) {
    const now = (/* @__PURE__ */ new Date()).toISOString();
    if (await useMongo()) {
      const existing = await WorkerModel.findOne({ employeeId: data.employeeId.trim() }).lean();
      if (existing) throw new Error("EMPLOYEE_ID_EXISTS");
      const created2 = await WorkerModel.create({
        ...data,
        createdBy: actor,
        updatedBy: actor
      });
      return toWorker(created2.toObject());
    }
    if (memoryStore.workers.some((w) => w.employeeId === data.employeeId.trim())) {
      throw new Error("EMPLOYEE_ID_EXISTS");
    }
    const created = {
      ...data,
      id: crypto2.randomUUID(),
      createdAt: now,
      updatedAt: now
    };
    memoryStore.workers.push(created);
    return created;
  },
  async updateWorker(id, patch, actor) {
    if (await useMongo()) {
      if (!mongoose13.isValidObjectId(id)) return null;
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
      updatedAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    return memoryStore.workers[idx];
  },
  async deleteWorker(id) {
    if (await useMongo()) {
      if (!mongoose13.isValidObjectId(id)) return false;
      const res = await WorkerModel.findByIdAndDelete(id);
      return Boolean(res);
    }
    const before = memoryStore.workers.length;
    memoryStore.workers = memoryStore.workers.filter((w) => w.id !== id);
    return memoryStore.workers.length < before;
  },
  // Schedules
  async listSchedules() {
    if (await useMongo()) {
      const docs = await ScheduleEventModel.find().sort({ dateKey: 1, startTime: 1 }).lean();
      return docs.map(toSchedule);
    }
    return [...memoryStore.schedules].sort(
      (a, b) => `${a.dateKey}T${a.startTime}`.localeCompare(`${b.dateKey}T${b.startTime}`)
    );
  },
  async createSchedule(data, actor) {
    const now = (/* @__PURE__ */ new Date()).toISOString();
    if (await useMongo()) {
      const created2 = await ScheduleEventModel.create({
        ...data,
        createdBy: actor,
        updatedBy: actor
      });
      return toSchedule(created2.toObject());
    }
    const created = {
      ...data,
      id: crypto2.randomUUID(),
      createdAt: now,
      updatedAt: now
    };
    memoryStore.schedules.push(created);
    return created;
  },
  async updateSchedule(id, patch, actor) {
    if (await useMongo()) {
      if (!mongoose13.isValidObjectId(id)) return null;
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
      updatedAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    return memoryStore.schedules[idx];
  },
  async deleteSchedule(id) {
    if (await useMongo()) {
      if (!mongoose13.isValidObjectId(id)) return false;
      const res = await ScheduleEventModel.findByIdAndDelete(id);
      return Boolean(res);
    }
    const before = memoryStore.schedules.length;
    memoryStore.schedules = memoryStore.schedules.filter((s) => s.id !== id);
    return memoryStore.schedules.length < before;
  },
  // Production Orders
  async listOrders() {
    if (await useMongo()) {
      const docs = await ProductionOrderModel.find().sort({ shipmentDate: 1 }).lean();
      return docs.map(toOrder);
    }
    return [...memoryStore.orders].sort((a, b) => a.shipmentDate.localeCompare(b.shipmentDate));
  },
  async createOrder(data, actor) {
    const now = (/* @__PURE__ */ new Date()).toISOString();
    if (await useMongo()) {
      const existing = await ProductionOrderModel.findOne({ poNumber: data.poNumber.trim() }).lean();
      if (existing) throw new Error("PO_NUMBER_EXISTS");
      const created2 = await ProductionOrderModel.create({
        ...data,
        createdBy: actor,
        updatedBy: actor
      });
      return toOrder(created2.toObject());
    }
    if (memoryStore.orders.some((o) => o.poNumber === data.poNumber.trim())) {
      throw new Error("PO_NUMBER_EXISTS");
    }
    const created = {
      ...data,
      id: crypto2.randomUUID(),
      createdAt: now,
      updatedAt: now
    };
    memoryStore.orders.push(created);
    return created;
  },
  async updateOrder(id, patch, actor) {
    if (await useMongo()) {
      if (!mongoose13.isValidObjectId(id)) return null;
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
      updatedAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    return memoryStore.orders[idx];
  },
  async deleteOrder(id) {
    if (await useMongo()) {
      if (!mongoose13.isValidObjectId(id)) return false;
      const res = await ProductionOrderModel.findByIdAndDelete(id);
      return Boolean(res);
    }
    const before = memoryStore.orders.length;
    memoryStore.orders = memoryStore.orders.filter((o) => o.id !== id);
    return memoryStore.orders.length < before;
  },
  // Attendance & Overtime
  async listAttendance(filters) {
    const monthKey = filters?.monthKey?.trim() ?? "";
    const dateKey = filters?.dateKey?.trim() ?? "";
    const workerId = filters?.workerId?.trim() ?? "";
    if (await useMongo()) {
      const query = {};
      if (monthKey) query.monthKey = monthKey;
      if (dateKey) query.dateKey = dateKey;
      if (workerId) query.workerId = workerId;
      const docs = await AttendanceModel.find(query).sort({ dateKey: 1, employeeId: 1 }).lean();
      return docs.map(toAttendance);
    }
    return [...memoryStore.attendance].filter((a) => {
      if (monthKey && a.monthKey !== monthKey) return false;
      if (dateKey && a.dateKey !== dateKey) return false;
      if (workerId && a.workerId !== workerId) return false;
      return true;
    }).sort((a, b) => `${a.dateKey}_${a.employeeId}`.localeCompare(`${b.dateKey}_${b.employeeId}`));
  },
  async upsertAttendance(data, actor) {
    const now = (/* @__PURE__ */ new Date()).toISOString();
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
            updatedBy: actor
          },
          $setOnInsert: {
            workerId: data.workerId,
            dateKey: data.dateKey,
            createdBy: actor
          }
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
        updatedAt: now
      };
      return memoryStore.attendance[idx];
    }
    const created = {
      ...data,
      id: crypto2.randomUUID(),
      createdAt: now,
      updatedAt: now
    };
    memoryStore.attendance.push(created);
    return created;
  },
  async updateAttendanceById(id, patch, actor) {
    if (await useMongo()) {
      if (!mongoose13.isValidObjectId(id)) return null;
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
      updatedAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    return memoryStore.attendance[idx];
  },
  async deleteAttendance(id) {
    if (await useMongo()) {
      if (!mongoose13.isValidObjectId(id)) return false;
      const res = await AttendanceModel.findByIdAndDelete(id);
      return Boolean(res);
    }
    const before = memoryStore.attendance.length;
    memoryStore.attendance = memoryStore.attendance.filter((a) => a.id !== id);
    return memoryStore.attendance.length < before;
  },
  // Company Income & Expense Accounting Ledger
  async listAccountingEntries(filters) {
    const dateKey = filters?.dateKey?.trim() ?? "";
    const monthKey = filters?.monthKey?.trim() ?? "";
    const year = filters?.year;
    const type = filters?.type;
    const category = filters?.category?.trim() ?? "";
    const search = filters?.search?.trim() ?? "";
    if (await useMongo()) {
      const query = {};
      if (dateKey) query.dateKey = dateKey;
      else if (monthKey) query.monthKey = monthKey;
      else if (year && Number.isFinite(year)) query.year = year;
      if (type) query.type = type;
      if (category && category !== "All") query.category = category;
      if (search) {
        const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        const regex = new RegExp(escaped, "i");
        query.$or = [{ title: regex }, { category: regex }, { notes: regex }];
      }
      const docs = await AccountingEntryModel.find(query).sort({ dateKey: -1, createdAt: -1 }).lean();
      return docs.map(toAccountingEntry);
    }
    const q = search.toLowerCase();
    return [...memoryStore.accounting].filter((entry) => {
      if (dateKey && entry.dateKey !== dateKey) return false;
      if (!dateKey && monthKey && entry.monthKey !== monthKey) return false;
      if (!dateKey && !monthKey && year && entry.year !== year) return false;
      if (type && entry.type !== type) return false;
      if (category && category !== "All" && entry.category !== category) return false;
      if (q && !entry.title.toLowerCase().includes(q) && !entry.category.toLowerCase().includes(q) && !entry.notes.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    }).sort((a, b) => b.dateKey.localeCompare(a.dateKey) || b.createdAt.localeCompare(a.createdAt));
  },
  async createAccountingEntry(data, actor) {
    const now = (/* @__PURE__ */ new Date()).toISOString();
    if (await useMongo()) {
      const doc = await AccountingEntryModel.create({
        ...data,
        createdBy: actor,
        updatedBy: actor
      });
      return toAccountingEntry(doc);
    }
    const created = {
      ...data,
      id: crypto2.randomUUID(),
      createdBy: actor,
      updatedBy: actor,
      createdAt: now,
      updatedAt: now
    };
    memoryStore.accounting.unshift(created);
    return created;
  },
  async updateAccountingEntry(id, patch, actor) {
    if (await useMongo()) {
      if (!mongoose13.isValidObjectId(id)) return null;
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
      updatedAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    return memoryStore.accounting[idx];
  },
  async deleteAccountingEntry(id) {
    if (await useMongo()) {
      if (!mongoose13.isValidObjectId(id)) return false;
      const res = await AccountingEntryModel.findByIdAndDelete(id);
      return Boolean(res);
    }
    const before = memoryStore.accounting.length;
    memoryStore.accounting = memoryStore.accounting.filter((e) => e.id !== id);
    return memoryStore.accounting.length < before;
  },
  // Factory Settings (Admin-editable, stored permanently in MongoDB)
  async getFactorySettings() {
    if (await useMongo()) {
      const existing = await FactorySettingsModel.findOne({ key: "primary" }).lean();
      if (existing) {
        return toFactorySettings(existing);
      }
      const created = await FactorySettingsModel.create({
        key: "primary",
        ...DEFAULT_FACTORY_SETTINGS,
        updatedBy: "system"
      });
      return toFactorySettings(created.toObject());
    }
    return { ...memoryStore.settings };
  },
  async updateFactorySettings(patch, actor) {
    const cleanPatch = { updatedBy: actor };
    if (patch.companyName !== void 0) cleanPatch.companyName = patch.companyName;
    if (patch.tagline !== void 0) cleanPatch.tagline = patch.tagline;
    if (patch.managerName !== void 0) cleanPatch.managerName = patch.managerName;
    if (patch.managerTitle !== void 0) cleanPatch.managerTitle = patch.managerTitle;
    if (patch.phones !== void 0) cleanPatch.phones = patch.phones;
    if (patch.whatsappNumber !== void 0) cleanPatch.whatsappNumber = patch.whatsappNumber;
    if (patch.email !== void 0) cleanPatch.email = patch.email;
    if (patch.address !== void 0) cleanPatch.address = patch.address;
    if (patch.country !== void 0) cleanPatch.country = patch.country;
    if (patch.operatingHours !== void 0) cleanPatch.operatingHours = patch.operatingHours;
    if (patch.standardShiftHours !== void 0) {
      cleanPatch.standardShiftHours = patch.standardShiftHours;
    }
    if (patch.overtimeMultiplier !== void 0) {
      cleanPatch.overtimeMultiplier = patch.overtimeMultiplier;
    }
    if (patch.weeklyOffDay !== void 0) cleanPatch.weeklyOffDay = patch.weeklyOffDay;
    if (patch.designations !== void 0) cleanPatch.designations = patch.designations;
    if (patch.salaryCategories !== void 0) {
      cleanPatch.salaryCategories = patch.salaryCategories;
    }
    if (await useMongo()) {
      const updated = await FactorySettingsModel.findOneAndUpdate(
        { key: "primary" },
        {
          $set: cleanPatch,
          $setOnInsert: { key: "primary" }
        },
        { upsert: true, new: true, runValidators: true }
      ).lean();
      return toFactorySettings(updated);
    }
    memoryStore.settings = {
      ...memoryStore.settings,
      ...patch,
      updatedBy: actor,
      updatedAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    return { ...memoryStore.settings };
  },
  // Garment Quality Inspection Logs
  async listQualityLogs() {
    if (await useMongo()) {
      const docs = await QualityLogModel.find().sort({ dateKey: -1, createdAt: -1 }).lean();
      return docs.map(toQualityLog);
    }
    return [...memoryStore.qualityLogs].sort(
      (a, b) => b.dateKey.localeCompare(a.dateKey) || b.createdAt.localeCompare(a.createdAt)
    );
  },
  async createQualityLog(data, actor) {
    const now = (/* @__PURE__ */ new Date()).toISOString();
    if (await useMongo()) {
      const doc = await QualityLogModel.create({
        ...data,
        createdBy: actor,
        updatedBy: actor
      });
      return toQualityLog(doc.toObject());
    }
    const created = {
      ...data,
      id: crypto2.randomUUID(),
      createdBy: actor,
      updatedBy: actor,
      createdAt: now,
      updatedAt: now
    };
    memoryStore.qualityLogs.unshift(created);
    return created;
  },
  async updateQualityLog(id, patch, actor) {
    if (await useMongo()) {
      if (!mongoose13.isValidObjectId(id)) return null;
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
      updatedAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    return memoryStore.qualityLogs[idx];
  },
  async deleteQualityLog(id) {
    if (await useMongo()) {
      if (!mongoose13.isValidObjectId(id)) return false;
      const res = await QualityLogModel.findByIdAndDelete(id);
      return Boolean(res);
    }
    const before = memoryStore.qualityLogs.length;
    memoryStore.qualityLogs = memoryStore.qualityLogs.filter((q) => q.id !== id);
    return memoryStore.qualityLogs.length < before;
  },
  // --- MANAGING DIRECTORS / OWNERS ---
  async listOwners() {
    if (await useMongo()) {
      const docs = await OwnerProfileModel.find().sort({ orderIndex: 1, createdAt: 1 }).lean();
      return docs.map(toOwnerProfile);
    }
    return [...memoryStore.owners].sort((a, b) => a.orderIndex - b.orderIndex);
  },
  async createOwner(data, actor) {
    const now = (/* @__PURE__ */ new Date()).toISOString();
    if (await useMongo()) {
      const doc = await OwnerProfileModel.create({
        ...data,
        createdBy: actor,
        updatedBy: actor
      });
      return toOwnerProfile(doc.toObject());
    }
    const created = {
      ...data,
      id: crypto2.randomUUID(),
      createdBy: actor,
      updatedBy: actor,
      createdAt: now,
      updatedAt: now
    };
    memoryStore.owners.push(created);
    return created;
  },
  async updateOwner(id, patch, actor) {
    if (await useMongo()) {
      if (!mongoose13.isValidObjectId(id)) return null;
      const updated = await OwnerProfileModel.findByIdAndUpdate(
        id,
        { $set: { ...patch, updatedBy: actor } },
        { new: true, runValidators: true }
      ).lean();
      return updated ? toOwnerProfile(updated) : null;
    }
    const idx = memoryStore.owners.findIndex((o) => o.id === id);
    if (idx === -1) return null;
    memoryStore.owners[idx] = {
      ...memoryStore.owners[idx],
      ...patch,
      updatedBy: actor,
      updatedAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    return memoryStore.owners[idx];
  },
  async deleteOwner(id) {
    if (await useMongo()) {
      if (!mongoose13.isValidObjectId(id)) return false;
      const res = await OwnerProfileModel.findByIdAndDelete(id);
      return Boolean(res);
    }
    const before = memoryStore.owners.length;
    memoryStore.owners = memoryStore.owners.filter((o) => o.id !== id);
    return memoryStore.owners.length < before;
  },
  // --- FACTORY FEED POSTS ---
  async listFeedPosts(category) {
    if (await useMongo()) {
      const filter = {};
      if (category && category !== "All") {
        filter.category = category;
      }
      const docs = await FactoryFeedPostModel.find(filter).sort({ createdAt: -1 }).lean();
      return docs.map(toFeedPost);
    }
    let list = [...memoryStore.feedPosts];
    if (category && category !== "All") {
      list = list.filter((p) => p.category === category);
    }
    return list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },
  async createFeedPost(data, actor) {
    const now = (/* @__PURE__ */ new Date()).toISOString();
    if (await useMongo()) {
      const doc = await FactoryFeedPostModel.create({
        ...data,
        createdBy: actor,
        updatedBy: actor
      });
      return toFeedPost(doc.toObject());
    }
    const created = {
      ...data,
      id: crypto2.randomUUID(),
      createdBy: actor,
      updatedBy: actor,
      createdAt: now,
      updatedAt: now
    };
    memoryStore.feedPosts.unshift(created);
    return created;
  },
  async updateFeedPost(id, patch, actor) {
    if (await useMongo()) {
      if (!mongoose13.isValidObjectId(id)) return null;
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
      updatedAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    return memoryStore.feedPosts[idx];
  },
  async deleteFeedPost(id) {
    if (await useMongo()) {
      if (!mongoose13.isValidObjectId(id)) return false;
      const res = await FactoryFeedPostModel.findByIdAndDelete(id);
      return Boolean(res);
    }
    const before = memoryStore.feedPosts.length;
    memoryStore.feedPosts = memoryStore.feedPosts.filter((p) => p.id !== id);
    return memoryStore.feedPosts.length < before;
  },
  async likeFeedPost(id) {
    if (await useMongo()) {
      if (!mongoose13.isValidObjectId(id)) return null;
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
  // --- CONFIDENTIAL BUYER INQUIRIES & ORDERS ---
  async listBuyerInquiries(status) {
    if (await useMongo()) {
      const filter = {};
      if (status && status !== "All") {
        filter.status = status;
      }
      const docs = await BuyerInquiryModel.find(filter).sort({ createdAt: -1 }).lean();
      return docs.map(toBuyerInquiry);
    }
    let list = [...memoryStore.buyerInquiries];
    if (status && status !== "All") {
      list = list.filter((i) => i.status === status);
    }
    return list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },
  async createBuyerInquiry(data) {
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const count = await useMongo() ? await BuyerInquiryModel.countDocuments() : memoryStore.buyerInquiries.length;
    const inquiryNumber = `HFL-BUY-${(/* @__PURE__ */ new Date()).getFullYear()}-${String(count + 1).padStart(3, "0")}`;
    if (await useMongo()) {
      const doc = await BuyerInquiryModel.create({
        ...data,
        inquiryNumber
      });
      return toBuyerInquiry(doc.toObject());
    }
    const created = {
      ...data,
      id: crypto2.randomUUID(),
      inquiryNumber,
      createdAt: now,
      updatedAt: now
    };
    memoryStore.buyerInquiries.unshift(created);
    return created;
  },
  async updateBuyerInquiry(id, patch, actor) {
    if (await useMongo()) {
      if (!mongoose13.isValidObjectId(id)) return null;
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
      updatedAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    return memoryStore.buyerInquiries[idx];
  },
  async deleteBuyerInquiry(id) {
    if (await useMongo()) {
      if (!mongoose13.isValidObjectId(id)) return false;
      const res = await BuyerInquiryModel.findByIdAndDelete(id);
      return Boolean(res);
    }
    const before = memoryStore.buyerInquiries.length;
    memoryStore.buyerInquiries = memoryStore.buyerInquiries.filter((i) => i.id !== id);
    return memoryStore.buyerInquiries.length < before;
  }
};

// server.ts
var __dirname = path.dirname(fileURLToPath(import.meta.url));
function asString(value, maxLen = 200) {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, maxLen);
}
function asNumber(value, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}
function isValidDateKey(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value);
}
function isValidRole(value) {
  return value === "admin" || value === "manager" || value === "viewer";
}
function isValidStatus(value) {
  return value === "pending" || value === "active" || value === "suspended";
}
var VALID_DEPARTMENTS = [
  "Cutting",
  "Sewing",
  "Finishing & Ironing",
  "Quality Assurance",
  "Merchandising",
  "Administration"
];
var VALID_SHIFTS = ["Day", "Night", "General"];
var VALID_WORKER_STATUS = ["Active", "On Leave", "Inactive"];
var VALID_CATEGORIES = [
  "Buyer Inspection",
  "Shipment Dispatch",
  "Line Target Review",
  "Compliance Audit",
  "Fabric In-House",
  "Staff Briefing",
  "Holiday"
];
var VALID_SCHEDULE_STATUS = ["Scheduled", "In Progress", "Completed"];
var VALID_ORDER_STATUS = [
  "Planned",
  "Cutting",
  "Sewing",
  "Finishing",
  "Ready to Ship"
];
var VALID_ATTENDANCE_STATUS = [
  "Present",
  "Absent",
  "Leave",
  "Weekly Off",
  "Holiday"
];
async function requireAuth(req, res, next) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      res.status(401).json({ error: "Authentication required." });
      return;
    }
    const token = authHeader.slice(7).trim();
    const payload = verifySessionToken(token);
    if (!payload) {
      res.status(401).json({ error: "Invalid or expired session token." });
      return;
    }
    const user = await repository.findUserById(payload.userId);
    if (!user || user.status !== "active") {
      res.status(403).json({ error: "Account is inactive or awaiting Admin approval." });
      return;
    }
    req.authUser = user;
    next();
  } catch (err) {
    console.error("Auth middleware error:", err);
    res.status(500).json({ error: "Authentication check failed." });
  }
}
function requireRole(allowedRoles) {
  return (req, res, next) => {
    if (!req.authUser) {
      res.status(401).json({ error: "Authentication required." });
      return;
    }
    if (!allowedRoles.includes(req.authUser.role)) {
      res.status(403).json({
        error: req.authUser.role === "manager" ? "Delete and user-administration actions are restricted strictly to Admin." : "Read-only Viewer accounts cannot modify factory records."
      });
      return;
    }
    next();
  };
}
var app = express();
app.set("trust proxy", 1);
app.use(express.json({ limit: "10mb" }));
var SAFE_LOCAL_ASSET_RE = /^\/(src\/assets\/images|assets\/aistudio)\/[a-zA-Z0-9._-]+$/;
var SAFE_DATA_IMAGE_RE = /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/;
function sanitizeImageInput(value) {
  if (typeof value !== "string") return void 0;
  const trimmed = value.trim();
  if (!trimmed) return void 0;
  if (SAFE_LOCAL_ASSET_RE.test(trimmed)) return trimmed;
  if (trimmed.length <= 4e6 && SAFE_DATA_IMAGE_RE.test(trimmed)) return trimmed;
  return void 0;
}
app.get("/api/overview", async (req, res) => {
  try {
    if (req.query.retry === "1") {
      repository.retryDatabaseConnection();
    }
    const todayKey = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
    const [hasAdmin, storageMode, schedules, orders, workers, todayAttendance, settings] = await Promise.all([
      repository.hasActiveAdmin(),
      repository.getStorageMode(),
      repository.listSchedules(),
      repository.listOrders(),
      repository.listWorkers(),
      repository.listAttendance({ dateKey: todayKey }),
      repository.getFactorySettings()
    ]);
    const totalTargetPcs = orders.reduce((sum, o) => sum + o.targetQty, 0);
    const totalCompletedPcs = orders.reduce((sum, o) => sum + o.completedQty, 0);
    const avgEfficiency = orders.length > 0 ? Math.round(orders.reduce((sum, o) => sum + o.efficiencyPct, 0) / orders.length) : 0;
    const pendingCvReviewCount = workers.filter(
      (w) => !w.photoUrl || !w.nidFrontPhoto || !w.nidBackPhoto
    ).length;
    const presentTodayCount = todayAttendance.filter((a) => a.status === "Present").length;
    res.json({
      hasAdmin,
      bootstrapPasscodeRequired: Boolean(process.env.ADMIN_BOOTSTRAP_PASSCODE?.trim()),
      storageMode,
      storageWarning: repository.getConnectionWarning(),
      settings,
      metrics: {
        totalWorkersCount: workers.length,
        activeWorkforceCount: workers.filter((w) => w.status === "Active").length,
        pendingCvReviewCount,
        presentTodayCount,
        todayLoggedCount: todayAttendance.length,
        activeOrdersCount: orders.length,
        totalTargetPcs,
        totalCompletedPcs,
        avgEfficiencyPct: avgEfficiency
      },
      schedules,
      orders: orders.map((o) => ({
        id: o.id,
        poNumber: o.poNumber,
        buyerName: o.buyerName,
        styleName: o.styleName,
        garmentType: o.garmentType,
        lineName: o.lineName,
        targetQty: o.targetQty,
        completedQty: o.completedQty,
        efficiencyPct: o.efficiencyPct,
        shipmentDate: o.shipmentDate,
        status: o.status
      }))
    });
  } catch (err) {
    console.error("Overview error:", err);
    res.status(500).json({ error: "Unable to load factory overview." });
  }
});
app.post("/api/auth/bootstrap-admin", async (req, res) => {
  try {
    const hasAdmin = await repository.hasActiveAdmin();
    if (hasAdmin) {
      res.status(409).json({ error: "Administrator account has already been claimed." });
      return;
    }
    const passcodeRequired = Boolean(process.env.ADMIN_BOOTSTRAP_PASSCODE?.trim());
    if (passcodeRequired) {
      const candidate = asString(req.body?.bootstrapPasscode, 128);
      if (!verifyAdminBootstrapPasscode(candidate)) {
        res.status(403).json({ error: "Invalid Administrator bootstrap passcode." });
        return;
      }
    }
    const username = asString(req.body?.username, 48).toLowerCase();
    const email = asString(req.body?.email, 120).toLowerCase();
    const fullName = asString(req.body?.fullName, 120);
    const password = typeof req.body?.password === "string" ? req.body.password : "";
    if (username.length < 3 || !email.includes("@") || fullName.length < 2 || password.length < 6) {
      res.status(400).json({
        error: "Provide a valid username (3+ chars), email, full name, and password (6+ chars)."
      });
      return;
    }
    const user = await repository.createUser({
      username,
      email,
      fullName,
      password,
      role: "admin",
      designation: "Factory Administrator",
      status: "active",
      approvedBy: "Initial Bootstrap"
    });
    const token = signSessionToken({ userId: user.id, username: user.username, role: user.role });
    res.status(201).json({
      token,
      user,
      permissions: getRolePermissions(user.role)
    });
  } catch (err) {
    if (err?.message === "USERNAME_OR_EMAIL_EXISTS") {
      res.status(409).json({ error: "Username or email already exists." });
      return;
    }
    console.error("Bootstrap admin error:", err);
    res.status(500).json({ error: "Failed to initialize Administrator account." });
  }
});
app.post("/api/auth/recover-admin", async (req, res) => {
  try {
    const passcodeConfigured = Boolean(process.env.ADMIN_BOOTSTRAP_PASSCODE?.trim());
    if (!passcodeConfigured) {
      res.status(403).json({
        error: "Admin recovery is disabled because ADMIN_BOOTSTRAP_PASSCODE is not set on the server."
      });
      return;
    }
    const candidate = asString(req.body?.bootstrapPasscode, 128);
    if (!verifyAdminBootstrapPasscode(candidate)) {
      res.status(403).json({ error: "Invalid Server Bootstrap Passcode." });
      return;
    }
    const username = asString(req.body?.username, 48).toLowerCase();
    const email = asString(req.body?.email, 120).toLowerCase();
    const fullName = asString(req.body?.fullName, 120);
    const password = typeof req.body?.password === "string" ? req.body.password : "";
    if (username.length < 3 || !email.includes("@") || fullName.length < 2 || password.length < 6) {
      res.status(400).json({
        error: "Provide a valid username (3+ chars), email, full name, and password (6+ chars)."
      });
      return;
    }
    const user = await repository.upsertAdminByPasscode({
      username,
      email,
      fullName,
      password
    });
    const token = signSessionToken({ userId: user.id, username: user.username, role: user.role });
    res.json({
      token,
      user,
      permissions: getRolePermissions(user.role)
    });
  } catch (err) {
    console.error("Recover admin error:", err);
    res.status(500).json({ error: "Failed to activate Administrator account." });
  }
});
app.post("/api/auth/login", async (req, res) => {
  try {
    const identifier = asString(req.body?.identifier, 120);
    const password = typeof req.body?.password === "string" ? req.body.password : "";
    if (!identifier || !password) {
      res.status(400).json({ error: "Username or email and password are required." });
      return;
    }
    const found = await repository.findUserByIdentifier(identifier);
    if (!found || !verifyPassword(password, found.passwordHash)) {
      res.status(401).json({ error: "Invalid credentials." });
      return;
    }
    if (found.status === "pending") {
      res.status(403).json({
        error: "Your account is pending approval by the Factory Administrator."
      });
      return;
    }
    if (found.status === "suspended") {
      res.status(403).json({ error: "This account has been suspended by the Administrator." });
      return;
    }
    const { passwordHash: _ignored, ...user } = found;
    const token = signSessionToken({ userId: user.id, username: user.username, role: user.role });
    res.json({
      token,
      user,
      permissions: getRolePermissions(user.role)
    });
  } catch (err) {
    console.error("Login error:", err);
    res.status(500).json({ error: "Sign-in failed." });
  }
});
app.post("/api/auth/request-access", async (req, res) => {
  try {
    const username = asString(req.body?.username, 48).toLowerCase();
    const email = asString(req.body?.email, 120).toLowerCase();
    const fullName = asString(req.body?.fullName, 120);
    const designation = asString(req.body?.designation, 100) || "Staff Applicant";
    const password = typeof req.body?.password === "string" ? req.body.password : "";
    if (username.length < 3 || !email.includes("@") || fullName.length < 2 || password.length < 6) {
      res.status(400).json({
        error: "Provide a valid username (3+ chars), email, full name, and password (6+ chars)."
      });
      return;
    }
    await repository.createUser({
      username,
      email,
      fullName,
      password,
      role: "viewer",
      designation,
      status: "pending"
    });
    res.status(201).json({
      message: "Access request submitted. An Administrator must approve your account and assign your role before sign-in."
    });
  } catch (err) {
    if (err?.message === "USERNAME_OR_EMAIL_EXISTS") {
      res.status(409).json({ error: "Username or email is already registered." });
      return;
    }
    console.error("Request access error:", err);
    res.status(500).json({ error: "Failed to submit access request." });
  }
});
app.get("/api/auth/me", requireAuth, async (req, res) => {
  const user = req.authUser;
  res.json({
    user,
    permissions: getRolePermissions(user.role)
  });
});
app.get("/api/users", requireAuth, requireRole(["admin"]), async (_req, res) => {
  try {
    const users = await repository.listUsers();
    res.json({ users });
  } catch (err) {
    console.error("List users error:", err);
    res.status(500).json({ error: "Failed to load user accounts." });
  }
});
app.post("/api/users", requireAuth, requireRole(["admin"]), async (req, res) => {
  try {
    const username = asString(req.body?.username, 48).toLowerCase();
    const email = asString(req.body?.email, 120).toLowerCase();
    const fullName = asString(req.body?.fullName, 120);
    const designation = asString(req.body?.designation, 100) || "Authorized Staff";
    const password = typeof req.body?.password === "string" ? req.body.password : "";
    const role = isValidRole(req.body?.role) ? req.body.role : "viewer";
    const status = isValidStatus(req.body?.status) ? req.body.status : "active";
    if (username.length < 3 || !email.includes("@") || fullName.length < 2 || password.length < 6) {
      res.status(400).json({
        error: "Provide a valid username (3+ chars), email, full name, and password (6+ chars)."
      });
      return;
    }
    const user = await repository.createUser({
      username,
      email,
      fullName,
      password,
      role,
      designation,
      status,
      approvedBy: req.authUser.username
    });
    res.status(201).json({ user });
  } catch (err) {
    if (err?.message === "USERNAME_OR_EMAIL_EXISTS") {
      res.status(409).json({ error: "Username or email already exists." });
      return;
    }
    console.error("Create user error:", err);
    res.status(500).json({ error: "Failed to create account." });
  }
});
app.patch("/api/users/:id", requireAuth, requireRole(["admin"]), async (req, res) => {
  try {
    const id = asString(req.params.id, 100);
    const patch = {};
    if (typeof req.body?.fullName === "string") patch.fullName = asString(req.body.fullName, 120);
    if (typeof req.body?.email === "string") patch.email = asString(req.body.email, 120);
    if (typeof req.body?.designation === "string") patch.designation = asString(req.body.designation, 100);
    if (isValidRole(req.body?.role)) patch.role = req.body.role;
    if (isValidStatus(req.body?.status)) patch.status = req.body.status;
    if (typeof req.body?.password === "string" && req.body.password.length >= 6) {
      patch.password = req.body.password;
    }
    patch.approvedBy = req.authUser.username;
    if (id === req.authUser.id && (patch.role && patch.role !== "admin" || patch.status && patch.status !== "active")) {
      res.status(400).json({ error: "You cannot demote or suspend your own active Admin account." });
      return;
    }
    const updated = await repository.updateUser(id, patch);
    if (!updated) {
      res.status(404).json({ error: "User account not found." });
      return;
    }
    res.json({ user: updated });
  } catch (err) {
    console.error("Update user error:", err);
    res.status(500).json({ error: "Failed to update account." });
  }
});
app.delete("/api/users/:id", requireAuth, requireRole(["admin"]), async (req, res) => {
  try {
    const id = asString(req.params.id, 100);
    if (id === req.authUser.id) {
      res.status(400).json({ error: "Cannot delete the currently signed-in Administrator." });
      return;
    }
    const deleted = await repository.deleteUser(id);
    if (!deleted) {
      res.status(404).json({ error: "User account not found." });
      return;
    }
    res.json({ deleted: true });
  } catch (err) {
    console.error("Delete user error:", err);
    res.status(500).json({ error: "Failed to delete user." });
  }
});
app.get("/api/workers", requireAuth, async (req, res) => {
  try {
    const search = asString(req.query.search, 120);
    const designation = asString(req.query.designation, 120);
    const salaryCategory = asString(req.query.salaryCategory, 60);
    const workers = await repository.listWorkers({ search, designation, salaryCategory });
    res.json({ workers });
  } catch (err) {
    console.error("List workers error:", err);
    res.status(500).json({ error: "Failed to load worker profiles." });
  }
});
app.post("/api/workers", requireAuth, requireRole(["admin", "manager"]), async (req, res) => {
  try {
    const employeeId = asString(req.body?.employeeId, 40);
    const fullName = asString(req.body?.fullName, 120);
    const designation = asString(req.body?.designation, 120);
    const salaryCategory = asString(req.body?.salaryCategory, 60) || "Category B";
    const department = VALID_DEPARTMENTS.includes(req.body?.department) ? req.body.department : "Sewing";
    const lineAssignment = asString(req.body?.lineAssignment, 60) || "Line A-01";
    const phone = asString(req.body?.phone, 40);
    const email = asString(req.body?.email, 120) || void 0;
    const address = asString(req.body?.address, 240);
    const nidNumber = asString(req.body?.nidNumber, 40);
    const joiningDate = asString(req.body?.joiningDate, 20);
    const experienceYears = Math.max(0, Math.min(60, asNumber(req.body?.experienceYears, 1)));
    const skills = Array.isArray(req.body?.skills) ? req.body.skills.map((s) => asString(s, 80)).filter(Boolean) : [];
    const certifications = Array.isArray(req.body?.certifications) ? req.body.certifications.map((c) => asString(c, 120)).filter(Boolean) : [];
    const education = asString(req.body?.education, 200) || "Secondary / Technical Training";
    const monthlyWageBdt = Math.max(0, asNumber(req.body?.monthlyWageBdt, 12500));
    const shift = VALID_SHIFTS.includes(req.body?.shift) ? req.body.shift : "Day";
    const status = VALID_WORKER_STATUS.includes(req.body?.status) ? req.body.status : "Active";
    const photoUrl = sanitizeImageInput(req.body?.photoUrl);
    const nidFrontPhoto = sanitizeImageInput(req.body?.nidFrontPhoto);
    const nidBackPhoto = sanitizeImageInput(req.body?.nidBackPhoto);
    const summary = asString(req.body?.summary, 1e3) || `${designation} at Halima Fashion Ltd.`;
    if (!employeeId || !fullName || !designation || !salaryCategory || !phone || !address || !nidNumber || !joiningDate) {
      res.status(400).json({
        error: "Employee ID, full name, designation, salary category, phone, NID number, address, and joining date are required."
      });
      return;
    }
    const worker = await repository.createWorker(
      {
        employeeId,
        fullName,
        designation,
        salaryCategory,
        department,
        lineAssignment,
        phone,
        email,
        address,
        nidNumber,
        joiningDate,
        experienceYears,
        skills,
        certifications,
        education,
        monthlyWageBdt,
        shift,
        status,
        photoUrl,
        nidFrontPhoto,
        nidBackPhoto,
        summary
      },
      req.authUser.username
    );
    res.status(201).json({ worker });
  } catch (err) {
    if (err?.message === "EMPLOYEE_ID_EXISTS") {
      res.status(409).json({ error: "Employee ID already exists." });
      return;
    }
    console.error("Create worker error:", err);
    res.status(500).json({ error: "Failed to create worker profile." });
  }
});
app.put("/api/workers/:id", requireAuth, requireRole(["admin", "manager"]), async (req, res) => {
  try {
    const id = asString(req.params.id, 100);
    const patch = {};
    if (typeof req.body?.fullName === "string") patch.fullName = asString(req.body.fullName, 120);
    if (typeof req.body?.designation === "string") patch.designation = asString(req.body.designation, 120);
    if (typeof req.body?.salaryCategory === "string") {
      patch.salaryCategory = asString(req.body.salaryCategory, 60) || "Category B";
    }
    if (VALID_DEPARTMENTS.includes(req.body?.department)) patch.department = req.body.department;
    if (typeof req.body?.lineAssignment === "string") patch.lineAssignment = asString(req.body.lineAssignment, 60);
    if (typeof req.body?.phone === "string") patch.phone = asString(req.body.phone, 40);
    if (typeof req.body?.email === "string") patch.email = asString(req.body.email, 120);
    if (typeof req.body?.address === "string") patch.address = asString(req.body.address, 240);
    if (typeof req.body?.nidNumber === "string") patch.nidNumber = asString(req.body.nidNumber, 40);
    if (typeof req.body?.joiningDate === "string") patch.joiningDate = asString(req.body.joiningDate, 20);
    if (req.body?.experienceYears !== void 0) {
      patch.experienceYears = Math.max(0, Math.min(60, asNumber(req.body.experienceYears, 0)));
    }
    if (Array.isArray(req.body?.skills)) {
      patch.skills = req.body.skills.map((s) => asString(s, 80)).filter(Boolean);
    }
    if (Array.isArray(req.body?.certifications)) {
      patch.certifications = req.body.certifications.map((c) => asString(c, 120)).filter(Boolean);
    }
    if (typeof req.body?.education === "string") patch.education = asString(req.body.education, 200);
    if (req.body?.monthlyWageBdt !== void 0) {
      patch.monthlyWageBdt = Math.max(0, asNumber(req.body.monthlyWageBdt, 0));
    }
    if (VALID_SHIFTS.includes(req.body?.shift)) patch.shift = req.body.shift;
    if (VALID_WORKER_STATUS.includes(req.body?.status)) patch.status = req.body.status;
    if (req.body?.photoUrl !== void 0) {
      patch.photoUrl = sanitizeImageInput(req.body.photoUrl) ?? "";
    }
    if (req.body?.nidFrontPhoto !== void 0) {
      patch.nidFrontPhoto = sanitizeImageInput(req.body.nidFrontPhoto) ?? "";
    }
    if (req.body?.nidBackPhoto !== void 0) {
      patch.nidBackPhoto = sanitizeImageInput(req.body.nidBackPhoto) ?? "";
    }
    if (typeof req.body?.summary === "string") patch.summary = asString(req.body.summary, 1e3);
    const updated = await repository.updateWorker(id, patch, req.authUser.username);
    if (!updated) {
      res.status(404).json({ error: "Worker profile not found." });
      return;
    }
    res.json({ worker: updated });
  } catch (err) {
    console.error("Update worker error:", err);
    res.status(500).json({ error: "Failed to update worker profile." });
  }
});
app.delete("/api/workers/:id", requireAuth, requireRole(["admin"]), async (req, res) => {
  try {
    const deleted = await repository.deleteWorker(asString(req.params.id, 100));
    if (!deleted) {
      res.status(404).json({ error: "Worker profile not found." });
      return;
    }
    res.json({ deleted: true });
  } catch (err) {
    console.error("Delete worker error:", err);
    res.status(500).json({ error: "Failed to delete worker profile." });
  }
});
app.get("/api/schedules", async (_req, res) => {
  try {
    const schedules = await repository.listSchedules();
    res.json({ schedules });
  } catch (err) {
    console.error("List schedules error:", err);
    res.status(500).json({ error: "Failed to load calendar schedules." });
  }
});
app.post("/api/schedules", requireAuth, requireRole(["admin", "manager"]), async (req, res) => {
  try {
    const title = asString(req.body?.title, 160);
    const category = VALID_CATEGORIES.includes(req.body?.category) ? req.body.category : "Line Target Review";
    const dateKey = asString(req.body?.dateKey, 20);
    const startTime = asString(req.body?.startTime, 16) || "09:00";
    const endTime = asString(req.body?.endTime, 16) || "11:00";
    const lineOrBuyer = asString(req.body?.lineOrBuyer, 120);
    const quantityPcs = req.body?.quantityPcs !== void 0 && req.body?.quantityPcs !== "" ? Math.max(0, asNumber(req.body.quantityPcs, 0)) : void 0;
    const assignedLead = asString(req.body?.assignedLead, 120) || "MD. NILOY ISLAM";
    const notes = asString(req.body?.notes, 800);
    const status = VALID_SCHEDULE_STATUS.includes(req.body?.status) ? req.body.status : "Scheduled";
    if (!title || !isValidDateKey(dateKey) || !lineOrBuyer) {
      res.status(400).json({ error: "Title, valid YYYY-MM-DD date, and line/buyer are required." });
      return;
    }
    const schedule = await repository.createSchedule(
      {
        title,
        category,
        dateKey,
        startTime,
        endTime,
        lineOrBuyer,
        quantityPcs,
        assignedLead,
        notes,
        status
      },
      req.authUser.username
    );
    res.status(201).json({ schedule });
  } catch (err) {
    console.error("Create schedule error:", err);
    res.status(500).json({ error: "Failed to create calendar schedule." });
  }
});
app.put("/api/schedules/:id", requireAuth, requireRole(["admin", "manager"]), async (req, res) => {
  try {
    const id = asString(req.params.id, 100);
    const patch = {};
    if (typeof req.body?.title === "string") patch.title = asString(req.body.title, 160);
    if (VALID_CATEGORIES.includes(req.body?.category)) patch.category = req.body.category;
    if (typeof req.body?.dateKey === "string" && isValidDateKey(req.body.dateKey)) {
      patch.dateKey = req.body.dateKey;
    }
    if (typeof req.body?.startTime === "string") patch.startTime = asString(req.body.startTime, 16);
    if (typeof req.body?.endTime === "string") patch.endTime = asString(req.body.endTime, 16);
    if (typeof req.body?.lineOrBuyer === "string") patch.lineOrBuyer = asString(req.body.lineOrBuyer, 120);
    if (req.body?.quantityPcs !== void 0) {
      patch.quantityPcs = req.body.quantityPcs === "" ? void 0 : Math.max(0, asNumber(req.body.quantityPcs, 0));
    }
    if (typeof req.body?.assignedLead === "string") patch.assignedLead = asString(req.body.assignedLead, 120);
    if (typeof req.body?.notes === "string") patch.notes = asString(req.body.notes, 800);
    if (VALID_SCHEDULE_STATUS.includes(req.body?.status)) patch.status = req.body.status;
    const updated = await repository.updateSchedule(id, patch, req.authUser.username);
    if (!updated) {
      res.status(404).json({ error: "Schedule event not found." });
      return;
    }
    res.json({ schedule: updated });
  } catch (err) {
    console.error("Update schedule error:", err);
    res.status(500).json({ error: "Failed to update schedule event." });
  }
});
app.delete("/api/schedules/:id", requireAuth, requireRole(["admin"]), async (req, res) => {
  try {
    const deleted = await repository.deleteSchedule(asString(req.params.id, 100));
    if (!deleted) {
      res.status(404).json({ error: "Schedule event not found." });
      return;
    }
    res.json({ deleted: true });
  } catch (err) {
    console.error("Delete schedule error:", err);
    res.status(500).json({ error: "Failed to delete schedule event." });
  }
});
app.get("/api/orders", requireAuth, async (_req, res) => {
  try {
    const orders = await repository.listOrders();
    res.json({ orders });
  } catch (err) {
    console.error("List orders error:", err);
    res.status(500).json({ error: "Failed to load production orders." });
  }
});
app.post("/api/orders", requireAuth, requireRole(["admin", "manager"]), async (req, res) => {
  try {
    const poNumber = asString(req.body?.poNumber, 40);
    const buyerName = asString(req.body?.buyerName, 120);
    const styleName = asString(req.body?.styleName, 140);
    const garmentType = asString(req.body?.garmentType, 100);
    const lineName = asString(req.body?.lineName, 60);
    const targetQty = Math.max(1, asNumber(req.body?.targetQty, 1e3));
    const completedQty = Math.max(0, asNumber(req.body?.completedQty, 0));
    const efficiencyPct = Math.max(0, Math.min(150, asNumber(req.body?.efficiencyPct, 80)));
    const shipmentDate = asString(req.body?.shipmentDate, 20);
    const status = VALID_ORDER_STATUS.includes(req.body?.status) ? req.body.status : "Planned";
    const merchandiser = asString(req.body?.merchandiser, 120) || "MD. NILOY ISLAM";
    const notes = asString(req.body?.notes, 800);
    if (!poNumber || !buyerName || !styleName || !garmentType || !lineName || !isValidDateKey(shipmentDate)) {
      res.status(400).json({
        error: "PO number, buyer, style, garment type, line name, and valid shipment date are required."
      });
      return;
    }
    const order = await repository.createOrder(
      {
        poNumber,
        buyerName,
        styleName,
        garmentType,
        lineName,
        targetQty,
        completedQty,
        efficiencyPct,
        shipmentDate,
        status,
        merchandiser,
        notes
      },
      req.authUser.username
    );
    res.status(201).json({ order });
  } catch (err) {
    if (err?.message === "PO_NUMBER_EXISTS") {
      res.status(409).json({ error: "PO Number already exists." });
      return;
    }
    console.error("Create order error:", err);
    res.status(500).json({ error: "Failed to create production order." });
  }
});
app.put("/api/orders/:id", requireAuth, requireRole(["admin", "manager"]), async (req, res) => {
  try {
    const id = asString(req.params.id, 100);
    const patch = {};
    if (typeof req.body?.buyerName === "string") patch.buyerName = asString(req.body.buyerName, 120);
    if (typeof req.body?.styleName === "string") patch.styleName = asString(req.body.styleName, 140);
    if (typeof req.body?.garmentType === "string") patch.garmentType = asString(req.body.garmentType, 100);
    if (typeof req.body?.lineName === "string") patch.lineName = asString(req.body.lineName, 60);
    if (req.body?.targetQty !== void 0) patch.targetQty = Math.max(1, asNumber(req.body.targetQty, 1));
    if (req.body?.completedQty !== void 0) patch.completedQty = Math.max(0, asNumber(req.body.completedQty, 0));
    if (req.body?.efficiencyPct !== void 0) {
      patch.efficiencyPct = Math.max(0, Math.min(150, asNumber(req.body.efficiencyPct, 80)));
    }
    if (typeof req.body?.shipmentDate === "string" && isValidDateKey(req.body.shipmentDate)) {
      patch.shipmentDate = req.body.shipmentDate;
    }
    if (VALID_ORDER_STATUS.includes(req.body?.status)) patch.status = req.body.status;
    if (typeof req.body?.merchandiser === "string") patch.merchandiser = asString(req.body.merchandiser, 120);
    if (typeof req.body?.notes === "string") patch.notes = asString(req.body.notes, 800);
    const updated = await repository.updateOrder(id, patch, req.authUser.username);
    if (!updated) {
      res.status(404).json({ error: "Production order not found." });
      return;
    }
    res.json({ order: updated });
  } catch (err) {
    console.error("Update order error:", err);
    res.status(500).json({ error: "Failed to update production order." });
  }
});
app.delete("/api/orders/:id", requireAuth, requireRole(["admin"]), async (req, res) => {
  try {
    const deleted = await repository.deleteOrder(asString(req.params.id, 100));
    if (!deleted) {
      res.status(404).json({ error: "Production order not found." });
      return;
    }
    res.json({ deleted: true });
  } catch (err) {
    console.error("Delete order error:", err);
    res.status(500).json({ error: "Failed to delete production order." });
  }
});
app.get("/api/attendance", requireAuth, async (req, res) => {
  try {
    const monthKey = asString(req.query.monthKey, 10);
    const dateKey = asString(req.query.dateKey, 12);
    const workerId = asString(req.query.workerId, 100);
    const records = await repository.listAttendance({
      monthKey: /^\d{4}-\d{2}$/.test(monthKey) ? monthKey : void 0,
      dateKey: isValidDateKey(dateKey) ? dateKey : void 0,
      workerId: workerId || void 0
    });
    res.json({ records });
  } catch (err) {
    console.error("List attendance error:", err);
    res.status(500).json({ error: "Failed to load attendance records." });
  }
});
app.post("/api/attendance", requireAuth, requireRole(["admin", "manager"]), async (req, res) => {
  try {
    const workerId = asString(req.body?.workerId, 100);
    const employeeId = asString(req.body?.employeeId, 40);
    const workerName = asString(req.body?.workerName, 120);
    const designation = asString(req.body?.designation, 120) || "Operator";
    const salaryCategory = asString(req.body?.salaryCategory, 60) || "Category C";
    const dateKey = asString(req.body?.dateKey, 20);
    const status = VALID_ATTENDANCE_STATUS.includes(req.body?.status) ? req.body.status : "Present";
    const overtimeHours = status === "Present" || status === "Weekly Off" || status === "Holiday" ? Math.max(0, Math.min(16, asNumber(req.body?.overtimeHours, 0))) : 0;
    const notes = asString(req.body?.notes, 400);
    if (!workerId || !employeeId || !workerName || !isValidDateKey(dateKey)) {
      res.status(400).json({ error: "Worker details and valid YYYY-MM-DD date are required." });
      return;
    }
    const record = await repository.upsertAttendance(
      {
        workerId,
        employeeId,
        workerName,
        designation,
        salaryCategory,
        dateKey,
        monthKey: dateKey.slice(0, 7),
        status,
        overtimeHours,
        notes
      },
      req.authUser.username
    );
    res.status(201).json({ record });
  } catch (err) {
    console.error("Upsert attendance error:", err);
    res.status(500).json({ error: "Failed to save attendance record." });
  }
});
app.post("/api/attendance/bulk", requireAuth, requireRole(["admin", "manager"]), async (req, res) => {
  try {
    const entries = Array.isArray(req.body?.entries) ? req.body.entries : [];
    if (entries.length === 0 || entries.length > 500) {
      res.status(400).json({ error: "Provide between 1 and 500 attendance entries." });
      return;
    }
    const saved = [];
    for (const item of entries) {
      const workerId = asString(item?.workerId, 100);
      const employeeId = asString(item?.employeeId, 40);
      const workerName = asString(item?.workerName, 120);
      const designation = asString(item?.designation, 120) || "Operator";
      const salaryCategory = asString(item?.salaryCategory, 60) || "Category C";
      const dateKey = asString(item?.dateKey, 20);
      const status = VALID_ATTENDANCE_STATUS.includes(item?.status) ? item.status : "Present";
      const overtimeHours = status === "Present" || status === "Weekly Off" || status === "Holiday" ? Math.max(0, Math.min(16, asNumber(item?.overtimeHours, 0))) : 0;
      const notes = asString(item?.notes, 400);
      if (!workerId || !employeeId || !workerName || !isValidDateKey(dateKey)) {
        continue;
      }
      const rec = await repository.upsertAttendance(
        {
          workerId,
          employeeId,
          workerName,
          designation,
          salaryCategory,
          dateKey,
          monthKey: dateKey.slice(0, 7),
          status,
          overtimeHours,
          notes
        },
        req.authUser.username
      );
      saved.push(rec);
    }
    res.status(201).json({ records: saved });
  } catch (err) {
    console.error("Bulk upsert attendance error:", err);
    res.status(500).json({ error: "Failed to save daily attendance sheet." });
  }
});
app.put("/api/attendance/:id", requireAuth, requireRole(["admin", "manager"]), async (req, res) => {
  try {
    const id = asString(req.params.id, 100);
    const patch = {};
    if (VALID_ATTENDANCE_STATUS.includes(req.body?.status)) {
      patch.status = req.body.status;
    }
    if (req.body?.overtimeHours !== void 0) {
      patch.overtimeHours = Math.max(0, Math.min(16, asNumber(req.body.overtimeHours, 0)));
    }
    if (typeof req.body?.notes === "string") {
      patch.notes = asString(req.body.notes, 400);
    }
    if (patch.status === "Absent" || patch.status === "Leave") {
      patch.overtimeHours = 0;
    }
    const updated = await repository.updateAttendanceById(id, patch, req.authUser.username);
    if (!updated) {
      res.status(404).json({ error: "Attendance record not found." });
      return;
    }
    res.json({ record: updated });
  } catch (err) {
    console.error("Update attendance error:", err);
    res.status(500).json({ error: "Failed to update attendance record." });
  }
});
app.delete("/api/attendance/:id", requireAuth, requireRole(["admin"]), async (req, res) => {
  try {
    const deleted = await repository.deleteAttendance(asString(req.params.id, 100));
    if (!deleted) {
      res.status(404).json({ error: "Attendance record not found." });
      return;
    }
    res.json({ deleted: true });
  } catch (err) {
    console.error("Delete attendance error:", err);
    res.status(500).json({ error: "Failed to delete attendance record." });
  }
});
app.get("/api/accounting", requireAuth, async (req, res) => {
  try {
    const dateKey = asString(req.query.dateKey, 12);
    const monthKey = asString(req.query.monthKey, 10);
    const yearRaw = asString(req.query.year, 6);
    const parsedYear = /^\d{4}$/.test(yearRaw) ? Number(yearRaw) : void 0;
    const typeRaw = asString(req.query.type, 16);
    const type = typeRaw === "income" || typeRaw === "expense" ? typeRaw : void 0;
    const category = asString(req.query.category, 100);
    const search = asString(req.query.search, 120);
    const entries = await repository.listAccountingEntries({
      dateKey: isValidDateKey(dateKey) ? dateKey : void 0,
      monthKey: /^\d{4}-\d{2}$/.test(monthKey) ? monthKey : void 0,
      year: parsedYear,
      type,
      category: category || void 0,
      search: search || void 0
    });
    const totalIncomeBdt = entries.filter((e) => e.type === "income").reduce((sum, e) => sum + e.amountBdt, 0);
    const totalExpenseBdt = entries.filter((e) => e.type === "expense").reduce((sum, e) => sum + e.amountBdt, 0);
    res.json({
      entries,
      summary: {
        totalIncomeBdt,
        totalExpenseBdt,
        netBalanceBdt: totalIncomeBdt - totalExpenseBdt
      }
    });
  } catch (err) {
    console.error("List accounting error:", err);
    res.status(500).json({ error: "Failed to load company accounting ledger." });
  }
});
app.post("/api/accounting", requireAuth, requireRole(["admin", "manager"]), async (req, res) => {
  try {
    const type = req.body?.type === "expense" ? "expense" : "income";
    const dateKey = asString(req.body?.dateKey, 20);
    const title = asString(req.body?.title, 180);
    const category = asString(req.body?.category, 100);
    const amountBdt = Math.max(0, asNumber(req.body?.amountBdt, 0));
    const notes = asString(req.body?.notes, 600);
    if (!isValidDateKey(dateKey) || !title || !category || amountBdt <= 0) {
      res.status(400).json({
        error: "Valid YYYY-MM-DD date, description/title, category, and positive amount are required."
      });
      return;
    }
    const entry = await repository.createAccountingEntry(
      {
        type,
        dateKey,
        monthKey: dateKey.slice(0, 7),
        year: Number(dateKey.slice(0, 4)),
        title,
        category,
        amountBdt,
        notes
      },
      req.authUser.username
    );
    res.status(201).json({ entry });
  } catch (err) {
    console.error("Create accounting error:", err);
    res.status(500).json({ error: "Failed to save accounting entry." });
  }
});
app.put("/api/accounting/:id", requireAuth, requireRole(["admin", "manager"]), async (req, res) => {
  try {
    const id = asString(req.params.id, 100);
    const patch = {};
    if (req.body?.type === "income" || req.body?.type === "expense") {
      patch.type = req.body.type;
    }
    if (typeof req.body?.dateKey === "string" && isValidDateKey(req.body.dateKey)) {
      patch.dateKey = req.body.dateKey;
      patch.monthKey = req.body.dateKey.slice(0, 7);
      patch.year = Number(req.body.dateKey.slice(0, 4));
    }
    if (typeof req.body?.title === "string" && req.body.title.trim()) {
      patch.title = asString(req.body.title, 180);
    }
    if (typeof req.body?.category === "string" && req.body.category.trim()) {
      patch.category = asString(req.body.category, 100);
    }
    if (req.body?.amountBdt !== void 0) {
      const amt = asNumber(req.body.amountBdt, -1);
      if (amt <= 0) {
        res.status(400).json({ error: "Amount must be greater than zero." });
        return;
      }
      patch.amountBdt = amt;
    }
    if (typeof req.body?.notes === "string") {
      patch.notes = asString(req.body.notes, 600);
    }
    const updated = await repository.updateAccountingEntry(id, patch, req.authUser.username);
    if (!updated) {
      res.status(404).json({ error: "Accounting entry not found." });
      return;
    }
    res.json({ entry: updated });
  } catch (err) {
    console.error("Update accounting error:", err);
    res.status(500).json({ error: "Failed to update accounting entry." });
  }
});
app.delete("/api/accounting/:id", requireAuth, requireRole(["admin"]), async (req, res) => {
  try {
    const deleted = await repository.deleteAccountingEntry(asString(req.params.id, 100));
    if (!deleted) {
      res.status(404).json({ error: "Accounting entry not found." });
      return;
    }
    res.json({ deleted: true });
  } catch (err) {
    console.error("Delete accounting error:", err);
    res.status(500).json({ error: "Failed to delete accounting entry." });
  }
});
app.get("/api/settings", async (_req, res) => {
  try {
    const settings = await repository.getFactorySettings();
    res.json({ settings });
  } catch (err) {
    console.error("Get factory settings error:", err);
    res.status(500).json({ error: "Failed to load factory settings." });
  }
});
app.put("/api/settings", requireAuth, requireRole(["admin"]), async (req, res) => {
  try {
    const patch = {};
    if (typeof req.body?.companyName === "string" && req.body.companyName.trim()) {
      patch.companyName = asString(req.body.companyName, 140);
    }
    if (typeof req.body?.tagline === "string") patch.tagline = asString(req.body.tagline, 160);
    if (typeof req.body?.managerName === "string" && req.body.managerName.trim()) {
      patch.managerName = asString(req.body.managerName, 120);
    }
    if (typeof req.body?.managerTitle === "string") {
      patch.managerTitle = asString(req.body.managerTitle, 80);
    }
    if (Array.isArray(req.body?.phones)) {
      patch.phones = req.body.phones.map((p) => asString(p, 40)).filter(Boolean);
    }
    if (typeof req.body?.whatsappNumber === "string") {
      patch.whatsappNumber = asString(req.body.whatsappNumber, 40);
    }
    if (typeof req.body?.email === "string" && req.body.email.trim()) {
      patch.email = asString(req.body.email, 120);
    }
    if (typeof req.body?.address === "string" && req.body.address.trim()) {
      patch.address = asString(req.body.address, 220);
    }
    if (typeof req.body?.country === "string") patch.country = asString(req.body.country, 80);
    if (typeof req.body?.operatingHours === "string") {
      patch.operatingHours = asString(req.body.operatingHours, 140);
    }
    if (req.body?.standardShiftHours !== void 0) {
      patch.standardShiftHours = Math.max(1, Math.min(16, asNumber(req.body.standardShiftHours, 8)));
    }
    if (req.body?.overtimeMultiplier !== void 0) {
      patch.overtimeMultiplier = Math.max(1, Math.min(5, asNumber(req.body.overtimeMultiplier, 2)));
    }
    if (typeof req.body?.weeklyOffDay === "string") {
      patch.weeklyOffDay = asString(req.body.weeklyOffDay, 40);
    }
    if (Array.isArray(req.body?.designations)) {
      const cleaned = req.body.designations.map((d) => asString(d, 80)).filter(Boolean);
      if (cleaned.length > 0) patch.designations = cleaned;
    }
    if (Array.isArray(req.body?.salaryCategories)) {
      const cleaned = req.body.salaryCategories.map((c) => asString(c, 60)).filter(Boolean);
      if (cleaned.length > 0) patch.salaryCategories = cleaned;
    }
    const updated = await repository.updateFactorySettings(patch, req.authUser.username);
    res.json({ settings: updated });
  } catch (err) {
    console.error("Update factory settings error:", err);
    res.status(500).json({ error: "Failed to save factory settings." });
  }
});
var VALID_QUALITY_STATUS = ["Passed", "Rework Required", "Hold"];
app.get("/api/quality-logs", requireAuth, async (_req, res) => {
  try {
    const logs = await repository.listQualityLogs();
    res.json({ logs });
  } catch (err) {
    console.error("List quality logs error:", err);
    res.status(500).json({ error: "Failed to load quality inspection logs." });
  }
});
app.post("/api/quality-logs", requireAuth, requireRole(["admin", "manager"]), async (req, res) => {
  try {
    const dateKey = asString(req.body?.dateKey, 20);
    const poNumber = asString(req.body?.poNumber, 60);
    const buyerName = asString(req.body?.buyerName, 120);
    const lineName = asString(req.body?.lineName, 60);
    const inspectedQty = Math.max(1, asNumber(req.body?.inspectedQty, 0));
    const passedQty = Math.max(0, asNumber(req.body?.passedQty, 0));
    const defectQty = Math.max(0, asNumber(req.body?.defectQty, 0));
    const defectType = asString(req.body?.defectType, 140) || "None";
    const inspectorName = asString(req.body?.inspectorName, 120);
    const status = VALID_QUALITY_STATUS.includes(req.body?.status) ? req.body.status : "Passed";
    const notes = asString(req.body?.notes, 600);
    if (!isValidDateKey(dateKey) || !poNumber || !buyerName || !lineName || !inspectorName) {
      res.status(400).json({
        error: "Valid YYYY-MM-DD date, PO number, buyer, line, and inspector name are required."
      });
      return;
    }
    const log = await repository.createQualityLog(
      {
        dateKey,
        poNumber,
        buyerName,
        lineName,
        inspectedQty,
        passedQty,
        defectQty,
        defectType,
        inspectorName,
        status,
        notes
      },
      req.authUser.username
    );
    res.status(201).json({ log });
  } catch (err) {
    console.error("Create quality log error:", err);
    res.status(500).json({ error: "Failed to create quality inspection log." });
  }
});
app.put("/api/quality-logs/:id", requireAuth, requireRole(["admin", "manager"]), async (req, res) => {
  try {
    const id = asString(req.params.id, 100);
    const patch = {};
    if (typeof req.body?.dateKey === "string" && isValidDateKey(req.body.dateKey)) {
      patch.dateKey = req.body.dateKey;
    }
    if (typeof req.body?.poNumber === "string") patch.poNumber = asString(req.body.poNumber, 60);
    if (typeof req.body?.buyerName === "string") patch.buyerName = asString(req.body.buyerName, 120);
    if (typeof req.body?.lineName === "string") patch.lineName = asString(req.body.lineName, 60);
    if (req.body?.inspectedQty !== void 0) {
      patch.inspectedQty = Math.max(1, asNumber(req.body.inspectedQty, 1));
    }
    if (req.body?.passedQty !== void 0) {
      patch.passedQty = Math.max(0, asNumber(req.body.passedQty, 0));
    }
    if (req.body?.defectQty !== void 0) {
      patch.defectQty = Math.max(0, asNumber(req.body.defectQty, 0));
    }
    if (typeof req.body?.defectType === "string") patch.defectType = asString(req.body.defectType, 140);
    if (typeof req.body?.inspectorName === "string") {
      patch.inspectorName = asString(req.body.inspectorName, 120);
    }
    if (VALID_QUALITY_STATUS.includes(req.body?.status)) patch.status = req.body.status;
    if (typeof req.body?.notes === "string") patch.notes = asString(req.body.notes, 600);
    const updated = await repository.updateQualityLog(id, patch, req.authUser.username);
    if (!updated) {
      res.status(404).json({ error: "Quality log not found." });
      return;
    }
    res.json({ log: updated });
  } catch (err) {
    console.error("Update quality log error:", err);
    res.status(500).json({ error: "Failed to update quality inspection log." });
  }
});
app.delete("/api/quality-logs/:id", requireAuth, requireRole(["admin"]), async (req, res) => {
  try {
    const deleted = await repository.deleteQualityLog(asString(req.params.id, 100));
    if (!deleted) {
      res.status(404).json({ error: "Quality log not found." });
      return;
    }
    res.json({ deleted: true });
  } catch (err) {
    console.error("Delete quality log error:", err);
    res.status(500).json({ error: "Failed to delete quality inspection log." });
  }
});
app.get("/api/owners", async (_req, res) => {
  try {
    const owners = await repository.listOwners();
    res.json({ owners });
  } catch (err) {
    console.error("List owners error:", err);
    res.status(500).json({ error: "Failed to load company owners." });
  }
});
app.post("/api/owners", requireAuth, requireRole(["admin"]), async (req, res) => {
  try {
    const fullName = asString(req.body?.fullName, 140);
    const title = asString(req.body?.title, 120);
    const phone = asString(req.body?.phone, 60);
    const email = asString(req.body?.email, 120);
    const whatsapp = asString(req.body?.whatsapp, 60);
    const photoUrl = sanitizeImageInput(req.body?.photoUrl);
    const bio = asString(req.body?.bio, 5e3);
    const highlights = asString(req.body?.highlights, 2e3);
    const orderIndex = asNumber(req.body?.orderIndex, 0);
    const status = req.body?.status === "Honorary" || req.body?.status === "Advisor" ? req.body.status : "Active";
    if (!fullName || !title || !bio) {
      res.status(400).json({ error: "Full name, title/designation, and bio-data are required." });
      return;
    }
    const owner = await repository.createOwner(
      {
        fullName,
        title,
        phone: phone || void 0,
        email: email || void 0,
        whatsapp: whatsapp || void 0,
        photoUrl,
        bio,
        highlights: highlights || void 0,
        orderIndex,
        status
      },
      req.authUser.username
    );
    res.status(201).json({ owner });
  } catch (err) {
    console.error("Create owner error:", err);
    res.status(500).json({ error: "Failed to register owner bio-data." });
  }
});
app.put("/api/owners/:id", requireAuth, requireRole(["admin"]), async (req, res) => {
  try {
    const id = asString(req.params.id, 100);
    const patch = {};
    if (typeof req.body?.fullName === "string") patch.fullName = asString(req.body.fullName, 140);
    if (typeof req.body?.title === "string") patch.title = asString(req.body.title, 120);
    if (typeof req.body?.phone === "string") patch.phone = asString(req.body.phone, 60);
    if (typeof req.body?.email === "string") patch.email = asString(req.body.email, 120);
    if (typeof req.body?.whatsapp === "string") patch.whatsapp = asString(req.body.whatsapp, 60);
    if (req.body?.photoUrl !== void 0) patch.photoUrl = sanitizeImageInput(req.body.photoUrl) || "";
    if (typeof req.body?.bio === "string") patch.bio = asString(req.body.bio, 5e3);
    if (typeof req.body?.highlights === "string") patch.highlights = asString(req.body.highlights, 2e3);
    if (req.body?.orderIndex !== void 0) patch.orderIndex = asNumber(req.body.orderIndex, 0);
    if (["Active", "Honorary", "Advisor"].includes(req.body?.status)) patch.status = req.body.status;
    const updated = await repository.updateOwner(id, patch, req.authUser.username);
    if (!updated) {
      res.status(404).json({ error: "Owner profile not found." });
      return;
    }
    res.json({ owner: updated });
  } catch (err) {
    console.error("Update owner error:", err);
    res.status(500).json({ error: "Failed to update owner profile." });
  }
});
app.delete("/api/owners/:id", requireAuth, requireRole(["admin"]), async (req, res) => {
  try {
    const deleted = await repository.deleteOwner(asString(req.params.id, 100));
    if (!deleted) {
      res.status(404).json({ error: "Owner profile not found." });
      return;
    }
    res.json({ deleted: true });
  } catch (err) {
    console.error("Delete owner error:", err);
    res.status(500).json({ error: "Failed to delete owner profile." });
  }
});
var VALID_FEED_CATEGORIES = [
  "operator_spotlight",
  "owner_update",
  "milestone",
  "operational_notice",
  "factory_news"
];
app.get("/api/feed-posts", async (req, res) => {
  try {
    const category = typeof req.query.category === "string" ? req.query.category : void 0;
    const posts = await repository.listFeedPosts(category);
    res.json({ posts });
  } catch (err) {
    console.error("List feed posts error:", err);
    res.status(500).json({ error: "Failed to load factory feed posts." });
  }
});
app.post("/api/feed-posts", requireAuth, requireRole(["admin"]), async (req, res) => {
  try {
    const category = VALID_FEED_CATEGORIES.includes(req.body?.category) ? req.body.category : "factory_news";
    const title = asString(req.body?.title, 200);
    const content = asString(req.body?.content, 8e3);
    const photoUrl = sanitizeImageInput(req.body?.photoUrl);
    const caption = asString(req.body?.caption, 400);
    const workerName = asString(req.body?.workerName, 120);
    const workerDesignation = asString(req.body?.workerDesignation, 100);
    const workerPhotoUrl = sanitizeImageInput(req.body?.workerPhotoUrl);
    const badge = asString(req.body?.badge, 100);
    if (!title || !content) {
      res.status(400).json({ error: "Post title and story content are required." });
      return;
    }
    const post = await repository.createFeedPost(
      {
        category,
        title,
        content,
        photoUrl,
        caption: caption || void 0,
        workerName: workerName || void 0,
        workerDesignation: workerDesignation || void 0,
        workerPhotoUrl: workerPhotoUrl || void 0,
        badge: badge || void 0,
        likesCount: 0,
        authorName: req.authUser.fullName,
        authorRole: req.authUser.role === "admin" ? "Executive Admin" : "Factory Management"
      },
      req.authUser.username
    );
    res.status(201).json({ post });
  } catch (err) {
    console.error("Create feed post error:", err);
    res.status(500).json({ error: "Failed to publish factory feed post." });
  }
});
app.put("/api/feed-posts/:id", requireAuth, requireRole(["admin"]), async (req, res) => {
  try {
    const id = asString(req.params.id, 100);
    const patch = {};
    if (VALID_FEED_CATEGORIES.includes(req.body?.category)) patch.category = req.body.category;
    if (typeof req.body?.title === "string") patch.title = asString(req.body.title, 200);
    if (typeof req.body?.content === "string") patch.content = asString(req.body.content, 8e3);
    if (req.body?.photoUrl !== void 0) patch.photoUrl = sanitizeImageInput(req.body.photoUrl) || "";
    if (typeof req.body?.caption === "string") patch.caption = asString(req.body.caption, 400);
    if (typeof req.body?.workerName === "string") patch.workerName = asString(req.body.workerName, 120);
    if (typeof req.body?.workerDesignation === "string") {
      patch.workerDesignation = asString(req.body.workerDesignation, 100);
    }
    if (req.body?.workerPhotoUrl !== void 0) {
      patch.workerPhotoUrl = sanitizeImageInput(req.body.workerPhotoUrl) || "";
    }
    if (typeof req.body?.badge === "string") patch.badge = asString(req.body.badge, 100);
    const updated = await repository.updateFeedPost(id, patch, req.authUser.username);
    if (!updated) {
      res.status(404).json({ error: "Feed post not found." });
      return;
    }
    res.json({ post: updated });
  } catch (err) {
    console.error("Update feed post error:", err);
    res.status(500).json({ error: "Failed to update feed post." });
  }
});
app.delete("/api/feed-posts/:id", requireAuth, requireRole(["admin"]), async (req, res) => {
  try {
    const deleted = await repository.deleteFeedPost(asString(req.params.id, 100));
    if (!deleted) {
      res.status(404).json({ error: "Feed post not found." });
      return;
    }
    res.json({ deleted: true });
  } catch (err) {
    console.error("Delete feed post error:", err);
    res.status(500).json({ error: "Failed to delete feed post." });
  }
});
app.post("/api/feed-posts/:id/like", async (req, res) => {
  try {
    const likesCount = await repository.likeFeedPost(asString(req.params.id, 100));
    if (likesCount === null) {
      res.status(404).json({ error: "Feed post not found." });
      return;
    }
    res.json({ likesCount });
  } catch (err) {
    console.error("Like feed post error:", err);
    res.status(500).json({ error: "Failed to like feed post." });
  }
});
var VALID_BUYER_STATUS = [
  "Pending",
  "Contacted",
  "Sample Approved",
  "Order Confirmed",
  "In Production",
  "Completed",
  "Rejected"
];
app.post("/api/buyer-inquiries", async (req, res) => {
  try {
    const buyerName = asString(req.body?.buyerName, 140);
    const companyName = asString(req.body?.companyName, 160);
    const email = asString(req.body?.email, 120);
    const phone = asString(req.body?.phone, 60);
    const whatsapp = asString(req.body?.whatsapp, 60);
    const country = asString(req.body?.country, 80) || "Bangladesh";
    const garmentCategory = asString(req.body?.garmentCategory, 100);
    const quantityPcs = Math.max(1, asNumber(req.body?.quantityPcs, 1));
    const targetPrice = asString(req.body?.targetPrice, 80);
    const fabricSpecs = asString(req.body?.fabricSpecs, 500);
    const qualityRequirements = asString(req.body?.qualityRequirements, 500);
    const deliveryTimelineDays = Math.max(1, asNumber(req.body?.deliveryTimelineDays, 30));
    const targetDeliveryDate = asString(req.body?.targetDeliveryDate, 30);
    const samplePhotoUrl = sanitizeImageInput(req.body?.samplePhotoUrl);
    const buyerBio = asString(req.body?.buyerBio, 2e3);
    const productionInstructions = asString(req.body?.productionInstructions, 4e3);
    if (!buyerName || !companyName || !email || !phone || !garmentCategory || !quantityPcs) {
      res.status(400).json({
        error: "Buyer name, company name, email, phone number, garment category, and quantity are required."
      });
      return;
    }
    const inquiry = await repository.createBuyerInquiry({
      buyerName,
      companyName,
      email,
      phone,
      whatsapp: whatsapp || void 0,
      country,
      garmentCategory,
      quantityPcs,
      targetPrice: targetPrice || void 0,
      fabricSpecs: fabricSpecs || void 0,
      qualityRequirements: qualityRequirements || void 0,
      deliveryTimelineDays,
      targetDeliveryDate: targetDeliveryDate || void 0,
      samplePhotoUrl: samplePhotoUrl || void 0,
      buyerBio: buyerBio || void 0,
      productionInstructions: productionInstructions || void 0,
      status: "Pending"
    });
    res.status(201).json({
      ok: true,
      inquiryNumber: inquiry.inquiryNumber,
      message: "Your order inquiry has been submitted directly to Halima Fashion Ltd. Executive Management."
    });
  } catch (err) {
    console.error("Submit buyer inquiry error:", err);
    res.status(500).json({ error: "Failed to submit buyer order inquiry." });
  }
});
app.get(
  "/api/buyer-inquiries",
  requireAuth,
  requireRole(["admin"]),
  async (req, res) => {
    try {
      const status = typeof req.query.status === "string" ? req.query.status : void 0;
      const inquiries = await repository.listBuyerInquiries(status);
      res.json({ inquiries });
    } catch (err) {
      console.error("List buyer inquiries error:", err);
      res.status(500).json({ error: "Failed to load confidential buyer inquiries." });
    }
  }
);
app.put(
  "/api/buyer-inquiries/:id",
  requireAuth,
  requireRole(["admin"]),
  async (req, res) => {
    try {
      const id = asString(req.params.id, 100);
      const patch = {};
      if (VALID_BUYER_STATUS.includes(req.body?.status)) patch.status = req.body.status;
      if (typeof req.body?.adminNotes === "string") {
        patch.adminNotes = asString(req.body.adminNotes, 2e3);
      }
      if (typeof req.body?.targetPrice === "string") {
        patch.targetPrice = asString(req.body.targetPrice, 80);
      }
      if (req.body?.quantityPcs !== void 0) {
        patch.quantityPcs = Math.max(1, asNumber(req.body.quantityPcs, 1));
      }
      if (typeof req.body?.fabricSpecs === "string") {
        patch.fabricSpecs = asString(req.body.fabricSpecs, 500);
      }
      const updated = await repository.updateBuyerInquiry(id, patch, req.authUser.username);
      if (!updated) {
        res.status(404).json({ error: "Buyer inquiry not found." });
        return;
      }
      res.json({ inquiry: updated });
    } catch (err) {
      console.error("Update buyer inquiry error:", err);
      res.status(500).json({ error: "Failed to update buyer inquiry." });
    }
  }
);
app.delete(
  "/api/buyer-inquiries/:id",
  requireAuth,
  requireRole(["admin"]),
  async (req, res) => {
    try {
      const deleted = await repository.deleteBuyerInquiry(asString(req.params.id, 100));
      if (!deleted) {
        res.status(404).json({ error: "Buyer inquiry not found." });
        return;
      }
      res.json({ deleted: true });
    } catch (err) {
      console.error("Delete buyer inquiry error:", err);
      res.status(500).json({ error: "Failed to delete buyer inquiry." });
    }
  }
);
async function configureStaticOrVite() {
  const isProd = process.env.NODE_ENV === "production";
  const distPath = path.resolve(__dirname, "dist");
  if (!isProd && !process.env.VERCEL) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distPath)) {
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }
}
var PORT = Number(process.env.PORT ?? 3e3);
if (!process.env.VERCEL) {
  configureStaticOrVite().then(() => {
    app.listen(PORT, "0.0.0.0", () => {
      console.log(`Halima Fashion Ltd. server listening on port ${PORT}`);
    });
  }).catch((err) => {
    console.error("Server startup failed:", err);
    process.exit(1);
  });
}

// api/index.ts
var index_default = app;
export {
  index_default as default
};
