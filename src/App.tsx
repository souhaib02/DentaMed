import { useEffect, useState } from 'react';
import { ActsView } from './components/ActsView';
import { AgendaView } from './components/AgendaView';
import { AuthScreen } from './components/AuthScreen';
import { BillingView } from './components/BillingView';
import { DashboardView } from './components/DashboardView';
import { Layout } from './components/Layout';
import { PatientsView } from './components/PatientsView';
import { SettingsView } from './components/SettingsView';
import { StandaloneOdontogramView } from './components/StandaloneOdontogramView';
import { StockView } from './components/StockView';
import { apiFetch, setAuthToken } from './lib/api';
import type { ClinicSettings, ModuleKey, User } from './types';

interface AuthStatus {
  needsSetup: boolean;
  hasEnvPasscode: boolean;
  clinicName: string;
  logoUrl: string;
  city: string;
}

export default function App() {
  const [authStatus, setAuthStatus] = useState<AuthStatus | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [settings, setSettings] = useState<ClinicSettings | null>(null);
  const [activeModule, setActiveModule] = useState<ModuleKey>('dashboard');
  const [selectedPatientId, setSelectedPatientId] = useState<number | null>(null);

  const loadAuthStatus = async () => {
    const status = await apiFetch<AuthStatus>('/api/auth/status');
    setAuthStatus(status);
  };

  const loadSettings = async () => {
    const res = await apiFetch<{ settings: ClinicSettings }>('/api/settings');
    setSettings(res.settings);
  };

  useEffect(() => {
    loadAuthStatus();
  }, []);

  useEffect(() => {
    if (user) {
      loadSettings();
    }
  }, [user]);

  const handleOpenPatient = (patientId: number) => {
    setSelectedPatientId(patientId);
    setActiveModule('patients');
  };

  const handleLogout = async () => {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore session revocation failure
    }
    setAuthToken(null);
    setUser(null);
    setSettings(null);
    setActiveModule('dashboard');
    setSelectedPatientId(null);
    loadAuthStatus();
  };

  if (!authStatus) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="text-sm font-medium text-slate-500">Chargement du cabinet dentaire...</div>
      </div>
    );
  }

  if (!user) {
    return (
      <AuthScreen
        needsSetup={authStatus.needsSetup}
        clinicName={authStatus.clinicName}
        logoUrl={authStatus.logoUrl}
        city={authStatus.city}
        onAuthenticated={(authedUser) => setUser(authedUser)}
      />
    );
  }

  return (
    <Layout
      user={user}
      settings={settings}
      activeModule={activeModule}
      onSelectModule={(m) => {
        if (m !== 'patients') setSelectedPatientId(null);
        setActiveModule(m);
      }}
      onOpenPatient={handleOpenPatient}
      onLogout={handleLogout}
    >
      {activeModule === 'dashboard' && (
        <DashboardView onNavigate={setActiveModule} onOpenPatient={handleOpenPatient} />
      )}
      {activeModule === 'patients' && (
        <PatientsView
          user={user}
          settings={settings}
          selectedPatientId={selectedPatientId}
          onSelectPatient={setSelectedPatientId}
          onGoToBilling={() => setActiveModule('billing')}
        />
      )}
      {activeModule === 'odontogram' && (
        <StandaloneOdontogramView user={user} settings={settings} />
      )}
      {activeModule === 'acts' && <ActsView onOpenPatient={handleOpenPatient} />}
      {activeModule === 'appointments' && (
        <AgendaView settings={settings} onOpenPatient={handleOpenPatient} />
      )}
      {activeModule === 'billing' && (
        <BillingView settings={settings} onOpenPatient={handleOpenPatient} />
      )}
      {activeModule === 'stock' && <StockView settings={settings} />}
      {activeModule === 'settings' && user.role === 'admin' && (
        <SettingsView settings={settings} onSettingsUpdated={loadSettings} />
      )}
    </Layout>
  );
}
