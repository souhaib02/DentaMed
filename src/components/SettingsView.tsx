import React, { useEffect, useState } from 'react';
import {
  Check,
  Database,
  Download,
  FileCode2,
  Palette,
  Save,
  Shield,
  Upload,
  UserPlus,
  X,
} from 'lucide-react';
import { apiDownloadBlob, apiFetch } from '../lib/api';
import { CONDITION_LABELS, formatDateTimeFR } from '../lib/formatters';
import type { AuditLog, ClinicSettings, ToothCondition, User, UserRole } from '../types';

interface SettingsViewProps {
  settings: ClinicSettings | null;
  onSettingsUpdated: () => void;
}

const ROLE_LABELS: Record<UserRole, string> = {
  admin: 'Administrateur',
  dentist: 'Dentiste',
  secretary: 'Secrétaire',
};

const DAYS_ORDER = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];

export const SettingsView: React.FC<SettingsViewProps> = ({ settings, onSettingsUpdated }) => {
  const [tab, setTab] = useState<'clinic' | 'users' | 'custom' | 'backup'>('clinic');
  const [form, setForm] = useState<ClinicSettings | null>(settings);
  const [users, setUsers] = useState<User[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [savedNotice, setSavedNotice] = useState('');
  const [restoreMessage, setRestoreMessage] = useState('');
  const [newCategory, setNewCategory] = useState('');
  const [newMethod, setNewMethod] = useState('');

  // New user modal
  const [showUserModal, setShowUserModal] = useState(false);
  const [userForm, setUserForm] = useState({
    username: '',
    full_name: '',
    email: '',
    password: '',
    role: 'dentist' as UserRole,
    specialty: '',
    phone: '+216 ',
  });
  const [userError, setUserError] = useState('');

  useEffect(() => {
    setForm(settings);
  }, [settings]);

  const loadAdminData = async () => {
    const [uRes, aRes] = await Promise.all([
      apiFetch<{ users: User[] }>('/api/users'),
      apiFetch<{ logs: AuditLog[] }>('/api/audit-logs'),
    ]);
    setUsers(uRes.users);
    setAuditLogs(aRes.logs);
  };

  useEffect(() => {
    loadAdminData();
  }, []);

  if (!form) return null;

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/settings', {
      method: 'PUT',
      body: JSON.stringify(form),
    });
    setSavedNotice('Paramètres enregistrés avec succès.');
    setTimeout(() => setSavedNotice(''), 3000);
    onSettingsUpdated();
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setUserError('');
    try {
      await apiFetch('/api/users', {
        method: 'POST',
        body: JSON.stringify(userForm),
      });
      setShowUserModal(false);
      setUserForm({
        username: '',
        full_name: '',
        email: '',
        password: '',
        role: 'dentist',
        specialty: '',
        phone: '+216 ',
      });
      await loadAdminData();
    } catch (err) {
      setUserError(err instanceof Error ? err.message : 'Erreur création utilisateur');
    }
  };

  const handleToggleUser = async (userId: number) => {
    await apiFetch(`/api/users/${userId}/toggle`, { method: 'PUT' });
    await loadAdminData();
  };

  const handleRestoreFile = async (file: File) => {
    setRestoreMessage('');
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      await apiFetch('/api/backup/restore', {
        method: 'POST',
        body: JSON.stringify(parsed),
      });
      setRestoreMessage('Restauration effectuée avec succès. Toutes les données ont été rétablies.');
      onSettingsUpdated();
      await loadAdminData();
    } catch (err) {
      setRestoreMessage(err instanceof Error ? err.message : 'Fichier de sauvegarde invalide.');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900">Paramètres &amp; Administration</h1>
        <p className="text-sm text-slate-500">
          Configuration du cabinet, gestion des utilisateurs/rôles, personnalisation clinique et sauvegardes sécurisées.
        </p>
      </div>

      {savedNotice && (
        <div className="rounded-xl border border-teal-200 bg-teal-50 px-4 py-2.5 text-xs font-semibold text-teal-800 flex items-center gap-2">
          <Check className="h-4 w-4" />
          {savedNotice}
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="inline-flex flex-wrap rounded-lg bg-slate-200/70 p-1">
        {[
          { id: 'clinic', label: 'Cabinet & Facturation', icon: Save },
          { id: 'users', label: 'Utilisateurs & Rôles', icon: Shield },
          { id: 'custom', label: 'Horaires, Odontogramme & Listes', icon: Palette },
          { id: 'backup', label: 'Sauvegardes & Journal d’audit', icon: Database },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as typeof tab)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors ${
                tab === t.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Tab 1: Clinic Info & Billing */}
      {tab === 'clinic' && (
        <form onSubmit={handleSaveSettings} className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
          <h2 className="font-display text-base font-semibold text-slate-900 border-b border-slate-100 pb-2">
            Identité du cabinet &amp; Mentions légales (Tunisie)
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Nom du cabinet</label>
              <input
                type="text"
                required
                value={form.clinic_name}
                onChange={(e) => setForm({ ...form, clinic_name: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Slogan / Spécialités</label>
              <input
                type="text"
                value={form.slogan}
                onChange={(e) => setForm({ ...form, slogan: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Adresse</label>
              <input
                type="text"
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Ville</label>
              <input
                type="text"
                value={form.city}
                onChange={(e) => setForm({ ...form, city: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Téléphone</label>
              <input
                type="text"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Email</label>
              <input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Matricule Fiscal</label>
              <input
                type="text"
                value={form.matricule_fiscal}
                onChange={(e) => setForm({ ...form, matricule_fiscal: e.target.value })}
                placeholder="1234567/A/M/000"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Code Convention CNAM</label>
              <input
                type="text"
                value={form.code_cnam}
                onChange={(e) => setForm({ ...form, code_cnam: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Timbre fiscal par défaut (DT)</label>
              <input
                type="number"
                step="0.001"
                value={form.timbre_fiscal}
                onChange={(e) => setForm({ ...form, timbre_fiscal: Number(e.target.value) })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Devise</label>
              <input
                type="text"
                value={form.currency}
                onChange={(e) => setForm({ ...form, currency: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Pied de page personnalisé des factures et reçus
            </label>
            <textarea
              rows={2}
              value={form.invoice_footer}
              onChange={(e) => setForm({ ...form, invoice_footer: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
            />
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              className="inline-flex items-center gap-2 rounded-lg bg-sky-600 px-5 py-2 text-xs font-semibold text-white hover:bg-sky-700"
            >
              <Save className="h-4 w-4" />
              Enregistrer les paramètres
            </button>
          </div>
        </form>
      )}

      {/* Tab 2: Users & Roles */}
      {tab === 'users' && (
        <div className="space-y-6">
          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900">Comptes utilisateurs</h2>
                <p className="text-xs text-slate-500">Gestion des praticiens, secrétaires et administrateurs</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setUserError('');
                  setShowUserModal(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-sky-700"
              >
                <UserPlus className="h-4 w-4" />
                Nouvel utilisateur
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="px-4 py-3 font-medium">Nom complet</th>
                    <th className="px-4 py-3 font-medium">Identifiant</th>
                    <th className="px-4 py-3 font-medium">Rôle</th>
                    <th className="px-4 py-3 font-medium">Téléphone</th>
                    <th className="px-4 py-3 font-medium">Statut</th>
                    <th className="px-4 py-3 font-medium text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {users.map((u) => (
                    <tr key={u.id}>
                      <td className="px-4 py-3 font-semibold text-slate-900">{u.full_name}</td>
                      <td className="px-4 py-3 font-mono text-slate-600">{u.username}</td>
                      <td className="px-4 py-3 font-medium text-sky-700">{ROLE_LABELS[u.role]}</td>
                      <td className="px-4 py-3 font-mono text-slate-600">{u.phone || '—'}</td>
                      <td className="px-4 py-3">
                        <span className={u.active === 1 ? 'text-emerald-700 font-medium' : 'text-slate-400'}>
                          {u.active === 1 ? 'Actif' : 'Désactivé'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => handleToggleUser(u.id)}
                          className="text-xs font-medium text-slate-600 hover:text-slate-900"
                        >
                          {u.active === 1 ? 'Désactiver' : 'Réactiver'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <h3 className="font-display text-sm font-semibold text-slate-900 mb-3">
              Matrice des permissions par rôle
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
              <div className="rounded-lg border border-slate-200 p-4 space-y-1">
                <p className="font-bold text-slate-900">Administrateur</p>
                <p className="text-slate-600">
                  Accès intégral : dossiers médicaux, odontogramme, actes, agenda, facturation, stock, utilisateurs,
                  sauvegardes et journal d&apos;audit.
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 p-4 space-y-1">
                <p className="font-bold text-slate-900">Dentiste</p>
                <p className="text-slate-600">
                  Accès clinique et opérationnel : dossiers patients, odontogramme FDI, actes médicaux, documents,
                  agenda, facturation et stock.
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 p-4 space-y-1">
                <p className="font-bold text-slate-900">Secrétaire médicale</p>
                <p className="text-slate-600">
                  Accès accueil et gestion : création dossiers patients, agenda et rappels, facturation, encaissements,
                  et mouvements de stock.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Tab 3: Customizations (Working Hours, Odontogram Colors, Categories) */}
      {tab === 'custom' && (
        <form onSubmit={handleSaveSettings} className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
              <h3 className="font-display text-sm font-semibold text-slate-900">Horaires d&apos;ouverture du cabinet</h3>
              <div className="divide-y divide-slate-100">
                {DAYS_ORDER.map((day) => {
                  const slot = form.working_hours?.[day] || { open: true, start: '08:30', end: '18:00' };
                  return (
                    <div key={day} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                      <label className="flex items-center gap-2 capitalize font-medium text-slate-800 w-28">
                        <input
                          type="checkbox"
                          checked={slot.open}
                          onChange={(e) =>
                            setForm({
                              ...form,
                              working_hours: {
                                ...form.working_hours,
                                [day]: { ...slot, open: e.target.checked },
                              },
                            })
                          }
                        />
                        {day}
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          type="time"
                          disabled={!slot.open}
                          value={slot.start}
                          onChange={(e) =>
                            setForm({
                              ...form,
                              working_hours: {
                                ...form.working_hours,
                                [day]: { ...slot, start: e.target.value },
                              },
                            })
                          }
                          className="rounded border border-slate-300 px-2 py-1 font-mono disabled:opacity-40"
                        />
                        <span>–</span>
                        <input
                          type="time"
                          disabled={!slot.open}
                          value={slot.end}
                          onChange={(e) =>
                            setForm({
                              ...form,
                              working_hours: {
                                ...form.working_hours,
                                [day]: { ...slot, end: e.target.value },
                              },
                            })
                          }
                          className="rounded border border-slate-300 px-2 py-1 font-mono disabled:opacity-40"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
              <h3 className="font-display text-sm font-semibold text-slate-900">Code couleur de l&apos;odontogramme</h3>
              <div className="grid grid-cols-2 gap-3 text-xs">
                {(Object.keys(CONDITION_LABELS) as ToothCondition[]).map((cond) => (
                  <div key={cond} className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2">
                    <span className="text-slate-700 truncate mr-2">{CONDITION_LABELS[cond]}</span>
                    <input
                      type="color"
                      value={form.odontogram_colors?.[cond] || '#0284c7'}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          odontogram_colors: {
                            ...form.odontogram_colors,
                            [cond]: e.target.value,
                          },
                        })
                      }
                      className="h-6 w-8 cursor-pointer border-0 bg-transparent p-0"
                    />
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
              <h3 className="font-display text-sm font-semibold text-slate-900">Catégories de stock</h3>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value)}
                  placeholder="Nouvelle catégorie..."
                  className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (newCategory.trim()) {
                      setForm({ ...form, stock_categories: [...form.stock_categories, newCategory.trim()] });
                      setNewCategory('');
                    }
                  }}
                  className="rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-medium text-white"
                >
                  Ajouter
                </button>
              </div>
              <ul className="divide-y divide-slate-100 text-xs">
                {form.stock_categories.map((cat, idx) => (
                  <li key={idx} className="py-1.5 flex items-center justify-between">
                    <span>{cat}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setForm({
                          ...form,
                          stock_categories: form.stock_categories.filter((_, i) => i !== idx),
                        })
                      }
                      className="text-rose-600 hover:underline"
                    >
                      Retirer
                    </button>
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
              <h3 className="font-display text-sm font-semibold text-slate-900">Modes de paiement</h3>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newMethod}
                  onChange={(e) => setNewMethod(e.target.value)}
                  placeholder="Ex: Traite, Virement..."
                  className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (newMethod.trim()) {
                      setForm({ ...form, payment_methods: [...form.payment_methods, newMethod.trim()] });
                      setNewMethod('');
                    }
                  }}
                  className="rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-medium text-white"
                >
                  Ajouter
                </button>
              </div>
              <ul className="divide-y divide-slate-100 text-xs">
                {form.payment_methods.map((m, idx) => (
                  <li key={idx} className="py-1.5 flex items-center justify-between">
                    <span>{m}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setForm({
                          ...form,
                          payment_methods: form.payment_methods.filter((_, i) => i !== idx),
                        })
                      }
                      className="text-rose-600 hover:underline"
                    >
                      Retirer
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              className="inline-flex items-center gap-2 rounded-lg bg-sky-600 px-5 py-2 text-xs font-semibold text-white hover:bg-sky-700"
            >
              <Save className="h-4 w-4" />
              Enregistrer la personnalisation
            </button>
          </div>
        </form>
      )}

      {/* Tab 4: Backups & Audit Log */}
      {tab === 'backup' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
              <h3 className="font-display text-sm font-semibold text-slate-900">Exporter une sauvegarde locale</h3>
              <p className="text-xs text-slate-500">
                Téléchargez l&apos;intégralité des données relationnelles (patients, odontogrammes, actes, factures,
                stock) pour archivage sur disque dur ou clé USB.
              </p>
              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  onClick={() =>
                    apiDownloadBlob(
                      '/api/backup/export',
                      `dentamed-backup-${new Date().toISOString().slice(0, 10)}.json`
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-sky-700"
                >
                  <FileCode2 className="h-4 w-4" />
                  Sauvegarde JSON
                </button>
                <button
                  type="button"
                  onClick={() =>
                    apiDownloadBlob(
                      '/api/backup/sqlite',
                      `dentamed-cabinet-${new Date().toISOString().slice(0, 10)}.db`
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <Download className="h-4 w-4" />
                  Base SQLite (.db)
                </button>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
              <h3 className="font-display text-sm font-semibold text-slate-900">Restaurer depuis une sauvegarde JSON</h3>
              <p className="text-xs text-slate-500">
                Importez un fichier de sauvegarde JSON précédemment exporté pour restaurer le cabinet dans son état exact.
              </p>
              <label className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer">
                <Upload className="h-4 w-4 text-sky-600" />
                Choisir un fichier .json à restaurer
                <input
                  type="file"
                  accept="application/json,.json"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleRestoreFile(f);
                  }}
                />
              </label>
              {restoreMessage && (
                <p className="text-xs font-medium text-teal-700">{restoreMessage}</p>
              )}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200">
              <h3 className="font-display text-sm font-semibold text-slate-900">
                Journal d&apos;audit des opérations sensibles ({auditLogs.length})
              </h3>
            </div>
            <div className="overflow-x-auto max-h-96 overflow-y-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 border-b border-slate-200 sticky top-0">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Horodatage</th>
                    <th className="px-4 py-2.5 font-medium">Utilisateur</th>
                    <th className="px-4 py-2.5 font-medium">Action</th>
                    <th className="px-4 py-2.5 font-medium">Détails</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {auditLogs.map((log) => (
                    <tr key={log.id}>
                      <td className="px-4 py-2 text-slate-500 font-mono tabular-nums whitespace-nowrap">
                        {formatDateTimeFR(log.created_at)}
                      </td>
                      <td className="px-4 py-2 font-medium text-slate-800 whitespace-nowrap">
                        {log.user_name} ({log.user_role})
                      </td>
                      <td className="px-4 py-2 font-mono text-sky-700 whitespace-nowrap">{log.action}</td>
                      <td className="px-4 py-2 text-slate-600">{log.details}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* New User Modal */}
      {showUserModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="font-display text-base font-bold text-slate-900">Créer un compte utilisateur</h3>
              <button type="button" onClick={() => setShowUserModal(false)} className="text-slate-400 hover:text-slate-700">
                <X className="h-5 w-5" />
              </button>
            </div>
            {userError && (
              <div className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                {userError}
              </div>
            )}
            <form onSubmit={handleCreateUser} className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Nom complet *</label>
                <input
                  type="text"
                  required
                  value={userForm.full_name}
                  onChange={(e) => setUserForm({ ...userForm, full_name: e.target.value })}
                  placeholder="Ex: Salma Ayari"
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Identifiant *</label>
                  <input
                    type="text"
                    required
                    value={userForm.username}
                    onChange={(e) => setUserForm({ ...userForm, username: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Rôle *</label>
                  <select
                    value={userForm.role}
                    onChange={(e) => setUserForm({ ...userForm, role: e.target.value as UserRole })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                  >
                    <option value="dentist">Dentiste</option>
                    <option value="secretary">Secrétaire</option>
                    <option value="admin">Administrateur</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Téléphone</label>
                  <input
                    type="text"
                    value={userForm.phone}
                    onChange={(e) => setUserForm({ ...userForm, phone: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Mot de passe (min 6) *</label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={userForm.password}
                    onChange={(e) => setUserForm({ ...userForm, password: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowUserModal(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-700"
                >
                  Créer le compte
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
