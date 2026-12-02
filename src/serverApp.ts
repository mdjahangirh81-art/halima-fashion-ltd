import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import {
  signSessionToken,
  verifyAdminBootstrapPasscode,
  verifyPassword,
  verifySessionToken,
} from './lib/auth.js';
import { repository } from './lib/repository.js';
import {
  BLOOD_GROUPS,
  GENDER_OPTIONS,
  getRolePermissions,
  SALARY_PAYMENT_METHODS,
  type AccountStatus,
  type AccountingEntryType,
  type AttendanceStatus,
  type BloodGroup,
  type Department,
  type GenderType,
  type OrderStatus,
  type QualityStatus,
  type SalaryPaymentMethod,
  type ScheduleCategory,
  type ScheduleStatus,
  type ShiftType,
  type UserAccount,
  type UserRole,
  type WorkerStatus,
} from './types/factory.js';

interface AuthenticatedRequest extends Request {
  authUser?: UserAccount;
}

function asString(value: unknown, maxLen = 200): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function asNumber(value: unknown, fallback = 0): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function isValidDateKey(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function isValidRole(value: unknown): value is UserRole {
  return value === 'admin' || value === 'manager' || value === 'viewer';
}

function isValidStatus(value: unknown): value is AccountStatus {
  return value === 'pending' || value === 'active' || value === 'suspended';
}

const VALID_DEPARTMENTS: Department[] = [
  'Cutting',
  'Sewing',
  'Finishing & Ironing',
  'Quality Assurance',
  'Merchandising',
  'Administration',
];
const VALID_SHIFTS: ShiftType[] = ['Day', 'Night', 'General'];
const VALID_WORKER_STATUS: WorkerStatus[] = ['Active', 'On Leave', 'Inactive'];
const VALID_CATEGORIES: ScheduleCategory[] = [
  'Buyer Inspection',
  'Shipment Dispatch',
  'Line Target Review',
  'Compliance Audit',
  'Fabric In-House',
  'Staff Briefing',
  'Holiday',
];
const VALID_SCHEDULE_STATUS: ScheduleStatus[] = ['Scheduled', 'In Progress', 'Completed'];
const VALID_ORDER_STATUS: OrderStatus[] = [
  'Planned',
  'Cutting',
  'Sewing',
  'Finishing',
  'Ready to Ship',
];
const VALID_ATTENDANCE_STATUS: AttendanceStatus[] = [
  'Present',
  'Absent',
  'Leave',
  'Weekly Off',
  'Holiday',
];

async function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const token = authHeader.slice(7).trim();
    const payload = verifySessionToken(token);
    if (!payload) {
      res.status(401).json({ error: 'Invalid or expired session token.' });
      return;
    }
    const user = await repository.findUserById(payload.userId);
    if (!user || user.status !== 'active') {
      res.status(403).json({ error: 'Account is inactive or awaiting Admin approval.' });
      return;
    }
    req.authUser = user;
    next();
  } catch (err) {
    console.error('Auth middleware error:', err);
    res.status(500).json({ error: 'Authentication check failed.' });
  }
}

function requireRole(allowedRoles: UserRole[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    if (!req.authUser) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!allowedRoles.includes(req.authUser.role)) {
      res.status(403).json({
        error:
          req.authUser.role === 'manager'
            ? 'Delete and user-administration actions are restricted strictly to Admin.'
            : 'Read-only Viewer accounts cannot modify factory records.',
      });
      return;
    }
    next();
  };
}

export const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '10mb' }));

const SAFE_LOCAL_ASSET_RE = /^\/(src\/assets\/images|assets\/aistudio)\/[a-zA-Z0-9._-]+$/;
const SAFE_DATA_IMAGE_RE = /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/;

function sanitizeImageInput(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  if (SAFE_LOCAL_ASSET_RE.test(trimmed)) return trimmed;
  if (trimmed.length <= 4_000_000 && SAFE_DATA_IMAGE_RE.test(trimmed)) return trimmed;
  return undefined;
}

// Public overview & auth bootstrap status (never leaks PII or worker wages)
app.get('/api/overview', async (req: Request, res: Response) => {
  try {
    if (req.query.retry === '1') {
      repository.retryDatabaseConnection();
    }
    const todayKey = new Date().toISOString().slice(0, 10);
    const [hasAdmin, storageMode, schedules, orders, workers, todayAttendance, settings] =
      await Promise.all([
        repository.hasActiveAdmin(),
        repository.getStorageMode(),
        repository.listSchedules(),
        repository.listOrders(),
        repository.listWorkers(),
        repository.listAttendance({ dateKey: todayKey }),
        repository.getFactorySettings(),
      ]);

    const totalTargetPcs = orders.reduce((sum, o) => sum + o.targetQty, 0);
    const totalCompletedPcs = orders.reduce((sum, o) => sum + o.completedQty, 0);
    const avgEfficiency =
      orders.length > 0
        ? Math.round(orders.reduce((sum, o) => sum + o.efficiencyPct, 0) / orders.length)
        : 0;
    const pendingCvReviewCount = workers.filter(
      (w) => !w.photoUrl || !w.nidFrontPhoto || !w.nidBackPhoto
    ).length;
    const presentTodayCount = todayAttendance.filter((a) => a.status === 'Present').length;

    res.json({
      hasAdmin,
      bootstrapPasscodeRequired: Boolean(process.env.ADMIN_BOOTSTRAP_PASSCODE?.trim()),
      storageMode,
      storageWarning: repository.getConnectionWarning(),
      settings,
      metrics: {
        totalWorkersCount: workers.length,
        activeWorkforceCount: workers.filter((w) => w.status === 'Active').length,
        pendingCvReviewCount,
        presentTodayCount,
        todayLoggedCount: todayAttendance.length,
        activeOrdersCount: orders.length,
        totalTargetPcs,
        totalCompletedPcs,
        avgEfficiencyPct: avgEfficiency,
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
        status: o.status,
      })),
    });
  } catch (err) {
    console.error('Overview error:', err);
    res.status(500).json({ error: 'Unable to load factory overview.' });
  }
});

// One-time Admin bootstrap route (locks itself once an Admin exists)
app.post('/api/auth/bootstrap-admin', async (req: Request, res: Response) => {
  try {
    const hasAdmin = await repository.hasActiveAdmin();
    if (hasAdmin) {
      res.status(409).json({ error: 'Administrator account has already been claimed.' });
      return;
    }

    const passcodeRequired = Boolean(process.env.ADMIN_BOOTSTRAP_PASSCODE?.trim());
    if (passcodeRequired) {
      const candidate = asString(req.body?.bootstrapPasscode, 128);
      if (!verifyAdminBootstrapPasscode(candidate)) {
        res.status(403).json({ error: 'Invalid Administrator bootstrap passcode.' });
        return;
      }
    }

    const username = asString(req.body?.username, 48).toLowerCase();
    const email = asString(req.body?.email, 120).toLowerCase();
    const fullName = asString(req.body?.fullName, 120);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (username.length < 3 || !email.includes('@') || fullName.length < 2 || password.length < 6) {
      res.status(400).json({
        error: 'Provide a valid username (3+ chars), email, full name, and password (6+ chars).',
      });
      return;
    }

    const user = await repository.createUser({
      username,
      email,
      fullName,
      password,
      role: 'admin',
      designation: 'Factory Administrator',
      status: 'active',
      approvedBy: 'Initial Bootstrap',
    });

    const token = signSessionToken({ userId: user.id, username: user.username, role: user.role });
    res.status(201).json({
      token,
      user,
      permissions: getRolePermissions(user.role),
    });
  } catch (err: any) {
    if (err?.message === 'USERNAME_OR_EMAIL_EXISTS') {
      res.status(409).json({ error: 'Username or email already exists.' });
      return;
    }
    console.error('Bootstrap admin error:', err);
    res.status(500).json({ error: 'Failed to initialize Administrator account.' });
  }
});

// Recover or activate an Admin account using the server's ADMIN_BOOTSTRAP_PASSCODE
app.post('/api/auth/recover-admin', async (req: Request, res: Response) => {
  try {
    const passcodeConfigured = Boolean(process.env.ADMIN_BOOTSTRAP_PASSCODE?.trim());
    if (!passcodeConfigured) {
      res.status(403).json({
        error: 'Admin recovery is disabled because ADMIN_BOOTSTRAP_PASSCODE is not set on the server.',
      });
      return;
    }

    const candidate = asString(req.body?.bootstrapPasscode, 128);
    if (!verifyAdminBootstrapPasscode(candidate)) {
      res.status(403).json({ error: 'Invalid Server Bootstrap Passcode.' });
      return;
    }

    const username = asString(req.body?.username, 48).toLowerCase();
    const email = asString(req.body?.email, 120).toLowerCase();
    const fullName = asString(req.body?.fullName, 120);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (username.length < 3 || !email.includes('@') || fullName.length < 2 || password.length < 6) {
      res.status(400).json({
        error: 'Provide a valid username (3+ chars), email, full name, and password (6+ chars).',
      });
      return;
    }

    const user = await repository.upsertAdminByPasscode({
      username,
      email,
      fullName,
      password,
    });

    const token = signSessionToken({ userId: user.id, username: user.username, role: user.role });
    res.json({
      token,
      user,
      permissions: getRolePermissions(user.role),
    });
  } catch (err) {
    console.error('Recover admin error:', err);
    res.status(500).json({ error: 'Failed to activate Administrator account.' });
  }
});

