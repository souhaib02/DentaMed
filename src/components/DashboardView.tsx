import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  CreditCard,
  Package,
  Stethoscope,
  TrendingUp,
  Users,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { APPOINTMENT_STATUS_LABELS, formatDT, formatDateFR, formatTimeFR } from '../lib/formatters';
import type { Appointment, ModuleKey } from '../types';

interface DashboardData {
  kpis: {
    totalPatients: number;
    todayAppointmentsCount: number;
    dailyRevenue: number;
    monthlyRevenue: number;
    annualRevenue: number;
    unpaidCount: number;
    unpaidAmount: number;
    completedActsCount: number;
    monthlyActsCount: number;
    lowStockCount: number;
    expiringStockCount: number;
  };
  todayAppointments: Appointment[];
  upcomingAppointments: Appointment[];
  lowStockItems: { id: number; sku: string; name: string; quantity: number; unit: string; min_threshold: number }[];
  soonExpiringItems: { id: number; sku: string; name: string; quantity: number; unit: string; expiry_date: string }[];
  revenueByMonth: { month: string; label: string; revenue: number; invoiced: number }[];
  actsByCategory: { category: string; count: number; total: number }[];
}

interface DashboardViewProps {
  onNavigate: (module: ModuleKey) => void;
  onOpenPatient: (patientId: number) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({ onNavigate, onOpenPatient }) => {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    apiFetch<DashboardData>('/api/dashboard')
      .then((res) => setData(res))
      .catch((err) => setError(err instanceof Error ? err.message : 'Erreur de chargement'))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-28 rounded-xl border border-slate-200 bg-white animate-pulse p-5" />
          ))}
        </div>
        <div className="h-72 rounded-xl border border-slate-200 bg-white animate-pulse" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="rounded-xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-700">
        {error || 'Impossible de charger le tableau de bord.'}
      </div>
    );
  }

  const { kpis, todayAppointments, upcomingAppointments, lowStockItems, soonExpiringItems, revenueByMonth, actsByCategory } = data;
  const maxChartVal = Math.max(100, ...revenueByMonth.map((r) => Math.max(r.revenue, r.invoiced)));
  const maxActsCount = Math.max(1, ...actsByCategory.map((a) => a.count));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Tableau de bord du cabinet</h1>
          <p className="text-sm text-slate-500">
            Vue consolidée de l&apos;activité clinique, des rendez-vous et de la trésorerie en Dinar Tunisien.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('appointments')}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            <Calendar className="h-4 w-4 text-sky-600" />
            Agenda
          </button>
          <button
            type="button"
            onClick={() => onNavigate('patients')}
            className="inline-flex items-center gap-2 rounded-lg bg-sky-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-sky-700 whitespace-nowrap"
          >
            <Users className="h-4 w-4" />
            Dossiers patients
          </button>
        </div>
      </div>

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Patients enregistrés</span>
            <Users className="h-4 w-4 text-sky-600" />
          </div>
          <p className="mt-2 font-display text-2xl font-bold text-slate-900 tabular-nums">{kpis.totalPatients}</p>
          <p className="mt-1 text-xs text-slate-500">Dossiers médicaux actifs</p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Rendez-vous aujourd&apos;hui</span>
            <Calendar className="h-4 w-4 text-teal-600" />
          </div>
          <p className="mt-2 font-display text-2xl font-bold text-slate-900 tabular-nums">
            {kpis.todayAppointmentsCount}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {upcomingAppointments.length} prochains rendez-vous planifiés
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Revenus encaissés (Mois)</span>
            <TrendingUp className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2 font-display text-2xl font-bold text-slate-900 tabular-nums">
            {formatDT(kpis.monthlyRevenue)}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            Jour : {formatDT(kpis.dailyRevenue)} · Année : {formatDT(kpis.annualRevenue)}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Impayés &amp; Soldes en attente</span>
            <CreditCard className="h-4 w-4 text-amber-600" />
          </div>
          <p className="mt-2 font-display text-2xl font-bold text-amber-700 tabular-nums">
            {formatDT(kpis.unpaidAmount)}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {kpis.unpaidCount} facture(s) en attente de règlement
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Actes médicaux réalisés</span>
            <Stethoscope className="h-4 w-4 text-sky-600" />
          </div>
          <p className="mt-2 font-display text-2xl font-bold text-slate-900 tabular-nums">
            {kpis.completedActsCount}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">{kpis.monthlyActsCount} acte(s) ce mois-ci</p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Alertes stock &amp; péremption</span>
            <Package className={`h-4 w-4 ${kpis.lowStockCount + kpis.expiringStockCount > 0 ? 'text-rose-600' : 'text-teal-600'}`} />
          </div>
          <p className="mt-2 font-display text-2xl font-bold text-slate-900 tabular-nums">
            {kpis.lowStockCount + kpis.expiringStockCount}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {kpis.lowStockCount} seuil bas · {kpis.expiringStockCount} péremption proche
          </p>
        </div>
      </div>

      {/* Charts Section */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                Performance financière (6 derniers mois)
              </h2>
              <p className="text-xs text-slate-500">Comparatif entre montant facturé et encaissements réels</p>
            </div>
            <div className="flex items-center gap-4 text-xs text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-sky-200" />
                Facturé
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-teal-600" />
                Encaissé
              </span>
            </div>
          </div>

          <div className="h-56 flex items-end gap-3 pt-4 border-b border-slate-200 pb-2">
            {revenueByMonth.map((m) => {
              const hInv = Math.max(4, Math.round((m.invoiced / maxChartVal) * 165));
              const hRev = Math.max(4, Math.round((m.revenue / maxChartVal) * 165));
              return (
                <div key={m.month} className="flex-1 flex flex-col items-center justify-end gap-1.5 min-w-0">
                  <div className="w-full flex items-end justify-center gap-1.5 h-44">
                    <div
                      title={`Facturé : ${formatDT(m.invoiced)}`}
                      style={{ height: `${hInv}px` }}
                      className="w-5 sm:w-7 rounded-t bg-sky-200 transition-all"
                    />
                    <div
                      title={`Encaissé : ${formatDT(m.revenue)}`}
                      style={{ height: `${hRev}px` }}
                      className="w-5 sm:w-7 rounded-t bg-teal-600 transition-all"
                    />
                  </div>
                  <span className="text-xs font-medium text-slate-600 whitespace-nowrap">{m.label}</span>
                  <span className="text-[11px] font-mono text-slate-500 tabular-nums truncate max-w-full">
                    {Math.round(m.revenue)} DT
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="font-display text-base font-semibold text-slate-900">Actes par spécialité</h2>
          <p className="text-xs text-slate-500 mb-4">Répartition des soins réalisés</p>
          {actsByCategory.length === 0 ? (
            <p className="text-sm text-slate-500 py-8 text-center">Aucun acte enregistré pour le moment.</p>
          ) : (
            <div className="space-y-3.5">
              {actsByCategory.map((cat) => (
                <div key={cat.category}>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="font-medium text-slate-700 truncate">{cat.category}</span>
                    <span className="text-slate-500 tabular-nums whitespace-nowrap">
                      {cat.count} · {formatDT(cat.total)}
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-sky-600"
                      style={{ width: `${Math.round((cat.count / maxActsCount) * 100)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Today & Upcoming Appointments + Stock Alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">Rendez-vous du jour</h2>
              <p className="text-xs text-slate-500">Planning immédiat et statut d&apos;arrivée</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('appointments')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-sky-700 hover:text-sky-800"
            >
              Voir l&apos;agenda <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {todayAppointments.length === 0 ? (
            <div className="p-6 text-center text-sm text-slate-500">
              Aucun rendez-vous prévu aujourd&apos;hui.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {todayAppointments.map((appt) => {
                const st = APPOINTMENT_STATUS_LABELS[appt.status];
                return (
                  <div key={appt.id} className="px-5 py-3 flex items-center justify-between gap-4 hover:bg-slate-50">
                    <div className="flex items-center gap-4 min-w-0">
                      <span className="font-mono text-xs font-semibold text-sky-700 bg-sky-50 border border-sky-200 rounded px-2 py-1 tabular-nums shrink-0">
                        {formatTimeFR(appt.start_time)}
                      </span>
                      <div className="min-w-0">
                        <button
                          type="button"
                          onClick={() => onOpenPatient(appt.patient_id)}
                          className="text-sm font-semibold text-slate-900 hover:text-sky-700 truncate block text-left"
                        >
                          {appt.first_name} {appt.last_name}
                        </button>
                        <p className="text-xs text-slate-500 truncate">
                          {appt.title} · {appt.type} · {appt.phone}
                        </p>
                      </div>
                    </div>
                    <span className={`text-xs font-medium px-2 py-0.5 rounded border whitespace-nowrap ${st.colorClass}`}>
                      {st.label}
                    </span>
                  </div>
                );
              })}
            </div>
          )}

          {upcomingAppointments.length > 0 && (
            <div className="border-t border-slate-200 bg-slate-50/70 px-5 py-3">
              <p className="text-xs font-semibold text-slate-500 mb-2">Prochains rendez-vous</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {upcomingAppointments.slice(0, 4).map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => onOpenPatient(a.patient_id)}
                    className="text-left rounded-lg border border-slate-200 bg-white px-3 py-2 hover:border-sky-300 transition-colors"
                  >
                    <p className="text-xs font-semibold text-slate-900 truncate">
                      {a.first_name} {a.last_name}
                    </p>
                    <p className="text-[11px] text-slate-500 tabular-nums truncate">
                      {formatDateFR(a.start_time)} à {formatTimeFR(a.start_time)} · {a.title}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Stock & Expiry Alerts */}
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-amber-600" />
              <h2 className="font-display text-base font-semibold text-slate-900">Alertes Stock</h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('stock')}
              className="text-xs font-semibold text-sky-700 hover:text-sky-800"
            >
              Gérer
            </button>
          </div>
          <div className="p-4 space-y-3">
            {lowStockItems.length === 0 && soonExpiringItems.length === 0 ? (
              <p className="text-sm text-slate-500 py-6 text-center">Tous les consommables sont à niveau.</p>
            ) : (
              <>
                {lowStockItems.map((item) => (
                  <div key={`low-${item.id}`} className="rounded-lg border border-rose-200 bg-rose-50/70 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-slate-900 truncate">{item.name}</p>
                      <span className="text-xs font-mono font-semibold text-rose-700 tabular-nums whitespace-nowrap">
                        {item.quantity} / {item.min_threshold} {item.unit}
                      </span>
                    </div>
                    <p className="text-[11px] text-rose-700 mt-0.5">Seuil minimum atteint ({item.sku})</p>
                  </div>
                ))}
                {soonExpiringItems.map((item) => (
                  <div key={`exp-${item.id}`} className="rounded-lg border border-amber-200 bg-amber-50/70 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-slate-900 truncate">{item.name}</p>
                      <span className="text-xs font-mono font-medium text-amber-800 tabular-nums whitespace-nowrap">
                        Exp. {formatDateFR(item.expiry_date)}
                      </span>
                    </div>
                    <p className="text-[11px] text-amber-800 mt-0.5">Péremption proche ({item.quantity} {item.unit})</p>
                  </div>
                ))}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
