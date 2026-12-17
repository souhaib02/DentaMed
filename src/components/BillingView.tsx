import React, { useEffect, useState } from 'react';
import {
  ArrowRightLeft,
  CreditCard,
  FileText,
  Plus,
  Printer,
  Trash2,
  X,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { formatDT, formatDateFR, formatDateTimeFR } from '../lib/formatters';
import type { ClinicSettings, DentalAct, Invoice, Patient, Payment } from '../types';

interface BillingViewProps {
  settings: ClinicSettings | null;
  onOpenPatient: (patientId: number) => void;
}

const INVOICE_STATUS_LABELS: Record<string, { label: string; colorClass: string }> = {
  paid: { label: 'Payée', colorClass: 'text-emerald-700 bg-emerald-50 border-emerald-200' },
  partial: { label: 'Paiement partiel', colorClass: 'text-sky-700 bg-sky-50 border-sky-200' },
  unpaid: { label: 'Impayée', colorClass: 'text-rose-700 bg-rose-50 border-rose-200' },
  draft: { label: 'Devis en attente', colorClass: 'text-slate-700 bg-slate-100 border-slate-200' },
  accepted: { label: 'Devis accepté', colorClass: 'text-teal-700 bg-teal-50 border-teal-200' },
  rejected: { label: 'Refusé', colorClass: 'text-slate-500 bg-slate-100 border-slate-200' },
  cancelled: { label: 'Annulée', colorClass: 'text-slate-500 bg-slate-100 border-slate-200' },
};

export const BillingView: React.FC<BillingViewProps> = ({ settings, onOpenPatient }) => {
  const [tab, setTab] = useState<'invoices' | 'quotes' | 'payments'>('invoices');
  const [statusFilter, setStatusFilter] = useState<'all' | 'unpaid_only' | 'paid'>('all');
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [summary, setSummary] = useState<{
    daily: number;
    monthly: number;
    annual: number;
    byMethod: { method: string; count: number; total: number }[];
  }>({ daily: 0, monthly: 0, annual: 0, byMethod: [] });
  const [patients, setPatients] = useState<Patient[]>([]);
  const [actsCatalog, setActsCatalog] = useState<DentalAct[]>([]);

  // Create Invoice/Quote Modal
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [createType, setCreateType] = useState<'invoice' | 'quote'>('invoice');
  const [patientId, setPatientId] = useState('');
  const [discount, setDiscount] = useState('0');
  const [timbreFiscal, setTimbreFiscal] = useState(String(settings?.timbre_fiscal ?? 1));
  const [initialPayment, setInitialPayment] = useState('0');
  const [paymentMethod, setPaymentMethod] = useState('Espèces');
  const [notes, setNotes] = useState('');
  const [lines, setLines] = useState<
    { act_code: string; description: string; tooth_fdi: string; quantity: number; unit_price: number }[]
  >([{ act_code: 'C', description: 'Consultation & Bilan bucco-dentaire', tooth_fdi: '', quantity: 1, unit_price: 50 }]);

  // Record Payment Modal
  const [payingInvoice, setPayingInvoice] = useState<Invoice | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState('Espèces');
  const [payRef, setPayRef] = useState('');
  const [payNotes, setPayNotes] = useState('');
  const [payError, setPayError] = useState('');

  // Printable Document Modal
  const [printDoc, setPrintDoc] = useState<Invoice | null>(null);

  const loadAll = async () => {
    const [invRes, payRes, pRes, aRes] = await Promise.all([
      apiFetch<{ invoices: Invoice[] }>('/api/invoices'),
      apiFetch<{
        payments: Payment[];
        summary: {
          daily: number;
          monthly: number;
          annual: number;
          byMethod: { method: string; count: number; total: number }[];
        };
      }>('/api/payments'),
      apiFetch<{ patients: Patient[] }>('/api/patients'),
      apiFetch<{ acts: DentalAct[] }>('/api/acts-catalog'),
    ]);
    setInvoices(invRes.invoices);
    setPayments(payRes.payments);
    setSummary(payRes.summary);
    setPatients(pRes.patients);
    setActsCatalog(aRes.acts);
  };

  useEffect(() => {
    loadAll();
  }, []);

  const openCreate = (docType: 'invoice' | 'quote') => {
    setCreateType(docType);
    setPatientId(patients[0] ? String(patients[0].id) : '');
    setDiscount('0');
    setTimbreFiscal(docType === 'invoice' ? String(settings?.timbre_fiscal ?? 1) : '0');
    setInitialPayment('0');
    setNotes('');
    setLines([{ act_code: 'C', description: 'Consultation & Bilan bucco-dentaire', tooth_fdi: '', quantity: 1, unit_price: 50 }]);
    setShowCreateModal(true);
  };

  const subtotal = lines.reduce((s, l) => s + l.quantity * l.unit_price, 0);
  const totalPreview = Math.max(0, subtotal - (Number(discount) || 0) + (Number(timbreFiscal) || 0));

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!patientId || lines.length === 0) return;
    await apiFetch('/api/invoices', {
      method: 'POST',
      body: JSON.stringify({
        type: createType,
        patient_id: Number(patientId),
        discount: Number(discount) || 0,
        timbre_fiscal: Number(timbreFiscal) || 0,
        initial_payment: createType === 'invoice' ? Number(initialPayment) || 0 : 0,
        payment_method: paymentMethod,
        notes,
        items: lines.map((l) => ({
          act_code: l.act_code,
          description: l.description,
          tooth_fdi: l.tooth_fdi ? Number(l.tooth_fdi) : null,
          quantity: l.quantity,
          unit_price: l.unit_price,
        })),
      }),
    });
    setShowCreateModal(false);
    await loadAll();
  };

  const handlePaymentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payingInvoice) return;
    setPayError('');
    try {
      await apiFetch(`/api/invoices/${payingInvoice.id}/payments`, {
        method: 'POST',
        body: JSON.stringify({
          amount: Number(payAmount),
          method: payMethod,
          reference: payRef,
          notes: payNotes,
        }),
      });
      setPayingInvoice(null);
      await loadAll();
    } catch (err) {
      setPayError(err instanceof Error ? err.message : 'Erreur paiement');
    }
  };

  const handleConvertQuote = async (quoteId: number) => {
    await apiFetch(`/api/invoices/${quoteId}/convert-to-invoice`, { method: 'POST' });
    setTab('invoices');
    await loadAll();
  };

  const onlyInvoices = invoices.filter((i) => i.type === 'invoice');
  const onlyQuotes = invoices.filter((i) => i.type === 'quote');
  const unpaidTotal = onlyInvoices
    .filter((i) => i.status === 'unpaid' || i.status === 'partial')
    .reduce((sum, i) => sum + Math.max(0, i.total_amount - i.paid_amount), 0);

  const visibleInvoices = onlyInvoices.filter((i) => {
    if (statusFilter === 'unpaid_only') return i.status === 'unpaid' || i.status === 'partial';
    if (statusFilter === 'paid') return i.status === 'paid';
    return true;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 no-print">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Facturation, Devis &amp; Paiements</h1>
          <p className="text-sm text-slate-500">
            Suivi des encaissements, avances, impayés, reçus et factures conformes (Dinar Tunisien &amp; Timbre fiscal).
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => openCreate('quote')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <FileText className="h-4 w-4 text-sky-600" />
            Nouveau devis
          </button>
          <button
            type="button"
            onClick={() => openCreate('invoice')}
            className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-sky-700"
          >
            <Plus className="h-4 w-4" />
            Nouvelle facture
          </button>
        </div>
      </div>

      {/* Financial Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 no-print">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Recettes du jour</p>
          <p className="mt-1 font-display text-xl font-bold text-slate-900 tabular-nums">{formatDT(summary.daily)}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Recettes du mois</p>
          <p className="mt-1 font-display text-xl font-bold text-teal-700 tabular-nums">{formatDT(summary.monthly)}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Recettes annuelles</p>
          <p className="mt-1 font-display text-xl font-bold text-slate-900 tabular-nums">{formatDT(summary.annual)}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Total impayés patients</p>
          <p className="mt-1 font-display text-xl font-bold text-amber-700 tabular-nums">{formatDT(unpaidTotal)}</p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 no-print">
        <div className="inline-flex rounded-lg bg-slate-200/70 p-1">
          <button
            type="button"
            onClick={() => setTab('invoices')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md ${
              tab === 'invoices' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            Factures ({onlyInvoices.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('quotes')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md ${
              tab === 'quotes' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            Devis ({onlyQuotes.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('payments')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md ${
              tab === 'payments' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            Transactions &amp; Rapports ({payments.length})
          </button>
        </div>

        {tab === 'invoices' && (
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-700"
          >
            <option value="all">Toutes les factures</option>
            <option value="unpaid_only">Impayées &amp; Paiements partiels</option>
            <option value="paid">Factures soldées</option>
          </select>
        )}
      </div>

      {/* Tab 1: Invoices */}
      {tab === 'invoices' && (
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden no-print">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 font-medium">N° Facture</th>
                  <th className="px-4 py-3 font-medium">Patient</th>
                  <th className="px-4 py-3 font-medium">Date</th>
                  <th className="px-4 py-3 font-medium">Statut</th>
                  <th className="px-4 py-3 font-medium text-right">Net à payer</th>
                  <th className="px-4 py-3 font-medium text-right">Encaissé</th>
                  <th className="px-4 py-3 font-medium text-right">Reste dû</th>
                  <th className="px-4 py-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visibleInvoices.map((inv) => {
                  const rest = Math.max(0, inv.total_amount - inv.paid_amount);
                  const st = INVOICE_STATUS_LABELS[inv.status] || INVOICE_STATUS_LABELS.unpaid;
                  return (
                    <tr key={inv.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-mono font-semibold text-slate-900">{inv.number}</td>
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() => onOpenPatient(inv.patient_id)}
                          className="font-semibold text-sky-700 hover:underline text-left"
                        >
                          {inv.first_name} {inv.last_name}
                        </button>
                        <p className="text-[11px] text-slate-500">{inv.insurance_type}</p>
                      </td>
                      <td className="px-4 py-3 text-slate-600 tabular-nums">{formatDateFR(inv.created_at)}</td>
                      <td className="px-4 py-3">
                        <span className={`px-2 py-0.5 rounded border text-[11px] font-medium ${st.colorClass}`}>
                          {st.label}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">{formatDT(inv.total_amount)}</td>
                      <td className="px-4 py-3 text-right font-mono text-teal-700 tabular-nums">
                        {formatDT(inv.paid_amount)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-semibold text-amber-700 tabular-nums">
                        {formatDT(rest)}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap space-x-1.5">
                        {rest > 0.001 && inv.status !== 'cancelled' && (
                          <button
                            type="button"
                            onClick={() => {
                              setPayingInvoice(inv);
                              setPayAmount(rest.toFixed(3));
                              setPayRef('');
                              setPayNotes('');
                              setPayError('');
                            }}
                            className="inline-flex items-center gap-1 rounded-lg bg-teal-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-teal-700"
                          >
                            <CreditCard className="h-3 w-3" />
                            Encaisser
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setPrintDoc(inv)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                        >
                          <Printer className="h-3 w-3" />
                          Imprimer
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 2: Quotes */}
      {tab === 'quotes' && (
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden no-print">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 font-medium">N° Devis</th>
                  <th className="px-4 py-3 font-medium">Patient</th>
                  <th className="px-4 py-3 font-medium">Date</th>
                  <th className="px-4 py-3 font-medium">Statut</th>
                  <th className="px-4 py-3 font-medium text-right">Montant estimé</th>
                  <th className="px-4 py-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {onlyQuotes.map((q) => {
                  const st = INVOICE_STATUS_LABELS[q.status] || INVOICE_STATUS_LABELS.draft;
                  return (
                    <tr key={q.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-mono font-semibold text-slate-900">{q.number}</td>
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() => onOpenPatient(q.patient_id)}
                          className="font-semibold text-sky-700 hover:underline"
                        >
                          {q.first_name} {q.last_name}
                        </button>
                      </td>
                      <td className="px-4 py-3 text-slate-600 tabular-nums">{formatDateFR(q.created_at)}</td>
                      <td className="px-4 py-3">
                        <span className={`px-2 py-0.5 rounded border text-[11px] font-medium ${st.colorClass}`}>
                          {st.label}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums">
                        {formatDT(q.total_amount)}
                      </td>
                      <td className="px-4 py-3 text-right space-x-2">
                        <button
                          type="button"
                          onClick={() => handleConvertQuote(q.id)}
                          className="inline-flex items-center gap-1 rounded-lg bg-sky-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-sky-700"
                        >
                          <ArrowRightLeft className="h-3 w-3" />
                          Convertir en facture
                        </button>
                        <button
                          type="button"
                          onClick={() => setPrintDoc(q)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                        >
                          <Printer className="h-3 w-3" />
                          Imprimer
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 3: Payments & Financial Breakdown */}
      {tab === 'payments' && (
        <div className="space-y-6 no-print">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {summary.byMethod.map((m) => (
              <div key={m.method} className="rounded-xl border border-slate-200 bg-white p-4">
                <p className="text-xs text-slate-500">{m.method}</p>
                <p className="mt-1 font-display text-lg font-bold text-slate-900 tabular-nums">{formatDT(m.total)}</p>
                <p className="text-[11px] text-slate-500 tabular-nums">{m.count} transaction(s)</p>
              </div>
            ))}
          </div>

          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200">
              <h3 className="font-display text-sm font-semibold text-slate-900">Journal détaillé des encaissements</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="px-4 py-3 font-medium">Reçu N°</th>
                    <th className="px-4 py-3 font-medium">Date &amp; Heure</th>
                    <th className="px-4 py-3 font-medium">Patient</th>
                    <th className="px-4 py-3 font-medium">Facture</th>
                    <th className="px-4 py-3 font-medium">Mode</th>
                    <th className="px-4 py-3 font-medium">Référence</th>
                    <th className="px-4 py-3 font-medium text-right">Montant</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {payments.map((py) => (
                    <tr key={py.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-mono font-semibold text-slate-900">{py.receipt_number}</td>
                      <td className="px-4 py-3 text-slate-600 tabular-nums">{formatDateTimeFR(py.paid_at)}</td>
                      <td className="px-4 py-3 font-medium text-slate-900">
                        {py.first_name} {py.last_name}
                      </td>
                      <td className="px-4 py-3 font-mono text-sky-700">{py.invoice_number}</td>
                      <td className="px-4 py-3 text-slate-700">{py.method}</td>
                      <td className="px-4 py-3 text-slate-500">{py.reference || '—'}</td>
                      <td className="px-4 py-3 text-right font-mono font-semibold text-teal-700 tabular-nums">
                        {formatDT(py.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Create Invoice / Quote Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 no-print">
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="font-display text-base font-bold text-slate-900">
                {createType === 'quote' ? 'Nouveau devis dentaire' : 'Nouvelle facture patient'}
              </h3>
              <button type="button" onClick={() => setShowCreateModal(false)} className="text-slate-400 hover:text-slate-700">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleCreateSubmit} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Patient *</label>
                <select
                  required
                  value={patientId}
                  onChange={(e) => setPatientId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                >
                  {patients.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.file_number} — {p.first_name} {p.last_name} ({p.insurance_type})
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-slate-800">Lignes d&apos;actes</label>
                  <button
                    type="button"
                    onClick={() =>
                      setLines([
                        ...lines,
                        { act_code: '', description: '', tooth_fdi: '', quantity: 1, unit_price: 80 },
                      ])
                    }
                    className="text-xs font-semibold text-sky-700 hover:underline"
                  >
                    + Ajouter une ligne
                  </button>
                </div>

                {lines.map((line, idx) => (
                  <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                    <select
                      value={line.act_code}
                      onChange={(e) => {
                        const act = actsCatalog.find((a) => a.code === e.target.value);
                        const copy = [...lines];
                        if (act) {
                          copy[idx] = {
                            ...copy[idx],
                            act_code: act.code,
                            description: act.name,
                            unit_price: act.default_price,
                          };
                        } else {
                          copy[idx].act_code = e.target.value;
                        }
                        setLines(copy);
                      }}
                      className="col-span-5 rounded-lg border border-slate-300 px-2 py-1.5 text-xs"
                    >
                      <option value="">Acte personnalisé...</option>
                      {actsCatalog.map((a) => (
                        <option key={a.id} value={a.code}>
                          {a.code} — {a.name}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      placeholder="Description"
                      required
                      value={line.description}
                      onChange={(e) => {
                        const copy = [...lines];
                        copy[idx].description = e.target.value;
                        setLines(copy);
                      }}
                      className="col-span-3 rounded-lg border border-slate-300 px-2 py-1.5 text-xs"
                    />
                    <input
                      type="number"
                      placeholder="Dent"
                      value={line.tooth_fdi}
                      onChange={(e) => {
                        const copy = [...lines];
                        copy[idx].tooth_fdi = e.target.value;
                        setLines(copy);
                      }}
                      className="col-span-1 rounded-lg border border-slate-300 px-1.5 py-1.5 text-xs font-mono"
                    />
                    <input
                      type="number"
                      step="0.001"
                      required
                      value={line.unit_price}
                      onChange={(e) => {
                        const copy = [...lines];
                        copy[idx].unit_price = Number(e.target.value);
                        setLines(copy);
                      }}
                      className="col-span-2 rounded-lg border border-slate-300 px-2 py-1.5 text-xs font-mono text-right"
                    />
                    <button
                      type="button"
                      onClick={() => lines.length > 1 && setLines(lines.filter((_, i) => i !== idx))}
                      className="col-span-1 text-slate-400 hover:text-rose-600 flex justify-center"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 border-t border-slate-100 pt-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Remise (DT)</label>
                  <input
                    type="number"
                    step="0.001"
                    value={discount}
                    onChange={(e) => setDiscount(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Timbre fiscal (DT)</label>
                  <input
                    type="number"
                    step="0.001"
                    value={timbreFiscal}
                    onChange={(e) => setTimbreFiscal(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-mono"
                  />
                </div>
                <div className="rounded-lg bg-slate-50 border border-slate-200 px-3 py-2 flex flex-col justify-center">
                  <span className="text-[11px] text-slate-500">Net à payer</span>
                  <span className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                    {formatDT(totalPreview)}
                  </span>
                </div>
              </div>

              {createType === 'invoice' && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Avance / Paiement reçu (DT)</label>
                    <input
                      type="number"
                      step="0.001"
                      value={initialPayment}
                      onChange={(e) => setInitialPayment(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Mode de paiement</label>
                    <select
                      value={paymentMethod}
                      onChange={(e) => setPaymentMethod(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                    >
                      {(settings?.payment_methods || ['Espèces', 'Carte bancaire', 'Chèque', 'Virement']).map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Notes</label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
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

      {/* Payment Modal */}
      {payingInvoice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 no-print">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="font-display text-base font-bold text-slate-900">
                Encaissement — {payingInvoice.number}
              </h3>
              <button type="button" onClick={() => setPayingInvoice(null)} className="text-slate-400 hover:text-slate-700">
                <X className="h-5 w-5" />
              </button>
            </div>
            {payError && (
              <div className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                {payError}
              </div>
            )}
            <form onSubmit={handlePaymentSubmit} className="mt-4 space-y-3.5">
              <div className="rounded-lg bg-slate-50 border border-slate-200 p-3 text-xs flex justify-between">
                <span className="text-slate-600">Reste à payer :</span>
                <span className="font-mono font-bold text-slate-900 tabular-nums">
                  {formatDT(Math.max(0, payingInvoice.total_amount - payingInvoice.paid_amount))}
                </span>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Montant versé (DT) *</label>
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
                <label className="block text-xs font-medium text-slate-700 mb-1">Référence (Chèque / Virement / TPE)</label>
                <input
                  type="text"
                  value={payRef}
                  onChange={(e) => setPayRef(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Note sur le reçu</label>
                <input
                  type="text"
                  value={payNotes}
                  onChange={(e) => setPayNotes(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPayingInvoice(null)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700"
                >
                  Enregistrer le paiement
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Printable Tunisian Invoice / Quote Modal */}
      {printDoc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 overflow-y-auto print:static print:bg-white print:p-0">
          <div className="w-full max-w-3xl rounded-xl border border-slate-200 bg-white p-8 shadow-2xl print-container">
            <div className="flex items-center justify-between border-b border-slate-200 pb-4 mb-6 no-print">
              <span className="text-xs font-semibold text-slate-500">Aperçu avant impression</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-700"
                >
                  <Printer className="h-4 w-4" />
                  Imprimer / PDF
                </button>
                <button
                  type="button"
                  onClick={() => setPrintDoc(null)}
                  className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700"
                >
                  Fermer
                </button>
              </div>
            </div>

            {/* Print Header */}
            <div className="flex justify-between items-start border-b border-slate-300 pb-6">
              <div className="flex items-start gap-4">
                <img
                  src={settings?.logo_url || '/src/assets/images/clinic_logo_mark_1797315488406.jpg'}
                  alt="Logo"
                  className="h-14 w-14 object-contain"
                />
                <div>
                  <h2 className="font-display text-lg font-bold text-slate-900">
                    {settings?.clinic_name || 'Cabinet Dentaire'}
                  </h2>
                  <p className="text-xs text-slate-600">{settings?.slogan}</p>
                  <p className="text-xs text-slate-600 mt-1">
                    {settings?.address}, {settings?.city} · Tél. {settings?.phone}
                  </p>
                  <p className="text-[11px] font-mono text-slate-600 mt-0.5">
                    MF : {settings?.matricule_fiscal || '—'} · Code CNAM : {settings?.code_cnam || '—'}
                  </p>
                </div>
              </div>

              <div className="text-right">
                <p className="font-display text-lg font-bold text-sky-800">
                  {printDoc.type === 'quote' ? 'DEVIS MÉDICAL' : 'NOTE D’HONORAIRES / FACTURE'}
                </p>
                <p className="font-mono text-sm font-semibold text-slate-900 mt-1">{printDoc.number}</p>
                <p className="text-xs text-slate-600 mt-0.5 tabular-nums">Date : {formatDateFR(printDoc.created_at)}</p>
              </div>
            </div>

            {/* Patient Box */}
            <div className="mt-6 rounded-lg border border-slate-200 bg-slate-50/70 p-4 flex flex-wrap justify-between gap-4 text-xs">
              <div>
                <p className="text-slate-500">Patient</p>
                <p className="text-sm font-bold text-slate-900">
                  {printDoc.first_name} {printDoc.last_name}
                </p>
                <p className="text-slate-600">
                  Dossier {printDoc.file_number} {printDoc.cin ? `· CIN ${printDoc.cin}` : ''} · {printDoc.phone}
                </p>
              </div>
              <div className="text-right">
                <p className="text-slate-500">Couverture santé</p>
                <p className="font-semibold text-slate-900">{printDoc.insurance_type || 'Privé'}</p>
                {printDoc.insurance_number && (
                  <p className="font-mono text-slate-600">{printDoc.insurance_number}</p>
                )}
              </div>
            </div>

            {/* Items Table */}
            <table className="w-full mt-6 text-left text-xs border-collapse">
              <thead>
                <tr className="border-b-2 border-slate-300 text-slate-600">
                  <th className="py-2 font-semibold">Code</th>
                  <th className="py-2 font-semibold">Désignation de l&apos;acte</th>
                  <th className="py-2 font-semibold">Dent</th>
                  <th className="py-2 font-semibold text-right">Qté</th>
                  <th className="py-2 font-semibold text-right">P.U. (DT)</th>
                  <th className="py-2 font-semibold text-right">Total (DT)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {(printDoc.items || []).map((it) => (
                  <tr key={it.id}>
                    <td className="py-2.5 font-mono text-slate-700">{it.act_code || '—'}</td>
                    <td className="py-2.5 font-medium text-slate-900">{it.description}</td>
                    <td className="py-2.5 font-mono text-slate-700">{it.tooth_fdi || '—'}</td>
                    <td className="py-2.5 text-right font-mono tabular-nums">{it.quantity}</td>
                    <td className="py-2.5 text-right font-mono tabular-nums">{formatDT(it.unit_price)}</td>
                    <td className="py-2.5 text-right font-mono font-semibold tabular-nums">
                      {formatDT(it.total_price)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {/* Totals */}
            <div className="mt-6 flex justify-end">
              <div className="w-72 space-y-1.5 text-xs">
                <div className="flex justify-between text-slate-600">
                  <span>Sous-total actes</span>
                  <span className="font-mono tabular-nums">{formatDT(printDoc.subtotal)}</span>
                </div>
                {printDoc.discount > 0 && (
                  <div className="flex justify-between text-slate-600">
                    <span>Remise accordée</span>
                    <span className="font-mono tabular-nums">-{formatDT(printDoc.discount)}</span>
                  </div>
                )}
                <div className="flex justify-between text-slate-600">
                  <span>Timbre fiscal</span>
                  <span className="font-mono tabular-nums">{formatDT(printDoc.timbre_fiscal)}</span>
                </div>
                <div className="flex justify-between border-t border-slate-300 pt-2 text-sm font-bold text-slate-900">
                  <span>Total Net à Payer</span>
                  <span className="font-mono tabular-nums">{formatDT(printDoc.total_amount)}</span>
                </div>
                {printDoc.type === 'invoice' && (
                  <>
                    <div className="flex justify-between text-teal-700 font-medium">
                      <span>Montant payé</span>
                      <span className="font-mono tabular-nums">{formatDT(printDoc.paid_amount)}</span>
                    </div>
                    <div className="flex justify-between text-amber-700 font-bold">
                      <span>Reste à payer</span>
                      <span className="font-mono tabular-nums">
                        {formatDT(Math.max(0, printDoc.total_amount - printDoc.paid_amount))}
                      </span>
                    </div>
                  </>
                )}
              </div>
            </div>

            <div className="mt-10 pt-4 border-t border-slate-200 flex justify-between items-end text-[11px] text-slate-500">
              <p className="max-w-md">{settings?.invoice_footer}</p>
              <div className="text-center w-48">
                <p className="font-semibold text-slate-700">Cachet &amp; Signature du Praticien</p>
                <div className="h-14" />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