// Sign in with username/email + password
app.post('/api/auth/login', async (req: Request, res: Response) => {
  try {
    const identifier = asString(req.body?.identifier, 120);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!identifier || !password) {
      res.status(400).json({ error: 'Username or email and password are required.' });
      return;
    }

    const found = await repository.findUserByIdentifier(identifier);
    if (!found || !verifyPassword(password, found.passwordHash)) {
      res.status(401).json({ error: 'Invalid credentials.' });
      return;
    }

    if (found.status === 'pending') {
      res.status(403).json({
        error: 'Your account is pending approval by the Factory Administrator.',
      });
      return;
    }

    if (found.status === 'suspended') {
      res.status(403).json({ error: 'This account has been suspended by the Administrator.' });
      return;
    }

    const { passwordHash: _ignored, ...user } = found;
    const token = signSessionToken({ userId: user.id, username: user.username, role: user.role });
    res.json({
      token,
      user,
      permissions: getRolePermissions(user.role),
    });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ error: 'Sign-in failed.' });
  }
});

// Staff self-registration request (always created as pending until Admin approves & assigns role)
app.post('/api/auth/request-access', async (req: Request, res: Response) => {
  try {
    const username = asString(req.body?.username, 48).toLowerCase();
    const email = asString(req.body?.email, 120).toLowerCase();
    const fullName = asString(req.body?.fullName, 120);
    const designation = asString(req.body?.designation, 100) || 'Staff Applicant';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (username.length < 3 || !email.includes('@') || fullName.length < 2 || password.length < 6) {
      res.status(400).json({
        error: 'Provide a valid username (3+ chars), email, full name, and password (6+ chars).',
      });
      return;
    }

    await repository.createUser({
      username,
      email,
      fullName,
      password,
      role: 'viewer',
      designation,
      status: 'pending',
    });

    res.status(201).json({
      message:
        'Access request submitted. An Administrator must approve your account and assign your role before sign-in.',
    });
  } catch (err: any) {
    if (err?.message === 'USERNAME_OR_EMAIL_EXISTS') {
      res.status(409).json({ error: 'Username or email is already registered.' });
      return;
    }
    console.error('Request access error:', err);
    res.status(500).json({ error: 'Failed to submit access request.' });
  }
});

app.get('/api/auth/me', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const user = req.authUser!;
  res.json({
    user,
    permissions: getRolePermissions(user.role),
  });
});

// --- ADMIN-ONLY USER & RBAC MANAGEMENT ---
app.get('/api/users', requireAuth, requireRole(['admin']), async (_req: AuthenticatedRequest, res: Response) => {
  try {
    const users = await repository.listUsers();
    res.json({ users });
  } catch (err) {
    console.error('List users error:', err);
    res.status(500).json({ error: 'Failed to load user accounts.' });
  }
});

app.post('/api/users', requireAuth, requireRole(['admin']), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const username = asString(req.body?.username, 48).toLowerCase();
    const email = asString(req.body?.email, 120).toLowerCase();
    const fullName = asString(req.body?.fullName, 120);
    const designation = asString(req.body?.designation, 100) || 'Authorized Staff';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const role = isValidRole(req.body?.role) ? req.body.role : 'viewer';
    const status = isValidStatus(req.body?.status) ? req.body.status : 'active';

    if (username.length < 3 || !email.includes('@') || fullName.length < 2 || password.length < 6) {
      res.status(400).json({
        error: 'Provide a valid username (3+ chars), email, full name, and password (6+ chars).',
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
      approvedBy: req.authUser!.username,
    });
    res.status(201).json({ user });
  } catch (err: any) {
    if (err?.message === 'USERNAME_OR_EMAIL_EXISTS') {
      res.status(409).json({ error: 'Username or email already exists.' });
      return;
    }
    console.error('Create user error:', err);
    res.status(500).json({ error: 'Failed to create account.' });
  }
});

app.patch('/api/users/:id', requireAuth, requireRole(['admin']), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const id = asString(req.params.id, 100);
    const patch: Parameters<typeof repository.updateUser>[1] = {};
    if (typeof req.body?.fullName === 'string') patch.fullName = asString(req.body.fullName, 120);
    if (typeof req.body?.email === 'string') patch.email = asString(req.body.email, 120);
    if (typeof req.body?.designation === 'string') patch.designation = asString(req.body.designation, 100);
    if (isValidRole(req.body?.role)) patch.role = req.body.role;
    if (isValidStatus(req.body?.status)) patch.status = req.body.status;
    if (typeof req.body?.password === 'string' && req.body.password.length >= 6) {
      patch.password = req.body.password;
    }
    patch.approvedBy = req.authUser!.username;

    if (id === req.authUser!.id && (patch.role && patch.role !== 'admin' || patch.status && patch.status !== 'active')) {
      res.status(400).json({ error: 'You cannot demote or suspend your own active Admin account.' });
      return;
    }

    const updated = await repository.updateUser(id, patch);
    if (!updated) {
      res.status(404).json({ error: 'User account not found.' });
      return;
    }
    res.json({ user: updated });
  } catch (err) {
    console.error('Update user error:', err);
    res.status(500).json({ error: 'Failed to update account.' });
  }
});

app.delete('/api/users/:id', requireAuth, requireRole(['admin']), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const id = asString(req.params.id, 100);
    if (id === req.authUser!.id) {
      res.status(400).json({ error: 'Cannot delete the currently signed-in Administrator.' });
      return;
    }
    const deleted = await repository.deleteUser(id);
    if (!deleted) {
      res.status(404).json({ error: 'User account not found.' });
      return;
    }
    res.json({ deleted: true });
  } catch (err) {
    console.error('Delete user error:', err);
    res.status(500).json({ error: 'Failed to delete user.' });
  }
});

// --- WORKER PROFILES & CVs ---
app.get('/api/workers', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const search = asString(req.query.search, 120);
    const designation = asString(req.query.designation, 120);
    const salaryCategory = asString(req.query.salaryCategory, 60);
    const workers = await repository.listWorkers({ search, designation, salaryCategory });
    res.json({ workers });
  } catch (err) {
    console.error('List workers error:', err);
    res.status(500).json({ error: 'Failed to load worker profiles.' });
  }
});

