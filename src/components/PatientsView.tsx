import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  CreditCard,
  Edit3,
  Eye,
  FileText,
  FolderOpen,
  History,
  Plus,
  Search,
  Stethoscope,
  Trash2,
  Upload,
  UserPlus,
  X,
} from 'lucide-react';
import { apiDownloadBlob, apiFetch, getAuthToken } from '../lib/api';
import {
  APPOINTMENT_STATUS_LABELS,
  TUNISIAN_CITIES,
  formatDT,
  formatDateFR,
  formatDateTimeFR,
  getAge,
} from '../lib/formatters';
import type {
  Appointment,
  ClinicSettings,
  Consultation,
  DentalAct,
  Invoice,
  OdontogramEntry,
  Patient,
  PatientDocument,
  Payment,
  User,
} from '../types';
import { OdontogramSVG } from './OdontogramSVG';

interface PatientDetailBundle {
  patient: Patient;
  consultations: Consultation[];
  appointments: Appointment[];
  invoices: Invoice[];
  payments: Payment[];
  odontogram: OdontogramEntry[];
  documents: PatientDocument[];
  financialSummary: { totalBilled: number; totalPaid: number; balanceDue: number };
}

interface PatientsViewProps {
  user: User;
  settings: ClinicSettings | null;
  selectedPatientId: number | null;
  onSelectPatient: (id: number | null) => void;
  onGoToBilling: () => void;
}

const EMPTY_PATIENT_FORM = {
  first_name: '',
  last_name: '',
  cin: '',
  birth_date: '',
  gender: 'F' as 'M' | 'F',
  phone: '+216 ',
  email: '',
  address: '',
  city: 'Tunis',
  insurance_type: 'CNAM',
  insurance_number: '',
  blood_group: '',
  allergies: '',
  chronic_diseases: '',
  current_treatments: '',
  medical_notes: '',
};

