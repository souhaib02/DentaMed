import React, { useEffect, useState } from 'react';
import { CheckCircle2, Plus, Search, Stethoscope, X } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { SURFACE_LABELS, formatDT, formatDateTimeFR } from '../lib/formatters';
import type { Consultation, DentalAct, Patient, ToothSurface } from '../types';

interface ActsViewProps {
  onOpenPatient: (patientId: number) => void;
}

export const ActsView: React.FC<ActsViewProps> = ({ onOpenPatient }) => {
  const [tab, setTab] = useState<'consultations' | 'catalog'>('consultations');
  const [consultations, setConsultations] = useState<Consultation[]>([]);
  const [catalog, setCatalog] = useState<DentalAct[]>([]);
  const [patients, setPatients] = useState<Patient[]>([]);
  const [statusFilter, setStatusFilter] = useState<'all' | 'completed' | 'in_progress' | 'planned'>('all');
  const [search, setSearch] = useState('');

  // New Consultation modal
  const [showConsModal, setShowConsModal] = useState(false);
  const [consForm, setConsForm] = useState({
    patient_id: '',
    act_id: '',
    tooth_fdi: '',
    surface: 'global' as ToothSurface,
    diagnosis: '',
    treatment_plan: '',
    notes: '',
    price: '',
    status: 'completed' as 'planned' | 'in_progress' | 'completed',
    generate_invoice: true,
  });

  // New/Edit Catalog Act modal
  const [showActModal, setShowActModal] = useState(false);
  const [editingAct, setEditingAct] = useState<DentalAct | null>(null);
  const [actForm, setActForm] = useState({
    code: '',
    name: '',
    category: 'Soins conservateurs',
    description: '',
    default_price: '80',
    duration_min: '30',
    color: '#0284c7',
  });

  const loadAll = async () => {
    const [cRes, aRes, pRes] = await Promise.all([
      apiFetch<{ consultations: Consultation[] }>('/api/consultations'),
      apiFetch<{ acts: DentalAct[] }>('/api/acts-catalog'),
      apiFetch<{ patients: Patient[] }>('/api/patients'),
    ]);
    setConsultations(cRes.consultations);
    setCatalog(aRes.acts);
    setPatients(pRes.patients);
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleSaveConsultation = async (e: React.FormEvent) => {
    e.preventDefault();
    const chosen = catalog.find((a) => String(a.id) === consForm.act_id);
    if (!chosen || !consForm.patient_id) return;
    await apiFetch('/api/consultations', {
      method: 'POST',
      body: JSON.stringify({
        patient_id: Number(consForm.patient_id),
        act_id: chosen.id,
        act_code: chosen.code,
        act_name: chosen.name,
        tooth_fdi: consForm.tooth_fdi ? Number(consForm.tooth_fdi) : null,
        surface: consForm.surface,
        diagnosis: consForm.diagnosis,
        treatment_plan: consForm.treatment_plan,
        notes: consForm.notes,
        price: Number(consForm.price || chosen.default_price),
        status: consForm.status,
        generate_invoice: consForm.generate_invoice,
      }),
    });
    setShowConsModal(false);
    setConsForm({
      patient_id: '',
      act_id: '',
      tooth_fdi: '',
      surface: 'global',
      diagnosis: '',
      treatment_plan: '',
      notes: '',
      price: '',
      status: 'completed',
      generate_invoice: true,
    });
    await loadAll();
  };

  const handleCompleteConsultation = async (id: number) => {
    await apiFetch(`/api/consultations/${id}/status`, {
      method: 'PUT',
      body: JSON.stringify({ status: 'completed' }),
    });
    await loadAll();
  };

  const openEditAct = (act: DentalAct) => {
    setEditingAct(act);
    setActForm({
      code: act.code,
      name: act.name,
      category: act.category,
      description: act.description,
      default_price: String(act.default_price),
      duration_min: String(act.duration_min),
      color: act.color,
    });
    setShowActModal(true);
  };

  const openNewAct = () => {
    setEditingAct(null);
    setActForm({
      code: '',
      name: '',
      category: 'Soins conservateurs',
      description: '',
      default_price: '80',
      duration_min: '30',
      color: '#0284c7',
    });
    setShowActModal(true);
  };

  const handleSaveCatalogAct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (editingAct) {
      await apiFetch(`/api/acts-catalog/${editingAct.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          ...actForm,
          default_price: Number(actForm.default_price),
          duration_min: Number(actForm.duration_min),
          active: 1,
        }),
      });
    } else {
      await apiFetch('/api/acts-catalog', {
        method: 'POST',
        body: JSON.stringify({
          ...actForm,
          default_price: Number(actForm.default_price),
          duration_min: Number(actForm.duration_min),
        }),
      });
    }
    setShowActModal(false);
    await loadAll();
  };

  const filteredConsultations = consultations.filter((c) => {
    if (statusFilter !== 'all' && c.status !== statusFilter) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      const hay = `${c.first_name} ${c.last_name} ${c.act_name} ${c.act_code} ${c.diagnosis}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const filteredCatalog = catalog.filter((a) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return `${a.code} ${a.name} ${a.category}`.toLowerCase().includes(q);
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Actes médicaux &amp; Soins</h1>
          <p className="text-sm text-slate-500">
            Consultations liées à l&apos;odontogramme et à la facturation, et catalogue des tarifs dentaires (DT).
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {tab === 'consultations' ? (
            <button
              type="button"
              onClick={() => setShowConsModal(true)}
              className="inline-flex items-center gap-2 rounded-lg bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-700"
            >
              <Plus className="h-4 w-4" />
              Enregistrer un acte / soin
            </button>
          ) : (
            <button
              type="button"
              onClick={openNewAct}
              className="inline-flex items-center gap-2 rounded-lg bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-700"
            >
              <Plus className="h-4 w-4" />
              Ajouter au catalogue
            </button>
          )}
        </div>
      </div>

      {/* Sub-navigation & Search */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="inline-flex rounded-lg bg-slate-200/70 p-1 w-fit">
          <button
            type="button"
            onClick={() => setTab('consultations')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors ${
              tab === 'consultations' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            Consultations &amp; Plans de traitement ({consultations.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('catalog')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors ${
              tab === 'catalog' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            Catalogue des actes ({catalog.length})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Rechercher patient, code ou acte..."
              className="w-full rounded-lg border border-slate-200 bg-white pl-8 pr-3 py-1.5 text-xs focus:border-sky-600 focus:outline-none"
            />
          </div>
          {tab === 'consultations' && (
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-700"
            >
              <option value="all">Tous les statuts</option>
              <option value="completed">Réalisés</option>
              <option value="in_progress">En cours</option>
              <option value="planned">Prévus (Plan)</option>
            </select>
          )}
        </div>
      </div>

      {tab === 'consultations' ? (
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          {filteredConsultations.length === 0 ? (
            <p className="p-8 text-sm text-slate-500 text-center">Aucune consultation correspondante.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="px-4 py-3 font-medium">Date</th>
                    <th className="px-4 py-3 font-medium">Patient</th>
                    <th className="px-4 py-3 font-medium">Acte &amp; Dent</th>
                    <th className="px-4 py-3 font-medium">Diagnostic &amp; Plan</th>
                    <th className="px-4 py-3 font-medium">Statut</th>
                    <th className="px-4 py-3 font-medium text-right">Tarif</th>
                    <th className="px-4 py-3 font-medium text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredConsultations.map((c) => (
                    <tr key={c.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 text-slate-600 tabular-nums whitespace-nowrap">
                        {formatDateTimeFR(c.performed_at)}
                      </td>
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() => onOpenPatient(c.patient_id)}
                          className="font-semibold text-sky-700 hover:underline text-left"
                        >
                          {c.first_name} {c.last_name}
                        </button>
                        <p className="text-[11px] text-slate-500 font-mono">{c.file_number}</p>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-900">
                          <span className="font-mono text-sky-700 mr-1">{c.act_code}</span>
                          {c.act_name}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {c.tooth_fdi ? `Dent ${c.tooth_fdi} (${SURFACE_LABELS[c.surface] || c.surface})` : 'Arcade / Global'}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-slate-600 max-w-xs">
                        <p className="truncate">{c.diagnosis || '—'}</p>
                        {c.treatment_plan && <p className="text-[11px] text-slate-400 truncate">{c.treatment_plan}</p>}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span
                          className={`font-medium ${
                            c.status === 'completed'
                              ? 'text-emerald-700'
                              : c.status === 'in_progress'
                              ? 'text-sky-700'
                              : 'text-amber-700'
                          }`}
                        >
                          {c.status === 'completed' ? 'Réalisé' : c.status === 'in_progress' ? 'En cours' : 'Prévu'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                        {formatDT(c.price)}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        {c.status !== 'completed' && (
                          <button
                            type="button"
                            onClick={() => handleCompleteConsultation(c.id)}
                            className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100"
                          >
                            <CheckCircle2 className="h-3 w-3" />
                            Terminer
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 font-medium">Code</th>
                  <th className="px-4 py-3 font-medium">Libellé de l&apos;acte</th>
                  <th className="px-4 py-3 font-medium">Catégorie</th>
                  <th className="px-4 py-3 font-medium">Durée</th>
                  <th className="px-4 py-3 font-medium text-right">Tarif standard</th>
                  <th className="px-4 py-3 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredCatalog.map((a) => (
                  <tr key={a.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-mono font-semibold text-sky-700">{a.code}</td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900">{a.name}</p>
                      <p className="text-[11px] text-slate-500">{a.description}</p>
                    </td>
                    <td className="px-4 py-3 text-slate-700">{a.category}</td>
                    <td className="px-4 py-3 text-slate-600 tabular-nums">{a.duration_min} min</td>
                    <td className="px-4 py-3 text-right font-mono font-semibold text-slate-900 tabular-nums">
                      {formatDT(a.default_price)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => openEditAct(a)}
                        className="text-xs font-medium text-sky-700 hover:underline"
                      >
                        Modifier
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* New Consultation Modal */}
      {showConsModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div className="flex items-center gap-2">
                <Stethoscope className="h-4 w-4 text-sky-600" />
                <h3 className="font-display text-base font-bold text-slate-900">Enregistrer un acte médical</h3>
              </div>
              <button type="button" onClick={() => setShowConsModal(false)} className="text-slate-400 hover:text-slate-700">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSaveConsultation} className="mt-4 space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Patient *</label>
                <select
                  required
                  value={consForm.patient_id}
                  onChange={(e) => setConsForm({ ...consForm, patient_id: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                >
                  <option value="">Sélectionner un patient...</option>
                  {patients.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.file_number} — {p.first_name} {p.last_name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Acte dentaire *</label>
                <select
                  required
                  value={consForm.act_id}
                  onChange={(e) => {
                    const act = catalog.find((a) => String(a.id) === e.target.value);
                    setConsForm({
                      ...consForm,
                      act_id: e.target.value,
                      price: act ? String(act.default_price) : '',
                    });
                  }}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                >
                  <option value="">Choisir dans le catalogue...</option>
                  {catalog.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.code} — {a.name} ({formatDT(a.default_price)})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Dent FDI</label>
                  <input
                    type="number"
                    min={11}
                    max={85}
                    value={consForm.tooth_fdi}
                    onChange={(e) => setConsForm({ ...consForm, tooth_fdi: e.target.value })}
                    placeholder="Ex: 26"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Face</label>
                  <select
                    value={consForm.surface}
                    onChange={(e) => setConsForm({ ...consForm, surface: e.target.value as ToothSurface })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  >
                    {Object.entries(SURFACE_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Tarif (DT)</label>
                  <input
                    type="number"
                    step="0.001"
                    required
                    value={consForm.price}
                    onChange={(e) => setConsForm({ ...consForm, price: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Diagnostic</label>
                  <input
                    type="text"
                    value={consForm.diagnosis}
                    onChange={(e) => setConsForm({ ...consForm, diagnosis: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Statut</label>
                  <select
                    value={consForm.status}
                    onChange={(e) =>
                      setConsForm({ ...consForm, status: e.target.value as 'planned' | 'in_progress' | 'completed' })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  >
                    <option value="completed">Soin réalisé</option>
                    <option value="in_progress">En cours</option>
                    <option value="planned">Plan de traitement</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Plan de traitement / Remarques</label>
                <textarea
                  rows={2}
                  value={consForm.treatment_plan}
                  onChange={(e) => setConsForm({ ...consForm, treatment_plan: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
              <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={consForm.generate_invoice}
                  onChange={(e) => setConsForm({ ...consForm, generate_invoice: e.target.checked })}
                  className="rounded border-slate-300 text-sky-600"
                />
                Générer automatiquement la facture correspondante (avec mise à jour de l&apos;odontogramme si dent renseignée)
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowConsModal(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-700"
                >
                  Enregistrer
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Catalog Modal */}
      {showActModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="font-display text-base font-bold text-slate-900">
                {editingAct ? 'Modifier un acte du catalogue' : 'Nouvel acte dentaire'}
              </h3>
              <button type="button" onClick={() => setShowActModal(false)} className="text-slate-400 hover:text-slate-700">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSaveCatalogAct} className="mt-4 space-y-3.5">
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Code *</label>
                  <input
                    type="text"
                    required
                    value={actForm.code}
                    onChange={(e) => setActForm({ ...actForm, code: e.target.value })}
                    placeholder="EX: SC4"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono"
                  />
                </div>
                <div className="col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">Catégorie *</label>
                  <select
                    value={actForm.category}
                    onChange={(e) => setActForm({ ...actForm, category: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  >
                    {[
                      'Consultation',
                      'Soins conservateurs',
                      'Endodontie',
                      'Chirurgie',
                      'Prothèse',
                      'Implantologie',
                      'Parodontologie',
                      'Orthodontie',
                      'Radiologie',
                      'Esthétique',
                    ].map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Libellé *</label>
                <input
                  type="text"
                  required
                  value={actForm.name}
                  onChange={(e) => setActForm({ ...actForm, name: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Description</label>
                <input
                  type="text"
                  value={actForm.description}
                  onChange={(e) => setActForm({ ...actForm, description: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Tarif par défaut (DT)</label>
                  <input
                    type="number"
                    step="0.001"
                    required
                    value={actForm.default_price}
                    onChange={(e) => setActForm({ ...actForm, default_price: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Durée (minutes)</label>
                  <input
                    type="number"
                    required
                    value={actForm.duration_min}
                    onChange={(e) => setActForm({ ...actForm, duration_min: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowActModal(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-700"
                >
                  Enregistrer
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