app.post('/api/workers', requireAuth, requireRole(['admin', 'manager']), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const employeeId = asString(req.body?.employeeId, 40);
    const fullName = asString(req.body?.fullName, 120);
    const designation = asString(req.body?.designation, 120);
    const salaryCategory = asString(req.body?.salaryCategory, 60) || 'Category B';
    const department = VALID_DEPARTMENTS.includes(req.body?.department)
      ? (req.body.department as Department)
      : 'Sewing';
    const lineAssignment = asString(req.body?.lineAssignment, 60) || 'Line A-01';
    const phone = asString(req.body?.phone, 40);
    const email = asString(req.body?.email, 120) || undefined;
    const address = asString(req.body?.address, 240);
    const nidNumber = asString(req.body?.nidNumber, 40);
    const joiningDate = asString(req.body?.joiningDate, 20);
    const experienceYears = Math.max(0, Math.min(60, asNumber(req.body?.experienceYears, 1)));
    const skills = Array.isArray(req.body?.skills)
      ? req.body.skills.map((s: unknown) => asString(s, 80)).filter(Boolean)
      : [];
    const certifications = Array.isArray(req.body?.certifications)
      ? req.body.certifications.map((c: unknown) => asString(c, 120)).filter(Boolean)
      : [];
    const education = asString(req.body?.education, 200) || 'Secondary / Technical Training';
    const monthlyWageBdt = Math.max(0, asNumber(req.body?.monthlyWageBdt, 12500));
    const shift = VALID_SHIFTS.includes(req.body?.shift) ? (req.body.shift as ShiftType) : 'Day';
    const status = VALID_WORKER_STATUS.includes(req.body?.status)
      ? (req.body.status as WorkerStatus)
      : 'Active';
    const photoUrl = sanitizeImageInput(req.body?.photoUrl);
    const nidFrontPhoto = sanitizeImageInput(req.body?.nidFrontPhoto);
    const nidBackPhoto = sanitizeImageInput(req.body?.nidBackPhoto);
    const summary = asString(req.body?.summary, 1000) || `${designation} at Halima Fashion Ltd.`;

    // Personal & Emergency Details
    const bloodGroup = (BLOOD_GROUPS as readonly string[]).includes(req.body?.bloodGroup)
      ? (req.body.bloodGroup as BloodGroup)
      : undefined;
    const guardianName = asString(req.body?.guardianName, 120) || undefined;
    const dateOfBirth = asString(req.body?.dateOfBirth, 20) || undefined;
    const gender = (GENDER_OPTIONS as readonly string[]).includes(req.body?.gender)
      ? (req.body.gender as GenderType)
      : undefined;
    const emergencyContactName = asString(req.body?.emergencyContactName, 120) || undefined;
    const emergencyPhone = asString(req.body?.emergencyPhone, 40) || undefined;

    // Salary Payment & Banking Information
    const paymentMethod = (SALARY_PAYMENT_METHODS as readonly string[]).includes(
      req.body?.paymentMethod
    )
      ? (req.body.paymentMethod as SalaryPaymentMethod)
      : undefined;
    const mobileBankingNumber = asString(req.body?.mobileBankingNumber, 40) || undefined;
    const bankName = asString(req.body?.bankName, 120) || undefined;
    const bankBranchName = asString(req.body?.bankBranchName, 120) || undefined;
    const bankAccountHolder = asString(req.body?.bankAccountHolder, 120) || undefined;
    const bankAccountNumber = asString(req.body?.bankAccountNumber, 60) || undefined;

    // Nominee Information & Documents
    const nomineeName = asString(req.body?.nomineeName, 120) || undefined;
    const nomineeRelation = asString(req.body?.nomineeRelation, 60) || undefined;
    const nomineePhone = asString(req.body?.nomineePhone, 40) || undefined;
    const nomineeNidNumber = asString(req.body?.nomineeNidNumber, 40) || undefined;
    const nomineePhoto = sanitizeImageInput(req.body?.nomineePhoto);
    const nomineeNidFrontPhoto = sanitizeImageInput(req.body?.nomineeNidFrontPhoto);
    const nomineeNidBackPhoto = sanitizeImageInput(req.body?.nomineeNidBackPhoto);

    if (
      !employeeId ||
      !fullName ||
      !designation ||
      !salaryCategory ||
      !phone ||
      !address ||
      !nidNumber ||
      !joiningDate
    ) {
      res.status(400).json({
        error:
          'Employee ID, full name, designation, salary category, phone, NID number, address, and joining date are required.',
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
        summary,
        bloodGroup,
        guardianName,
        dateOfBirth,
        gender,
        emergencyContactName,
        emergencyPhone,
        paymentMethod,
        mobileBankingNumber,
        bankName,
        bankBranchName,
        bankAccountHolder,
        bankAccountNumber,
        nomineeName,
        nomineeRelation,
        nomineePhone,
        nomineeNidNumber,
        nomineePhoto,
        nomineeNidFrontPhoto,
        nomineeNidBackPhoto,
      },
      req.authUser!.username
    );
    res.status(201).json({ worker });
  } catch (err: any) {
    if (err?.message === 'EMPLOYEE_ID_EXISTS') {
      res.status(409).json({ error: 'Employee ID already exists.' });
      return;
    }
    console.error('Create worker error:', err);
    res.status(500).json({ error: 'Failed to create worker profile.' });
  }
});

app.put('/api/workers/:id', requireAuth, requireRole(['admin', 'manager']), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const id = asString(req.params.id, 100);
    const patch: Record<string, unknown> = {};
    if (typeof req.body?.fullName === 'string') patch.fullName = asString(req.body.fullName, 120);
    if (typeof req.body?.designation === 'string') patch.designation = asString(req.body.designation, 120);
    if (typeof req.body?.salaryCategory === 'string') {
      patch.salaryCategory = asString(req.body.salaryCategory, 60) || 'Category B';
    }
    if (VALID_DEPARTMENTS.includes(req.body?.department)) patch.department = req.body.department;
    if (typeof req.body?.lineAssignment === 'string') patch.lineAssignment = asString(req.body.lineAssignment, 60);
    if (typeof req.body?.phone === 'string') patch.phone = asString(req.body.phone, 40);
    if (typeof req.body?.email === 'string') patch.email = asString(req.body.email, 120);
    if (typeof req.body?.address === 'string') patch.address = asString(req.body.address, 240);
    if (typeof req.body?.nidNumber === 'string') patch.nidNumber = asString(req.body.nidNumber, 40);
    if (typeof req.body?.joiningDate === 'string') patch.joiningDate = asString(req.body.joiningDate, 20);
    if (req.body?.experienceYears !== undefined) {
      patch.experienceYears = Math.max(0, Math.min(60, asNumber(req.body.experienceYears, 0)));
    }
    if (Array.isArray(req.body?.skills)) {
      patch.skills = req.body.skills.map((s: unknown) => asString(s, 80)).filter(Boolean);
    }
    if (Array.isArray(req.body?.certifications)) {
      patch.certifications = req.body.certifications.map((c: unknown) => asString(c, 120)).filter(Boolean);
    }
    if (typeof req.body?.education === 'string') patch.education = asString(req.body.education, 200);
    if (req.body?.monthlyWageBdt !== undefined) {
      patch.monthlyWageBdt = Math.max(0, asNumber(req.body.monthlyWageBdt, 0));
    }
    if (VALID_SHIFTS.includes(req.body?.shift)) patch.shift = req.body.shift;
    if (VALID_WORKER_STATUS.includes(req.body?.status)) patch.status = req.body.status;
    if (req.body?.photoUrl !== undefined) {
      patch.photoUrl = sanitizeImageInput(req.body.photoUrl) ?? '';
    }
    if (req.body?.nidFrontPhoto !== undefined) {
      patch.nidFrontPhoto = sanitizeImageInput(req.body.nidFrontPhoto) ?? '';
    }
    if (req.body?.nidBackPhoto !== undefined) {
      patch.nidBackPhoto = sanitizeImageInput(req.body.nidBackPhoto) ?? '';
    }
    if (typeof req.body?.summary === 'string') patch.summary = asString(req.body.summary, 1000);

    // Personal & Emergency Details
    if (req.body?.bloodGroup !== undefined) {
      patch.bloodGroup = (BLOOD_GROUPS as readonly string[]).includes(req.body.bloodGroup)
        ? req.body.bloodGroup
        : '';
    }
    if (typeof req.body?.guardianName === 'string') {
      patch.guardianName = asString(req.body.guardianName, 120);
    }
    if (typeof req.body?.dateOfBirth === 'string') {
      patch.dateOfBirth = asString(req.body.dateOfBirth, 20);
    }
    if (req.body?.gender !== undefined) {
      patch.gender = (GENDER_OPTIONS as readonly string[]).includes(req.body.gender)
        ? req.body.gender
        : '';
    }
    if (typeof req.body?.emergencyContactName === 'string') {
      patch.emergencyContactName = asString(req.body.emergencyContactName, 120);
    }
    if (typeof req.body?.emergencyPhone === 'string') {
      patch.emergencyPhone = asString(req.body.emergencyPhone, 40);
    }

    // Salary Payment & Banking Information
    if (req.body?.paymentMethod !== undefined) {
      patch.paymentMethod = (SALARY_PAYMENT_METHODS as readonly string[]).includes(
        req.body.paymentMethod
      )
        ? req.body.paymentMethod
        : '';
    }
    if (typeof req.body?.mobileBankingNumber === 'string') {
      patch.mobileBankingNumber = asString(req.body.mobileBankingNumber, 40);
    }
    if (typeof req.body?.bankName === 'string') {
      patch.bankName = asString(req.body.bankName, 120);
    }
    if (typeof req.body?.bankBranchName === 'string') {
      patch.bankBranchName = asString(req.body.bankBranchName, 120);
    }
    if (typeof req.body?.bankAccountHolder === 'string') {
      patch.bankAccountHolder = asString(req.body.bankAccountHolder, 120);
    }
    if (typeof req.body?.bankAccountNumber === 'string') {
      patch.bankAccountNumber = asString(req.body.bankAccountNumber, 60);
    }

    // Nominee Information & Documents
    if (typeof req.body?.nomineeName === 'string') {
      patch.nomineeName = asString(req.body.nomineeName, 120);
    }
    if (typeof req.body?.nomineeRelation === 'string') {
      patch.nomineeRelation = asString(req.body.nomineeRelation, 60);
    }
    if (typeof req.body?.nomineePhone === 'string') {
      patch.nomineePhone = asString(req.body.nomineePhone, 40);
    }
    if (typeof req.body?.nomineeNidNumber === 'string') {
      patch.nomineeNidNumber = asString(req.body.nomineeNidNumber, 40);
    }
    if (req.body?.nomineePhoto !== undefined) {
      patch.nomineePhoto = sanitizeImageInput(req.body.nomineePhoto) ?? '';
    }
    if (req.body?.nomineeNidFrontPhoto !== undefined) {
      patch.nomineeNidFrontPhoto = sanitizeImageInput(req.body.nomineeNidFrontPhoto) ?? '';
    }
    if (req.body?.nomineeNidBackPhoto !== undefined) {
      patch.nomineeNidBackPhoto = sanitizeImageInput(req.body.nomineeNidBackPhoto) ?? '';
    }

    const updated = await repository.updateWorker(id, patch, req.authUser!.username);
    if (!updated) {
      res.status(404).json({ error: 'Worker profile not found.' });
      return;
    }
    res.json({ worker: updated });
  } catch (err) {
    console.error('Update worker error:', err);
    res.status(500).json({ error: 'Failed to update worker profile.' });
  }
});

