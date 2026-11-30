import { useState } from 'react';
import { KeyRound, ShieldCheck, UserPlus } from 'lucide-react';
import { api, type AuthSessionResponse } from '../lib/api';
import { BrandLogo } from './BrandLogo';

interface AuthPanelProps {
  hasAdmin: boolean;
  bootstrapPasscodeRequired: boolean;
  onAuthenticated: (session: AuthSessionResponse) => void;
}

export function AuthPanel({
  hasAdmin,
  bootstrapPasscodeRequired,
  onAuthenticated,
}: AuthPanelProps) {
  const [mode, setMode] = useState<'login' | 'request' | 'bootstrap' | 'recover'>(() =>
    hasAdmin ? 'login' : 'bootstrap'
  );
  const [identifier, setIdentifier] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [designation, setDesignation] = useState('Production Manager (PM)');
  const [password, setPassword] = useState('');
  const [bootstrapPasscode, setBootstrapPasscode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  async function handleBootstrap(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await api.bootstrapAdmin({
        username,
        email,
        fullName,
        password,
        bootstrapPasscode: bootstrapPasscodeRequired ? bootstrapPasscode : undefined,
      });
      onAuthenticated(res);
    } catch (err: any) {
      setError(err?.message || 'Unable to claim Administrator account.');
    } finally {
      setLoading(false);
    }
  }

  async function handleRecoverAdmin(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccessMessage(null);
    setLoading(true);
    try {
      const res = await api.recoverAdmin({
        username,
        email,
        fullName,
        password,
        bootstrapPasscode,
      });
      onAuthenticated(res);
    } catch (err: any) {
      setError(err?.message || 'Unable to activate Administrator account.');
    } finally {
      setLoading(false);
    }
  }

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccessMessage(null);
    setLoading(true);
    try {
      const res = await api.login(identifier, password);
      onAuthenticated(res);
    } catch (err: any) {
      setError(err?.message || 'Invalid sign-in credentials.');
    } finally {
      setLoading(false);
    }
  }

  async function handleRequestAccess(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccessMessage(null);
    setLoading(true);
    try {
      const res = await api.requestAccess({
        username,
        email,
        fullName,
        designation,
        password,
      });
      setSuccessMessage(res.message);
      setPassword('');
      setMode('login');
    } catch (err: any) {
      setError(err?.message || 'Unable to submit access request.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="bg-white dark:bg-[#0F1B33] border border-[#E6E0D4] dark:border-[#1E3258] rounded-xl overflow-hidden max-w-xl mx-auto">
      <div className="bg-[#0B162C] text-white px-6 py-5 border-b border-[#C9A45C]/40 flex items-start gap-3.5">
        <BrandLogo size="md" framed className="mt-0.5" />
        <div className="min-w-0">
          <p className="text-xs font-medium text-[#C9A45C]">
            Role-Based Factory Portal Access
          </p>
          <h3 className="font-display text-2xl font-semibold mt-0.5">
            {!hasAdmin && mode === 'bootstrap'
              ? 'Initialize Factory Administrator'
              : mode === 'recover'
              ? 'Activate / Recover Admin Account'
              : mode === 'request'
              ? 'Request Staff Credentials'
              : 'Authorized Staff Sign In'}
          </h3>
          <p className="text-xs text-slate-300 mt-1">
            {!hasAdmin && mode === 'bootstrap'
              ? 'Create the primary Admin account to manage PM, GM, Authorized Staff, and Viewer permissions.'
              : mode === 'recover'
              ? 'Verify your Server Bootstrap Passcode to activate or promote your Admin account immediately.'
              : 'Access workforce CVs, production order ledgers, and operational editing according to your assigned role.'}
          </p>
        </div>
      </div>

      <div className="p-6 space-y-5">
        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-[#142341] rounded-lg">
          {!hasAdmin && (
            <button
              type="button"
              onClick={() => {
                setMode('bootstrap');
                setError(null);
              }}
              className={`flex-1 px-3 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                mode === 'bootstrap'
                  ? 'bg-white dark:bg-[#0B162C] text-[#0B162C] dark:text-[#E2C27A] shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-[#0B162C] dark:hover:text-white'
              }`}
            >
              Claim Admin
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError(null);
            }}
            className={`flex-1 px-3 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
              mode === 'login'
                ? 'bg-white dark:bg-[#0B162C] text-[#0B162C] dark:text-[#E2C27A] shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:text-[#0B162C] dark:hover:text-white'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('request');
              setError(null);
            }}
            className={`flex-1 px-3 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
              mode === 'request'
                ? 'bg-white dark:bg-[#0B162C] text-[#0B162C] dark:text-[#E2C27A] shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:text-[#0B162C] dark:hover:text-white'
            }`}
          >
            Request Access
          </button>
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-200">
            {error}
          </div>
        )}
        {successMessage && (
          <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-200">
            {successMessage}
          </div>
        )}

        {mode === 'bootstrap' && !hasAdmin && (
          <form onSubmit={handleBootstrap} className="space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Admin Username
                </label>
                <input
                  type="text"
                  required
                  minLength={3}
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="niloy.admin"
                  className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-[#263C66] bg-white dark:bg-[#0B1528] text-[#0B162C] dark:text-slate-100 rounded-lg focus:outline-none focus:border-[#0B162C] dark:focus:border-[#C9A45C]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="MD. NILOY ISLAM"
                  className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-[#263C66] bg-white dark:bg-[#0B1528] text-[#0B162C] dark:text-slate-100 rounded-lg focus:outline-none focus:border-[#0B162C] dark:focus:border-[#C9A45C]"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                Corporate Email
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="kmd838474@gmail.com"
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-[#263C66] bg-white dark:bg-[#0B1528] text-[#0B162C] dark:text-slate-100 rounded-lg focus:outline-none focus:border-[#0B162C] dark:focus:border-[#C9A45C]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                Admin Password (6+ characters)
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-[#263C66] bg-white dark:bg-[#0B1528] text-[#0B162C] dark:text-slate-100 rounded-lg focus:outline-none focus:border-[#0B162C] dark:focus:border-[#C9A45C]"
              />
            </div>
            {bootstrapPasscodeRequired && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Server Bootstrap Passcode
                </label>
                <input
                  type="password"
                  required
                  value={bootstrapPasscode}
                  onChange={(e) => setBootstrapPasscode(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-[#263C66] bg-white dark:bg-[#0B1528] text-[#0B162C] dark:text-slate-100 rounded-lg focus:outline-none focus:border-[#0B162C] dark:focus:border-[#C9A45C]"
                />
              </div>
            )}
            <button
              type="submit"
              disabled={loading}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold bg-[#0B162C] dark:bg-[#C9A45C] text-white dark:text-[#0B162C] rounded-lg hover:bg-[#132240] dark:hover:bg-[#E2C27A] disabled:opacity-60 transition-colors"
            >
              <ShieldCheck className="w-4 h-4 text-[#C9A45C] dark:text-[#0B162C]" />
              <span>{loading ? 'Initializing...' : 'Claim Administrator Account'}</span>
            </button>
          </form>
        )}

        {mode === 'login' && (
          <form onSubmit={handleLogin} className="space-y-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                Username or Email
              </label>
              <input
                type="text"
                required
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="username or email"
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-[#263C66] bg-white dark:bg-[#0B1528] text-[#0B162C] dark:text-slate-100 placeholder:text-slate-400 rounded-lg focus:outline-none focus:border-[#0B162C] dark:focus:border-[#C9A45C]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                Password
              </label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-[#263C66] bg-white dark:bg-[#0B1528] text-[#0B162C] dark:text-slate-100 rounded-lg focus:outline-none focus:border-[#0B162C] dark:focus:border-[#C9A45C]"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold bg-[#0B162C] dark:bg-[#C9A45C] text-white dark:text-[#0B162C] rounded-lg hover:bg-[#132240] dark:hover:bg-[#E2C27A] disabled:opacity-60 transition-colors"
            >
              <KeyRound className="w-4 h-4 text-[#C9A45C] dark:text-[#0B162C]" />
              <span>{loading ? 'Signing In...' : 'Sign In to Portal'}</span>
            </button>
            {hasAdmin && bootstrapPasscodeRequired && (
              <div className="pt-2 border-t border-slate-100 dark:border-[#1E335A] text-center">
                <button
                  type="button"
                  onClick={() => {
                    setMode('recover');
                    setError(null);
                    setSuccessMessage(null);
                  }}
                  className="text-xs font-medium text-[#9A7835] dark:text-[#E2C27A] hover:text-[#0B162C] dark:hover:text-white underline underline-offset-4"
                >
                  Factory Owner? Activate or recover Admin with Bootstrap Passcode
                </button>
              </div>
            )}
          </form>
        )}

        {mode === 'recover' && hasAdmin && bootstrapPasscodeRequired && (
          <form onSubmit={handleRecoverAdmin} className="space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Admin Username
                </label>
                <input
                  type="text"
                  required
                  minLength={3}
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Jahangirhasan"
                  className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-[#263C66] bg-white dark:bg-[#0B1528] text-[#0B162C] dark:text-slate-100 placeholder:text-slate-400 rounded-lg focus:outline-none focus:border-[#0B162C] dark:focus:border-[#C9A45C]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="MD. NILOY ISLAM"
                  className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-[#263C66] bg-white dark:bg-[#0B1528] text-[#0B162C] dark:text-slate-100 placeholder:text-slate-400 rounded-lg focus:outline-none focus:border-[#0B162C] dark:focus:border-[#C9A45C]"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                Corporate Email
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="kmd838474@gmail.com"
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-[#263C66] bg-white dark:bg-[#0B1528] text-[#0B162C] dark:text-slate-100 placeholder:text-slate-400 rounded-lg focus:outline-none focus:border-[#0B162C] dark:focus:border-[#C9A45C]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                New / Account Password (6+ characters)
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-[#263C66] bg-white dark:bg-[#0B1528] text-[#0B162C] dark:text-slate-100 rounded-lg focus:outline-none focus:border-[#0B162C] dark:focus:border-[#C9A45C]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                Server Bootstrap Passcode (from Settings → Secrets)
              </label>
              <input
                type="password"
                required
                value={bootstrapPasscode}
                onChange={(e) => setBootstrapPasscode(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-[#263C66] bg-white dark:bg-[#0B1528] text-[#0B162C] dark:text-slate-100 rounded-lg focus:outline-none focus:border-[#0B162C] dark:focus:border-[#C9A45C]"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold bg-[#0B162C] dark:bg-[#C9A45C] text-white dark:text-[#0B162C] rounded-lg hover:bg-[#132240] dark:hover:bg-[#E2C27A] disabled:opacity-60 transition-colors"
            >
              <ShieldCheck className="w-4 h-4 text-[#C9A45C] dark:text-[#0B162C]" />
              <span>{loading ? 'Activating...' : 'Verify Passcode & Sign In as Admin'}</span>
            </button>
          </form>
        )}

        {mode === 'request' && (
          <form onSubmit={handleRequestAccess} className="space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Desired Username
                </label>
                <input
                  type="text"
                  required
                  minLength={3}
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-[#263C66] bg-white dark:bg-[#0B1528] text-[#0B162C] dark:text-slate-100 rounded-lg focus:outline-none focus:border-[#0B162C] dark:focus:border-[#C9A45C]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-[#263C66] bg-white dark:bg-[#0B1528] text-[#0B162C] dark:text-slate-100 rounded-lg focus:outline-none focus:border-[#0B162C] dark:focus:border-[#C9A45C]"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Email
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
                  Requested Designation
                </label>
                <input
                  type="text"
                  required
                  value={designation}
                  onChange={(e) => setDesignation(e.target.value)}
                  placeholder="PM / GM / QA Officer"
                  className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-[#263C66] bg-white dark:bg-[#0B1528] text-[#0B162C] dark:text-slate-100 placeholder:text-slate-400 rounded-lg focus:outline-none focus:border-[#0B162C] dark:focus:border-[#C9A45C]"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                Password (6+ characters)
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-[#263C66] bg-white dark:bg-[#0B1528] text-[#0B162C] dark:text-slate-100 rounded-lg focus:outline-none focus:border-[#0B162C] dark:focus:border-[#C9A45C]"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold bg-[#0B162C] dark:bg-[#C9A45C] text-white dark:text-[#0B162C] rounded-lg hover:bg-[#132240] dark:hover:bg-[#E2C27A] disabled:opacity-60 transition-colors"
            >
              <UserPlus className="w-4 h-4 text-[#C9A45C] dark:text-[#0B162C]" />
              <span>{loading ? 'Submitting...' : 'Submit for Admin Approval'}</span>
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
