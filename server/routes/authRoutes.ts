import { Router } from 'express';
import { db } from '../db.ts';
import {
  type AuthedRequest,
  createSession,
  hashPassword,
  logAudit,
  requireAuth,
  revokeSession,
  verifyPassword,
} from '../auth.ts';

export const authRouter = Router();

authRouter.get('/status', (_req, res) => {
  const adminCount = (
    db.prepare("SELECT COUNT(*) as c FROM users WHERE role = 'admin' AND active = 1").get() as { c: number }
  ).c;
  const clinic = db.prepare('SELECT clinic_name, logo_url, city FROM clinic_settings WHERE id = 1').get() as
    | { clinic_name: string; logo_url: string; city: string }
    | undefined;

  res.json({
    needsSetup: adminCount === 0,
    hasEnvPasscode: Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0),
    clinicName: clinic?.clinic_name ?? 'DentaMed Tunisie',
    logoUrl: clinic?.logo_url ?? '/src/assets/images/clinic_logo_mark_1797315488406.jpg',
    city: clinic?.city ?? 'Tunis',
  });
});

authRouter.post('/setup-admin', (req, res) => {
  const adminCount = (
    db.prepare("SELECT COUNT(*) as c FROM users WHERE role = 'admin'").get() as { c: number }
  ).c;
  if (adminCount > 0) {
    res.status(409).json({ error: 'Le compte administrateur est déjà configuré.' });
    return;
  }

  const { fullName, username, email, password, clinicName } = req.body ?? {};
  if (
    typeof fullName !== 'string' ||
    fullName.trim().length < 2 ||
    typeof username !== 'string' ||
    username.trim().length < 3 ||
    typeof password !== 'string' ||
    password.length < 6
  ) {
    res.status(400).json({
      error: 'Veuillez saisir un nom complet, un identifiant (min. 3 caractères) et un mot de passe (min. 6 caractères).',
    });
    return;
  }

  const cleanUsername = username.trim().toLowerCase();
  const cleanName = fullName.trim();
  const cleanEmail = typeof email === 'string' ? email.trim() : '';
  const passwordHash = hashPassword(password);

  const tx = db.transaction(() => {
    if (typeof clinicName === 'string' && clinicName.trim().length >= 2) {
      db.prepare('UPDATE clinic_settings SET clinic_name = ?, updated_at = datetime(\'now\') WHERE id = 1').run(
        clinicName.trim()
      );
    }

    const result = db
      .prepare(
        `INSERT INTO users (username, full_name, email, password_hash, role, specialty, phone, avatar_url, active)
         VALUES (?, ?, ?, ?, 'admin', 'Chirurgien-Dentiste · Administrateur', '+216 71 245 890', ?, 1)`
      )
      .run(
        cleanUsername,
        cleanName,
        cleanEmail,
        passwordHash,
        '/src/assets/images/dentist_avatar_tunisian_1797315489204.jpg'
      );

    return Number(result.lastInsertRowid);
  });

  const userId = tx();
  const token = createSession(userId);
  const user = db
    .prepare('SELECT id, username, full_name, email, role, specialty, phone, avatar_url, active FROM users WHERE id = ?')
    .get(userId) as {
    id: number;
    username: string;
    full_name: string;
    email: string;
    role: 'admin';
    specialty: string;
    phone: string;
    avatar_url: string;
    active: number;
  };

  logAudit(user, 'CREATION_ADMIN', 'user', userId, `Compte administrateur initialisé (${cleanUsername}).`);
  res.status(201).json({ token, user });
});

authRouter.post('/login', (req, res) => {
  const { username, password } = req.body ?? {};
  if (typeof password !== 'string' || password.length === 0) {
    res.status(400).json({ error: 'Mot de passe requis.' });
    return;
  }

  const envPasscode = process.env.ADMIN_PASSCODE?.trim();
  const cleanIdentifier = typeof username === 'string' ? username.trim().toLowerCase() : '';

  // Support optional environment ADMIN_PASSCODE override for admin access
  if (envPasscode && password === envPasscode && (!cleanIdentifier || cleanIdentifier === 'admin')) {
    let adminUser = db
      .prepare("SELECT id, username, full_name, email, role, specialty, phone, avatar_url, active FROM users WHERE role = 'admin' AND active = 1 LIMIT 1")
      .get() as
      | {
          id: number;
          username: string;
          full_name: string;
          email: string;
          role: 'admin';
          specialty: string;
          phone: string;
          avatar_url: string;
          active: number;
        }
      | undefined;

    if (!adminUser) {
      const hash = hashPassword(envPasscode);
      const inserted = db
        .prepare(
          `INSERT INTO users (username, full_name, email, password_hash, role, specialty, avatar_url, active)
           VALUES ('admin', 'Administrateur Cabinet', '', ?, 'admin', 'Administration', ?, 1)`
        )
        .run(hash, '/src/assets/images/dentist_avatar_tunisian_1797315489204.jpg');
      adminUser = db
        .prepare('SELECT id, username, full_name, email, role, specialty, phone, avatar_url, active FROM users WHERE id = ?')
        .get(inserted.lastInsertRowid) as typeof adminUser;
    }

    if (adminUser) {
      const token = createSession(adminUser.id);
      logAudit(adminUser, 'CONNEXION', 'session', adminUser.id, 'Connexion administrateur via code maître.');
      res.json({ token, user: adminUser });
      return;
    }
  }

  if (!cleanIdentifier) {
    res.status(400).json({ error: 'Identifiant ou email requis.' });
    return;
  }

  const row = db
    .prepare(
      `SELECT id, username, full_name, email, password_hash, role, specialty, phone, avatar_url, active
       FROM users
       WHERE LOWER(username) = ? OR LOWER(email) = ?
       LIMIT 1`
    )
    .get(cleanIdentifier, cleanIdentifier) as
    | {
        id: number;
        username: string;
        full_name: string;
        email: string;
        password_hash: string;
        role: 'admin' | 'dentist' | 'secretary';
        specialty: string;
        phone: string;
        avatar_url: string;
        active: number;
      }
    | undefined;

  if (!row || !verifyPassword(password, row.password_hash)) {
    res.status(401).json({ error: 'Identifiant ou mot de passe incorrect.' });
    return;
  }

  if (row.active !== 1) {
    res.status(403).json({ error: 'Ce compte utilisateur est désactivé.' });
    return;
  }

  const token = createSession(row.id);
  const user = {
    id: row.id,
    username: row.username,
    full_name: row.full_name,
    email: row.email,
    role: row.role,
    specialty: row.specialty,
    phone: row.phone,
    avatar_url: row.avatar_url,
    active: row.active,
  };
  logAudit(user, 'CONNEXION', 'session', row.id, `Connexion réussie (${row.role}).`);
  res.json({ token, user });
});

authRouter.get('/me', requireAuth, (req: AuthedRequest, res) => {
  res.json({ user: req.user });
});

authRouter.post('/logout', requireAuth, (req: AuthedRequest, res) => {
  if (req.authToken) {
    revokeSession(req.authToken);
  }
  logAudit(req.user, 'DECONNEXION', 'session', req.user?.id ?? '', 'Déconnexion utilisateur.');
  res.json({ ok: true });
});
