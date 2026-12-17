import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';

export const DATA_DIR = path.resolve(process.cwd(), 'data');
export const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');
export const DB_PATH = path.join(DATA_DIR, 'cabinet.db');

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

export const db = new Database(DB_PATH);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

export function initDatabase(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS clinic_settings (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      clinic_name TEXT NOT NULL,
      slogan TEXT NOT NULL DEFAULT '',
      address TEXT NOT NULL DEFAULT '',
      city TEXT NOT NULL DEFAULT 'Tunis',
      phone TEXT NOT NULL DEFAULT '',
      email TEXT NOT NULL DEFAULT '',
      matricule_fiscal TEXT NOT NULL DEFAULT '',
      code_cnam TEXT NOT NULL DEFAULT '',
      timbre_fiscal REAL NOT NULL DEFAULT 1.0,
      currency TEXT NOT NULL DEFAULT 'DT',
      logo_url TEXT NOT NULL DEFAULT '/src/assets/images/clinic_logo_mark_1797315488406.jpg',
      invoice_footer TEXT NOT NULL DEFAULT '',
      working_hours TEXT NOT NULL DEFAULT '{}',
      odontogram_colors TEXT NOT NULL DEFAULT '{}',
      stock_categories TEXT NOT NULL DEFAULT '[]',
      payment_methods TEXT NOT NULL DEFAULT '[]',
      role_permissions TEXT NOT NULL DEFAULT '{}',
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL DEFAULT '',
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('admin', 'dentist', 'secretary')),
      specialty TEXT NOT NULL DEFAULT '',
      phone TEXT NOT NULL DEFAULT '',
      avatar_url TEXT NOT NULL DEFAULT '',
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS patients (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      file_number TEXT NOT NULL UNIQUE,
      first_name TEXT NOT NULL,
      last_name TEXT NOT NULL,
      cin TEXT NOT NULL DEFAULT '',
      birth_date TEXT NOT NULL DEFAULT '',
      gender TEXT NOT NULL CHECK (gender IN ('M', 'F')) DEFAULT 'F',
      phone TEXT NOT NULL,
      email TEXT NOT NULL DEFAULT '',
      address TEXT NOT NULL DEFAULT '',
      city TEXT NOT NULL DEFAULT 'Tunis',
      insurance_type TEXT NOT NULL DEFAULT 'Aucune',
      insurance_number TEXT NOT NULL DEFAULT '',
      blood_group TEXT NOT NULL DEFAULT '',
      allergies TEXT NOT NULL DEFAULT '',
      chronic_diseases TEXT NOT NULL DEFAULT '',
      current_treatments TEXT NOT NULL DEFAULT '',
      medical_notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS dental_acts_catalog (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      default_price REAL NOT NULL DEFAULT 0,
      duration_min INTEGER NOT NULL DEFAULT 30,
      color TEXT NOT NULL DEFAULT '#0284c7',
      active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS appointments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      patient_id INTEGER NOT NULL,
      practitioner_id INTEGER,
      practitioner_name TEXT NOT NULL DEFAULT 'Dr. Ben Ali',
      title TEXT NOT NULL,
      type TEXT NOT NULL DEFAULT 'Consultation',
      start_time TEXT NOT NULL,
      end_time TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('confirmed', 'pending', 'completed', 'cancelled', 'absent')) DEFAULT 'confirmed',
      notes TEXT NOT NULL DEFAULT '',
      reminder_sent INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (patient_id) REFERENCES patients(id) ON DELETE CASCADE,
      FOREIGN KEY (practitioner_id) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS consultations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      patient_id INTEGER NOT NULL,
      practitioner_id INTEGER,
      practitioner_name TEXT NOT NULL DEFAULT 'Dr. Ben Ali',
      appointment_id INTEGER,
      act_id INTEGER,
      act_code TEXT NOT NULL DEFAULT '',
      act_name TEXT NOT NULL,
      tooth_fdi INTEGER,
      surface TEXT NOT NULL DEFAULT 'global',
      diagnosis TEXT NOT NULL DEFAULT '',
      treatment_plan TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      price REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL CHECK (status IN ('planned', 'in_progress', 'completed')) DEFAULT 'completed',
      performed_at TEXT NOT NULL DEFAULT (datetime('now')),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (patient_id) REFERENCES patients(id) ON DELETE CASCADE,
      FOREIGN KEY (practitioner_id) REFERENCES users(id) ON DELETE SET NULL,
      FOREIGN KEY (appointment_id) REFERENCES appointments(id) ON DELETE SET NULL,
      FOREIGN KEY (act_id) REFERENCES dental_acts_catalog(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS odontogram_entries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      patient_id INTEGER NOT NULL,
      tooth_fdi INTEGER NOT NULL,
      surface TEXT NOT NULL DEFAULT 'global',
      condition TEXT NOT NULL CHECK (condition IN ('healthy', 'caries', 'filled', 'crown', 'root_canal', 'extracted', 'missing', 'implant', 'bridge', 'planned')),
      status TEXT NOT NULL CHECK (status IN ('diagnostic', 'planned', 'completed')) DEFAULT 'diagnostic',
      act_id INTEGER,
      act_name TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      practitioner_name TEXT NOT NULL DEFAULT 'Dr. Ben Ali',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (patient_id) REFERENCES patients(id) ON DELETE CASCADE,
      FOREIGN KEY (act_id) REFERENCES dental_acts_catalog(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS invoices (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      number TEXT NOT NULL UNIQUE,
      type TEXT NOT NULL CHECK (type IN ('invoice', 'quote')) DEFAULT 'invoice',
      patient_id INTEGER NOT NULL,
      practitioner_name TEXT NOT NULL DEFAULT 'Dr. Ben Ali',
      status TEXT NOT NULL CHECK (status IN ('draft', 'unpaid', 'partial', 'paid', 'cancelled', 'accepted', 'rejected')) DEFAULT 'unpaid',
      subtotal REAL NOT NULL DEFAULT 0,
      discount REAL NOT NULL DEFAULT 0,
      timbre_fiscal REAL NOT NULL DEFAULT 1.0,
      total_amount REAL NOT NULL DEFAULT 0,
      paid_amount REAL NOT NULL DEFAULT 0,
      due_date TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (patient_id) REFERENCES patients(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS invoice_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      invoice_id INTEGER NOT NULL,
      consultation_id INTEGER,
      act_code TEXT NOT NULL DEFAULT '',
      description TEXT NOT NULL,
      tooth_fdi INTEGER,
      quantity INTEGER NOT NULL DEFAULT 1,
      unit_price REAL NOT NULL DEFAULT 0,
      total_price REAL NOT NULL DEFAULT 0,
      FOREIGN KEY (invoice_id) REFERENCES invoices(id) ON DELETE CASCADE,
      FOREIGN KEY (consultation_id) REFERENCES consultations(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS payments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      invoice_id INTEGER NOT NULL,
      patient_id INTEGER NOT NULL,
      receipt_number TEXT NOT NULL UNIQUE,
      amount REAL NOT NULL,
      method TEXT NOT NULL DEFAULT 'Espèces',
      reference TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      paid_at TEXT NOT NULL DEFAULT (datetime('now')),
      created_by_name TEXT NOT NULL DEFAULT 'Cabinet',
      FOREIGN KEY (invoice_id) REFERENCES invoices(id) ON DELETE CASCADE,
      FOREIGN KEY (patient_id) REFERENCES patients(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS patient_documents (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      patient_id INTEGER NOT NULL,
      title TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'Radiographie',
      file_name TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      file_size INTEGER NOT NULL DEFAULT 0,
      storage_name TEXT NOT NULL,
      notes TEXT NOT NULL DEFAULT '',
      uploaded_by_name TEXT NOT NULL DEFAULT 'Praticien',
      uploaded_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (patient_id) REFERENCES patients(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS suppliers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      contact_name TEXT NOT NULL DEFAULT '',
      phone TEXT NOT NULL DEFAULT '',
      email TEXT NOT NULL DEFAULT '',
      address TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS stock_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      sku TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      quantity REAL NOT NULL DEFAULT 0,
      unit TEXT NOT NULL DEFAULT 'Boîte',
      min_threshold REAL NOT NULL DEFAULT 5,
      unit_price REAL NOT NULL DEFAULT 0,
      expiry_date TEXT NOT NULL DEFAULT '',
      supplier_id INTEGER,
      location TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (supplier_id) REFERENCES suppliers(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS stock_movements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      item_id INTEGER NOT NULL,
      type TEXT NOT NULL CHECK (type IN ('in', 'out', 'adjustment')),
      quantity REAL NOT NULL,
      reason TEXT NOT NULL DEFAULT '',
      supplier_id INTEGER,
      user_name TEXT NOT NULL DEFAULT 'Cabinet',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (item_id) REFERENCES stock_items(id) ON DELETE CASCADE,
      FOREIGN KEY (supplier_id) REFERENCES suppliers(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      user_name TEXT NOT NULL DEFAULT 'Système',
      user_role TEXT NOT NULL DEFAULT 'system',
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT NOT NULL DEFAULT '',
      details TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_appointments_start ON appointments(start_time);
    CREATE INDEX IF NOT EXISTS idx_appointments_patient ON appointments(patient_id);
    CREATE INDEX IF NOT EXISTS idx_consultations_patient ON consultations(patient_id);
    CREATE INDEX IF NOT EXISTS idx_odontogram_patient ON odontogram_entries(patient_id, tooth_fdi);
    CREATE INDEX IF NOT EXISTS idx_invoices_patient ON invoices(patient_id);
    CREATE INDEX IF NOT EXISTS idx_payments_invoice ON payments(invoice_id);
    CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_logs(created_at DESC);
  `);

  seedInitialClinicData();
}

function seedInitialClinicData(): void {
  const settingsCount = (db.prepare('SELECT COUNT(*) as c FROM clinic_settings').get() as { c: number }).c;
  if (settingsCount === 0) {
    const workingHours = {
      lundi: { open: true, start: '08:30', end: '18:00' },
      mardi: { open: true, start: '08:30', end: '18:00' },
      mercredi: { open: true, start: '08:30', end: '18:00' },
      jeudi: { open: true, start: '08:30', end: '18:00' },
      vendredi: { open: true, start: '08:30', end: '17:30' },
      samedi: { open: true, start: '08:30', end: '13:30' },
      dimanche: { open: false, start: '09:00', end: '12:00' },
    };
    const odontogramColors = {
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
    const stockCategories = [
      'Anesthésie & Médicaments',
      'Composites & Obturation',
      'Endodontie',
      'Chirurgie & Implantologie',
      'Hygiène & Stérilisation',
      'Empreintes & Prothèse',
      'Instrumentation',
    ];
    const paymentMethods = ['Espèces', 'Carte bancaire', 'Chèque', 'Virement'];
    const rolePermissions = {
      admin: ['dashboard', 'patients', 'odontogram', 'acts', 'appointments', 'billing', 'stock', 'settings', 'users', 'backups', 'audit'],
      dentist: ['dashboard', 'patients', 'odontogram', 'acts', 'appointments', 'billing', 'stock'],
      secretary: ['dashboard', 'patients', 'appointments', 'billing', 'stock'],
    };

    db.prepare(`
      INSERT INTO clinic_settings (
        id, clinic_name, slogan, address, city, phone, email,
        matricule_fiscal, code_cnam, timbre_fiscal, currency,
        invoice_footer, working_hours, odontogram_colors,
        stock_categories, payment_methods, role_permissions
      ) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      'Cabinet Dentaire Dr. Karim Ben Ali',
      'Chirurgie Dentaire · Implantologie · Esthétique du Sourire',
      'Avenue Habib Bourguiba, Immeuble El Hana, 3ème étage',
      'Tunis',
      '+216 71 245 890',
      'contact@dentamed-tn.tn',
      '1482910/B/A/M/000',
      '045892/12',
      1.0,
      'DT',
      'Cabinet conventionné CNAM (filière remboursement) · Paiement par chèque, carte bancaire (TPE) ou espèces. Timbre fiscal inclus selon la réglementation tunisienne en vigueur.',
      JSON.stringify(workingHours),
      JSON.stringify(odontogramColors),
      JSON.stringify(stockCategories),
      JSON.stringify(paymentMethods),
      JSON.stringify(rolePermissions)
    );
  }

  const actsCount = (db.prepare('SELECT COUNT(*) as c FROM dental_acts_catalog').get() as { c: number }).c;
  if (actsCount === 0) {
    const acts = [
      ['C', 'Consultation & Bilan bucco-dentaire', 'Consultation', 'Examen clinique complet et établissement du plan de traitement', 50, 30, '#0284c7'],
      ['RAD1', 'Radiographie rétro-alvéolaire', 'Radiologie', 'Cliché numérique intra-buccal haute définition', 25, 15, '#0ea5e9'],
      ['RAD2', 'Radiographie panoramique', 'Radiologie', 'Bilan panoramique dentaire complet', 60, 20, '#0ea5e9'],
      ['SC1', 'Détartrage & Polissage complet', 'Parodontologie', 'Détartrage ultrasonique bimaxillaire et polissage prophylactique', 80, 30, '#0d9488'],
      ['SC2', 'Obturation composite 1 face', 'Soins conservateurs', 'Restauration esthétique en résine composite photopolymérisable', 95, 40, '#0284c7'],
      ['SC3', 'Obturation composite 2+ faces', 'Soins conservateurs', 'Reconstitution coronaire complexe au composite', 130, 45, '#0284c7'],
      ['ENDO1', 'Traitement endodontique monocanal', 'Endodontie', 'Dévitalisation, préparation mécanisée et obturation canalaire', 180, 60, '#8b5cf6'],
      ['ENDO3', 'Traitement endodontique pluricanal (Molaire)', 'Endodontie', 'Traitement complet 3 ou 4 canaux sous digue et localisateur d\'apex', 290, 75, '#8b5cf6'],
      ['EXT1', 'Extraction dentaire simple', 'Chirurgie', 'Avulsion sous anesthésie locale et hémostase', 80, 30, '#dc2626'],
      ['EXT2', 'Extraction chirurgicale / Dent de sagesse', 'Chirurgie', 'Avulsion chirurgicale avec lambeau et sutures', 220, 60, '#dc2626'],
      ['PRO1', 'Couronne céramo-métallique', 'Prothèse', 'Prothèse fixe sur dent naturelle ou inlay-core', 480, 45, '#d97706'],
      ['PRO2', 'Couronne tout céramique (Zircone)', 'Prothèse', 'Couronne esthétique haute biocompatibilité en zircone', 720, 45, '#d97706'],
      ['IMP1', 'Pose d\'implant dentaire', 'Implantologie', 'Implant titane grade médical hors couronne prothétique', 1450, 90, '#0f766e'],
      ['PAR1', 'Surfaçage radiculaire (par quadrant)', 'Parodontologie', 'Traitement parodontal profond sous anesthésie locale', 160, 45, '#0d9488'],
      ['ESTH1', 'Blanchiment dentaire au fauteuil', 'Esthétique', 'Éclaircissement professionnel complet des deux arcades', 450, 60, '#14b8a6'],
      ['ORTH1', 'Bilan & Appareillage orthodontique (Semestre)', 'Orthodontie', 'Suivi orthodontique multi-attaches ou aligneurs', 1200, 45, '#2563eb'],
    ];
    const insertAct = db.prepare(`
      INSERT INTO dental_acts_catalog (code, name, category, description, default_price, duration_min, color)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    const tx = db.transaction(() => {
      for (const a of acts) insertAct.run(...a);
    });
    tx();
  }

  const patientsCount = (db.prepare('SELECT COUNT(*) as c FROM patients').get() as { c: number }).c;
  if (patientsCount === 0) {
    const patients = [
      ['PAT-2026-0001', 'Amira', 'Trabelsi', '08451239', '1991-04-12', 'F', '+216 22 418 905', 'amira.trabelsi@gnet.tn', '14 Rue de Marseille', 'Tunis', 'CNAM', 'CNAM-9823410', 'O+', 'Pénicilline', 'Aucune', 'Aucun', 'Suivi annuel régulier, légère sensibilité au froid secteur 1.'],
      ['PAT-2026-0002', 'Youssef', 'Gharbi', '07912456', '1983-09-25', 'M', '+216 55 310 742', 'y.gharbi@topnet.tn', '28 Avenue de la Liberté', 'Ariana', 'Assurance STAR', 'STAR-445102', 'A+', 'Aucune', 'Hypertension artérielle contrôlée', 'Amlodipine 5mg', 'Prévoir contrôle TA avant anesthésie avec adrénaline.'],
      ['PAT-2026-0003', 'Ons', 'Bouazizi', '09632145', '1997-11-03', 'F', '+216 98 621 314', 'ons.bouazizi@gmail.com', '5 Rue des Jasmins, La Marsa', 'Tunis', 'Maghrebia', 'MAG-77821', 'B+', 'Latex', 'Aucune', 'Aucun', 'Utiliser gants nitrile uniquement. Souhaite devis blanchiment + facette.'],
      ['PAT-2026-0004', 'Mehdi', 'Jebali', '05128974', '1975-02-18', 'M', '+216 24 890 112', 'mehdi.jebali@orange.tn', '42 Route de Gremda', 'Sfax', 'CNAM', 'CNAM-3319044', 'AB+', 'Aspirine', 'Diabète type 2', 'Metformine 850mg', 'Plan implantaire secteur 36 en cours. Antibiothérapie prophylactique recommandée.'],
      ['PAT-2026-0005', 'Sarra', 'Khelifi', '11450287', '2001-07-30', 'F', '+216 50 741 229', 'sarra.khelifi@yahoo.fr', '11 Cité Ennasr 2', 'Ariana', 'Aucune', '', 'O-', 'Aucune', 'Aucune', 'Aucun', 'Extraction 48 incluse programmée.'],
      ['PAT-2026-0006', 'Rayen', 'Mansouri', '', '2018-06-14', 'M', '+216 29 514 608', 'famille.mansouri@gnet.tn', '9 Rue Ibn Khaldoun', 'Sousse', 'CNAM', 'CNAM-6620198', 'A+', 'Aucune', 'Aucune', 'Aucun', 'Patient pédiatrique (8 ans) — denture mixte. Surveiller éruption 16 et 26.'],
    ];

    const insertPatient = db.prepare(`
      INSERT INTO patients (
        file_number, first_name, last_name, cin, birth_date, gender, phone, email,
        address, city, insurance_type, insurance_number, blood_group,
        allergies, chronic_diseases, current_treatments, medical_notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const today = new Date();
    const fmtDate = (d: Date) => d.toISOString().slice(0, 10);
    const addDays = (days: number) => {
      const d = new Date(today);
      d.setDate(d.getDate() + days);
      return fmtDate(d);
    };

    const tx = db.transaction(() => {
      for (const p of patients) insertPatient.run(...p);

      // Seed odontogram entries
      const odo = db.prepare(`
        INSERT INTO odontogram_entries (patient_id, tooth_fdi, surface, condition, status, act_name, notes, practitioner_name, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      odo.run(1, 16, 'occlusal', 'filled', 'completed', 'Obturation composite 1 face', 'Composite A2 réalisé avec succès', 'Dr. Karim Ben Ali', `${addDays(-18)} 10:30:00`);
      odo.run(1, 26, 'distal', 'caries', 'diagnostic', '', 'Carie proximale détectée à la radio', 'Dr. Karim Ben Ali', `${addDays(-2)} 14:15:00`);
      odo.run(1, 36, 'global', 'root_canal', 'completed', 'Traitement endodontique pluricanal', 'Obturation 3 canaux étanche', 'Dr. Karim Ben Ali', `${addDays(-45)} 11:00:00`);
      odo.run(2, 11, 'global', 'crown', 'completed', 'Couronne céramo-métallique', 'Couronne esthétique posée', 'Dr. Karim Ben Ali', `${addDays(-30)} 09:45:00`);
      odo.run(2, 46, 'global', 'extracted', 'completed', 'Extraction dentaire simple', 'Extraite suite à fracture verticale', 'Dr. Karim Ben Ali', `${addDays(-90)} 16:00:00`);
      odo.run(4, 36, 'global', 'missing', 'diagnostic', '', 'Édentement unitaire — Implant prévu', 'Dr. Karim Ben Ali', `${addDays(-10)} 11:20:00`);
      odo.run(4, 36, 'global', 'implant', 'planned', 'Pose d\'implant dentaire', 'Implant 4.2x10mm planifié', 'Dr. Karim Ben Ali', `${addDays(-5)} 15:00:00`);
      odo.run(5, 48, 'global', 'planned', 'planned', 'Extraction chirurgicale / Dent de sagesse', 'Dent de sagesse incluse à extraire', 'Dr. Karim Ben Ali', `${addDays(-3)} 12:00:00`);
      odo.run(6, 55, 'occlusal', 'caries', 'diagnostic', '', 'Petite carie sur molaire temporaire', 'Dr. Karim Ben Ali', `${addDays(-1)} 10:00:00`);
      odo.run(6, 16, 'occlusal', 'healthy', 'completed', 'Consultation & Bilan bucco-dentaire', 'Première molaire permanente saine', 'Dr. Karim Ben Ali', `${addDays(-1)} 10:05:00`);

      // Seed appointments around today
      const appt = db.prepare(`
        INSERT INTO appointments (patient_id, practitioner_name, title, type, start_time, end_time, status, notes, reminder_sent)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      const d0 = fmtDate(today);
      const d1 = addDays(1);
      const d2 = addDays(2);
      const dm1 = addDays(-1);
      appt.run(1, 'Dr. Karim Ben Ali', 'Soins composite Dent 26', 'Soin', `${d0}T09:00`, `${d0}T09:45`, 'confirmed', 'Anesthésie sans vasoconstricteur non requise', 1);
      appt.run(2, 'Dr. Karim Ben Ali', 'Détartrage & Contrôle annuel', 'Contrôle', `${d0}T10:30`, `${d0}T11:00`, 'completed', 'Tension vérifiée : 12/8', 1);
      appt.run(3, 'Dr. Karim Ben Ali', 'Bilan esthétique & Blanchiment', 'Consultation', `${d0}T14:00`, `${d0}T15:00`, 'pending', 'Prévoir gants nitrile (allergie latex)', 0);
      appt.run(4, 'Dr. Karim Ben Ali', 'Pose implant secteur 36', 'Chirurgie', `${d1}T09:30`, `${d1}T11:00`, 'confirmed', 'Protocole implantaire vérifié', 1);
      appt.run(5, 'Dr. Karim Ben Ali', 'Extraction dent de sagesse 48', 'Chirurgie', `${d1}T14:30`, `${d1}T15:30`, 'confirmed', 'Panoramique déjà disponible', 0);
      appt.run(6, 'Dr. Karim Ben Ali', 'Soin molaire temporaire 55', 'Soin', `${d2}T11:00`, `${d2}T11:45`, 'pending', 'Accompagné par sa mère', 0);
      appt.run(1, 'Dr. Karim Ben Ali', 'Contrôle post-endodontie 36', 'Contrôle', `${dm1}T16:00`, `${dm1}T16:30`, 'completed', 'Évolution favorable', 1);

      // Seed consultations
      const cons = db.prepare(`
        INSERT INTO consultations (patient_id, practitioner_name, act_id, act_code, act_name, tooth_fdi, surface, diagnosis, treatment_plan, notes, price, status, performed_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      cons.run(1, 'Dr. Karim Ben Ali', 5, 'SC2', 'Obturation composite 1 face', 16, 'occlusal', 'Carie dentinaire superficielle', 'Restauration composite A2', 'Bonne tolérance', 95, 'completed', `${addDays(-18)}T10:30:00`);
      cons.run(1, 'Dr. Karim Ben Ali', 8, 'ENDO3', 'Traitement endodontique pluricanal (Molaire)', 36, 'global', 'Pulpite irréversible', 'Traitement canalaire + couronne ultérieure', '3 canaux obturés', 290, 'completed', `${addDays(-45)}T11:00:00`);
      cons.run(2, 'Dr. Karim Ben Ali', 11, 'PRO1', 'Couronne céramo-métallique', 11, 'global', 'Fracture coronaire ancienne', 'Scellement définitif CCM', 'Teinte A2 validée', 480, 'completed', `${addDays(-30)}T09:45:00`);
      cons.run(2, 'Dr. Karim Ben Ali', 4, 'SC1', 'Détartrage & Polissage complet', null, 'global', 'Tartre sus-gingival modéré', 'Détartrage annuel', 'Séance effectuée ce matin', 80, 'completed', `${d0}T10:30:00`);
      cons.run(4, 'Dr. Karim Ben Ali', 3, 'RAD2', 'Radiographie panoramique', null, 'global', 'Édentement 36', 'Évaluation osseuse pré-implantaire', 'Hauteur osseuse suffisante', 60, 'completed', `${addDays(-10)}T11:20:00`);
      cons.run(4, 'Dr. Karim Ben Ali', 13, 'IMP1', 'Pose d\'implant dentaire', 36, 'global', 'Édentement unitaire 36', 'Pose implant titane + mise en charge différée', 'Planifié pour demain', 1450, 'planned', `${d1}T09:30:00`);

      // Seed invoices & payments
      const inv = db.prepare(`
        INSERT INTO invoices (number, type, patient_id, practitioner_name, status, subtotal, discount, timbre_fiscal, total_amount, paid_amount, due_date, notes, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      const item = db.prepare(`
        INSERT INTO invoice_items (invoice_id, consultation_id, act_code, description, tooth_fdi, quantity, unit_price, total_price)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `);
      const pay = db.prepare(`
        INSERT INTO payments (invoice_id, patient_id, receipt_number, amount, method, reference, notes, paid_at, created_by_name)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);

      // Invoice 1: Paid
      const inv1 = inv.run('FAC-2026-0001', 'invoice', 1, 'Dr. Karim Ben Ali', 'paid', 385, 0, 1, 386, 386, addDays(-10), 'Règlement complet soins 16 et 36', `${addDays(-18)}T11:15:00`).lastInsertRowid;
      item.run(inv1, 1, 'SC2', 'Obturation composite 1 face', 16, 1, 95, 95);
      item.run(inv1, 2, 'ENDO3', 'Traitement endodontique pluricanal (Molaire)', 36, 1, 290, 290);
      pay.run(inv1, 1, 'REC-2026-0001', 386, 'Carte bancaire', 'TPE-482910', 'Paiement intégral par carte', `${addDays(-18)}T11:20:00`, 'Dr. Karim Ben Ali');

      // Invoice 2: Partial payment (advance)
      const inv2 = inv.run('FAC-2026-0002', 'invoice', 2, 'Dr. Karim Ben Ali', 'partial', 560, 0, 1, 561, 300, addDays(15), 'Avance perçue à la pose de couronne + détartrage', `${d0}T11:05:00`).lastInsertRowid;
      item.run(inv2, 3, 'PRO1', 'Couronne céramo-métallique', 11, 1, 480, 480);
      item.run(inv2, 4, 'SC1', 'Détartrage & Polissage complet', null, 1, 80, 80);
      pay.run(inv2, 2, 'REC-2026-0002', 300, 'Chèque', 'CHQ-BNA-904122', 'Acompte chèque BNA', `${d0}T11:08:00`, 'Dr. Karim Ben Ali');

      // Invoice 3: Unpaid
      const inv3 = inv.run('FAC-2026-0003', 'invoice', 4, 'Dr. Karim Ben Ali', 'unpaid', 60, 0, 1, 61, 0, addDays(7), 'Panoramique pré-implantaire', `${addDays(-10)}T11:45:00`).lastInsertRowid;
      item.run(inv3, 5, 'RAD2', 'Radiographie panoramique', null, 1, 60, 60);

      // Quote 1: Implantology Quote
      const dev1 = inv.run('DEV-2026-0001', 'quote', 4, 'Dr. Karim Ben Ali', 'accepted', 2170, 100, 1, 2071, 0, addDays(30), 'Devis global implant + couronne zircone sur implant 36', `${addDays(-5)}T15:30:00`).lastInsertRowid;
      item.run(dev1, 6, 'IMP1', 'Pose d\'implant dentaire', 36, 1, 1450, 1450);
      item.run(dev1, null, 'PRO2', 'Couronne tout céramique (Zircone)', 36, 1, 720, 720);

      // Suppliers
      const sup = db.prepare(`INSERT INTO suppliers (name, contact_name, phone, email, address, notes) VALUES (?, ?, ?, ?, ?, ?)`);
      const s1 = sup.run('Tunis Dental Supply', 'M. Sami Chaabane', '+216 71 884 200', 'commandes@tunisdental.tn', 'ZI Charguia 2, Tunis', 'Livraison J+1 sur Grand Tunis').lastInsertRowid;
      const s2 = sup.run('MedMaghreb Dentaire', 'Mme Nadia Belhaj', '+216 73 412 650', 'contact@medmaghreb.tn', 'Avenue Yasser Arafat, Sousse', 'Spécialiste implantologie et prothèse').lastInsertRowid;
      const s3 = sup.run('Sfax Médical Pro', 'M. Walid Ayadi', '+216 74 291 100', 'ventes@sfaxmedical.tn', 'Route de Tunis Km 4, Sfax', 'Consommables stérilisation et hygiène').lastInsertRowid;

      // Stock items
      const stk = db.prepare(`
        INSERT INTO stock_items (sku, name, category, quantity, unit, min_threshold, unit_price, expiry_date, supplier_id, location, notes)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      const mov = db.prepare(`
        INSERT INTO stock_movements (item_id, type, quantity, reason, supplier_id, user_name, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `);

      const st1 = stk.run('ANE-SEPT-50', 'Anesthésique Septanest 4% (Boîte 50)', 'Anesthésie & Médicaments', 14, 'Boîte', 5, 68.5, addDays(240), s1, 'Armoire A1', 'Adrénalinée 1/100 000').lastInsertRowid;
      const st2 = stk.run('COMP-Z250-A2', 'Composite Filtek Z250 Teinte A2', 'Composites & Obturation', 3, 'Seringue', 4, 92.0, addDays(180), s1, 'Tiroir B2', 'Stock sous seuil minimum').lastInsertRowid;
      const st3 = stk.run('HYG-GANT-M', 'Gants Nitrile Non Poudrés (Boîte 100)', 'Hygiène & Stérilisation', 4, 'Boîte', 8, 22.5, addDays(400), s3, 'Réserve C1', 'Indispensable allergies latex — réapprovisionner').lastInsertRowid;
      const st4 = stk.run('ENDO-PRO-25', 'Limes ProTaper Gold Assortiment 25mm', 'Endodontie', 9, 'Plaquette', 3, 145.0, addDays(540), s2, 'Tiroir D1', '').lastInsertRowid;
      const st5 = stk.run('HYG-MASQ-50', 'Masques Chirurgicaux Type IIR (Boîte 50)', 'Hygiène & Stérilisation', 18, 'Boîte', 6, 14.0, addDays(20), s3, 'Réserve C2', 'Date de péremption proche').lastInsertRowid;
      const st6 = stk.run('CHIR-FIL-30', 'Fil de suture résorbable Vicryl 3/0 (Boîte 12)', 'Chirurgie & Implantologie', 7, 'Boîte', 3, 118.0, addDays(310), s2, 'Armoire Chirurgie', '').lastInsertRowid;

      mov.run(st1, 'in', 16, 'Réapprovisionnement mensuel', s1, 'Dr. Karim Ben Ali', `${addDays(-15)}T09:00:00`);
      mov.run(st1, 'out', 2, 'Consommation soins hebdomadaire', null, 'Dr. Karim Ben Ali', `${addDays(-3)}T17:00:00`);
      mov.run(st2, 'in', 6, 'Commande initiale', s1, 'Dr. Karim Ben Ali', `${addDays(-25)}T10:00:00`);
      mov.run(st2, 'out', 3, 'Obturations composites', null, 'Dr. Karim Ben Ali', `${addDays(-2)}T16:30:00`);
      mov.run(st3, 'out', 4, 'Usage salle de soins 1', null, 'Cabinet', `${addDays(-1)}T18:00:00`);

      db.prepare(`
        INSERT INTO audit_logs (user_name, user_role, action, entity_type, entity_id, details)
        VALUES (?, ?, ?, ?, ?, ?)
      `).run('Système', 'system', 'INITIALISATION', 'database', '1', 'Base de données relationnelle initialisée pour le cabinet dentaire (marché tunisien).');
    });
    tx();
  }
}