export const PatientsView: React.FC<PatientsViewProps> = ({
  user,
  settings,
  selectedPatientId,
  onSelectPatient,
  onGoToBilling,
}) => {
  const [patients, setPatients] = useState<Patient[]>([]);
  const [actsCatalog, setActsCatalog] = useState<DentalAct[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [detail, setDetail] = useState<PatientDetailBundle | null>(null);
  const [detailTab, setDetailTab] = useState<
    'overview' | 'odontogram' | 'consultations' | 'billing' | 'documents' | 'timeline'
  >('overview');

  const [showPatientModal, setShowPatientModal] = useState(false);
  const [editingPatientId, setEditingPatientId] = useState<number | null>(null);
  const [patientForm, setPatientForm] = useState(EMPTY_PATIENT_FORM);
  const [formError, setFormError] = useState('');
  const [savingPatient, setSavingPatient] = useState(false);

  // Document upload modal & preview
  const [docTitle, setDocTitle] = useState('');
  const [docCategory, setDocCategory] = useState('Radiographie');
  const [docNotes, setDocNotes] = useState('');
  const [docFile, setDocFile] = useState<File | null>(null);
  const [uploadingDoc, setUploadingDoc] = useState(false);
  const [previewDoc, setPreviewDoc] = useState<{ url: string; mime: string; title: string } | null>(null);

  // Quick consultation modal
  const [showActModal, setShowActModal] = useState(false);
  const [actForm, setActForm] = useState({
    act_id: '',
    tooth_fdi: '',
    diagnosis: '',
    treatment_plan: '',
    notes: '',
    price: '',
    status: 'completed' as 'planned' | 'in_progress' | 'completed',
    generate_invoice: true,
  });

  // Quick payment modal
  const [payInvoice, setPayInvoice] = useState<Invoice | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState('Espèces');
  const [payRef, setPayRef] = useState('');

  const loadPatients = async (q = search) => {
    setLoading(true);
    try {
      const res = await apiFetch<{ patients: Patient[] }>(`/api/patients?q=${encodeURIComponent(q)}`);
      setPatients(res.patients);
    } finally {
      setLoading(false);
    }
  };

  const loadDetail = async (id: number) => {
    const res = await apiFetch<PatientDetailBundle>(`/api/patients/${id}`);
    setDetail(res);
  };

  useEffect(() => {
    loadPatients('');
    apiFetch<{ acts: DentalAct[] }>('/api/acts-catalog').then((r) => setActsCatalog(r.acts));
  }, []);

  useEffect(() => {
    if (selectedPatientId) {
      loadDetail(selectedPatientId);
    } else {
      setDetail(null);
    }
  }, [selectedPatientId]);

  const handleSearchChange = (val: string) => {
    setSearch(val);
    loadPatients(val);
  };

  const openCreateModal = () => {
    setEditingPatientId(null);
    setPatientForm(EMPTY_PATIENT_FORM);
    setFormError('');
    setShowPatientModal(true);
  };

  const openEditModal = (p: Patient) => {
    setEditingPatientId(p.id);
    setPatientForm({
      first_name: p.first_name,
      last_name: p.last_name,
      cin: p.cin || '',
      birth_date: p.birth_date || '',
      gender: p.gender,
      phone: p.phone,
      email: p.email || '',
      address: p.address || '',
      city: p.city || 'Tunis',
      insurance_type: p.insurance_type || 'Aucune',
      insurance_number: p.insurance_number || '',
      blood_group: p.blood_group || '',
      allergies: p.allergies || '',
      chronic_diseases: p.chronic_diseases || '',
      current_treatments: p.current_treatments || '',
      medical_notes: p.medical_notes || '',
    });
    setFormError('');
    setShowPatientModal(true);
  };

  const handleSavePatient = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    setSavingPatient(true);
    try {
      if (editingPatientId) {
        await apiFetch(`/api/patients/${editingPatientId}`, {
          method: 'PUT',
          body: JSON.stringify(patientForm),
        });
        await loadPatients();
        if (selectedPatientId === editingPatientId) await loadDetail(editingPatientId);
      } else {
        const res = await apiFetch<{ patient: Patient }>('/api/patients', {
          method: 'POST',
          body: JSON.stringify(patientForm),
        });
        await loadPatients();
        onSelectPatient(res.patient.id);
      }
      setShowPatientModal(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Erreur lors de l’enregistrement.');
    } finally {
      setSavingPatient(false);
    }
  };

  const handleDeletePatient = async (id: number) => {
    await apiFetch(`/api/patients/${id}`, { method: 'DELETE' });
    onSelectPatient(null);
    loadPatients();
  };

  const handleUploadDocument = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail || !docFile || !docTitle.trim()) return;
    setUploadingDoc(true);
    try {
      const dataBase64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('Lecture du fichier échouée'));
        reader.readAsDataURL(docFile);
      });
      await apiFetch(`/api/patients/${detail.patient.id}/documents`, {
        method: 'POST',
        body: JSON.stringify({
          title: docTitle.trim(),
          category: docCategory,
          fileName: docFile.name,
          mimeType: docFile.type || 'application/octet-stream',
          dataBase64,
          notes: docNotes,
        }),
      });
      setDocTitle('');
      setDocNotes('');
      setDocFile(null);
      await loadDetail(detail.patient.id);
    } finally {
      setUploadingDoc(false);
    }
  };

  const handlePreviewDocument = async (doc: PatientDocument) => {
    const token = getAuthToken();
    const res = await fetch(`/api/documents/${doc.id}/file`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) return;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    setPreviewDoc({ url, mime: doc.mime_type, title: doc.title });
  };

  const handleCreateQuickConsultation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail) return;
    const chosen = actsCatalog.find((a) => String(a.id) === actForm.act_id);
    if (!chosen) return;
    await apiFetch('/api/consultations', {
      method: 'POST',
      body: JSON.stringify({
        patient_id: detail.patient.id,
        act_id: chosen.id,
        act_code: chosen.code,
        act_name: chosen.name,
        tooth_fdi: actForm.tooth_fdi ? Number(actForm.tooth_fdi) : null,
        diagnosis: actForm.diagnosis,
        treatment_plan: actForm.treatment_plan,
        notes: actForm.notes,
        price: actForm.price ? Number(actForm.price) : chosen.default_price,
        status: actForm.status,
        generate_invoice: actForm.generate_invoice,
      }),
    });
    setShowActModal(false);
    setActForm({
      act_id: '',
      tooth_fdi: '',
      diagnosis: '',
      treatment_plan: '',
      notes: '',
      price: '',
      status: 'completed',
      generate_invoice: true,
    });
    await loadDetail(detail.patient.id);
    await loadPatients();
  };

  const handleQuickPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payInvoice || !detail) return;
    await apiFetch(`/api/invoices/${payInvoice.id}/payments`, {
      method: 'POST',
      body: JSON.stringify({
        amount: Number(payAmount),
        method: payMethod,
        reference: payRef,
      }),
    });
    setPayInvoice(null);
    setPayAmount('');
    setPayRef('');
    await loadDetail(detail.patient.id);
    await loadPatients();
  };

  const timelineEvents = useMemo(() => {
    if (!detail) return [];
    const items: { date: string; kind: string; title: string; subtitle: string }[] = [];
    for (const c of detail.consultations) {
      items.push({
        date: c.performed_at || c.created_at,
        kind: 'Acte médical',
        title: `${c.act_name}${c.tooth_fdi ? ` (Dent ${c.tooth_fdi})` : ''}`,
        subtitle: `${c.diagnosis || 'Soin dentaire'} · ${formatDT(c.price)} · ${c.practitioner_name}`,
      });
    }
    for (const a of detail.appointments) {
      items.push({
        date: a.start_time,
        kind: 'Rendez-vous',
        title: a.title,
        subtitle: `${a.type} · ${APPOINTMENT_STATUS_LABELS[a.status].label}`,
      });
    }
    for (const p of detail.payments) {
      items.push({
        date: p.paid_at,
        kind: 'Paiement',
        title: `Reçu ${p.receipt_number} — ${formatDT(p.amount)}`,
        subtitle: `${p.method}${p.reference ? ` (${p.reference})` : ''} · Facture ${p.invoice_number}`,
      });
    }
    for (const d of detail.documents) {
      items.push({
        date: d.uploaded_at,
        kind: 'Document',
        title: `${d.title} (${d.category})`,
        subtitle: d.file_name,
      });
    }
    return items.sort((a, b) => b.date.localeCompare(a.date));
  }, [detail]);

  // ==============================================================
  // PATIENT DETAIL WORKSPACE
  // ==============================================================
  if (selectedPatientId && detail) {
    const p = detail.patient;
    const canEditClinical = user.role === 'admin' || user.role === 'dentist';

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => onSelectPatient(null)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <ArrowLeft className="h-4 w-4" />
              Liste des patients
            </button>
            <div>
              <div className="flex items-center gap-2.5">
                <h1 className="font-display text-xl font-bold text-slate-900">
                  {p.first_name} {p.last_name}
                </h1>
                <span className="font-mono text-xs font-medium text-slate-500">{p.file_number}</span>
              </div>
              <p className="text-xs text-slate-500">
                {p.gender === 'F' ? 'Femme' : 'Homme'} · {getAge(p.birth_date)} · {p.phone} · {p.city} ·{' '}
                {p.insurance_type}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => openEditModal(p)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <Edit3 className="h-3.5 w-3.5" />
              Modifier fiche
            </button>
            {canEditClinical && (
              <button
                type="button"
                onClick={() => setShowActModal(true)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-sky-700"
              >
                <Plus className="h-4 w-4" />
                Nouvel acte médical
              </button>
            )}
          </div>
        </div>

        {/* Medical Alert Banner if allergies or chronic diseases */}
        {(p.allergies && p.allergies.toLowerCase() !== 'aucune') ||
        (p.chronic_diseases && p.chronic_diseases.toLowerCase() !== 'aucune') ? (
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 flex flex-wrap items-center gap-x-6 gap-y-1 text-xs text-amber-900">
            <span className="inline-flex items-center gap-1.5 font-semibold">
              <AlertCircle className="h-4 w-4 text-amber-700" />
              Vigilance médicale :
            </span>
            {p.allergies && p.allergies.toLowerCase() !== 'aucune' && (
              <span>
                <strong>Allergies :</strong> {p.allergies}
              </span>
            )}
            {p.chronic_diseases && p.chronic_diseases.toLowerCase() !== 'aucune' && (
              <span>
                <strong>Maladies chroniques :</strong> {p.chronic_diseases}
              </span>
            )}
            {p.current_treatments && p.current_treatments.toLowerCase() !== 'aucun' && (
              <span>
                <strong>Traitements :</strong> {p.current_treatments}
              </span>
            )}
          </div>
        ) : null}

        {/* Patient Financial Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="rounded-xl border border-slate-200 bg-white px-4 py-3.5">
            <p className="text-xs text-slate-500">Total facturé</p>
            <p className="mt-1 font-display text-lg font-bold text-slate-900 tabular-nums">
              {formatDT(detail.financialSummary.totalBilled)}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white px-4 py-3.5">
            <p className="text-xs text-slate-500">Total encaissé</p>
            <p className="mt-1 font-display text-lg font-bold text-teal-700 tabular-nums">
              {formatDT(detail.financialSummary.totalPaid)}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white px-4 py-3.5">
            <p className="text-xs text-slate-500">Solde restant dû</p>
            <p
              className={`mt-1 font-display text-lg font-bold tabular-nums ${
                detail.financialSummary.balanceDue > 0 ? 'text-amber-700' : 'text-slate-900'
              }`}
            >
              {formatDT(detail.financialSummary.balanceDue)}
            </p>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex flex-wrap items-center gap-1 rounded-xl border border-slate-200 bg-white p-1.5">
          {[
            { id: 'overview', label: 'Dossier médical', icon: FileText },
            { id: 'odontogram', label: 'Odontogramme FDI', icon: Stethoscope },
            { id: 'consultations', label: `Actes & Soins (${detail.consultations.length})`, icon: Stethoscope },
            { id: 'billing', label: `Paiements & Factures (${detail.invoices.length})`, icon: CreditCard },
            { id: 'documents', label: `Documents (${detail.documents.length})`, icon: FolderOpen },
            { id: 'timeline', label: 'Historique chronologique', icon: History },
          ].map((t) => {
            const Icon = t.icon;
            const active = detailTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setDetailTab(t.id as typeof detailTab)}
                className={`inline-flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                  active ? 'bg-sky-600 text-white' : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>

        {/* Tab Contents */}
        {detailTab === 'overview' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
              <h3 className="font-display text-sm font-semibold text-slate-900 border-b border-slate-100 pb-2">
                État civil &amp; Coordonnées
              </h3>
              <dl className="grid grid-cols-2 gap-y-3 gap-x-4 text-xs">
                <div>
                  <dt className="text-slate-500">N° CIN</dt>
                  <dd className="font-mono font-medium text-slate-900 mt-0.5">{p.cin || '—'}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Date de naissance</dt>
                  <dd className="font-medium text-slate-900 mt-0.5 tabular-nums">
                    {formatDateFR(p.birth_date)} ({getAge(p.birth_date)})
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Téléphone</dt>
                  <dd className="font-mono font-medium text-slate-900 mt-0.5">{p.phone}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Email</dt>
                  <dd className="font-medium text-slate-900 mt-0.5 truncate">{p.email || '—'}</dd>
                </div>
                <div className="col-span-2">
                  <dt className="text-slate-500">Adresse</dt>
                  <dd className="font-medium text-slate-900 mt-0.5">
                    {p.address ? `${p.address}, ` : ''}
                    {p.city}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Couverture santé</dt>
                  <dd className="font-medium text-sky-700 mt-0.5">{p.insurance_type}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">N° Affilié / Police</dt>
                  <dd className="font-mono font-medium text-slate-900 mt-0.5">{p.insurance_number || '—'}</dd>
                </div>
              </dl>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
              <h3 className="font-display text-sm font-semibold text-slate-900 border-b border-slate-100 pb-2">
                Anamnèse &amp; Informations médicales
              </h3>
              <dl className="grid grid-cols-2 gap-y-3 gap-x-4 text-xs">
                <div>
                  <dt className="text-slate-500">Groupe sanguin</dt>
                  <dd className="font-mono font-semibold text-slate-900 mt-0.5">{p.blood_group || 'Non renseigné'}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Allergies connues</dt>
                  <dd className="font-medium text-slate-900 mt-0.5">{p.allergies || 'Aucune'}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Maladies chroniques</dt>
                  <dd className="font-medium text-slate-900 mt-0.5">{p.chronic_diseases || 'Aucune'}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Traitements en cours</dt>
                  <dd className="font-medium text-slate-900 mt-0.5">{p.current_treatments || 'Aucun'}</dd>
                </div>
                <div className="col-span-2">
                  <dt className="text-slate-500">Remarques cliniques</dt>
                  <dd className="font-normal text-slate-700 mt-1 rounded-lg bg-slate-50 border border-slate-200 p-3 leading-relaxed">
                    {p.medical_notes || 'Aucune remarque particulière.'}
                  </dd>
                </div>
              </dl>
              {user.role === 'admin' && (
                <div className="pt-2 border-t border-slate-100 flex justify-end">
                  <button
                    type="button"
                    onClick={() => handleDeletePatient(p.id)}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-rose-600 hover:text-rose-700"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Supprimer ce dossier patient
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {detailTab === 'odontogram' && (
          <OdontogramSVG
            patientId={p.id}
            entries={detail.odontogram}
            actsCatalog={actsCatalog}
            colors={settings?.odontogram_colors}
            readOnly={!canEditClinical}
            onEntryAdded={() => loadDetail(p.id)}
          />
        )}

        {detailTab === 'consultations' && (
          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-display text-sm font-semibold text-slate-900">
                Consultations, diagnostics et actes réalisés
              </h3>
              {canEditClinical && (
                <button
                  type="button"
                  onClick={() => setShowActModal(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-700"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Ajouter un acte
                </button>
              )}
            </div>
            {detail.consultations.length === 0 ? (
              <p className="p-6 text-sm text-slate-500 text-center">Aucun acte enregistré pour ce patient.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                    <tr>
                      <th className="px-4 py-2.5 font-medium">Date</th>
                      <th className="px-4 py-2.5 font-medium">Code / Acte</th>
                      <th className="px-4 py-2.5 font-medium">Dent</th>
                      <th className="px-4 py-2.5 font-medium">Diagnostic &amp; Plan</th>
                      <th className="px-4 py-2.5 font-medium">Statut</th>
                      <th className="px-4 py-2.5 font-medium text-right">Tarif</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {detail.consultations.map((c) => (
                      <tr key={c.id} className="hover:bg-slate-50">
                        <td className="px-4 py-3 text-slate-600 tabular-nums whitespace-nowrap">
                          {formatDateTimeFR(c.performed_at)}
                        </td>
                        <td className="px-4 py-3">
                          <span className="font-mono text-[11px] font-semibold text-sky-700 mr-1.5">{c.act_code}</span>
                          <span className="font-medium text-slate-900">{c.act_name}</span>
                        </td>
                        <td className="px-4 py-3 font-mono text-slate-700 tabular-nums">
                          {c.tooth_fdi ? `Dent ${c.tooth_fdi}` : 'Arcade'}
                        </td>
                        <td className="px-4 py-3 text-slate-600">
                          {c.diagnosis || '—'}
                          {c.treatment_plan ? ` · ${c.treatment_plan}` : ''}
                        </td>
                        <td className="px-4 py-3">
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
                        <td className="px-4 py-3 text-right font-mono font-semibold text-slate-900 tabular-nums">
                          {formatDT(c.price)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {detailTab === 'billing' && (
          <div className="space-y-6">
            <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                <h3 className="font-display text-sm font-semibold text-slate-900">Factures &amp; Devis</h3>
                <button
                  type="button"
                  onClick={onGoToBilling}
                  className="text-xs font-semibold text-sky-700 hover:text-sky-800"
                >
                  Ouvrir le module Facturation
                </button>
              </div>
              {detail.invoices.length === 0 ? (
                <p className="p-6 text-sm text-slate-500 text-center">Aucune facture ou devis.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                      <tr>
                        <th className="px-4 py-2.5 font-medium">N° Document</th>
                        <th className="px-4 py-2.5 font-medium">Type</th>
                        <th className="px-4 py-2.5 font-medium">Date</th>
                        <th className="px-4 py-2.5 font-medium text-right">Total</th>
                        <th className="px-4 py-2.5 font-medium text-right">Payé</th>
                        <th className="px-4 py-2.5 font-medium text-right">Reste</th>
                        <th className="px-4 py-2.5 font-medium text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {detail.invoices.map((inv) => {
                        const rest = Math.max(0, inv.total_amount - inv.paid_amount);
                        return (
                          <tr key={inv.id} className="hover:bg-slate-50">
                            <td className="px-4 py-3 font-mono font-semibold text-slate-900">{inv.number}</td>
                            <td className="px-4 py-3 text-slate-600">{inv.type === 'quote' ? 'Devis' : 'Facture'}</td>
                            <td className="px-4 py-3 text-slate-600 tabular-nums">{formatDateFR(inv.created_at)}</td>
                            <td className="px-4 py-3 text-right font-mono tabular-nums">{formatDT(inv.total_amount)}</td>
                            <td className="px-4 py-3 text-right font-mono text-teal-700 tabular-nums">
                              {formatDT(inv.paid_amount)}
                            </td>
                            <td className="px-4 py-3 text-right font-mono font-semibold text-amber-700 tabular-nums">
                              {inv.type === 'invoice' ? formatDT(rest) : '—'}
                            </td>
                            <td className="px-4 py-3 text-right">
                              {inv.type === 'invoice' && rest > 0.001 && inv.status !== 'cancelled' && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setPayInvoice(inv);
                                    setPayAmount(rest.toFixed(3));
                                  }}
                                  className="rounded-lg bg-teal-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-teal-700"
                                >
                                  Encaisser
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200">
                <h3 className="font-display text-sm font-semibold text-slate-900">Historique des paiements reçus</h3>
              </div>
              {detail.payments.length === 0 ? (
                <p className="p-6 text-sm text-slate-500 text-center">Aucun règlement enregistré.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                      <tr>
                        <th className="px-4 py-2.5 font-medium">Reçu N°</th>
                        <th className="px-4 py-2.5 font-medium">Date</th>
                        <th className="px-4 py-2.5 font-medium">Facture</th>
                        <th className="px-4 py-2.5 font-medium">Mode</th>
                        <th className="px-4 py-2.5 font-medium">Référence</th>
                        <th className="px-4 py-2.5 font-medium text-right">Montant</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {detail.payments.map((py) => (
                        <tr key={py.id}>
                          <td className="px-4 py-2.5 font-mono font-semibold text-slate-900">{py.receipt_number}</td>
                          <td className="px-4 py-2.5 text-slate-600 tabular-nums">{formatDateTimeFR(py.paid_at)}</td>
                          <td className="px-4 py-2.5 font-mono text-sky-700">{py.invoice_number}</td>
                          <td className="px-4 py-2.5 text-slate-700">{py.method}</td>
                          <td className="px-4 py-2.5 text-slate-500">{py.reference || '—'}</td>
                          <td className="px-4 py-2.5 text-right font-mono font-semibold text-teal-700 tabular-nums">
                            {formatDT(py.amount)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {detailTab === 'documents' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <form onSubmit={handleUploadDocument} className="rounded-xl border border-slate-200 bg-white p-5 space-y-3.5 h-fit">
              <h3 className="font-display text-sm font-semibold text-slate-900">Joindre un document</h3>
              <p className="text-xs text-slate-500">
                Radiographies, photos cliniques, ordonnances, bilans ou PDF (max 10 Mo).
              </p>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Titre du document</label>
                <input
                  type="text"
                  required
                  value={docTitle}
                  onChange={(e) => setDocTitle(e.target.value)}
                  placeholder="Ex: Panoramique dentaire"
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs focus:border-sky-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Catégorie</label>
                <select
                  value={docCategory}
                  onChange={(e) => setDocCategory(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs focus:border-sky-600 focus:outline-none"
                >
                  <option>Radiographie</option>
                  <option>Photo clinique</option>
                  <option>Ordonnance</option>
                  <option>Analyse médicale</option>
                  <option>Devis / PDF</option>
                  <option>Autre</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Fichier (JPG, PNG, WEBP, PDF)</label>
                <input
                  type="file"
                  required
                  accept="image/jpeg,image/png,image/webp,image/gif,application/pdf"
                  onChange={(e) => setDocFile(e.target.files?.[0] ?? null)}
                  className="w-full text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-sky-50 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-sky-700 hover:file:bg-sky-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Commentaire</label>
                <input
                  type="text"
                  value={docNotes}
                  onChange={(e) => setDocNotes(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs focus:border-sky-600 focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={uploadingDoc || !docFile}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-700 disabled:opacity-50"
              >
                <Upload className="h-3.5 w-3.5" />
                {uploadingDoc ? 'Envoi...' : 'Enregistrer le document'}
              </button>
            </form>

            <div className="lg:col-span-2 rounded-xl border border-slate-200 bg-white overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200">
                <h3 className="font-display text-sm font-semibold text-slate-900">
                  Archives médicales du patient ({detail.documents.length})
                </h3>
              </div>
              {detail.documents.length === 0 ? (
                <p className="p-8 text-sm text-slate-500 text-center">Aucun document joint pour le moment.</p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {detail.documents.map((doc) => (
                    <div key={doc.id} className="px-5 py-3.5 flex items-center justify-between gap-4 hover:bg-slate-50">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 truncate">{doc.title}</p>
                        <p className="text-xs text-slate-500 truncate">
                          {doc.category} · {doc.file_name} · {(doc.file_size / 1024).toFixed(0)} Ko ·{' '}
                          {formatDateFR(doc.uploaded_at)}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => handlePreviewDocument(doc)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          Aperçu
                        </button>
                        <button
                          type="button"
                          onClick={() => apiDownloadBlob(`/api/documents/${doc.id}/file`, doc.file_name)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-sky-700 hover:bg-sky-50"
                        >
                          Télécharger
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {detailTab === 'timeline' && (
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <h3 className="font-display text-sm font-semibold text-slate-900 mb-4">
              Chronologie complète du dossier
            </h3>
            {timelineEvents.length === 0 ? (
              <p className="text-sm text-slate-500 text-center py-6">Aucun événement enregistré.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {timelineEvents.map((ev, idx) => (
                  <div key={idx} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2 text-xs">
                        <span className="font-semibold text-sky-700">{ev.kind}</span>
                        <span className="text-slate-400">·</span>
                        <span className="font-medium text-slate-900">{ev.title}</span>
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5">{ev.subtitle}</p>
                    </div>
                    <span className="font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap">
                      {formatDateTimeFR(ev.date)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Quick Consultation Modal */}
        {showActModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
            <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <h3 className="font-display text-base font-bold text-slate-900">
                  Enregistrer un acte médical — {p.first_name} {p.last_name}
                </h3>
                <button type="button" onClick={() => setShowActModal(false)} className="text-slate-400 hover:text-slate-700">
                  <X className="h-5 w-5" />
                </button>
              </div>
              <form onSubmit={handleCreateQuickConsultation} className="mt-4 space-y-3.5">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Acte du catalogue</label>
                  <select
                    required
                    value={actForm.act_id}
                    onChange={(e) => {
                      const act = actsCatalog.find((a) => String(a.id) === e.target.value);
                      setActForm({
                        ...actForm,
                        act_id: e.target.value,
                        price: act ? String(act.default_price) : '',
                      });
                    }}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-sky-600 focus:outline-none"
                  >
                    <option value="">Sélectionner un acte...</option>
                    {actsCatalog.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.code} — {a.name} ({formatDT(a.default_price)})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Dent FDI (opt.)</label>
                    <input
                      type="number"
                      min={11}
                      max={85}
                      value={actForm.tooth_fdi}
                      onChange={(e) => setActForm({ ...actForm, tooth_fdi: e.target.value })}
                      placeholder="Ex: 16"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Tarif (DT)</label>
                    <input
                      type="number"
                      step="0.001"
                      required
                      value={actForm.price}
                      onChange={(e) => setActForm({ ...actForm, price: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Statut</label>
                    <select
                      value={actForm.status}
                      onChange={(e) =>
                        setActForm({ ...actForm, status: e.target.value as 'planned' | 'in_progress' | 'completed' })
                      }
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                    >
                      <option value="completed">Réalisé</option>
                      <option value="in_progress">En cours</option>
                      <option value="planned">Prévu</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Diagnostic clinique</label>
                  <input
                    type="text"
                    value={actForm.diagnosis}
                    onChange={(e) => setActForm({ ...actForm, diagnosis: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Plan de traitement / Notes</label>
                  <textarea
                    rows={2}
                    value={actForm.notes}
                    onChange={(e) => setActForm({ ...actForm, notes: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
                <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={actForm.generate_invoice}
                    onChange={(e) => setActForm({ ...actForm, generate_invoice: e.target.checked })}
                    className="rounded border-slate-300 text-sky-600"
                  />
                  Générer la facture correspondante (avec timbre fiscal) et mettre à jour le solde
                </label>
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
                    Enregistrer l&apos;acte
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Quick Payment Modal */}
        {payInvoice && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
            <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <h3 className="font-display text-base font-bold text-slate-900">
                  Encaisser un paiement — {payInvoice.number}
                </h3>
                <button type="button" onClick={() => setPayInvoice(null)} className="text-slate-400 hover:text-slate-700">
                  <X className="h-5 w-5" />
                </button>
              </div>
              <form onSubmit={handleQuickPayment} className="mt-4 space-y-3.5">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Montant encaissé (DT)</label>
                  <input
                    type="number"
                    step="0.001"
                    required
                    value={payAmount}
                    onChange={(e) => setPayAmount(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Mode de paiement</label>
                  <select
                    value={payMethod}
                    onChange={(e) => setPayMethod(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  >
                    {(settings?.payment_methods || ['Espèces', 'Carte bancaire', 'Chèque', 'Virement']).map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Référence (N° Chèque / TPE)</label>
                  <input
                    type="text"
                    value={payRef}
                    onChange={(e) => setPayRef(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setPayInvoice(null)}
                    className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700"
                  >
                    Annuler
                  </button>
                  <button
                    type="submit"
                    className="rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700"
                  >
                    Valider le règlement
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Document Preview Modal */}
        {previewDoc && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
            <div className="w-full max-w-3xl rounded-xl border border-slate-200 bg-white overflow-hidden shadow-xl">
              <div className="flex items-center justify-between px-5 py-3 border-b border-slate-200">
                <h3 className="font-display text-sm font-semibold text-slate-900">{previewDoc.title}</h3>
                <button
                  type="button"
                  onClick={() => {
                    URL.revokeObjectURL(previewDoc.url);
                    setPreviewDoc(null);
                  }}
                  className="text-slate-500 hover:text-slate-900"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <div className="p-4 bg-slate-100 max-h-[75vh] overflow-auto flex justify-center">
                {previewDoc.mime === 'application/pdf' ? (
                  <iframe src={previewDoc.url} title={previewDoc.title} className="w-full h-[68vh] rounded border border-slate-200" />
                ) : (
                  <img src={previewDoc.url} alt={previewDoc.title} className="max-h-[68vh] object-contain rounded" />
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ==============================================================
  // PATIENTS DIRECTORY LIST
  // ==============================================================
  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Gestion des patients</h1>
          <p className="text-sm text-slate-500">
            Dossiers administratifs, antécédents médicaux, odontogramme FDI, documents et soldes.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-2 rounded-lg bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-700 whitespace-nowrap shrink-0"
        >
          <UserPlus className="h-4 w-4" />
          Nouveau patient
        </button>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => handleSearchChange(e.target.value)}
              placeholder="Filtrer par nom, prénom, N° dossier, CIN ou téléphone..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 py-2 text-xs focus:bg-white focus:border-sky-600 focus:outline-none"
            />
          </div>
          <span className="text-xs text-slate-500 tabular-nums">{patients.length} patient(s)</span>
        </div>

        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Chargement des dossiers...</div>
        ) : patients.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <p className="text-sm text-slate-600">Aucun patient trouvé pour cette recherche.</p>
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-2 rounded-lg bg-sky-600 px-4 py-2 text-xs font-semibold text-white"
            >
              <UserPlus className="h-4 w-4" />
              Créer un dossier patient
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 font-medium">N° Dossier</th>
                  <th className="px-4 py-3 font-medium">Patient</th>
                  <th className="px-4 py-3 font-medium">Téléphone</th>
                  <th className="px-4 py-3 font-medium">Couverture</th>
                  <th className="px-4 py-3 font-medium">Ville</th>
                  <th className="px-4 py-3 font-medium">Dernière visite</th>
                  <th className="px-4 py-3 font-medium text-right">Solde dû</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {patients.map((p) => (
                  <tr
                    key={p.id}
                    onClick={() => onSelectPatient(p.id)}
                    className="hover:bg-sky-50/50 cursor-pointer transition-colors"
                  >
                    <td className="px-4 py-3 font-mono font-medium text-sky-700 whitespace-nowrap">{p.file_number}</td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900">
                        {p.first_name} {p.last_name}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {p.gender === 'F' ? 'F' : 'M'} · {getAge(p.birth_date)}
                        {p.cin ? ` · CIN ${p.cin}` : ''}
                      </p>
                    </td>
                    <td className="px-4 py-3 font-mono text-slate-700 whitespace-nowrap">{p.phone}</td>
                    <td className="px-4 py-3 text-slate-700">{p.insurance_type}</td>
                    <td className="px-4 py-3 text-slate-600">{p.city}</td>
                    <td className="px-4 py-3 text-slate-600 tabular-nums whitespace-nowrap">
                      {p.last_visit ? formatDateFR(p.last_visit) : '—'}
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums whitespace-nowrap">
                      <span className={(p.balance_due ?? 0) > 0 ? 'text-amber-700' : 'text-slate-700'}>
                        {formatDT(p.balance_due ?? 0)}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create / Edit Patient Modal */}
      {showPatientModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="font-display text-base font-bold text-slate-900">
                {editingPatientId ? 'Modifier la fiche patient' : 'Nouveau dossier patient'}
              </h3>
              <button
                type="button"
                onClick={() => setShowPatientModal(false)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {formError && (
              <div className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                {formError}
              </div>
            )}

            <form onSubmit={handleSavePatient} className="mt-4 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Prénom *</label>
                  <input
                    type="text"
                    required
                    value={patientForm.first_name}
                    onChange={(e) => setPatientForm({ ...patientForm, first_name: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Nom *</label>
                  <input
                    type="text"
                    required
                    value={patientForm.last_name}
                    onChange={(e) => setPatientForm({ ...patientForm, last_name: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">N° CIN</label>
                  <input
                    type="text"
                    value={patientForm.cin}
                    onChange={(e) => setPatientForm({ ...patientForm, cin: e.target.value })}
                    placeholder="8 chiffres"
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Date de naissance</label>
                  <input
                    type="date"
                    value={patientForm.birth_date}
                    onChange={(e) => setPatientForm({ ...patientForm, birth_date: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Sexe</label>
                  <select
                    value={patientForm.gender}
                    onChange={(e) => setPatientForm({ ...patientForm, gender: e.target.value as 'M' | 'F' })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                  >
                    <option value="F">Femme</option>
                    <option value="M">Homme</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Téléphone *</label>
                  <input
                    type="text"
                    required
                    value={patientForm.phone}
                    onChange={(e) => setPatientForm({ ...patientForm, phone: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Email</label>
                  <input
                    type="email"
                    value={patientForm.email}
                    onChange={(e) => setPatientForm({ ...patientForm, email: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Adresse</label>
                  <input
                    type="text"
                    value={patientForm.address}
                    onChange={(e) => setPatientForm({ ...patientForm, address: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Ville / Gouvernorat</label>
                  <select
                    value={patientForm.city}
                    onChange={(e) => setPatientForm({ ...patientForm, city: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                  >
                    {TUNISIAN_CITIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Couverture / Mutuelle</label>
                  <select
                    value={patientForm.insurance_type}
                    onChange={(e) => setPatientForm({ ...patientForm, insurance_type: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                  >
                    <option value="Aucune">Sans couverture (Privé)</option>
                    <option value="CNAM">CNAM</option>
                    <option value="Assurance STAR">Assurance STAR</option>
                    <option value="Maghrebia">Maghrebia</option>
                    <option value="GAT Assurances">GAT Assurances</option>
                    <option value="COMAR">COMAR</option>
                    <option value="AMI Assurances">AMI Assurances</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">N° Affilié / Police</label>
                  <input
                    type="text"
                    value={patientForm.insurance_number}
                    onChange={(e) => setPatientForm({ ...patientForm, insurance_number: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Groupe sanguin</label>
                  <select
                    value={patientForm.blood_group}
                    onChange={(e) => setPatientForm({ ...patientForm, blood_group: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                  >
                    <option value="">Non précisé</option>
                    {['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'].map((bg) => (
                      <option key={bg} value={bg}>
                        {bg}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Allergies</label>
                  <input
                    type="text"
                    value={patientForm.allergies}
                    onChange={(e) => setPatientForm({ ...patientForm, allergies: e.target.value })}
                    placeholder="Ex: Pénicilline, Latex..."
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Maladies chroniques</label>
                  <input
                    type="text"
                    value={patientForm.chronic_diseases}
                    onChange={(e) => setPatientForm({ ...patientForm, chronic_diseases: e.target.value })}
                    placeholder="Ex: Diabète, HTA..."
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Traitements en cours</label>
                  <input
                    type="text"
                    value={patientForm.current_treatments}
                    onChange={(e) => setPatientForm({ ...patientForm, current_treatments: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Remarques &amp; Antécédents</label>
                <textarea
                  rows={2}
                  value={patientForm.medical_notes}
                  onChange={(e) => setPatientForm({ ...patientForm, medical_notes: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowPatientModal(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={savingPatient}
                  className="rounded-lg bg-sky-600 px-5 py-2 text-xs font-semibold text-white hover:bg-sky-700 disabled:opacity-50"
                >
                  {savingPatient ? 'Enregistrement...' : 'Enregistrer le patient'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
