import { useMemo, useState } from 'react';
import { BaseCard } from '../cards';
import SelectField from '../SelectField';
import { ASSETS } from '../../data/catalogFallback';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../services/api';

const ROLE_OPTIONS = [
  { value: 'customer', label: 'Customer' },
  { value: 'staff', label: 'Staff' },
];

const ADMIN_ROLE_OPTION = { value: 'admin', label: 'Admin (Akun Khusus)' };
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function AdminUsersPanel({ users = [], onRefresh }) {
  const { user: currentUser } = useAuth();
  const [roleFilter, setRoleFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [form, setForm] = useState({
    full_name: '',
    email: '',
    phone_number: '',
    role: 'customer',
    password: '',
  });
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [feedback, setFeedback] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const isEditingSelf = Boolean(
    editingUser && currentUser?.id && String(editingUser.id) === String(currentUser.id),
  );
  const isEditingAdmin = Boolean(
    editingUser && String(editingUser.role || '').toLowerCase() === 'admin',
  );

  const editRoleOptions = useMemo(() => {
    if (isEditingSelf && isEditingAdmin) return [ADMIN_ROLE_OPTION];
    if (isEditingAdmin) return [ADMIN_ROLE_OPTION, ...ROLE_OPTIONS];
    const currentRole = String(form.role || '').trim();
    if (
      currentRole &&
      !ROLE_OPTIONS.some((opt) => opt.value === currentRole)
    ) {
      return [...ROLE_OPTIONS, { value: currentRole, label: currentRole }];
    }
    return ROLE_OPTIONS;
  }, [isEditingSelf, isEditingAdmin, form.role]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      const normalizedRole = String(u.role || 'customer').toLowerCase();
      const roleOk = roleFilter === 'all' || normalizedRole === roleFilter;
      const textOk =
        !q ||
        [u.full_name, u.email, u.phone_number, u.role]
          .filter(Boolean)
          .join(' ')
          .toLowerCase()
          .includes(q);
      return roleOk && textOk;
    });
  }, [users, roleFilter, search]);

  function openCreate() {
    setEditingUser(null);
    setForm({
      full_name: '',
      email: '',
      phone_number: '',
      role: 'customer',
      password: '',
    });
    setErrorMsg('');
    setFeedback('');
    setFormOpen(true);
  }

  function openEdit(u) {
    setEditingUser(u);
    setForm({
      full_name: u.full_name || '',
      email: u.email || '',
      phone_number: u.phone_number || '',
      role: String(u.role || 'customer').toLowerCase(),
      password: '',
    });
    setErrorMsg('');
    setFeedback('');
    setFormOpen(true);
  }

  function closeForm() {
    setFormOpen(false);
    setEditingUser(null);
    setErrorMsg('');
  }

  async function handleSave(e) {
    e.preventDefault();
    setErrorMsg('');
    setFeedback('');

    const fullName = form.full_name.trim();
    const email = form.email.trim().toLowerCase();
    const phone = form.phone_number.trim();
    const role = String(form.role || '').trim();
    const rawPassword = form.password || '';

    if (!fullName || fullName.length > 255) {
      setErrorMsg('Nama lengkap wajib diisi (maksimal 255 karakter).');
      return;
    }
    if (!EMAIL_REGEX.test(email) || email.length > 255) {
      setErrorMsg('Format email tidak valid.');
      return;
    }
    if (phone.length > 50) {
      setErrorMsg('Nomor telepon maksimal 50 karakter.');
      return;
    }
    if (!role || role.length > 50) {
      setErrorMsg('Role user wajib dipilih.');
      return;
    }
    if (rawPassword && (rawPassword.length < 8 || rawPassword.length > 128 || !rawPassword.trim())) {
      setErrorMsg('Password harus 8–128 karakter (tidak boleh hanya spasi).');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        full_name: fullName,
        email: isEditingSelf && isEditingAdmin ? editingUser.email : email,
        phone_number: phone || null,
        role: isEditingSelf && isEditingAdmin ? 'admin' : role,
        ...(rawPassword ? { password: rawPassword } : {}),
      };
      if (editingUser) {
        await api.updateUser(editingUser.id, payload);
        setFeedback(`User "${payload.full_name}" berhasil diperbarui.`);
      } else {
        await api.createUser(payload);
        setFeedback(`User "${payload.full_name}" berhasil ditambahkan.`);
      }
      setFormOpen(false);
      setEditingUser(null);
      await onRefresh();
    } catch (err) {
      setErrorMsg(err.message || 'Gagal menyimpan user.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(u) {
    if (busyId === u.id) return;
    if (currentUser?.id && String(u.id) === String(currentUser.id)) {
      setErrorMsg('Akun admin yang sedang aktif tidak dapat dihapus.');
      return;
    }
    if (!window.confirm(`Hapus user "${u.full_name}" (${u.email})?`)) return;
    setBusyId(u.id);
    setErrorMsg('');
    setFeedback('');
    try {
      await api.deleteUser(u.id);
      if (editingUser?.id === u.id) {
        setFormOpen(false);
        setEditingUser(null);
      }
      setFeedback(`User "${u.full_name}" dihapus.`);
      await onRefresh();
    } catch (err) {
      setErrorMsg(err.message || 'Gagal menghapus user.');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      <div className="admin-panel-header">
        <div>
          <h2 className="heading-sub">Users Manager</h2>
          <p className="body-sm">
            Kelola akun customer, staff, dan admin pada tabel <code>users</code>.
          </p>
        </div>
        <button
          type="button"
          className="btn btn--primary btn--sm"
          onClick={openCreate}
        >
          + Tambah User
        </button>
      </div>

      {errorMsg && (
        <div className="status-banner status-banner--error" role="alert">
          {errorMsg}
        </div>
      )}
      {feedback && (
        <div className="status-banner status-banner--success">{feedback}</div>
      )}

      {formOpen && (
        <BaseCard variant="aqua" padding="lg" elevated className="admin-form-card">
          <h3 className="heading-card">
            {editingUser ? `Edit User: ${editingUser.full_name}` : 'Tambah User Baru'}
          </h3>
          <form
            onSubmit={handleSave}
            style={{ display: 'flex', flexDirection: 'column', gap: 16 }}
          >
            <div className="form-row-2">
              <label className="form-field">
                <span className="label-text">Full Name *</span>
                <span className="input-control">
                  <input
                    type="text"
                    maxLength={255}
                    value={form.full_name}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, full_name: e.target.value }))
                    }
                    required
                  />
                </span>
              </label>
              <label className="form-field">
                <span className="label-text">Email *</span>
                <span className="input-control">
                  <input
                    type="email"
                    maxLength={255}
                    readOnly={isEditingSelf && isEditingAdmin}
                    value={form.email}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, email: e.target.value }))
                    }
                    required
                  />
                </span>
                {isEditingSelf && isEditingAdmin && (
                  <span className="caption-text">
                    Email dan role akun khusus admin yang aktif tidak dapat diubah.
                  </span>
                )}
              </label>
            </div>

            <div className="form-row-2">
              <label className="form-field">
                <span className="label-text">Phone / WhatsApp</span>
                <span className="input-control">
                  <input
                    type="tel"
                    maxLength={50}
                    placeholder="+62 812 3456 7890"
                    value={form.phone_number}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, phone_number: e.target.value }))
                    }
                  />
                </span>
              </label>
              <SelectField
                label="Role"
                value={form.role}
                onChange={(val) => setForm((prev) => ({ ...prev, role: val }))}
                options={editRoleOptions}
              />
            </div>

            <label className="form-field">
              <span className="label-text">
                {editingUser ? 'Reset Password (opsional)' : 'Password (opsional, min. 8 karakter)'}
              </span>
              <span className="input-control">
                <input
                  type="password"
                  maxLength={128}
                  placeholder={
                    editingUser
                      ? 'Kosongkan jika tidak ingin mengganti password'
                      : 'Minimal 8 karakter agar user bisa login'
                  }
                  value={form.password}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, password: e.target.value }))
                  }
                />
              </span>
            </label>

            <div style={{ display: 'flex', gap: 10 }}>
              <button type="submit" className="btn btn--primary" disabled={saving}>
                {saving ? 'Menyimpan...' : 'Simpan User'}
              </button>
              <button
                type="button"
                className="btn btn--outline"
                onClick={closeForm}
              >
                Batal
              </button>
            </div>
          </form>
        </BaseCard>
      )}

      <div className="directory-controls">
        <label className="search-box">
          <img src={ASSETS.iconSearch} alt="" width="20" height="20" />
          <input
            type="search"
            placeholder="Cari nama atau email user..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>

        <div className="filter-pills">
          {['all', 'customer', 'staff', 'admin'].map((r) => (
            <button
              key={r}
              type="button"
              className={`btn btn--sm ${roleFilter === r ? 'btn--primary' : 'btn--outline'}`}
              onClick={() => setRoleFilter(r)}
            >
              {r === 'all' ? `All (${users.length})` : r}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <BaseCard variant="white" padding="lg" elevated={false}>
          <p className="body-text">Belum ada data user.</p>
        </BaseCard>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {filtered.map((u) => {
            const isSelf = Boolean(
              currentUser?.id && String(u.id) === String(currentUser.id),
            );
            const normalizedRole = String(u.role || 'customer').toLowerCase();
            return (
              <BaseCard
                key={u.id}
                variant="white"
                padding="md"
                elevated={false}
                className="booking-history-item"
              >
                <div className="booking-history-item__top">
                  <div>
                    <p className="label-text" style={{ fontSize: 16 }}>
                      {u.full_name || `User #${u.id}`}
                    </p>
                    <p className="caption-text">
                      {u.email || '-'} · {u.phone_number || 'No phone'}
                    </p>
                  </div>
                  <span
                    className={`status-badge ${
                      normalizedRole === 'admin'
                        ? 'status-badge--paid'
                        : 'status-badge--pending'
                    }`}
                  >
                    {u.role || 'customer'}
                  </span>
                </div>

                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn btn--outline btn--sm"
                    onClick={() => openEdit(u)}
                  >
                    Edit / Role
                  </button>
                  <button
                    type="button"
                    className="btn btn--danger-outline btn--sm"
                    disabled={busyId === u.id || isSelf}
                    title={
                      isSelf
                        ? 'Akun admin yang sedang aktif tidak dapat dihapus'
                        : undefined
                    }
                    onClick={() => handleDelete(u)}
                  >
                    {busyId === u.id ? 'Memproses...' : isSelf ? 'Akun Aktif' : 'Hapus'}
                  </button>
                </div>
              </BaseCard>
            );
          })}
        </div>
      )}
    </div>
  );
}