app.delete('/api/workers/:id', requireAuth, requireRole(['admin']), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const deleted = await repository.deleteWorker(asString(req.params.id, 100));
    if (!deleted) {
      res.status(404).json({ error: 'Worker profile not found.' });
      return;
    }
    res.json({ deleted: true });
  } catch (err) {
    console.error('Delete worker error:', err);
    res.status(500).json({ error: 'Failed to delete worker profile.' });
  }
});

// --- AUTOMATIC CALENDAR SCHEDULE EVENTS ---
app.get('/api/schedules', async (_req: Request, res: Response) => {
  try {
    const schedules = await repository.listSchedules();
    res.json({ schedules });
  } catch (err) {
    console.error('List schedules error:', err);
    res.status(500).json({ error: 'Failed to load calendar schedules.' });
  }
});

app.post('/api/schedules', requireAuth, requireRole(['admin', 'manager']), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const title = asString(req.body?.title, 160);
    const category = VALID_CATEGORIES.includes(req.body?.category)
      ? (req.body.category as ScheduleCategory)
      : 'Line Target Review';
    const dateKey = asString(req.body?.dateKey, 20);
    const startTime = asString(req.body?.startTime, 16) || '09:00';
    const endTime = asString(req.body?.endTime, 16) || '11:00';
    const lineOrBuyer = asString(req.body?.lineOrBuyer, 120);
    const quantityPcs = req.body?.quantityPcs !== undefined && req.body?.quantityPcs !== ''
      ? Math.max(0, asNumber(req.body.quantityPcs, 0))
      : undefined;
    const assignedLead = asString(req.body?.assignedLead, 120) || 'MD. NILOY ISLAM';
    const notes = asString(req.body?.notes, 800);
    const status = VALID_SCHEDULE_STATUS.includes(req.body?.status)
      ? (req.body.status as ScheduleStatus)
      : 'Scheduled';

    if (!title || !isValidDateKey(dateKey) || !lineOrBuyer) {
      res.status(400).json({ error: 'Title, valid YYYY-MM-DD date, and line/buyer are required.' });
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
        status,
      },
      req.authUser!.username
    );
    res.status(201).json({ schedule });
  } catch (err) {
    console.error('Create schedule error:', err);
    res.status(500).json({ error: 'Failed to create calendar schedule.' });
  }
});

app.put('/api/schedules/:id', requireAuth, requireRole(['admin', 'manager']), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const id = asString(req.params.id, 100);
    const patch: Record<string, unknown> = {};
    if (typeof req.body?.title === 'string') patch.title = asString(req.body.title, 160);
    if (VALID_CATEGORIES.includes(req.body?.category)) patch.category = req.body.category;
    if (typeof req.body?.dateKey === 'string' && isValidDateKey(req.body.dateKey)) {
      patch.dateKey = req.body.dateKey;
    }
    if (typeof req.body?.startTime === 'string') patch.startTime = asString(req.body.startTime, 16);
    if (typeof req.body?.endTime === 'string') patch.endTime = asString(req.body.endTime, 16);
    if (typeof req.body?.lineOrBuyer === 'string') patch.lineOrBuyer = asString(req.body.lineOrBuyer, 120);
    if (req.body?.quantityPcs !== undefined) {
      patch.quantityPcs = req.body.quantityPcs === '' ? undefined : Math.max(0, asNumber(req.body.quantityPcs, 0));
    }
    if (typeof req.body?.assignedLead === 'string') patch.assignedLead = asString(req.body.assignedLead, 120);
    if (typeof req.body?.notes === 'string') patch.notes = asString(req.body.notes, 800);
    if (VALID_SCHEDULE_STATUS.includes(req.body?.status)) patch.status = req.body.status;

    const updated = await repository.updateSchedule(id, patch, req.authUser!.username);
    if (!updated) {
      res.status(404).json({ error: 'Schedule event not found.' });
      return;
    }
    res.json({ schedule: updated });
  } catch (err) {
    console.error('Update schedule error:', err);
    res.status(500).json({ error: 'Failed to update schedule event.' });
  }
});

app.delete('/api/schedules/:id', requireAuth, requireRole(['admin']), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const deleted = await repository.deleteSchedule(asString(req.params.id, 100));
    if (!deleted) {
      res.status(404).json({ error: 'Schedule event not found.' });
      return;
    }
    res.json({ deleted: true });
  } catch (err) {
    console.error('Delete schedule error:', err);
    res.status(500).json({ error: 'Failed to delete schedule event.' });
  }
});

// --- PRODUCTION ORDERS ---
app.get('/api/orders', requireAuth, async (_req: AuthenticatedRequest, res: Response) => {
  try {
    const orders = await repository.listOrders();
    res.json({ orders });
  } catch (err) {
    console.error('List orders error:', err);
    res.status(500).json({ error: 'Failed to load production orders.' });
  }
});

app.post('/api/orders', requireAuth, requireRole(['admin', 'manager']), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const poNumber = asString(req.body?.poNumber, 40);
    const buyerName = asString(req.body?.buyerName, 120);
    const styleName = asString(req.body?.styleName, 140);
    const garmentType = asString(req.body?.garmentType, 100);
    const lineName = asString(req.body?.lineName, 60);
    const targetQty = Math.max(1, asNumber(req.body?.targetQty, 1000));
    const completedQty = Math.max(0, asNumber(req.body?.completedQty, 0));
    const efficiencyPct = Math.max(0, Math.min(150, asNumber(req.body?.efficiencyPct, 80)));
    const shipmentDate = asString(req.body?.shipmentDate, 20);
    const status = VALID_ORDER_STATUS.includes(req.body?.status)
      ? (req.body.status as OrderStatus)
      : 'Planned';
    const merchandiser = asString(req.body?.merchandiser, 120) || 'MD. NILOY ISLAM';
    const notes = asString(req.body?.notes, 800);

    if (!poNumber || !buyerName || !styleName || !garmentType || !lineName || !isValidDateKey(shipmentDate)) {
      res.status(400).json({
        error: 'PO number, buyer, style, garment type, line name, and valid shipment date are required.',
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
        notes,
      },
      req.authUser!.username
    );
    res.status(201).json({ order });
  } catch (err: any) {
    if (err?.message === 'PO_NUMBER_EXISTS') {
      res.status(409).json({ error: 'PO Number already exists.' });
      return;
    }
    console.error('Create order error:', err);
    res.status(500).json({ error: 'Failed to create production order.' });
  }
});

app.put('/api/orders/:id', requireAuth, requireRole(['admin', 'manager']), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const id = asString(req.params.id, 100);
    const patch: Record<string, unknown> = {};
    if (typeof req.body?.buyerName === 'string') patch.buyerName = asString(req.body.buyerName, 120);
    if (typeof req.body?.styleName === 'string') patch.styleName = asString(req.body.styleName, 140);
    if (typeof req.body?.garmentType === 'string') patch.garmentType = asString(req.body.garmentType, 100);
    if (typeof req.body?.lineName === 'string') patch.lineName = asString(req.body.lineName, 60);
    if (req.body?.targetQty !== undefined) patch.targetQty = Math.max(1, asNumber(req.body.targetQty, 1));
    if (req.body?.completedQty !== undefined) patch.completedQty = Math.max(0, asNumber(req.body.completedQty, 0));
    if (req.body?.efficiencyPct !== undefined) {
      patch.efficiencyPct = Math.max(0, Math.min(150, asNumber(req.body.efficiencyPct, 80)));
    }
    if (typeof req.body?.shipmentDate === 'string' && isValidDateKey(req.body.shipmentDate)) {
      patch.shipmentDate = req.body.shipmentDate;
    }
    if (VALID_ORDER_STATUS.includes(req.body?.status)) patch.status = req.body.status;
    if (typeof req.body?.merchandiser === 'string') patch.merchandiser = asString(req.body.merchandiser, 120);
    if (typeof req.body?.notes === 'string') patch.notes = asString(req.body.notes, 800);

    const updated = await repository.updateOrder(id, patch, req.authUser!.username);
    if (!updated) {
      res.status(404).json({ error: 'Production order not found.' });
      return;
    }
    res.json({ order: updated });
  } catch (err) {
    console.error('Update order error:', err);
    res.status(500).json({ error: 'Failed to update production order.' });
  }
});

