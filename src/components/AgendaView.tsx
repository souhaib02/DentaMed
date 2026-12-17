import React, { useEffect, useMemo, useState } from 'react';
import { Bell, CalendarPlus, ChevronLeft, ChevronRight, Clock, Search, X } from 'lucide-react';
import { apiFetch } from '../lib/api';
import {
  APPOINTMENT_STATUS_LABELS,
  APPOINTMENT_TYPE_COLORS,
  formatDateFR,
  formatTimeFR,
} from '../lib/formatters';
import type { Appointment, AppointmentStatus, ClinicSettings, Patient } from '../types';

interface AgendaViewProps {
  settings: ClinicSettings | null;
  onOpenPatient: (patientId: number) => void;
}

const WEEKDAYS_FR = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];
const DAY_NAMES_KEYS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];

function toIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export const AgendaView: React.FC<AgendaViewProps> = ({ settings, onOpenPatient }) => {
  const [viewMode, setViewMode] = useState<'day' | 'week' | 'month'>('week');
  const [cursorDate, setCursorDate] = useState<Date>(new Date());
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [patients, setPatients] = useState<Patient[]>([]);
  const [practitioners, setPractitioners] = useState<{ id: number; full_name: string }[]>([]);
  const [search, setSearch] = useState('');

  const [showModal, setShowModal] = useState(false);
  const [editingAppt, setEditingAppt] = useState<Appointment | null>(null);
  const [form, setForm] = useState({
    patient_id: '',
    practitioner_name: 'Dr. Karim Ben Ali',
    title: '',
    type: 'Consultation',
    date: toIsoDate(new Date()),
    start_hhmm: '09:00',
    end_hhmm: '09:45',
    status: 'confirmed' as AppointmentStatus,
    notes: '',
    reminder_sent: false,
  });

  const loadData = async (q = search) => {
    const [aRes, pRes, prRes] = await Promise.all([
      apiFetch<{ appointments: Appointment[] }>(`/api/appointments?q=${encodeURIComponent(q)}`),
      apiFetch<{ patients: Patient[] }>('/api/patients'),
      apiFetch<{ practitioners: { id: number; full_name: string }[] }>('/api/practitioners'),
    ]);
    setAppointments(aRes.appointments);
    setPatients(pRes.patients);
    setPractitioners(prRes.practitioners);
  };

  useEffect(() => {
    loadData('');
  }, []);

  const handleShiftDate = (dir: number) => {
    const d = new Date(cursorDate);
    if (viewMode === 'day') d.setDate(d.getDate() + dir);
    else if (viewMode === 'week') d.setDate(d.getDate() + dir * 7);
    else d.setMonth(d.getMonth() + dir);
    setCursorDate(d);
  };

  const openCreateModal = (defaultDate = toIsoDate(cursorDate)) => {
    setEditingAppt(null);
    setForm({
      patient_id: patients[0] ? String(patients[0].id) : '',
      practitioner_name: practitioners[0]?.full_name || 'Dr. Karim Ben Ali',
      title: '',
      type: 'Consultation',
      date: defaultDate,
      start_hhmm: '09:00',
      end_hhmm: '09:45',
      status: 'confirmed',
      notes: '',
      reminder_sent: false,
    });
    setShowModal(true);
  };

  const openEditModal = (a: Appointment) => {
    setEditingAppt(a);
    setForm({
      patient_id: String(a.patient_id),
      practitioner_name: a.practitioner_name,
      title: a.title,
      type: a.type,
      date: a.start_time.slice(0, 10),
      start_hhmm: a.start_time.slice(11, 16),
      end_hhmm: a.end_time.slice(11, 16),
      status: a.status,
      notes: a.notes,
      reminder_sent: a.reminder_sent === 1,
    });
    setShowModal(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      patient_id: Number(form.patient_id),
      practitioner_name: form.practitioner_name,
      title: form.title,
      type: form.type,
      start_time: `${form.date}T${form.start_hhmm}`,
      end_time: `${form.date}T${form.end_hhmm}`,
      status: form.status,
      notes: form.notes,
      reminder_sent: form.reminder_sent,
    };

    if (editingAppt) {
      await apiFetch(`/api/appointments/${editingAppt.id}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
    } else {
      await apiFetch('/api/appointments', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    }
    setShowModal(false);
    await loadData();
  };

  const handleQuickStatus = async (a: Appointment, status: AppointmentStatus, reminderSent?: boolean) => {
    await apiFetch(`/api/appointments/${a.id}`, {
      method: 'PUT',
      body: JSON.stringify({
        patient_id: a.patient_id,
        practitioner_name: a.practitioner_name,
        title: a.title,
        type: a.type,
        start_time: a.start_time,
        end_time: a.end_time,
        status,
        notes: a.notes,
        reminder_sent: reminderSent !== undefined ? reminderSent : a.reminder_sent === 1,
      }),
    });
    await loadData();
  };

  const weekDays = useMemo(() => {
    const d = new Date(cursorDate);
    const day = d.getDay();
    const diff = d.getDate() - day + (day === 0 ? -6 : 1);
    const monday = new Date(d.setDate(diff));
    return Array.from({ length: 7 }).map((_, i) => {
      const item = new Date(monday);
      item.setDate(monday.getDate() + i);
      return item;
    });
  }, [cursorDate]);

  const monthCells = useMemo(() => {
    const year = cursorDate.getFullYear();
    const month = cursorDate.getMonth();
    const firstDay = new Date(year, month, 1);
    const startOffset = (firstDay.getDay() + 6) % 7;
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells: (Date | null)[] = [];
    for (let i = 0; i < startOffset; i++) cells.push(null);
    for (let day = 1; day <= daysInMonth; day++) cells.push(new Date(year, month, day));
    return cells;
  }, [cursorDate]);

  const cursorIso = toIsoDate(cursorDate);
  const currentDayKey = DAY_NAMES_KEYS[cursorDate.getDay()];
  const daySchedule = settings?.working_hours?.[currentDayKey];

  const pendingReminders = appointments.filter(
    (a) => a.reminder_sent === 0 && ['confirmed', 'pending'].includes(a.status) && a.start_time.slice(0, 10) >= toIsoDate(new Date())
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Agenda &amp; Rendez-vous</h1>
          <p className="text-sm text-slate-500">
            Planification journalière, hebdomadaire et mensuelle avec suivi des présences et rappels.
          </p>
        </div>

        <button
          type="button"
          onClick={() => openCreateModal()}
          className="inline-flex items-center gap-2 rounded-lg bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-700 whitespace-nowrap shrink-0"
        >
          <CalendarPlus className="h-4 w-4" />
          Nouveau rendez-vous
        </button>
      </div>

      {/* Controls Toolbar */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg bg-slate-100 p-1">
            {[
              { id: 'day', label: 'Jour' },
              { id: 'week', label: 'Semaine' },
              { id: 'month', label: 'Mois' },
            ].map((v) => (
              <button
                key={v.id}
                type="button"
                onClick={() => setViewMode(v.id as typeof viewMode)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                  viewMode === v.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                {v.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1 ml-1">
            <button
              type="button"
              onClick={() => handleShiftDate(-1)}
              className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50"
              aria-label="Précédent"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setCursorDate(new Date())}
              className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Aujourd&apos;hui
            </button>
            <button
              type="button"
              onClick={() => handleShiftDate(1)}
              className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50"
              aria-label="Suivant"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <span className="ml-2 font-display text-sm font-semibold text-slate-900 capitalize">
            {viewMode === 'month'
              ? cursorDate.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })
              : formatDateFR(cursorIso)}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {daySchedule && (
            <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
              <Clock className="h-3.5 w-3.5 text-teal-600" />
              {daySchedule.open ? `Ouvert ${daySchedule.start}–${daySchedule.end}` : 'Cabinet fermé ce jour'}
            </span>
          )}
          <div className="relative w-60">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                loadData(e.target.value);
              }}
              placeholder="Rechercher patient ou motif..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50 pl-8 pr-3 py-1.5 text-xs focus:bg-white focus:border-sky-600 focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* Main Calendar + Reminders Sidebar */}
      <div className="grid grid-cols-1 xl:grid-cols-4 gap-6">
        <div className="xl:col-span-3">
          {viewMode === 'day' && (
            <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
                <h2 className="font-display text-sm font-semibold text-slate-900">
                  Planning du {formatDateFR(cursorIso)}
                </h2>
                <button
                  type="button"
                  onClick={() => openCreateModal(cursorIso)}
                  className="text-xs font-semibold text-sky-700 hover:underline"
                >
                  + Ajouter sur ce jour
                </button>
              </div>
              {appointments.filter((a) => a.start_time.startsWith(cursorIso)).length === 0 ? (
                <p className="p-8 text-sm text-slate-500 text-center">Aucun rendez-vous programmé pour cette journée.</p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {appointments
                    .filter((a) => a.start_time.startsWith(cursorIso))
                    .map((a) => {
                      const st = APPOINTMENT_STATUS_LABELS[a.status];
                      const typeColor = APPOINTMENT_TYPE_COLORS[a.type] || '#0284c7';
                      return (
                        <div key={a.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50">
                          <div className="flex items-start gap-3">
                            <span
                              className="mt-1 h-3 w-3 rounded-full shrink-0"
                              style={{ backgroundColor: typeColor }}
                            />
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="font-mono text-xs font-semibold text-slate-800 tabular-nums">
                                  {formatTimeFR(a.start_time)} – {formatTimeFR(a.end_time)}
                                </span>
                                <span className="text-xs text-slate-400">·</span>
                                <span className="text-xs font-medium text-slate-600">{a.type}</span>
                              </div>
                              <button
                                type="button"
                                onClick={() => onOpenPatient(a.patient_id)}
                                className="text-sm font-semibold text-sky-700 hover:underline mt-0.5 block text-left"
                              >
                                {a.first_name} {a.last_name}
                              </button>
                              <p className="text-xs text-slate-600">
                                {a.title} · {a.practitioner_name} {a.phone ? `· ${a.phone}` : ''}
                              </p>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <select
                              value={a.status}
                              onChange={(e) => handleQuickStatus(a, e.target.value as AppointmentStatus)}
                              className={`rounded-lg border px-2.5 py-1 text-xs font-medium ${st.colorClass}`}
                            >
                              {Object.entries(APPOINTMENT_STATUS_LABELS).map(([k, v]) => (
                                <option key={k} value={k}>
                                  {v.label}
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              onClick={() => openEditModal(a)}
                              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                            >
                              Modifier
                            </button>
                          </div>
                        </div>
                      );
                    })}
                </div>
              )}
            </div>
          )}

          {viewMode === 'week' && (
            <div className="grid grid-cols-1 md:grid-cols-7 gap-3">
              {weekDays.map((dayDate) => {
                const iso = toIsoDate(dayDate);
                const isToday = iso === toIsoDate(new Date());
                const dayAppts = appointments.filter((a) => a.start_time.startsWith(iso));
                return (
                  <div
                    key={iso}
                    className={`rounded-xl border bg-white flex flex-col min-h-[260px] ${
                      isToday ? 'border-sky-500 ring-1 ring-sky-500/20' : 'border-slate-200'
                    }`}
                  >
                    <div
                      onClick={() => openCreateModal(iso)}
                      className={`px-3 py-2 border-b cursor-pointer flex items-center justify-between ${
                        isToday ? 'bg-sky-50 border-sky-200' : 'bg-slate-50 border-slate-200'
                      }`}
                    >
                      <span className="text-xs font-semibold text-slate-800">
                        {dayDate.toLocaleDateString('fr-FR', { weekday: 'short', day: '2-digit' })}
                      </span>
                      <span className="text-[11px] font-mono text-slate-500">{dayAppts.length}</span>
                    </div>
                    <div className="p-2 space-y-2 flex-1">
                      {dayAppts.map((a) => {
                        const typeColor = APPOINTMENT_TYPE_COLORS[a.type] || '#0284c7';
                        return (
                          <div
                            key={a.id}
                            onClick={() => openEditModal(a)}
                            className="rounded-lg border border-slate-200 p-2 hover:border-sky-400 cursor-pointer bg-white transition-colors"
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="font-mono text-[11px] font-semibold text-slate-800 tabular-nums">
                                {formatTimeFR(a.start_time)}
                              </span>
                              <span
                                className="h-2 w-2 rounded-full shrink-0"
                                style={{ backgroundColor: typeColor }}
                              />
                            </div>
                            <p className="text-xs font-semibold text-slate-900 truncate mt-0.5">
                              {a.first_name} {a.last_name}
                            </p>
                            <p className="text-[11px] text-slate-500 truncate">{a.title}</p>
                            <p className="text-[10px] font-medium text-slate-500 mt-1">
                              {APPOINTMENT_STATUS_LABELS[a.status].label}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {viewMode === 'month' && (
            <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
              <div className="grid grid-cols-7 bg-slate-50 border-b border-slate-200 text-center py-2 text-xs font-semibold text-slate-600">
                {WEEKDAYS_FR.map((w) => (
                  <div key={w}>{w}</div>
                ))}
              </div>
              <div className="grid grid-cols-7 divide-x divide-y divide-slate-100">
                {monthCells.map((cellDate, idx) => {
                  if (!cellDate) return <div key={`empty-${idx}`} className="min-h-[96px] bg-slate-50/40" />;
                  const iso = toIsoDate(cellDate);
                  const dayAppts = appointments.filter((a) => a.start_time.startsWith(iso));
                  const isToday = iso === toIsoDate(new Date());
                  return (
                    <div
                      key={iso}
                      onClick={() => {
                        setCursorDate(cellDate);
                        setViewMode('day');
                      }}
                      className={`min-h-[96px] p-2 cursor-pointer hover:bg-sky-50/50 transition-colors ${
                        isToday ? 'bg-sky-50/40' : ''
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span
                          className={`text-xs font-mono font-semibold tabular-nums ${
                            isToday ? 'text-sky-700' : 'text-slate-700'
                          }`}
                        >
                          {cellDate.getDate()}
                        </span>
                        {dayAppts.length > 0 && (
                          <span className="text-[10px] font-mono text-slate-500">{dayAppts.length}</span>
                        )}
                      </div>
                      <div className="space-y-1">
                        {dayAppts.slice(0, 3).map((a) => (
                          <div
                            key={a.id}
                            className="text-[10px] truncate rounded px-1.5 py-0.5 bg-sky-50 text-sky-900 border border-sky-100"
                          >
                            {formatTimeFR(a.start_time)} {a.last_name}
                          </div>
                        ))}
                        {dayAppts.length > 3 && (
                          <p className="text-[10px] text-slate-400">+{dayAppts.length - 3} autre(s)</p>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Notifications & Reminders Column */}
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden h-fit">
          <div className="px-4 py-3.5 border-b border-slate-200 flex items-center gap-2">
            <Bell className="h-4 w-4 text-sky-600" />
            <h3 className="font-display text-sm font-semibold text-slate-900">Rappels à effectuer</h3>
          </div>
          <div className="p-4 space-y-3">
            {pendingReminders.length === 0 ? (
              <p className="text-xs text-slate-500 text-center py-4">Tous les patients à venir ont été rappelés.</p>
            ) : (
              pendingReminders.slice(0, 6).map((a) => (
                <div key={a.id} className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-slate-900 truncate">
                      {a.first_name} {a.last_name}
                    </p>
                    <span className="text-[11px] font-mono text-sky-700 tabular-nums whitespace-nowrap">
                      {formatDateFR(a.start_time)} {formatTimeFR(a.start_time)}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 truncate">
                    {a.title} · {a.phone}
                  </p>
                  <button
                    type="button"
                    onClick={() => handleQuickStatus(a, a.status, true)}
                    className="w-full rounded-md border border-teal-200 bg-white py-1 text-[11px] font-semibold text-teal-700 hover:bg-teal-50"
                  >
                    Marquer rappel effectué
                  </button>
                </div>
              ))
            )}

            <div className="border-t border-slate-200 pt-3">
              <p className="text-xs font-semibold text-slate-700 mb-2">Légende des types de RDV</p>
              <div className="grid grid-cols-2 gap-1.5 text-[11px] text-slate-600">
                {Object.entries(APPOINTMENT_TYPE_COLORS).map(([type, color]) => (
                  <div key={type} className="flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ backgroundColor: color }} />
                    <span className="truncate">{type}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Create / Edit Appointment Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="font-display text-base font-bold text-slate-900">
                {editingAppt ? 'Modifier le rendez-vous' : 'Nouveau rendez-vous'}
              </h3>
              <button type="button" onClick={() => setShowModal(false)} className="text-slate-400 hover:text-slate-700">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSave} className="mt-4 space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Patient *</label>
                <select
                  required
                  value={form.patient_id}
                  onChange={(e) => setForm({ ...form, patient_id: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                >
                  <option value="">Sélectionner un patient...</option>
                  {patients.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.file_number} — {p.first_name} {p.last_name} ({p.phone})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Type de rendez-vous</label>
                  <select
                    value={form.type}
                    onChange={(e) => setForm({ ...form, type: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  >
                    {Object.keys(APPOINTMENT_TYPE_COLORS).map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Praticien</label>
                  <input
                    type="text"
                    required
                    value={form.practitioner_name}
                    onChange={(e) => setForm({ ...form, practitioner_name: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Motif / Intitulé *</label>
                <input
                  type="text"
                  required
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder="Ex: Détartrage, Extraction dent 48..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Date *</label>
                  <input
                    type="date"
                    required
                    value={form.date}
                    onChange={(e) => setForm({ ...form, date: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Début *</label>
                  <input
                    type="time"
                    required
                    value={form.start_hhmm}
                    onChange={(e) => setForm({ ...form, start_hhmm: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Fin *</label>
                  <input
                    type="time"
                    required
                    value={form.end_hhmm}
                    onChange={(e) => setForm({ ...form, end_hhmm: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Statut</label>
                  <select
                    value={form.status}
                    onChange={(e) => setForm({ ...form, status: e.target.value as AppointmentStatus })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  >
                    {Object.entries(APPOINTMENT_STATUS_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex items-end pb-2">
                  <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.reminder_sent}
                      onChange={(e) => setForm({ ...form, reminder_sent: e.target.checked })}
                      className="rounded border-slate-300 text-sky-600"
                    />
                    Rappel SMS / Tél. envoyé
                  </label>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Notes</label>
                <textarea
                  rows={2}
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-700"
                >
                  Enregistrer le RDV
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
