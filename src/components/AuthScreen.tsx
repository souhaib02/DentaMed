import React, { useState } from 'react';
import { Lock, ShieldCheck, UserPlus, LogIn } from 'lucide-react';
import { apiFetch, setAuthToken } from '../lib/api';
import type { User } from '../types';

interface AuthScreenProps {
  needsSetup: boolean;
  clinicName: string;
  logoUrl: string;
  city: string;
  onAuthenticated: (user: User) => void;
}

export const AuthScreen: React.FC<AuthScreenProps> = ({
  needsSetup,
  clinicName,
  logoUrl,
  city,
  onAuthenticated,
}) => {
  const [setupClinicName, setSetupClinicName] = useState(clinicName);
  const [fullName, setFullName] = useState('Dr. Karim Ben Ali');
  const [username, setUsername] = useState('admin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (password.length < 6) {
      setError('Le mot de passe doit contenir au moins 6 caractères.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Les deux mots de passe ne correspondent pas.');
      return;
    }
    setLoading(true);
    try {
      const res = await apiFetch<{ token: string; user: User }>('/api/auth/setup-admin', {
        method: 'POST',
        body: JSON.stringify({
          clinicName: setupClinicName,
          fullName,
          username,
          email,
          password,
        }),
      });
      setAuthToken(res.token);
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de la configuration.');
    } finally {
      setLoading(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiFetch<{ token: string; user: User }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username, password }),
      });
      setAuthToken(res.token);
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Échec de connexion.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
      {/* Left branding panel */}
      <div className="lg:w-5/12 bg-gradient-to-br from-sky-800 via-sky-700 to-teal-700 text-white p-8 lg:p-12 flex flex-col justify-between">
        <div>
          <div className="flex items-center gap-3">
            <div className="h-12 w-12 rounded-xl bg-white p-1.5 flex items-center justify-center shrink-0">
              <img
                src={logoUrl}
                alt={clinicName}
                referrerPolicy="no-referrer"
                className="h-full w-full object-contain rounded-lg"
              />
            </div>
            <div>
              <p className="font-display text-lg font-bold tracking-tight text-white">DentaMed Tunisie</p>
              <p className="text-xs text-sky-100">Gestion de Cabinet Dentaire</p>
            </div>
          </div>

          <div className="mt-12 max-w-md">
            <h1 className="font-display text-2xl lg:text-3xl font-bold leading-tight text-white">
              {clinicName}
            </h1>
            <p className="mt-3 text-sm text-sky-100 leading-relaxed">
              Espace unifié hors connexion pour le suivi clinique des patients, l&apos;odontogramme FDI interactif,
              l&apos;agenda des praticiens, la facturation en Dinar Tunisien (DT) et la gestion des stocks.
            </p>
          </div>
        </div>

        <div className="mt-10 grid grid-cols-2 gap-4 border-t border-white/15 pt-6 text-xs text-sky-100">
          <div>
            <p className="font-semibold text-white">Base relationnelle locale</p>
            <p className="mt-0.5 text-sky-100/80">Données stockées localement sur poste ({city})</p>
          </div>
          <div>
            <p className="font-semibold text-white">Contrôle d&apos;accès par rôles</p>
            <p className="mt-0.5 text-sky-100/80">Administrateur · Dentiste · Secrétaire</p>
          </div>
        </div>
      </div>

      {/* Right auth form */}
      <div className="flex-1 flex items-center justify-center p-6 lg:p-12">
        <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-8">
          <div className="flex items-center gap-2.5 text-sky-700 mb-2">
            {needsSetup ? <UserPlus className="h-5 w-5" /> : <ShieldCheck className="h-5 w-5" />}
            <span className="text-xs font-semibold tracking-wide text-sky-700">
              {needsSetup ? 'Première utilisation' : 'Accès praticien & équipe'}
            </span>
          </div>

          <h2 className="font-display text-xl font-bold text-slate-900">
            {needsSetup ? 'Initialiser le compte Administrateur' : 'Connexion au cabinet'}
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            {needsSetup
              ? 'Définissez votre compte administrateur principal pour sécuriser les dossiers médicaux et financiers.'
              : 'Saisissez vos identifiants pour accéder aux dossiers et à l’agenda.'}
          </p>

          {error && (
            <div className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
              {error}
            </div>
          )}

          {needsSetup ? (
            <form onSubmit={handleSetup} className="mt-6 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Nom du cabinet dentaire</label>
                <input
                  type="text"
                  required
                  value={setupClinicName}
                  onChange={(e) => setSetupClinicName(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-sky-600 focus:outline-none focus:ring-2 focus:ring-sky-600/20"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Nom complet du responsable</label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-sky-600 focus:outline-none focus:ring-2 focus:ring-sky-600/20"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Identifiant</label>
                  <input
                    type="text"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-sky-600 focus:outline-none focus:ring-2 focus:ring-sky-600/20"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Email (optionnel)</label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="dr@cabinet.tn"
                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-sky-600 focus:outline-none focus:ring-2 focus:ring-sky-600/20"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Mot de passe (min. 6 caractères)</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-sky-600 focus:outline-none focus:ring-2 focus:ring-sky-600/20"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Confirmer le mot de passe</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-sky-600 focus:outline-none focus:ring-2 focus:ring-sky-600/20"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-sky-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-sky-700 disabled:opacity-50 transition-colors"
              >
                <Lock className="h-4 w-4" />
                {loading ? 'Initialisation en cours...' : 'Créer le compte et ouvrir le cabinet'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleLogin} className="mt-6 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Identifiant ou Email</label>
                <input
                  type="text"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="admin"
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-sky-600 focus:outline-none focus:ring-2 focus:ring-sky-600/20"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Mot de passe</label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-sky-600 focus:outline-none focus:ring-2 focus:ring-sky-600/20"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-sky-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-sky-700 disabled:opacity-50 transition-colors"
              >
                <LogIn className="h-4 w-4" />
                {loading ? 'Vérification...' : 'Se connecter'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
