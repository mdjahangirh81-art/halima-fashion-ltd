import mongoose from 'mongoose';

interface MongooseCache {
  conn: typeof mongoose | null;
  promise: Promise<typeof mongoose> | null;
  lastErrorMessage: string | null;
  lastFailureAt: number;
  lastUri: string | null;
}

declare global {
  var __mongooseCache: MongooseCache | undefined;
}

const cached: MongooseCache = globalThis.__mongooseCache ?? {
  conn: null,
  promise: null,
  lastErrorMessage: null,
  lastFailureAt: 0,
  lastUri: null,
};

globalThis.__mongooseCache = cached;

const RETRY_COOLDOWN_MS = 10_000;

function encodeCredentialPart(part: string): string {
  // Encode reserved URI delimiters and stray '%' without double-encoding valid %XX sequences
  return part.replace(/(%(?![0-9A-Fa-f]{2})|[@:/?#[\]\s])/g, (m) => encodeURIComponent(m));
}

function inspectAndNormalizeMongoUri(raw: string): {
  uri: string | null;
  hasAngleBracketPassword: boolean;
  hasExplicitDbName: boolean;
} {
  let uri = raw.trim();
  if (/^MONGODB_URI\s*=/i.test(uri)) {
    uri = uri.replace(/^MONGODB_URI\s*=/i, '').trim();
  }
  if (
    (uri.startsWith('"') && uri.endsWith('"')) ||
    (uri.startsWith("'") && uri.endsWith("'")) ||
    (uri.startsWith('`') && uri.endsWith('`'))
  ) {
    uri = uri.slice(1, -1).trim();
  }

  if (!uri || (!uri.startsWith('mongodb://') && !uri.startsWith('mongodb+srv://'))) {
    return { uri: null, hasAngleBracketPassword: false, hasExplicitDbName: false };
  }

  const schemeIdx = uri.indexOf('://');
  const schemeEnd = schemeIdx + 3;
  const pathStart = uri.indexOf('/', schemeEnd);
  const queryStart = uri.indexOf('?', schemeEnd);
  const authorityEnd =
    pathStart !== -1 && queryStart !== -1
      ? Math.min(pathStart, queryStart)
      : pathStart !== -1
      ? pathStart
      : queryStart !== -1
      ? queryStart
      : uri.length;

  const pathSlice =
    pathStart !== -1
      ? uri.slice(pathStart + 1, queryStart !== -1 && queryStart > pathStart ? queryStart : uri.length)
      : '';
  const hasExplicitDbName = pathSlice.trim().length > 0;

  const authority = uri.slice(schemeEnd, authorityEnd);
  const lastAt = authority.lastIndexOf('@');
  if (lastAt === -1) {
    return { uri, hasAngleBracketPassword: false, hasExplicitDbName };
  }

  const userinfo = authority.slice(0, lastAt);
  const host = authority.slice(lastAt + 1);
  const colonIdx = userinfo.indexOf(':');
  if (colonIdx === -1) {
    return { uri, hasAngleBracketPassword: false, hasExplicitDbName };
  }

  const rawUser = userinfo.slice(0, colonIdx);
  const rawPass = userinfo.slice(colonIdx + 1);
  const hasAngleBracketPassword = /^<.*>$/.test(rawPass) || rawPass.includes('<db_password>');

  const encodedUser = encodeCredentialPart(rawUser);
  const encodedPass = encodeCredentialPart(rawPass);

  const normalized = `${uri.slice(0, schemeEnd)}${encodedUser}:${encodedPass}@${host}${uri.slice(authorityEnd)}`;
  return { uri: normalized, hasAngleBracketPassword, hasExplicitDbName };
}

export function getMongoUri(): string | null {
  const raw = process.env.MONGODB_URI;
  if (!raw) return null;
  return inspectAndNormalizeMongoUri(raw).uri;
}

export function isMongoConfigured(): boolean {
  return Boolean(getMongoUri());
}

export function getLastMongoError(): string | null {
  return cached.lastErrorMessage;
}

export function resetMongoRetryCooldown(): void {
  cached.lastFailureAt = 0;
  cached.lastErrorMessage = null;
}

function formatMongoError(error: unknown, hasAngleBracketPassword: boolean): string {
  const msg = error instanceof Error ? error.message : String(error);
  if (hasAngleBracketPassword) {
    return 'MONGODB_URI still includes <...> around the password. Replace <db_password> with your actual MongoDB Atlas user password (without < or >) in Settings → Secrets, then click Apply changes.';
  }
  if (/bad auth|authentication failed/i.test(msg)) {
    return 'MongoDB Atlas rejected the Database Access username or password in MONGODB_URI. Verify the password under Atlas → Database Access → Database Users (use alphanumeric characters or URL-encoded symbols without < > brackets), update MONGODB_URI in Settings → Secrets, and click Apply changes.';
  }
  if (/enotfound|querysrv|timed out|econnrefused|server selection/i.test(msg)) {
    return 'Unable to reach MongoDB Atlas cluster. Check your MONGODB_URI host and Atlas Network Access allowlist (0.0.0.0/0).';
  }
  return 'MongoDB connection unavailable. Verify your MONGODB_URI secret.';
}

/**
 * Vercel-optimized MongoDB Atlas connection helper.
 * Caches the Mongoose connection across serverless invocations to prevent
 * exhausting MongoDB Atlas free-tier (M0) connection limits.
 */
export async function connectToDatabase(): Promise<typeof mongoose | null> {
  const raw = process.env.MONGODB_URI;
  if (!raw) {
    cached.lastErrorMessage = null;
    return null;
  }

  const { uri, hasAngleBracketPassword, hasExplicitDbName } = inspectAndNormalizeMongoUri(raw);
  if (!uri) {
    cached.lastErrorMessage =
      'MONGODB_URI must start with mongodb:// or mongodb+srv:// in Settings → Secrets.';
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
    cached.promise = mongoose
      .connect(uri, {
        ...(hasExplicitDbName ? {} : { dbName: process.env.MONGODB_DB?.trim() || 'halima_fashion' }),
        ...(hasExplicitAuthSource ? {} : { authSource: 'admin' }),
        bufferCommands: false,
        maxPoolSize: 10,
        serverSelectionTimeoutMS: 5000,
      })
      .then((mongooseInstance) => {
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
