import type { AppointmentStatus, ToothCondition } from '../types';

export function formatDT(amount: number | undefined | null): string {
  const val = Number(amount ?? 0);
  return `${val.toLocaleString('fr-TN', {
    minimumFractionDigits: 3,
    maximumFractionDigits: 3,
  })} DT`;
}

export function formatDateFR(iso: string | undefined | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

export function formatDateTimeFR(iso: string | undefined | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatTimeFR(iso: string | undefined | null): string {
  if (!iso) return '—';
  if (iso.includes('T') && iso.length >= 16) {
    return iso.slice(11, 16);
  }
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
}

export function getAge(birthDate: string | undefined | null): string {
  if (!birthDate) return '—';
  const b = new Date(birthDate);
  if (Number.isNaN(b.getTime())) return '—';
  const today = new Date();
  let age = today.getFullYear() - b.getFullYear();
  const m = today.getMonth() - b.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < b.getDate())) age--;
  return `${age} ans`;
}

export const CONDITION_LABELS: Record<ToothCondition, string> = {
  healthy: 'Saine',
  caries: 'Carie',
  filled: 'Obturée / Soignée',
  crown: 'Couronne',
  root_canal: 'Dévitalisée (Endo)',
  extracted: 'Extraite',
  missing: 'Absente',
  implant: 'Implant',
  bridge: 'Bridge / Pilier',
  planned: 'Traitement prévu',
};

export const DEFAULT_ODONTOGRAM_COLORS: Record<ToothCondition, string> = {
  healthy: '#ffffff',
  caries: '#ef4444',
  filled: '#0284c7',
  crown: '#f59e0b',
  root_canal: '#8b5cf6',
  extracted: '#64748b',
  missing: '#cbd5e1',
  implant: '#0d9488',
  bridge: '#0ea5e9',
  planned: '#fb923c',
};

export const SURFACE_LABELS: Record<string, string> = {
  global: 'Dent entière',
  occlusal: 'Occlusale / Incisive',
  mesial: 'Mésiale',
  distal: 'Distale',
  vestibular: 'Vestibulaire',
  lingual: 'Linguale / Palatine',
};

export const APPOINTMENT_STATUS_LABELS: Record<AppointmentStatus, { label: string; colorClass: string }> = {
  confirmed: { label: 'Confirmé', colorClass: 'text-sky-700 bg-sky-50 border-sky-200' },
  pending: { label: 'En attente', colorClass: 'text-amber-700 bg-amber-50 border-amber-200' },
  completed: { label: 'Terminé', colorClass: 'text-emerald-700 bg-emerald-50 border-emerald-200' },
  cancelled: { label: 'Annulé', colorClass: 'text-slate-600 bg-slate-100 border-slate-200' },
  absent: { label: 'Absent', colorClass: 'text-rose-700 bg-rose-50 border-rose-200' },
};

export const APPOINTMENT_TYPE_COLORS: Record<string, string> = {
  Consultation: '#0284c7',
  Soin: '#0d9488',
  Urgence: '#dc2626',
  Contrôle: '#16a34a',
  Chirurgie: '#9333ea',
  Prothèse: '#d97706',
  Orthodontie: '#2563eb',
};

export function getToothNameFR(fdi: number): string {
  const quadrant = Math.floor(fdi / 10);
  const pos = fdi % 10;
  const qMap: Record<number, string> = {
    1: 'supérieure droite',
    2: 'supérieure gauche',
    3: 'inférieure gauche',
    4: 'inférieure droite',
    5: 'temporaire supérieure droite',
    6: 'temporaire supérieure gauche',
    7: 'temporaire inférieure gauche',
    8: 'temporaire inférieure droite',
  };
  const pMapPerm: Record<number, string> = {
    1: 'Incisive centrale',
    2: 'Incisive latérale',
    3: 'Canine',
    4: 'Première prémolaire',
    5: 'Deuxième prémolaire',
    6: 'Première molaire',
    7: 'Deuxième molaire',
    8: 'Troisième molaire (Sagesse)',
  };
  const pMapTemp: Record<number, string> = {
    1: 'Incisive centrale',
    2: 'Incisive latérale',
    3: 'Canine',
    4: 'Première molaire',
    5: 'Deuxième molaire',
  };
  const name = quadrant >= 5 ? pMapTemp[pos] : pMapPerm[pos];
  const quad = qMap[quadrant];
  if (!name || !quad) return `Dent ${fdi}`;
  return `${name} ${quad}`;
}

export const TUNISIAN_CITIES = [
  'Tunis',
  'Ariana',
  'Ben Arous',
  'Manouba',
  'Sfax',
  'Sousse',
  'Nabeul',
  'Bizerte',
  'Monastir',
  'Mahdia',
  'Kairouan',
  'Gabès',
  'Médenine',
  'Gafsa',
  'Kasserine',
  'Béja',
  'Jendouba',
  'Le Kef',
  'Siliana',
  'Zaghouan',
  'Tozeur',
  'Kébili',
  'Tataouine',
  'Sidi Bouzid',
];