app.delete('/api/orders/:id', requireAuth, requireRole(['admin']), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const deleted = await repository.deleteOrder(asString(req.params.id, 100));
    if (!deleted) {
      res.status(404).json({ error: 'Production order not found.' });
      return;
    }
    res.json({ deleted: true });
  } catch (err) {
    console.error('Delete order error:', err);
    res.status(500).json({ error: 'Failed to delete production order.' });
  }
});

// --- MONTHLY ATTENDANCE, OVERTIME & LEAVE/ABSENT ---
app.get('/api/attendance', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const monthKey = asString(req.query.monthKey, 10);
    const dateKey = asString(req.query.dateKey, 12);
    const workerId = asString(req.query.workerId, 100);
    const records = await repository.listAttendance({
      monthKey: /^\d{4}-\d{2}$/.test(monthKey) ? monthKey : undefined,
      dateKey: isValidDateKey(dateKey) ? dateKey : undefined,
      workerId: workerId || undefined,
    });
    res.json({ records });
  } catch (err) {
    console.error('List attendance error:', err);
    res.status(500).json({ error: 'Failed to load attendance records.' });
  }
});

app.post('/api/attendance', requireAuth, requireRole(['admin', 'manager']), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const workerId = asString(req.body?.workerId, 100);
    const employeeId = asString(req.body?.employeeId, 40);
    const workerName = asString(req.body?.workerName, 120);
    const designation = asString(req.body?.designation, 120) || 'Operator';
    const salaryCategory = asString(req.body?.salaryCategory, 60) || 'Category C';
    const dateKey = asString(req.body?.dateKey, 20);
    const status = VALID_ATTENDANCE_STATUS.includes(req.body?.status)
      ? (req.body.status as AttendanceStatus)
      : 'Present';
    const overtimeHours =
      status === 'Present' || status === 'Weekly Off' || status === 'Holiday'
        ? Math.max(0, Math.min(16, asNumber(req.body?.overtimeHours, 0)))
        : 0;
    const notes = asString(req.body?.notes, 400);

    if (!workerId || !employeeId || !workerName || !isValidDateKey(dateKey)) {
      res.status(400).json({ error: 'Worker details and valid YYYY-MM-DD date are required.' });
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
        notes,
      },
      req.authUser!.username
    );
    res.status(201).json({ record });
  } catch (err) {
    console.error('Upsert attendance error:', err);
    res.status(500).json({ error: 'Failed to save attendance record.' });
  }
});

app.post('/api/attendance/bulk', requireAuth, requireRole(['admin', 'manager']), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const entries = Array.isArray(req.body?.entries) ? req.body.entries : [];
    if (entries.length === 0 || entries.length > 500) {
      res.status(400).json({ error: 'Provide between 1 and 500 attendance entries.' });
      return;
    }

    const saved = [];
    for (const item of entries) {
      const workerId = asString(item?.workerId, 100);
      const employeeId = asString(item?.employeeId, 40);
      const workerName = asString(item?.workerName, 120);
      const designation = asString(item?.designation, 120) || 'Operator';
      const salaryCategory = asString(item?.salaryCategory, 60) || 'Category C';
      const dateKey = asString(item?.dateKey, 20);
      const status = VALID_ATTENDANCE_STATUS.includes(item?.status)
        ? (item.status as AttendanceStatus)
        : 'Present';
      const overtimeHours =
        status === 'Present' || status === 'Weekly Off' || status === 'Holiday'
          ? Math.max(0, Math.min(16, asNumber(item?.overtimeHours, 0)))
          : 0;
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
          notes,
        },
        req.authUser!.username
      );
      saved.push(rec);
    }

    res.status(201).json({ records: saved });
  } catch (err) {
    console.error('Bulk upsert attendance error:', err);
    res.status(500).json({ error: 'Failed to save daily attendance sheet.' });
  }
});

app.put('/api/attendance/:id', requireAuth, requireRole(['admin', 'manager']), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const id = asString(req.params.id, 100);
    const patch: { status?: AttendanceStatus; overtimeHours?: number; notes?: string } = {};
    if (VALID_ATTENDANCE_STATUS.includes(req.body?.status)) {
      patch.status = req.body.status;
    }
    if (req.body?.overtimeHours !== undefined) {
      patch.overtimeHours = Math.max(0, Math.min(16, asNumber(req.body.overtimeHours, 0)));
    }
    if (typeof req.body?.notes === 'string') {
      patch.notes = asString(req.body.notes, 400);
    }
    if (patch.status === 'Absent' || patch.status === 'Leave') {
      patch.overtimeHours = 0;
    }

    const updated = await repository.updateAttendanceById(id, patch, req.authUser!.username);
    if (!updated) {
      res.status(404).json({ error: 'Attendance record not found.' });
      return;
    }
    res.json({ record: updated });
  } catch (err) {
    console.error('Update attendance error:', err);
    res.status(500).json({ error: 'Failed to update attendance record.' });
  }
});

app.delete('/api/attendance/:id', requireAuth, requireRole(['admin']), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const deleted = await repository.deleteAttendance(asString(req.params.id, 100));
    if (!deleted) {
      res.status(404).json({ error: 'Attendance record not found.' });
      return;
    }
    res.json({ deleted: true });
  } catch (err) {
    console.error('Delete attendance error:', err);
    res.status(500).json({ error: 'Failed to delete attendance record.' });
  }
});

// --- COMPANY INCOME & EXPENSE ACCOUNTING LEDGER ---
app.get('/api/accounting', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const dateKey = asString(req.query.dateKey, 12);
    const monthKey = asString(req.query.monthKey, 10);
    const yearRaw = asString(req.query.year, 6);
    const parsedYear = /^\d{4}$/.test(yearRaw) ? Number(yearRaw) : undefined;
    const typeRaw = asString(req.query.type, 16);
    const type: AccountingEntryType | undefined =
      typeRaw === 'income' || typeRaw === 'expense' ? typeRaw : undefined;
    const category = asString(req.query.category, 100);
    const search = asString(req.query.search, 120);

    const entries = await repository.listAccountingEntries({
      dateKey: isValidDateKey(dateKey) ? dateKey : undefined,
      monthKey: /^\d{4}-\d{2}$/.test(monthKey) ? monthKey : undefined,
      year: parsedYear,
      type,
      category: category || undefined,
      search: search || undefined,
    });

    const totalIncomeBdt = entries
      .filter((e) => e.type === 'income')
      .reduce((sum, e) => sum + e.amountBdt, 0);
    const totalExpenseBdt = entries
      .filter((e) => e.type === 'expense')
      .reduce((sum, e) => sum + e.amountBdt, 0);

    res.json({
      entries,
      summary: {
        totalIncomeBdt,
        totalExpenseBdt,
        netBalanceBdt: totalIncomeBdt - totalExpenseBdt,
      },
    });
  } catch (err) {
    console.error('List accounting error:', err);
    res.status(500).json({ error: 'Failed to load company accounting ledger.' });
  }
});

app.post('/api/accounting', requireAuth, requireRole(['admin', 'manager']), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const type: AccountingEntryType = req.body?.type === 'expense' ? 'expense' : 'income';
    const dateKey = asString(req.body?.dateKey, 20);
    const title = asString(req.body?.title, 180);
    const category = asString(req.body?.category, 100);
    const amountBdt = Math.max(0, asNumber(req.body?.amountBdt, 0));
    const notes = asString(req.body?.notes, 600);

    if (!isValidDateKey(dateKey) || !title || !category || amountBdt <= 0) {
      res.status(400).json({
        error: 'Valid YYYY-MM-DD date, description/title, category, and positive amount are required.',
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
        notes,
      },
      req.authUser!.username
    );
    res.status(201).json({ entry });
  } catch (err) {
    console.error('Create accounting error:', err);
    res.status(500).json({ error: 'Failed to save accounting entry.' });
  }
});

app.put('/api/accounting/:id', requireAuth, requireRole(['admin', 'manager']), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const id = asString(req.params.id, 100);
    const patch: Record<string, unknown> = {};
    if (req.body?.type === 'income' || req.body?.type === 'expense') {
      patch.type = req.body.type;
    }
    if (typeof req.body?.dateKey === 'string' && isValidDateKey(req.body.dateKey)) {
      patch.dateKey = req.body.dateKey;
      patch.monthKey = req.body.dateKey.slice(0, 7);
      patch.year = Number(req.body.dateKey.slice(0, 4));
    }
    if (typeof req.body?.title === 'string' && req.body.title.trim()) {
      patch.title = asString(req.body.title, 180);
    }
    if (typeof req.body?.category === 'string' && req.body.category.trim()) {
      patch.category = asString(req.body.category, 100);
    }
    if (req.body?.amountBdt !== undefined) {
      const amt = asNumber(req.body.amountBdt, -1);
      if (amt <= 0) {
        res.status(400).json({ error: 'Amount must be greater than zero.' });
        return;
      }
      patch.amountBdt = amt;
    }
    if (typeof req.body?.notes === 'string') {
      patch.notes = asString(req.body.notes, 600);
    }

    const updated = await repository.updateAccountingEntry(id, patch, req.authUser!.username);
    if (!updated) {
      res.status(404).json({ error: 'Accounting entry not found.' });
      return;
    }
    res.json({ entry: updated });
  } catch (err) {
    console.error('Update accounting error:', err);
    res.status(500).json({ error: 'Failed to update accounting entry.' });
  }
});

