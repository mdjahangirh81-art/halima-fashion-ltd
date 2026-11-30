import { useState } from 'react';
import { Check, Plus, Trash2 } from 'lucide-react';
import type { AccountStatus, UserAccount, UserRole } from '../types/factory';
import { ModalShell } from './ModalShell';

interface AccessControlViewProps {
  currentUser: UserAccount;
  users: UserAccount[];
  onCreateUser: (body: {
    username: string;
    email: string;
    fullName: string;
    designation: string;
    role: UserRole;
    status: AccountStatus;
    password: string;
  }) => Promise<void>;
  onUpdateUser: (
    id: string,
    patch: Partial<{
      role: UserRole;
      status: AccountStatus;
      designation: string;
    }>
  ) => Promise<void>;
  onDeleteUser: (id: string) => Promise<void>;
}

const ROLE_LABELS: Record<UserRole, string> = {
  admin: 'Admin (Full + Delete)',
  manager: 'PM / GM / Authorized Staff (Create & Edit Only)',
  viewer: 'Viewer / Standard Staff (Read-Only)',
};

export function AccessControlView({
  currentUser,
  users,
  onCreateUser,
  onUpdateUser,
  onDeleteUser,
}: AccessControlViewProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [designation, setDesignation] = useState('Production Manager (PM)');
  const [role, setRole] = useState<UserRole>('manager');
  const [status, setStatus] = useState<AccountStatus>('active');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await onCreateUser({
        username,
        email,
        fullName,
        designation,
        role,
        status,
        password,
      });
      setUsername('');
      setEmail('');
      setFullName('');
      setPassword('');
      setModalOpen(false);
    } catch (err: any) {
      setError(err?.message || 'Unable to create account.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#9A7835] dark:text-[#E2C27A]">
            Strict Role-Based Access Control (Admin Only)
          </p>
          <h2 className="font-display text-3xl font-semibold text-[#0B162C] dark:text-slate-100 mt-0.5">
            Account Approvals & Role Governance
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-300 mt-1">
            Only Admin can approve credentials, assign roles, or execute delete operations across the platform.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setError(null);
            setModalOpen(true);
          }}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#0B162C] dark:bg-[#C9A45C] text-white dark:text-[#0B162C] rounded-lg hover:bg-[#132240] dark:hover:bg-[#E2C27A] transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-3.5 h-3.5 text-[#C9A45C] dark:text-[#0B162C]" />
          <span>Create Approved Account</span>
        </button>
      </div>

      {/* Role Policy Matrix */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white dark:bg-[#0F1B33] border border-slate-200 dark:border-[#1E335A] rounded-xl p-4">
          <p className="text-xs font-semibold text-[#0B162C] dark:text-slate-100">01. Admin</p>
          <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
            Full access: create and approve accounts, assign roles, add/update all records, and holds exclusive Delete permissions.
          </p>
        </div>
        <div className="bg-white dark:bg-[#0F1B33] border border-slate-200 dark:border-[#1E335A] rounded-xl p-4">
          <p className="text-xs font-semibold text-[#0B162C] dark:text-slate-100">02. PM / GM / Authorized Staff</p>
          <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
            Admin-approved credentials: can add new records and update existing workers, schedules, and orders. Strictly no Delete access.
          </p>
        </div>
        <div className="bg-white dark:bg-[#0F1B33] border border-slate-200 dark:border-[#1E335A] rounded-xl p-4">
          <p className="text-xs font-semibold text-[#0B162C] dark:text-slate-100">03. Viewer / Standard Staff</p>
          <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
            Read-only access to factory schedules, workforce CVs, and order progress without create, edit, or delete rights.
          </p>
        </div>
      </div>

      {/* Mobile Stacked Account Cards */}
      <div className="md:hidden space-y-3">
        {users.map((u) => {
          const isSelf = u.id === currentUser.id;
          return (
            <div
              key={u.id}
              className="bg-white dark:bg-[#0F1B33] border border-slate-200 dark:border-[#1E335A] rounded-xl p-4 space-y-3 text-xs"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-semibold text-[#0B162C] dark:text-slate-100">
                    {u.fullName} {isSelf && <span className="text-[#9A7835] dark:text-[#E2C27A]">(You)</span>}
                  </p>
                  <p className="text-slate-500 dark:text-slate-400">{u.designation}</p>
                  <p className="font-mono text-[11px] text-[#0B162C] dark:text-slate-200 mt-1">
                    {u.username} · {u.email}
                  </p>
                </div>
                <span
                  className={`font-semibold shrink-0 ${
                    u.status === 'active'
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : u.status === 'pending'
                      ? 'text-amber-700 dark:text-amber-400'
                      : 'text-red-700 dark:text-red-400'
                  }`}
                >
                  {u.status === 'active'
                    ? 'Active'
                    : u.status === 'pending'
                    ? 'Pending'
                    : 'Suspended'}
                </span>
              </div>

              <div>
                <label className="block text-[10px] font-semibold text-slate-500 dark:text-slate-300 mb-1">
                  Assigned Role
                </label>
                <select
                  aria-label={`Role for ${u.fullName}`}
                  disabled={isSelf}
                  value={u.role}
                  onChange={(e) => onUpdateUser(u.id, { role: e.target.value as UserRole })}
                  className="w-full px-2.5 py-2 text-xs border border-slate-200 dark:border-[#263C66] rounded-lg bg-white dark:bg-[#0B1528] text-[#0B162C] dark:text-slate-100 disabled:bg-slate-50 dark:disabled:bg-[#142341]"
                >
                  <option value="admin">{ROLE_LABELS.admin}</option>
                  <option value="manager">{ROLE_LABELS.manager}</option>
                  <option value="viewer">{ROLE_LABELS.viewer}</option>
                </select>
              </div>

              <div className="pt-2 border-t border-slate-100 dark:border-[#1E335A] flex flex-wrap items-center justify-end gap-2">
                {u.status === 'pending' && (
                  <button
                    type="button"
                    onClick={() => onUpdateUser(u.id, { status: 'active' })}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-emerald-700 text-white rounded-lg"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Approve</span>
                  </button>
                )}
                {!isSelf && u.status === 'active' && (
                  <button
                    type="button"
                    onClick={() => onUpdateUser(u.id, { status: 'suspended' })}
                    className="px-3 py-1.5 text-xs font-medium border border-slate-200 dark:border-[#263C66] text-slate-700 dark:text-slate-200 rounded-lg"
                  >
                    Suspend
                  </button>
                )}
                {!isSelf && u.status === 'suspended' && (
                  <button
                    type="button"
                    onClick={() => onUpdateUser(u.id, { status: 'active' })}
                    className="px-3 py-1.5 text-xs font-medium border border-slate-200 dark:border-[#263C66] text-[#0B162C] dark:text-slate-100 rounded-lg"
                  >
                    Reactivate
                  </button>
                )}
                {!isSelf &&
                  (confirmDeleteId === u.id ? (
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={async () => {
                          await onDeleteUser(u.id);
                          setConfirmDeleteId(null);
                        }}
                        className="px-3 py-1.5 text-xs font-semibold bg-red-600 text-white rounded-lg"
                      >
                        Confirm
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
                      onClick={() => setConfirmDeleteId(u.id)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-red-700 dark:text-red-400 border border-red-200 dark:border-red-900/50 rounded-lg"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete</span>
                    </button>
                  ))}
              </div>
            </div>
          );
        })}
      </div>

      {/* Desktop Accounts Table */}
      <div className="hidden md:block bg-white dark:bg-[#0F1B33] border border-slate-200 dark:border-[#1E335A] rounded-xl overflow-x-auto">
        <table className="w-full text-left border-collapse min-w-[780px]">
          <thead>
            <tr className="border-b border-slate-200 dark:border-[#1E335A] bg-slate-50/70 dark:bg-[#142341] text-[11px] font-semibold text-slate-600 dark:text-slate-300">
              <th className="py-3 px-4">Staff Member</th>
              <th className="py-3 px-4">Username / Email</th>
              <th className="py-3 px-4">Assigned Role</th>
              <th className="py-3 px-4">Status</th>
              <th className="py-3 px-4 text-right">Governance Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-[#1E335A] text-xs">
            {users.map((u) => {
              const isSelf = u.id === currentUser.id;
              return (
                <tr key={u.id} className="hover:bg-slate-50/60 dark:hover:bg-[#142341]/70">
                  <td className="py-3.5 px-4">
                    <p className="font-semibold text-[#0B162C] dark:text-slate-100">
                      {u.fullName} {isSelf && <span className="text-[#9A7835] dark:text-[#E2C27A]">(You)</span>}
                    </p>
                    <p className="text-slate-500 dark:text-slate-400">{u.designation}</p>
                  </td>
                  <td className="py-3.5 px-4">
                    <p className="font-mono text-[#0B162C] dark:text-slate-100">{u.username}</p>
                    <p className="text-slate-500 dark:text-slate-400">{u.email}</p>
                  </td>
                  <td className="py-3.5 px-4">
                    <select
                      aria-label={`Role for ${u.fullName}`}
                      disabled={isSelf}
                      value={u.role}
                      onChange={(e) => onUpdateUser(u.id, { role: e.target.value as UserRole })}
                      className="px-2.5 py-1.5 text-xs border border-slate-200 dark:border-[#263C66] rounded-lg bg-white dark:bg-[#0B1528] text-[#0B162C] dark:text-slate-100 disabled:bg-slate-50 dark:disabled:bg-[#142341]"
                    >
                      <option value="admin">{ROLE_LABELS.admin}</option>
                      <option value="manager">{ROLE_LABELS.manager}</option>
                      <option value="viewer">{ROLE_LABELS.viewer}</option>
                    </select>
                  </td>
                  <td className="py-3.5 px-4">
                    <span
                      className={`font-semibold ${
                        u.status === 'active'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : u.status === 'pending'
                          ? 'text-amber-700 dark:text-amber-400'
                          : 'text-red-700 dark:text-red-400'
                      }`}
                    >
                      {u.status === 'active'
                        ? 'Active'
                        : u.status === 'pending'
                        ? 'Pending Approval'
                        : 'Suspended'}
                    </span>
                  </td>
                  <td className="py-3.5 px-4 text-right">
                    <div className="inline-flex items-center justify-end gap-2">
                      {u.status === 'pending' && (
                        <button
                          type="button"
                          onClick={() => onUpdateUser(u.id, { status: 'active' })}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold bg-emerald-700 text-white rounded-md hover:bg-emerald-800"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Approve</span>
                        </button>
                      )}
                      {!isSelf && u.status === 'active' && (
                        <button
                          type="button"
                          onClick={() => onUpdateUser(u.id, { status: 'suspended' })}
                          className="px-2.5 py-1 text-xs font-medium border border-slate-200 dark:border-[#263C66] text-slate-700 dark:text-slate-200 rounded-md hover:bg-slate-100 dark:hover:bg-[#1A2D52]"
                        >
                          Suspend
                        </button>
                      )}
                      {!isSelf && u.status === 'suspended' && (
                        <button
                          type="button"
                          onClick={() => onUpdateUser(u.id, { status: 'active' })}
                          className="px-2.5 py-1 text-xs font-medium border border-slate-200 dark:border-[#263C66] text-[#0B162C] dark:text-slate-100 rounded-md hover:bg-slate-100 dark:hover:bg-[#1A2D52]"
                        >
                          Reactivate
                        </button>
                      )}
                      {!isSelf &&
                        (confirmDeleteId === u.id ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={async () => {
                                await onDeleteUser(u.id);
                                setConfirmDeleteId(null);
                              }}
                              className="px-2.5 py-1 text-xs font-semibold bg-red-600 text-white rounded-md"
                            >
                              Confirm Delete
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-1.5 py-1 text-xs text-slate-500 dark:text-slate-300"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(u.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-md"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Delete</span>
                          </button>
                        ))}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <ModalShell
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        subtitle="Strict Admin Governance"
        title="Create Authorized Account"
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={handleCreate} className="flex-1 min-h-0 flex flex-col">
          <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 space-y-4">
            {error && (
              <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-xs text-red-700 dark:text-red-300">
                {error}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Username
                </label>
                <input
                  type="text"
                  required
                  minLength={3}
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="pm.rahman"
                  className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-[#263C66] bg-white dark:bg-[#0B1528] text-[#0B162C] dark:text-slate-100 rounded-lg"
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
                  className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-[#263C66] bg-white dark:bg-[#0B1528] text-[#0B162C] dark:text-slate-100 rounded-lg"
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
                  className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-[#263C66] bg-white dark:bg-[#0B1528] text-[#0B162C] dark:text-slate-100 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Designation
                </label>
                <input
                  type="text"
                  required
                  value={designation}
                  onChange={(e) => setDesignation(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-[#263C66] bg-white dark:bg-[#0B1528] text-[#0B162C] dark:text-slate-100 rounded-lg"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Role
                </label>
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value as UserRole)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-[#263C66] rounded-lg bg-white dark:bg-[#0B1528] text-[#0B162C] dark:text-slate-100"
                >
                  <option value="manager">PM / GM / Authorized Staff</option>
                  <option value="viewer">Viewer / Standard Staff</option>
                  <option value="admin">Admin</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Account Status
                </label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as AccountStatus)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-[#263C66] rounded-lg bg-white dark:bg-[#0B1528] text-[#0B162C] dark:text-slate-100"
                >
                  <option value="active">Active (Immediate Access)</option>
                  <option value="pending">Pending</option>
                </select>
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
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-[#263C66] bg-white dark:bg-[#0B1528] text-[#0B162C] dark:text-slate-100 rounded-lg"
              />
            </div>
          </div>

          <div className="shrink-0 border-t border-slate-200 dark:border-[#1E335A] bg-slate-50 dark:bg-[#0B1528] px-4 sm:px-6 py-3.5 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2.5 text-xs font-semibold border border-slate-200 dark:border-[#263C66] bg-white dark:bg-[#142341] text-slate-700 dark:text-slate-200 rounded-lg hover:text-[#0B162C] dark:hover:text-white min-h-[40px]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2.5 text-xs font-semibold bg-[#0B162C] dark:bg-[#C9A45C] text-white dark:text-[#0B162C] rounded-lg hover:bg-[#132240] dark:hover:bg-[#E2C27A] disabled:opacity-60 min-h-[40px]"
            >
              {submitting ? 'Creating...' : 'Create Account'}
            </button>
          </div>
        </form>
      </ModalShell>
    </div>
  );
}
