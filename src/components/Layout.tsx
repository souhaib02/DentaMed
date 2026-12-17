import React, { useEffect, useRef, useState } from 'react';
import {
  CalendarDays,
  CreditCard,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  Search,
  Settings,
  Stethoscope,
  Users,
  X,
  Activity,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { formatDateTimeFR } from '../lib/formatters';
import type { ClinicSettings, ModuleKey, User } from '../types';
import { PWAInstallButton } from './PWAInstallButton';

interface LayoutProps {
  user: User;
  settings: ClinicSettings | null;
  activeModule: ModuleKey;
  onSelectModule: (m: ModuleKey) => void;
  onOpenPatient: (patientId: number) => void;
  onLogout: () => void;
  children: React.ReactNode;
}

const ROLE_LABELS: Record<string, string> = {
  admin: 'Administrateur',
  dentist: 'Dentiste',
  secretary: 'Secrétaire',
};

const NAV_ITEMS: { key: ModuleKey; label: string; icon: React.ComponentType<{ className?: string }>; roles: string[] }[] = [
  { key: 'dashboard', label: 'Tableau de bord', icon: LayoutDashboard, roles: ['admin', 'dentist', 'secretary'] },
  { key: 'patients', label: 'Patients', icon: Users, roles: ['admin', 'dentist', 'secretary'] },
  { key: 'odontogram', label: 'Odontogramme FDI', icon: Activity, roles: ['admin', 'dentist'] },
  { key: 'acts', label: 'Actes médicaux', icon: Stethoscope, roles: ['admin', 'dentist'] },
  { key: 'appointments', label: 'Agenda & RDV', icon: CalendarDays, roles: ['admin', 'dentist', 'secretary'] },
  { key: 'billing', label: 'Facturation', icon: CreditCard, roles: ['admin', 'dentist', 'secretary'] },
  { key: 'stock', label: 'Stock', icon: Package, roles: ['admin', 'dentist', 'secretary'] },
  { key: 'settings', label: 'Paramètres', icon: Settings, roles: ['admin'] },
];

export const Layout: React.FC<LayoutProps> = ({
  user,
  settings,
  activeModule,
  onSelectModule,
  onOpenPatient,
  onLogout,
  children,
}) => {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<{
    patients: { id: number; file_number: string; first_name: string; last_name: string; phone: string; insurance_type: string }[];
    appointments: { id: number; patient_id: number; title: string; start_time: string; first_name: string; last_name: string }[];
  } | null>(null);
  const searchBoxRef = useRef<HTMLDivElement>(null);

  const visibleNav = NAV_ITEMS.filter((item) => item.roles.includes(user.role));
  const currentTitle = NAV_ITEMS.find((i) => i.key === activeModule)?.label ?? 'Tableau de bord';

  useEffect(() => {
    if (searchQuery.trim().length < 2) {
      setSearchResults(null);
      return;
    }
    const timer = setTimeout(() => {
      apiFetch<{
        patients: { id: number; file_number: string; first_name: string; last_name: string; phone: string; insurance_type: string }[];
        appointments: { id: number; patient_id: number; title: string; start_time: string; first_name: string; last_name: string }[];
      }>(`/api/search?q=${encodeURIComponent(searchQuery.trim())}`)
        .then((res) => setSearchResults(res))
        .catch(() => setSearchResults(null));
    }, 200);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
        setSearchResults(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const SidebarContent = () => (
    <div className="flex h-full flex-col bg-white border-r border-slate-200">
      <div className="flex items-center gap-3 px-5 py-4 border-b border-slate-200">
        <div className="h-9 w-9 rounded-lg border border-slate-200 bg-white p-1 shrink-0">
          <img
            src={settings?.logo_url || '/src/assets/images/clinic_logo_mark_1797315488406.jpg'}
            alt="Logo cabinet"
            referrerPolicy="no-referrer"
            className="h-full w-full object-contain"
          />
        </div>
        <div className="min-w-0">
          <p className="font-display text-sm font-bold text-slate-900 truncate">
            {settings?.clinic_name || 'DentaMed Tunisie'}
          </p>
          <p className="text-xs text-slate-500 truncate">{settings?.city || 'Tunis'}</p>
        </div>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
        {visibleNav.map((item) => {
          const Icon = item.icon;
          const active = activeModule === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => {
                onSelectModule(item.key);
                setSidebarOpen(false);
              }}
              className={`w-full flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                active
                  ? 'bg-sky-50 text-sky-700'
                  : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-sky-600' : 'text-slate-400'}`} />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="border-t border-slate-200 p-4">
        <div className="flex items-center gap-3">
          <img
            src={user.avatar_url || '/src/assets/images/dentist_avatar_tunisian_1797315489204.jpg'}
            alt={user.full_name}
            referrerPolicy="no-referrer"
            className="h-9 w-9 rounded-lg object-cover border border-slate-200 shrink-0"
          />
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-slate-900 truncate">{user.full_name}</p>
            <p className="text-xs text-teal-700 truncate">{ROLE_LABELS[user.role] || user.role}</p>
          </div>
          <button
            type="button"
            onClick={onLogout}
            title="Se déconnecter"
            className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition-colors"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen no-print">
        <SidebarContent />
      </aside>

      {/* Mobile / Tablet Drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print">
          <div className="fixed inset-0 bg-slate-900/40" onClick={() => setSidebarOpen(false)} />
          <div className="relative w-64 max-w-[80vw] h-full z-10">
            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              className="absolute top-3 right-3 rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
              aria-label="Fermer le menu"
            >
              <X className="h-4 w-4" />
            </button>
            <SidebarContent />
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-16 bg-white border-b border-slate-200 px-4 lg:px-6 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden rounded-lg p-2 text-slate-600 hover:bg-slate-100"
              aria-label="Ouvrir le menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="hidden sm:flex items-center gap-2 text-sm text-slate-500 whitespace-nowrap">
              <span>Cabinet Dentaire</span>
              <span aria-hidden="true">/</span>
              <span className="font-semibold text-slate-900">{currentTitle}</span>
            </div>
          </div>

          <div ref={searchBoxRef} className="relative flex-1 max-w-md">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Rechercher patient, CIN, tél. ou RDV..."
                className="w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 py-1.5 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-sky-600 focus:outline-none"
              />
            </div>

            {searchResults && (
              <div className="absolute left-0 right-0 mt-1.5 rounded-xl border border-slate-200 bg-white shadow-lg overflow-hidden z-50">
                {searchResults.patients.length === 0 && searchResults.appointments.length === 0 ? (
                  <p className="px-4 py-3 text-xs text-slate-500">Aucun résultat trouvé.</p>
                ) : (
                  <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                    {searchResults.patients.length > 0 && (
                      <div className="p-2">
                        <p className="px-2 py-1 text-xs font-semibold text-slate-400">Patients</p>
                        {searchResults.patients.map((p) => (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => {
                              setSearchResults(null);
                              setSearchQuery('');
                              onOpenPatient(p.id);
                            }}
                            className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-sky-50 flex items-center justify-between gap-2"
                          >
                            <div>
                              <p className="text-sm font-medium text-slate-900">
                                {p.first_name} {p.last_name}
                              </p>
                              <p className="text-xs text-slate-500">
                                {p.file_number} · {p.phone} · {p.insurance_type}
                              </p>
                            </div>
                          </button>
                        ))}
                      </div>
                    )}
                    {searchResults.appointments.length > 0 && (
                      <div className="p-2">
                        <p className="px-2 py-1 text-xs font-semibold text-slate-400">Rendez-vous</p>
                        {searchResults.appointments.map((a) => (
                          <button
                            key={a.id}
                            type="button"
                            onClick={() => {
                              setSearchResults(null);
                              setSearchQuery('');
                              onSelectModule('appointments');
                            }}
                            className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-sky-50"
                          >
                            <p className="text-sm font-medium text-slate-900">
                              {a.title} — {a.first_name} {a.last_name}
                            </p>
                            <p className="text-xs text-slate-500 tabular-nums">{formatDateTimeFR(a.start_time)}</p>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton />
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-6 max-w-[1440px] w-full mx-auto">{children}</main>
      </div>
    </div>
  );
};