app.delete('/api/accounting/:id', requireAuth, requireRole(['admin']), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const deleted = await repository.deleteAccountingEntry(asString(req.params.id, 100));
    if (!deleted) {
      res.status(404).json({ error: 'Accounting entry not found.' });
      return;
    }
    res.json({ deleted: true });
  } catch (err) {
    console.error('Delete accounting error:', err);
    res.status(500).json({ error: 'Failed to delete accounting entry.' });
  }
});

// --- FACTORY PROFILE & ADMIN SETTINGS ---
app.get('/api/settings', async (_req: Request, res: Response) => {
  try {
    const settings = await repository.getFactorySettings();
    res.json({ settings });
  } catch (err) {
    console.error('Get factory settings error:', err);
    res.status(500).json({ error: 'Failed to load factory settings.' });
  }
});

app.put('/api/settings', requireAuth, requireRole(['admin']), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const patch: Record<string, unknown> = {};
    if (typeof req.body?.companyName === 'string' && req.body.companyName.trim()) {
      patch.companyName = asString(req.body.companyName, 140);
    }
    if (typeof req.body?.tagline === 'string') patch.tagline = asString(req.body.tagline, 160);
    if (typeof req.body?.managerName === 'string' && req.body.managerName.trim()) {
      patch.managerName = asString(req.body.managerName, 120);
    }
    if (typeof req.body?.managerTitle === 'string') {
      patch.managerTitle = asString(req.body.managerTitle, 80);
    }
    if (Array.isArray(req.body?.phones)) {
      patch.phones = req.body.phones.map((p: unknown) => asString(p, 40)).filter(Boolean);
    }
    if (typeof req.body?.whatsappNumber === 'string') {
      patch.whatsappNumber = asString(req.body.whatsappNumber, 40);
    }
    if (typeof req.body?.email === 'string' && req.body.email.trim()) {
      patch.email = asString(req.body.email, 120);
    }
    if (typeof req.body?.address === 'string' && req.body.address.trim()) {
      patch.address = asString(req.body.address, 220);
    }
    if (typeof req.body?.country === 'string') patch.country = asString(req.body.country, 80);
    if (typeof req.body?.operatingHours === 'string') {
      patch.operatingHours = asString(req.body.operatingHours, 140);
    }
    if (req.body?.standardShiftHours !== undefined) {
      patch.standardShiftHours = Math.max(1, Math.min(16, asNumber(req.body.standardShiftHours, 8)));
    }
    if (req.body?.overtimeMultiplier !== undefined) {
      patch.overtimeMultiplier = Math.max(1, Math.min(5, asNumber(req.body.overtimeMultiplier, 2)));
    }
    if (typeof req.body?.weeklyOffDay === 'string') {
      patch.weeklyOffDay = asString(req.body.weeklyOffDay, 40);
    }
    if (Array.isArray(req.body?.designations)) {
      const cleaned = req.body.designations.map((d: unknown) => asString(d, 80)).filter(Boolean);
      if (cleaned.length > 0) patch.designations = cleaned;
    }
    if (Array.isArray(req.body?.salaryCategories)) {
      const cleaned = req.body.salaryCategories.map((c: unknown) => asString(c, 60)).filter(Boolean);
      if (cleaned.length > 0) patch.salaryCategories = cleaned;
    }

    const updated = await repository.updateFactorySettings(patch as any, req.authUser!.username);
    res.json({ settings: updated });
  } catch (err) {
    console.error('Update factory settings error:', err);
    res.status(500).json({ error: 'Failed to save factory settings.' });
  }
});

// --- QUALITY INSPECTION LOGS ---
const VALID_QUALITY_STATUS: QualityStatus[] = ['Passed', 'Rework Required', 'Hold'];

app.get('/api/quality-logs', requireAuth, async (_req: AuthenticatedRequest, res: Response) => {
  try {
    const logs = await repository.listQualityLogs();
    res.json({ logs });
  } catch (err) {
    console.error('List quality logs error:', err);
    res.status(500).json({ error: 'Failed to load quality inspection logs.' });
  }
});

app.post('/api/quality-logs', requireAuth, requireRole(['admin', 'manager']), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const dateKey = asString(req.body?.dateKey, 20);
    const poNumber = asString(req.body?.poNumber, 60);
    const buyerName = asString(req.body?.buyerName, 120);
    const lineName = asString(req.body?.lineName, 60);
    const inspectedQty = Math.max(1, asNumber(req.body?.inspectedQty, 0));
    const passedQty = Math.max(0, asNumber(req.body?.passedQty, 0));
    const defectQty = Math.max(0, asNumber(req.body?.defectQty, 0));
    const defectType = asString(req.body?.defectType, 140) || 'None';
    const inspectorName = asString(req.body?.inspectorName, 120);
    const status = VALID_QUALITY_STATUS.includes(req.body?.status)
      ? (req.body.status as QualityStatus)
      : 'Passed';
    const notes = asString(req.body?.notes, 600);

    if (!isValidDateKey(dateKey) || !poNumber || !buyerName || !lineName || !inspectorName) {
      res.status(400).json({
        error: 'Valid YYYY-MM-DD date, PO number, buyer, line, and inspector name are required.',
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
        notes,
      },
      req.authUser!.username
    );
    res.status(201).json({ log });
  } catch (err) {
    console.error('Create quality log error:', err);
    res.status(500).json({ error: 'Failed to create quality inspection log.' });
  }
});

app.put('/api/quality-logs/:id', requireAuth, requireRole(['admin', 'manager']), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const id = asString(req.params.id, 100);
    const patch: Record<string, unknown> = {};
    if (typeof req.body?.dateKey === 'string' && isValidDateKey(req.body.dateKey)) {
      patch.dateKey = req.body.dateKey;
    }
    if (typeof req.body?.poNumber === 'string') patch.poNumber = asString(req.body.poNumber, 60);
    if (typeof req.body?.buyerName === 'string') patch.buyerName = asString(req.body.buyerName, 120);
    if (typeof req.body?.lineName === 'string') patch.lineName = asString(req.body.lineName, 60);
    if (req.body?.inspectedQty !== undefined) {
      patch.inspectedQty = Math.max(1, asNumber(req.body.inspectedQty, 1));
    }
    if (req.body?.passedQty !== undefined) {
      patch.passedQty = Math.max(0, asNumber(req.body.passedQty, 0));
    }
    if (req.body?.defectQty !== undefined) {
      patch.defectQty = Math.max(0, asNumber(req.body.defectQty, 0));
    }
    if (typeof req.body?.defectType === 'string') patch.defectType = asString(req.body.defectType, 140);
    if (typeof req.body?.inspectorName === 'string') {
      patch.inspectorName = asString(req.body.inspectorName, 120);
    }
    if (VALID_QUALITY_STATUS.includes(req.body?.status)) patch.status = req.body.status;
    if (typeof req.body?.notes === 'string') patch.notes = asString(req.body.notes, 600);

    const updated = await repository.updateQualityLog(id, patch, req.authUser!.username);
    if (!updated) {
      res.status(404).json({ error: 'Quality log not found.' });
      return;
    }
    res.json({ log: updated });
  } catch (err) {
    console.error('Update quality log error:', err);
    res.status(500).json({ error: 'Failed to update quality inspection log.' });
  }
});

app.delete('/api/quality-logs/:id', requireAuth, requireRole(['admin']), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const deleted = await repository.deleteQualityLog(asString(req.params.id, 100));
    if (!deleted) {
      res.status(404).json({ error: 'Quality log not found.' });
      return;
    }
    res.json({ deleted: true });
  } catch (err) {
    console.error('Delete quality log error:', err);
    res.status(500).json({ error: 'Failed to delete quality inspection log.' });
  }
});

// --- MANAGING DIRECTORS / OWNERS ---
function sanitizeHttpUrl(value: unknown, maxLen = 300): string {
  const raw = asString(value, maxLen);
  if (!raw) return '';
  if (/^(javascript|data|vbscript):/i.test(raw)) return '';
  const candidate = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
  try {
    const parsed = new URL(candidate);
    if (
      (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
      parsed.hostname.includes('.')
    ) {
      return parsed.toString();
    }
  } catch {
    // ignore invalid URL
  }
  return '';
}

function parseOptionalBoundedNumber(
  value: unknown,
  min: number,
  max: number
): number | null {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  return Math.max(min, Math.min(max, n));
}

app.get('/api/owners', async (req: Request, res: Response) => {
  try {
    let includeConfidential = false;
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const payload = verifySessionToken(authHeader.slice(7).trim());
      if (payload) {
        const caller = await repository.findUserById(payload.userId);
        if (caller && caller.status === 'active' && caller.role === 'admin') {
          includeConfidential = true;
        }
      }
    }
    const owners = await repository.listOwners({ includeConfidential });
    res.json({ owners });
  } catch (err) {
    console.error('List owners error:', err);
    res.status(500).json({ error: 'Failed to load company owners.' });
  }
});

