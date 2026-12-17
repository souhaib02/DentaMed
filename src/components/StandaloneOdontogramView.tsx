import React, { useEffect, useState } from 'react';
import { apiFetch } from '../lib/api';
import type { ClinicSettings, DentalAct, OdontogramEntry, Patient, User } from '../types';
import { OdontogramSVG } from './OdontogramSVG';

interface StandaloneOdontogramViewProps {
  user: User;
  settings: ClinicSettings | null;
}

export const StandaloneOdontogramView: React.FC<StandaloneOdontogramViewProps> = ({ user, settings }) => {
  const [patients, setPatients] = useState<Patient[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [entries, setEntries] = useState<OdontogramEntry[]>([]);
  const [actsCatalog, setActsCatalog] = useState<DentalAct[]>([]);

  const loadPatientOdontogram = async (id: number) => {
    const res = await apiFetch<{ odontogram: OdontogramEntry[] }>(`/api/patients/${id}`);
    setEntries(res.odontogram);
  };

  useEffect(() => {
    Promise.all([
      apiFetch<{ patients: Patient[] }>('/api/patients'),
      apiFetch<{ acts: DentalAct[] }>('/api/acts-catalog'),
    ]).then(([pRes, aRes]) => {
      setPatients(pRes.patients);
      setActsCatalog(aRes.acts);
      if (pRes.patients.length > 0) {
        const firstId = pRes.patients[0].id;
        setSelectedId(firstId);
        loadPatientOdontogram(firstId);
      }
    });
  }, []);

  const handleSelect = (id: number) => {
    setSelectedId(id);
    loadPatientOdontogram(id);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Odontogramme FDI interactif</h1>
          <p className="text-sm text-slate-500">
            Visualisation clinique par dent et par face, diagnostics, soins réalisés et traitements planifiés.
          </p>
        </div>

        <div className="w-full sm:w-80">
          <label className="block text-xs font-medium text-slate-600 mb-1">Dossier patient actif</label>
          <select
            value={selectedId ?? ''}
            onChange={(e) => handleSelect(Number(e.target.value))}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900 focus:border-sky-600 focus:outline-none"
          >
            {patients.map((p) => (
              <option key={p.id} value={p.id}>
                {p.file_number} — {p.first_name} {p.last_name} ({p.phone})
              </option>
            ))}
          </select>
        </div>
      </div>

      {selectedId ? (
        <OdontogramSVG
          patientId={selectedId}
          entries={entries}
          actsCatalog={actsCatalog}
          colors={settings?.odontogram_colors}
          readOnly={user.role === 'secretary'}
          onEntryAdded={() => loadPatientOdontogram(selectedId)}
        />
      ) : (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Créez d&apos;abord un patient pour afficher son odontogramme.
        </div>
      )}
    </div>
  );
};