app.post('/api/owners', requireAuth, requireRole(['admin']), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const fullName = asString(req.body?.fullName, 140);
    const title = asString(req.body?.title, 120);
    const phone = asString(req.body?.phone, 60);
    const email = asString(req.body?.email, 120);
    const whatsapp = asString(req.body?.whatsapp, 60);
    const photoUrl = sanitizeImageInput(req.body?.photoUrl);
    const bio = asString(req.body?.bio, 5000);
    const highlights = asString(req.body?.highlights, 2000);
    const education = asString(req.body?.education, 200);
    const experienceYears = parseOptionalBoundedNumber(req.body?.experienceYears, 0, 80);
    const linkedinUrl = sanitizeHttpUrl(req.body?.linkedinUrl, 300);
    const signatureUrl = sanitizeImageInput(req.body?.signatureUrl);
    const sharePercentage = parseOptionalBoundedNumber(req.body?.sharePercentage, 0, 100);
    const nidOrTinNumber = asString(req.body?.nidOrTinNumber, 80);
    const orderIndex = asNumber(req.body?.orderIndex, 0);
    const status = req.body?.status === 'Honorary' || req.body?.status === 'Advisor'
      ? req.body.status
      : 'Active';

    if (!fullName || !title || !bio) {
      res.status(400).json({ error: 'Full name, title/designation, and bio-data are required.' });
      return;
    }

    const owner = await repository.createOwner(
      {
        fullName,
        title,
        phone: phone || undefined,
        email: email || undefined,
        whatsapp: whatsapp || undefined,
        photoUrl,
        bio,
        highlights: highlights || undefined,
        education: education || undefined,
        experienceYears: experienceYears ?? undefined,
        linkedinUrl: linkedinUrl || undefined,
        signatureUrl,
        sharePercentage: sharePercentage ?? undefined,
        nidOrTinNumber: nidOrTinNumber || undefined,
        orderIndex,
        status,
      },
      req.authUser!.username
    );
    res.status(201).json({ owner });
  } catch (err) {
    console.error('Create owner error:', err);
    res.status(500).json({ error: 'Failed to register owner bio-data.' });
  }
});

app.put('/api/owners/:id', requireAuth, requireRole(['admin']), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const id = asString(req.params.id, 100);
    const patch: Record<string, unknown> = {};
    if (typeof req.body?.fullName === 'string') patch.fullName = asString(req.body.fullName, 140);
    if (typeof req.body?.title === 'string') patch.title = asString(req.body.title, 120);
    if (typeof req.body?.phone === 'string') patch.phone = asString(req.body.phone, 60);
    if (typeof req.body?.email === 'string') patch.email = asString(req.body.email, 120);
    if (typeof req.body?.whatsapp === 'string') patch.whatsapp = asString(req.body.whatsapp, 60);
    if (req.body?.photoUrl !== undefined) patch.photoUrl = sanitizeImageInput(req.body.photoUrl) || '';
    if (typeof req.body?.bio === 'string') patch.bio = asString(req.body.bio, 5000);
    if (typeof req.body?.highlights === 'string') patch.highlights = asString(req.body.highlights, 2000);
    if (typeof req.body?.education === 'string') patch.education = asString(req.body.education, 200);
    if (req.body?.experienceYears !== undefined) {
      patch.experienceYears = parseOptionalBoundedNumber(req.body.experienceYears, 0, 80);
    }
    if (typeof req.body?.linkedinUrl === 'string') {
      patch.linkedinUrl = sanitizeHttpUrl(req.body.linkedinUrl, 300);
    }
    if (req.body?.signatureUrl !== undefined) {
      patch.signatureUrl = sanitizeImageInput(req.body.signatureUrl) || '';
    }
    if (req.body?.sharePercentage !== undefined) {
      patch.sharePercentage = parseOptionalBoundedNumber(req.body.sharePercentage, 0, 100);
    }
    if (typeof req.body?.nidOrTinNumber === 'string') {
      patch.nidOrTinNumber = asString(req.body.nidOrTinNumber, 80);
    }
    if (req.body?.orderIndex !== undefined) patch.orderIndex = asNumber(req.body.orderIndex, 0);
    if (['Active', 'Honorary', 'Advisor'].includes(req.body?.status)) patch.status = req.body.status;

    const updated = await repository.updateOwner(id, patch, req.authUser!.username);
    if (!updated) {
      res.status(404).json({ error: 'Owner profile not found.' });
      return;
    }
    res.json({ owner: updated });
  } catch (err) {
    console.error('Update owner error:', err);
    res.status(500).json({ error: 'Failed to update owner profile.' });
  }
});

app.delete('/api/owners/:id', requireAuth, requireRole(['admin']), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const deleted = await repository.deleteOwner(asString(req.params.id, 100));
    if (!deleted) {
      res.status(404).json({ error: 'Owner profile not found.' });
      return;
    }
    res.json({ deleted: true });
  } catch (err) {
    console.error('Delete owner error:', err);
    res.status(500).json({ error: 'Failed to delete owner profile.' });
  }
});

// --- FACTORY FEED POSTS ---
const VALID_FEED_CATEGORIES = [
  'operator_spotlight',
  'owner_update',
  'milestone',
  'operational_notice',
  'factory_news',
];

function sanitizeFeedPhotos(input: unknown, fallbackSingle?: string): string[] {
  const list: string[] = [];
  if (Array.isArray(input)) {
    for (const item of input) {
      const clean = sanitizeImageInput(item);
      if (clean && !list.includes(clean)) {
        list.push(clean);
      }
      if (list.length >= 4) break;
    }
  }
  if (list.length === 0 && fallbackSingle) {
    list.push(fallbackSingle);
  }
  return list.slice(0, 4);
}

app.get('/api/feed-posts', async (req: Request, res: Response) => {
  try {
    const category = typeof req.query.category === 'string' ? req.query.category : undefined;
    const departmentTag =
      typeof req.query.departmentTag === 'string' ? req.query.departmentTag : undefined;
    const posts = await repository.listFeedPosts(category, departmentTag);
    res.json({ posts });
  } catch (err) {
    console.error('List feed posts error:', err);
    res.status(500).json({ error: 'Failed to load factory feed posts.' });
  }
});

app.post('/api/feed-posts', requireAuth, requireRole(['admin']), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const category = VALID_FEED_CATEGORIES.includes(req.body?.category)
      ? req.body.category
      : 'factory_news';
    const title = asString(req.body?.title, 200);
    const content = asString(req.body?.content, 8000);
    const singlePhoto = sanitizeImageInput(req.body?.photoUrl);
    const photos = sanitizeFeedPhotos(req.body?.photos, singlePhoto);
    const photoUrl = singlePhoto || photos[0];
    const caption = asString(req.body?.caption, 400);
    const workerName = asString(req.body?.workerName, 120);
    const workerDesignation = asString(req.body?.workerDesignation, 100);
    const workerPhotoUrl = sanitizeImageInput(req.body?.workerPhotoUrl);
    const badge = asString(req.body?.badge, 100);
    const departmentTag = asString(req.body?.departmentTag, 80);
    const isPinned = Boolean(req.body?.isPinned);
    const rawEventDate = asString(req.body?.eventDate, 20);
    const eventDate = isValidDateKey(rawEventDate) ? rawEventDate : undefined;

    if (!title || !content) {
      res.status(400).json({ error: 'Post title and story content are required.' });
      return;
    }

    const post = await repository.createFeedPost(
      {
        category,
        title,
        content,
        photoUrl,
        photos: photos.length > 0 ? photos : undefined,
        caption: caption || undefined,
        workerName: workerName || undefined,
        workerDesignation: workerDesignation || undefined,
        workerPhotoUrl: workerPhotoUrl || undefined,
        badge: badge || undefined,
        departmentTag: departmentTag || undefined,
        isPinned,
        eventDate,
        likesCount: 0,
        celebrationsCount: 0,
        authorName: req.authUser!.fullName,
        authorRole: req.authUser!.role === 'admin' ? 'Executive Admin' : 'Factory Management',
      },
      req.authUser!.username
    );
    res.status(201).json({ post });
  } catch (err) {
    console.error('Create feed post error:', err);
    res.status(500).json({ error: 'Failed to publish factory feed post.' });
  }
});

app.put('/api/feed-posts/:id', requireAuth, requireRole(['admin']), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const id = asString(req.params.id, 100);
    const patch: Record<string, unknown> = {};
    if (VALID_FEED_CATEGORIES.includes(req.body?.category)) patch.category = req.body.category;
    if (typeof req.body?.title === 'string') patch.title = asString(req.body.title, 200);
    if (typeof req.body?.content === 'string') patch.content = asString(req.body.content, 8000);
    if (Array.isArray(req.body?.photos)) {
      const sanitizedPhotos = sanitizeFeedPhotos(req.body.photos);
      patch.photos = sanitizedPhotos;
      patch.photoUrl = sanitizedPhotos[0] || '';
    } else if (req.body?.photoUrl !== undefined) {
      const cleanSingle = sanitizeImageInput(req.body.photoUrl) || '';
      patch.photoUrl = cleanSingle;
      patch.photos = cleanSingle ? [cleanSingle] : [];
    }
    if (typeof req.body?.caption === 'string') patch.caption = asString(req.body.caption, 400);
    if (typeof req.body?.workerName === 'string') patch.workerName = asString(req.body.workerName, 120);
    if (typeof req.body?.workerDesignation === 'string') {
      patch.workerDesignation = asString(req.body.workerDesignation, 100);
    }
    if (req.body?.workerPhotoUrl !== undefined) {
      patch.workerPhotoUrl = sanitizeImageInput(req.body.workerPhotoUrl) || '';
    }
    if (typeof req.body?.badge === 'string') patch.badge = asString(req.body.badge, 100);
    if (typeof req.body?.departmentTag === 'string') {
      patch.departmentTag = asString(req.body.departmentTag, 80);
    }
    if (typeof req.body?.isPinned === 'boolean') {
      patch.isPinned = req.body.isPinned;
    }
    if (typeof req.body?.eventDate === 'string') {
      const rawDate = asString(req.body.eventDate, 20);
      patch.eventDate = isValidDateKey(rawDate) ? rawDate : '';
    }

    const updated = await repository.updateFeedPost(id, patch, req.authUser!.username);
    if (!updated) {
      res.status(404).json({ error: 'Feed post not found.' });
      return;
    }
    res.json({ post: updated });
  } catch (err) {
    console.error('Update feed post error:', err);
    res.status(500).json({ error: 'Failed to update feed post.' });
  }
});

app.delete('/api/feed-posts/:id', requireAuth, requireRole(['admin']), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const deleted = await repository.deleteFeedPost(asString(req.params.id, 100));
    if (!deleted) {
      res.status(404).json({ error: 'Feed post not found.' });
      return;
    }
    res.json({ deleted: true });
  } catch (err) {
    console.error('Delete feed post error:', err);
    res.status(500).json({ error: 'Failed to delete feed post.' });
  }
});

app.post('/api/feed-posts/:id/like', async (req: Request, res: Response) => {
  try {
    const likesCount = await repository.likeFeedPost(asString(req.params.id, 100));
    if (likesCount === null) {
      res.status(404).json({ error: 'Feed post not found.' });
      return;
    }
    res.json({ likesCount });
  } catch (err) {
    console.error('Like feed post error:', err);
    res.status(500).json({ error: 'Failed to like feed post.' });
  }
});

app.post('/api/feed-posts/:id/celebrate', async (req: Request, res: Response) => {
  try {
    const celebrationsCount = await repository.celebrateFeedPost(asString(req.params.id, 100));
    if (celebrationsCount === null) {
      res.status(404).json({ error: 'Feed post not found.' });
      return;
    }
    res.json({ celebrationsCount });
  } catch (err) {
    console.error('Celebrate feed post error:', err);
    res.status(500).json({ error: 'Failed to celebrate feed post.' });
  }
});

// --- CONFIDENTIAL BUYER INQUIRIES & ORDERS ---
const VALID_BUYER_STATUS = [
  'Pending',
  'Contacted',
  'Sample Approved',
  'Order Confirmed',
  'In Production',
  'Completed',
  'Rejected',
];

// Public submission: Any buyer can submit an order / inquiry!
app.post('/api/buyer-inquiries', async (req: Request, res: Response) => {
  try {
    const buyerName = asString(req.body?.buyerName, 140);
    const companyName = asString(req.body?.companyName, 160);
    const email = asString(req.body?.email, 120);
    const phone = asString(req.body?.phone, 60);
    const whatsapp = asString(req.body?.whatsapp, 60);
    const country = asString(req.body?.country, 80) || 'Bangladesh';
    const garmentCategory = asString(req.body?.garmentCategory, 100);
    const quantityPcs = Math.max(1, asNumber(req.body?.quantityPcs, 1));
    const targetPrice = asString(req.body?.targetPrice, 80);
    const fabricSpecs = asString(req.body?.fabricSpecs, 500);
    const qualityRequirements = asString(req.body?.qualityRequirements, 500);
    const deliveryTimelineDays = Math.max(1, asNumber(req.body?.deliveryTimelineDays, 30));
    const targetDeliveryDate = asString(req.body?.targetDeliveryDate, 30);
    const samplePhotoUrl = sanitizeImageInput(req.body?.samplePhotoUrl);
    const buyerBio = asString(req.body?.buyerBio, 2000);
    const productionInstructions = asString(req.body?.productionInstructions, 4000);

    if (!buyerName || !companyName || !email || !phone || !garmentCategory || !quantityPcs) {
      res.status(400).json({
        error:
          'Buyer name, company name, email, phone number, garment category, and quantity are required.',
      });
      return;
    }

    const inquiry = await repository.createBuyerInquiry({
      buyerName,
      companyName,
      email,
      phone,
      whatsapp: whatsapp || undefined,
      country,
      garmentCategory,
      quantityPcs,
      targetPrice: targetPrice || undefined,
      fabricSpecs: fabricSpecs || undefined,
      qualityRequirements: qualityRequirements || undefined,
      deliveryTimelineDays,
      targetDeliveryDate: targetDeliveryDate || undefined,
      samplePhotoUrl: samplePhotoUrl || undefined,
      buyerBio: buyerBio || undefined,
      productionInstructions: productionInstructions || undefined,
      status: 'Pending',
    });

    res.status(201).json({
      ok: true,
      inquiryNumber: inquiry.inquiryNumber,
      message:
        'Your order inquiry has been submitted directly to Halima Fashion Ltd. Executive Management.',
    });
  } catch (err) {
    console.error('Submit buyer inquiry error:', err);
    res.status(500).json({ error: 'Failed to submit buyer order inquiry.' });
  }
});

// STRICTLY ADMIN-ONLY: List all buyer inquiries (Confidential!)
app.get(
  '/api/buyer-inquiries',
  requireAuth,
  requireRole(['admin']),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const status = typeof req.query.status === 'string' ? req.query.status : undefined;
      const inquiries = await repository.listBuyerInquiries(status);
      res.json({ inquiries });
    } catch (err) {
      console.error('List buyer inquiries error:', err);
      res.status(500).json({ error: 'Failed to load confidential buyer inquiries.' });
    }
  }
);

app.put(
  '/api/buyer-inquiries/:id',
  requireAuth,
  requireRole(['admin']),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const id = asString(req.params.id, 100);
      const patch: Record<string, unknown> = {};
      if (VALID_BUYER_STATUS.includes(req.body?.status)) patch.status = req.body.status;
      if (typeof req.body?.adminNotes === 'string') {
        patch.adminNotes = asString(req.body.adminNotes, 2000);
      }
      if (typeof req.body?.targetPrice === 'string') {
        patch.targetPrice = asString(req.body.targetPrice, 80);
      }
      if (req.body?.quantityPcs !== undefined) {
        patch.quantityPcs = Math.max(1, asNumber(req.body.quantityPcs, 1));
      }
      if (typeof req.body?.fabricSpecs === 'string') {
        patch.fabricSpecs = asString(req.body.fabricSpecs, 500);
      }

      const updated = await repository.updateBuyerInquiry(id, patch, req.authUser!.username);
      if (!updated) {
        res.status(404).json({ error: 'Buyer inquiry not found.' });
        return;
      }
      res.json({ inquiry: updated });
    } catch (err) {
      console.error('Update buyer inquiry error:', err);
      res.status(500).json({ error: 'Failed to update buyer inquiry.' });
    }
  }
);

app.delete(
  '/api/buyer-inquiries/:id',
  requireAuth,
  requireRole(['admin']),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const deleted = await repository.deleteBuyerInquiry(asString(req.params.id, 100));
      if (!deleted) {
        res.status(404).json({ error: 'Buyer inquiry not found.' });
        return;
      }
      res.json({ deleted: true });
    } catch (err) {
      console.error('Delete buyer inquiry error:', err);
      res.status(500).json({ error: 'Failed to delete buyer inquiry.' });
    }
  }
);

// Global JSON error handler for Express API routes (prevents HTML stack / unhandled crash on Vercel)
app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  console.error('Unhandled Express API error:', err);
  if (res.headersSent) {
    return;
  }
  const message = err instanceof Error ? err.message : 'Internal server error.';
  res.status(500).json({ error: message });
});

export default app;
