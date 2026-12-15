import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import express, { type NextFunction, type Request, type Response } from 'express';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;
const DATA_DIR = path.join(__dirname, '.data');
const DB_PATH = path.join(DATA_DIR, 'sige_escolar.sqlite');

fs.mkdirSync(DATA_DIR, { recursive: true });
const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

db.exec(`
  CREATE TABLE IF NOT EXISTS super_config (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    code_hash TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS schools (
    id TEXT PRIMARY KEY,
    director_name TEXT NOT NULL,
    school_name TEXT NOT NULL,
    city TEXT NOT NULL,
    state TEXT NOT NULL,
    inep TEXT NOT NULL,
    director_email TEXT NOT NULL,
    access_code TEXT NOT NULL UNIQUE,
    active INTEGER NOT NULL DEFAULT 1,
    created_by TEXT NOT NULL DEFAULT 'superadmin',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS subjects (
    id TEXT PRIMARY KEY,
    school_id TEXT NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    workload REAL NOT NULL,
    category TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS classes (
    id TEXT PRIMARY KEY,
    school_id TEXT NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    total_workload REAL NOT NULL,
    subject_ids TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS teachers (
    id TEXT PRIMARY KEY,
    school_id TEXT NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
    full_name TEXT NOT NULL,
    cpf TEXT NOT NULL,
    regencia_hours REAL NOT NULL,
    planejamento_hours REAL NOT NULL,
    total_hours REAL NOT NULL,
    area_atuacao TEXT NOT NULL,
    situacao TEXT NOT NULL,
    telefone TEXT NOT NULL,
    data_entrada TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS allocations (
    id TEXT PRIMARY KEY,
    school_id TEXT NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
    class_id TEXT NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
    subject_id TEXT NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
    teacher_id TEXT NOT NULL REFERENCES teachers(id) ON DELETE CASCADE,
    workload REAL NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_subjects_school ON subjects(school_id);
  CREATE INDEX IF NOT EXISTS idx_classes_school ON classes(school_id);
  CREATE INDEX IF NOT EXISTS idx_teachers_school ON teachers(school_id);
  CREATE INDEX IF NOT EXISTS idx_allocations_school ON allocations(school_id);
  CREATE INDEX IF NOT EXISTS idx_allocations_teacher ON allocations(school_id, teacher_id);
`);

// --- Security Helpers ---

const SESSION_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim().length >= 32
    ? process.env.SESSION_SECRET.trim()
    : crypto.randomBytes(32).toString('hex');

const TOKEN_TTL_MS = 12 * 60 * 60 * 1000;
const DEFAULT_SUPER_CODE = 'raulufc';

function getConfiguredSuperEnvCode(): string | null {
  const raw = process.env.SUPER_ADMIN_ACCESS_CODE;
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.startsWith('MY_')) return null;
  return trimmed;
}

function hashAccessCode(code: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(code, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyAccessCodeHash(code: string, stored: string): boolean {
  const parts = stored.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  const derivedBuf = crypto.scryptSync(code, salt, expectedBuf.length);
  if (derivedBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(derivedBuf, expectedBuf);
}

function ensureSuperConfigSeeded(): void {
  const row = db.prepare('SELECT id FROM super_config WHERE id = 1').get() as
    | { id: number }
    | undefined;
  if (!row) {
    const initialCode = getConfiguredSuperEnvCode() || DEFAULT_SUPER_CODE;
    const now = new Date().toISOString();
    db.prepare('INSERT INTO super_config (id, code_hash, updated_at) VALUES (1, ?, ?)').run(
      hashAccessCode(initialCode),
      now,
    );
  }
}

ensureSuperConfigSeeded();

interface SessionPayload {
  role: 'superadmin' | 'director';
  schoolId?: string;
  exp: number;
}

interface AuthedRequest extends Request {
  session?: SessionPayload;
}

function signToken(payload: Omit<SessionPayload, 'exp'>): string {
  const fullPayload: SessionPayload = {
    ...payload,
    exp: Date.now() + TOKEN_TTL_MS,
  };
  const encoded = Buffer.from(JSON.stringify(fullPayload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyToken(token: string): SessionPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, providedSig] = parts;
  if (!encoded || !providedSig) return null;

  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  const providedBuf = Buffer.from(providedSig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (providedBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(providedBuf, expectedBuf)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SessionPayload;
    if (!parsed || typeof parsed.exp !== 'number' || parsed.exp < Date.now()) {
      return null;
    }
    if (parsed.role !== 'superadmin' && parsed.role !== 'director') {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

// --- Sliding-Window Rate Limiter for Auth Routes ---

const AUTH_WINDOW_MS = 15 * 60 * 1000;
const AUTH_MAX_ATTEMPTS = 30;
const authAttempts = new Map<string, number[]>();

function authRateLimiter(req: Request, res: Response, next: NextFunction): void {
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  const now = Date.now();
  const timestamps = (authAttempts.get(ip) || []).filter((t) => now - t < AUTH_WINDOW_MS);
  if (timestamps.length >= AUTH_MAX_ATTEMPTS) {
    res.status(429).json({
      error: 'Muitas tentativas de acesso. Aguarde alguns minutos e tente novamente.',
    });
    return;
  }
  timestamps.push(now);
  authAttempts.set(ip, timestamps);
  next();
}

// --- Validation Constants & Helpers ---

const VALID_CATEGORIES = new Set(['Base Comum', 'Diversificada', 'Flexível']);
const VALID_TEACHER_STATUSES = new Set([
  'Efetivo',
  'Temporário',
  'Substituto',
  'Afastado',
  'Licença',
]);
const EMAIL_PATTERN = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const STATE_PATTERN = /^[A-Z]{2}$/;
const INEP_PATTERN = /^[0-9]{8,12}$/;
const ACCESS_CODE_PATTERN = /^[A-Z0-9_-]+$/;
const SUPER_CODE_PATTERN = /^[a-zA-Z0-9_-]+$/;
const CPF_PATTERN = /^[0-9.-]+$/;
const PHONE_PATTERN = /^[0-9()+\-\s]+$/;
const DATE_PATTERN = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;
const MAX_SUBJECTS_PER_CLASS = 40;

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function asTrimmedString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function asFiniteNumber(value: unknown): number | null {
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) ? n : null;
}

function createId(): string {
  return crypto.randomUUID().replace(/-/g, '').slice(0, 20);
}

// --- Row Mappers ---

interface SchoolRow {
  id: string;
  director_name: string;
  school_name: string;
  city: string;
  state: string;
  inep: string;
  director_email: string;
  access_code: string;
  active: number;
  created_by: string;
}

interface SubjectRow {
  id: string;
  school_id: string;
  name: string;
  workload: number;
  category: string;
}

interface ClassRow {
  id: string;
  school_id: string;
  name: string;
  total_workload: number;
  subject_ids: string;
}

interface TeacherRow {
  id: string;
  school_id: string;
  full_name: string;
  cpf: string;
  regencia_hours: number;
  planejamento_hours: number;
  total_hours: number;
  area_atuacao: string;
  situacao: string;
  telefone: string;
  data_entrada: string;
}

interface AllocationRow {
  id: string;
  school_id: string;
  class_id: string;
  subject_id: string;
  teacher_id: string;
  workload: number;
}

function mapSchool(row: SchoolRow) {
  return {
    id: row.id,
    directorName: row.director_name,
    schoolName: row.school_name,
    city: row.city,
    state: row.state,
    inep: row.inep,
    directorEmail: row.director_email,
    accessCode: row.access_code,
    active: row.active === 1,
    createdBy: row.created_by,
  };
}

function mapSubject(row: SubjectRow) {
  return {
    id: row.id,
    schoolId: row.school_id,
    name: row.name,
    workload: Number(row.workload),
    category: row.category,
  };
}

function parseSubjectIds(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string') : [];
  } catch {
    return [];
  }
}

function mapClass(row: ClassRow) {
  return {
    id: row.id,
    schoolId: row.school_id,
    name: row.name,
    totalWorkload: Number(row.total_workload),
    subjectIds: parseSubjectIds(row.subject_ids),
  };
}

function mapTeacher(row: TeacherRow) {
  return {
    id: row.id,
    schoolId: row.school_id,
    fullName: row.full_name,
    cpf: row.cpf,
    regenciaHours: Number(row.regencia_hours),
    planejamentoHours: Number(row.planejamento_hours),
    totalHours: Number(row.total_hours),
    areaAtuacao: row.area_atuacao,
    situacao: row.situacao,
    telefone: row.telefone,
    dataEntrada: row.data_entrada,
  };
}

function mapAllocation(row: AllocationRow) {
  return {
    id: row.id,
    schoolId: row.school_id,
    classId: row.class_id,
    subjectId: row.subject_id,
    teacherId: row.teacher_id,
    workload: Number(row.workload),
  };
}

// --- Auth Middleware ---

function extractSession(req: AuthedRequest, res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Sessão não autenticada. Faça login novamente.' });
    return;
  }
  const token = header.slice('Bearer '.length).trim();
  const payload = verifyToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Sessão expirada ou inválida. Faça login novamente.' });
    return;
  }
  req.session = payload;
  next();
}

function requireSuperAdmin(req: AuthedRequest, res: Response, next: NextFunction): void {
  extractSession(req, res, () => {
    if (req.session?.role !== 'superadmin') {
      res.status(403).json({ error: 'Acesso restrito ao Super Usuário.' });
      return;
    }
    next();
  });
}

function requireSchoolAccess(req: AuthedRequest, res: Response, next: NextFunction): void {
  extractSession(req, res, () => {
    const schoolId = asTrimmedString(req.params.schoolId);
    if (!schoolId) {
      res.status(400).json({ error: 'Identificador de escola inválido.' });
      return;
    }

    const schoolRow = db.prepare('SELECT id, active FROM schools WHERE id = ?').get(schoolId) as
      | { id: string; active: number }
      | undefined;

    if (!schoolRow) {
      res.status(404).json({ error: 'Escola não encontrada.' });
      return;
    }

    if (req.session?.role === 'superadmin') {
      next();
      return;
    }

    if (req.session?.role === 'director' && req.session.schoolId === schoolId) {
      if (schoolRow.active !== 1) {
        res.status(403).json({ error: 'O acesso desta escola foi desativado.' });
        return;
      }
      next();
      return;
    }

    res.status(403).json({ error: 'Sem permissão para acessar os dados desta escola.' });
  });
}

// --- Domain Validation Helpers ---

function validateSchoolInput(body: Record<string, unknown>) {
  const directorName = asTrimmedString(body.directorName);
  const schoolName = asTrimmedString(body.schoolName);
  const city = asTrimmedString(body.city);
  const state = asTrimmedString(body.state).toUpperCase();
  const inep = asTrimmedString(body.inep).replace(/\D/g, '');
  const directorEmail = asTrimmedString(body.directorEmail).toLowerCase();
  const accessCode = asTrimmedString(body.accessCode).toUpperCase();
  const active = Boolean(body.active);

  if (!directorName || directorName.length > 150) {
    return { error: 'Informe o nome completo do diretor.' };
  }
  if (!schoolName || schoolName.length > 180) {
    return { error: 'Informe o nome da escola.' };
  }
  if (!city || city.length > 120) {
    return { error: 'Informe a cidade da escola.' };
  }
  if (!STATE_PATTERN.test(state)) {
    return { error: 'Selecione um Estado (UF) válido.' };
  }
  if (!INEP_PATTERN.test(inep)) {
    return { error: 'O código INEP deve conter entre 8 e 12 dígitos numéricos.' };
  }
  if (!EMAIL_PATTERN.test(directorEmail) || directorEmail.length > 180) {
    return { error: 'Informe um e-mail válido para o diretor.' };
  }
  if (accessCode.length < 4 || accessCode.length > 40 || !ACCESS_CODE_PATTERN.test(accessCode)) {
    return {
      error: 'O código de acesso deve ter entre 4 e 40 caracteres (letras, números, _ ou -).',
    };
  }

  return {
    data: {
      directorName,
      schoolName,
      city,
      state,
      inep,
      directorEmail,
      accessCode,
      active,
    },
  };
}

function validateSubjectInput(body: Record<string, unknown>) {
  const name = asTrimmedString(body.name);
  const workload = asFiniteNumber(body.workload);
  const category = asTrimmedString(body.category);

  if (!name || name.length > 120) {
    return { error: 'Informe o nome da disciplina.' };
  }
  if (workload === null || workload <= 0 || workload > 200) {
    return { error: 'A carga horária da disciplina deve ser maior que zero e até 200h.' };
  }
  if (!VALID_CATEGORIES.has(category)) {
    return { error: 'Selecione uma categoria válida para a disciplina.' };
  }

  return {
    data: {
      name,
      workload: round2(workload),
      category,
    },
  };
}

function validateTeacherInput(body: Record<string, unknown>) {
  const fullName = asTrimmedString(body.fullName);
  const cpf = asTrimmedString(body.cpf);
  const regenciaHours = asFiniteNumber(body.regenciaHours);
  const planejamentoHours = asFiniteNumber(body.planejamentoHours);
  const areaAtuacao = asTrimmedString(body.areaAtuacao);
  const situacao = asTrimmedString(body.situacao);
  const telefone = asTrimmedString(body.telefone);
  const dataEntrada = asTrimmedString(body.dataEntrada);

  if (!fullName || fullName.length > 150) {
    return { error: 'Informe o nome completo do professor.' };
  }
  if (!cpf || cpf.length < 11 || cpf.length > 20 || !CPF_PATTERN.test(cpf)) {
    return { error: 'Informe um CPF válido.' };
  }
  if (regenciaHours === null || regenciaHours < 0 || regenciaHours > 200) {
    return { error: 'A carga horária de regência deve estar entre 0 e 200h.' };
  }
  if (planejamentoHours === null || planejamentoHours < 0 || planejamentoHours > 200) {
    return { error: 'A carga horária de planejamento deve estar entre 0 e 200h.' };
  }
  const totalHours = round2(regenciaHours + planejamentoHours);
  if (totalHours <= 0) {
    return { error: 'A carga horária total (regência + planejamento) deve ser maior que zero.' };
  }
  if (!areaAtuacao || areaAtuacao.length > 120) {
    return { error: 'Informe a área de atuação do professor.' };
  }
  if (!VALID_TEACHER_STATUSES.has(situacao)) {
    return { error: 'Selecione uma situação válida.' };
  }
  if (!telefone || telefone.length < 8 || telefone.length > 30 || !PHONE_PATTERN.test(telefone)) {
    return { error: 'Informe um telefone válido.' };
  }
  if (!DATE_PATTERN.test(dataEntrada)) {
    return { error: 'Informe uma data de entrada válida (AAAA-MM-DD).' };
  }

  return {
    data: {
      fullName,
      cpf,
      regenciaHours: round2(regenciaHours),
      planejamentoHours: round2(planejamentoHours),
      totalHours,
      areaAtuacao,
      situacao,
      telefone,
      dataEntrada,
    },
  };
}

// --- Express App ---

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '1mb' }));

// --- Auth Routes ---

app.post('/api/auth/superadmin', authRateLimiter, (req: Request, res: Response) => {
  const accessCode = asTrimmedString((req.body as Record<string, unknown>)?.accessCode);
  if (!accessCode) {
    res.status(400).json({ error: 'Informe o código de acesso.' });
    return;
  }

  const row = db.prepare('SELECT code_hash FROM super_config WHERE id = 1').get() as
    | { code_hash: string }
    | undefined;

  if (!row || !verifyAccessCodeHash(accessCode, row.code_hash)) {
    res.status(401).json({ error: 'Código de acesso inválido.' });
    return;
  }

  const token = signToken({ role: 'superadmin' });
  res.json({ token, role: 'superadmin' });
});

app.post('/api/auth/director', authRateLimiter, (req: Request, res: Response) => {
  const accessCode = asTrimmedString(
    (req.body as Record<string, unknown>)?.accessCode,
  ).toUpperCase();
  if (!accessCode) {
    res.status(400).json({ error: 'Informe o código de acesso da escola.' });
    return;
  }

  const row = db.prepare('SELECT * FROM schools WHERE access_code = ?').get(accessCode) as
    | SchoolRow
    | undefined;

  if (!row) {
    res.status(401).json({ error: 'Código de acesso não encontrado.' });
    return;
  }

  if (row.active !== 1) {
    res.status(403).json({
      error: 'O acesso desta escola está desativado. Contate a administração.',
    });
    return;
  }

  const token = signToken({ role: 'director', schoolId: row.id });
  res.json({ token, role: 'director', school: mapSchool(row) });
});

// --- Super Admin Routes ---

app.put('/api/super/access-code', requireSuperAdmin, (req: AuthedRequest, res: Response) => {
  const newCode = asTrimmedString((req.body as Record<string, unknown>)?.newCode);
  if (newCode.length < 4 || newCode.length > 60 || !SUPER_CODE_PATTERN.test(newCode)) {
    res.status(400).json({
      error: 'O novo código deve ter entre 4 e 60 caracteres (letras, números, _ ou -).',
    });
    return;
  }

  const now = new Date().toISOString();
  db.prepare('UPDATE super_config SET code_hash = ?, updated_at = ? WHERE id = 1').run(
    hashAccessCode(newCode),
    now,
  );
  res.json({ ok: true });
});

app.get('/api/super/schools', requireSuperAdmin, (_req: AuthedRequest, res: Response) => {
  const rows = db
    .prepare('SELECT * FROM schools ORDER BY school_name COLLATE NOCASE ASC')
    .all() as unknown as SchoolRow[];
  res.json({ schools: rows.map(mapSchool) });
});

app.post('/api/super/schools', requireSuperAdmin, (req: AuthedRequest, res: Response) => {
  const validated = validateSchoolInput((req.body || {}) as Record<string, unknown>);
  if ('error' in validated) {
    res.status(400).json({ error: validated.error });
    return;
  }

  const d = validated.data;
  const conflict = db.prepare('SELECT id FROM schools WHERE access_code = ?').get(d.accessCode) as
    | { id: string }
    | undefined;
  if (conflict) {
    res.status(409).json({
      error: `O código de acesso "${d.accessCode}" já está em uso por outra escola.`,
    });
    return;
  }

  const id = createId();
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO schools (
      id, director_name, school_name, city, state, inep,
      director_email, access_code, active, created_by, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    id,
    d.directorName,
    d.schoolName,
    d.city,
    d.state,
    d.inep,
    d.directorEmail,
    d.accessCode,
    d.active ? 1 : 0,
    'superadmin',
    now,
    now,
  );

  const created = db.prepare('SELECT * FROM schools WHERE id = ?').get(id) as unknown as SchoolRow;
  res.status(201).json({ school: mapSchool(created) });
});

app.put('/api/super/schools/:schoolId', requireSuperAdmin, (req: AuthedRequest, res: Response) => {
  const schoolId = asTrimmedString(req.params.schoolId);
  const existing = db.prepare('SELECT * FROM schools WHERE id = ?').get(schoolId) as
    | SchoolRow
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Escola não encontrada.' });
    return;
  }

  const validated = validateSchoolInput((req.body || {}) as Record<string, unknown>);
  if ('error' in validated) {
    res.status(400).json({ error: validated.error });
    return;
  }

  const d = validated.data;
  const conflict = db
    .prepare('SELECT id FROM schools WHERE access_code = ? AND id != ?')
    .get(d.accessCode, schoolId) as { id: string } | undefined;
  if (conflict) {
    res.status(409).json({
      error: `O código de acesso "${d.accessCode}" já está em uso por outra escola.`,
    });
    return;
  }

  const now = new Date().toISOString();
  db.prepare(
    `UPDATE schools SET
      director_name = ?, school_name = ?, city = ?, state = ?, inep = ?,
      director_email = ?, access_code = ?, active = ?, updated_at = ?
     WHERE id = ?`,
  ).run(
    d.directorName,
    d.schoolName,
    d.city,
    d.state,
    d.inep,
    d.directorEmail,
    d.accessCode,
    d.active ? 1 : 0,
    now,
    schoolId,
  );

  const updated = db
    .prepare('SELECT * FROM schools WHERE id = ?')
    .get(schoolId) as unknown as SchoolRow;
  res.json({ school: mapSchool(updated) });
});

app.delete(
  '/api/super/schools/:schoolId',
  requireSuperAdmin,
  (req: AuthedRequest, res: Response) => {
    const schoolId = asTrimmedString(req.params.schoolId);
    const result = db.prepare('DELETE FROM schools WHERE id = ?').run(schoolId);
    if (result.changes === 0) {
      res.status(404).json({ error: 'Escola não encontrada.' });
      return;
    }
    res.json({ ok: true });
  },
);

// --- School Workspace Bundle ---

app.get('/api/schools/:schoolId/bundle', requireSchoolAccess, (req: AuthedRequest, res: Response) => {
  const schoolId = asTrimmedString(req.params.schoolId);

  const subjects = (
    db
      .prepare('SELECT * FROM subjects WHERE school_id = ? ORDER BY name COLLATE NOCASE ASC')
      .all(schoolId) as unknown as SubjectRow[]
  ).map(mapSubject);

  const classes = (
    db
      .prepare('SELECT * FROM classes WHERE school_id = ? ORDER BY name COLLATE NOCASE ASC')
      .all(schoolId) as unknown as ClassRow[]
  ).map(mapClass);

  const teachers = (
    db
      .prepare('SELECT * FROM teachers WHERE school_id = ? ORDER BY full_name COLLATE NOCASE ASC')
      .all(schoolId) as unknown as TeacherRow[]
  ).map(mapTeacher);

  const allocations = (
    db
      .prepare('SELECT * FROM allocations WHERE school_id = ?')
      .all(schoolId) as unknown as AllocationRow[]
  ).map(mapAllocation);

  res.json({ subjects, classes, teachers, allocations });
});

// --- Subjects Routes ---

app.post(
  '/api/schools/:schoolId/subjects',
  requireSchoolAccess,
  (req: AuthedRequest, res: Response) => {
    const schoolId = asTrimmedString(req.params.schoolId);
    const validated = validateSubjectInput((req.body || {}) as Record<string, unknown>);
    if ('error' in validated) {
      res.status(400).json({ error: validated.error });
      return;
    }

    const d = validated.data;
    const id = createId();
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO subjects (id, school_id, name, workload, category, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    ).run(id, schoolId, d.name, d.workload, d.category, now, now);

    const created = db
      .prepare('SELECT * FROM subjects WHERE id = ?')
      .get(id) as unknown as SubjectRow;
    res.status(201).json({ subject: mapSubject(created) });
  },
);

app.put(
  '/api/schools/:schoolId/subjects/:subjectId',
  requireSchoolAccess,
  (req: AuthedRequest, res: Response) => {
    const schoolId = asTrimmedString(req.params.schoolId);
    const subjectId = asTrimmedString(req.params.subjectId);

    const existing = db
      .prepare('SELECT * FROM subjects WHERE id = ? AND school_id = ?')
      .get(subjectId, schoolId) as SubjectRow | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Disciplina não encontrada.' });
      return;
    }

    const validated = validateSubjectInput((req.body || {}) as Record<string, unknown>);
    if ('error' in validated) {
      res.status(400).json({ error: validated.error });
      return;
    }

    const d = validated.data;
    const workloadChanged = Math.abs(Number(existing.workload) - d.workload) > 0.001;

    if (workloadChanged) {
      const classes = db
        .prepare('SELECT * FROM classes WHERE school_id = ?')
        .all(schoolId) as unknown as ClassRow[];
      const linkedClass = classes.find((c) => parseSubjectIds(c.subject_ids).includes(subjectId));
      if (linkedClass) {
        res.status(409).json({
          error: `Não é possível alterar a carga horária: a disciplina está vinculada à turma "${linkedClass.name}". Ajuste a turma primeiro.`,
        });
        return;
      }

      const subjectAllocations = db
        .prepare('SELECT * FROM allocations WHERE school_id = ? AND subject_id = ?')
        .all(schoolId, subjectId) as unknown as AllocationRow[];

      for (const alloc of subjectAllocations) {
        const teacher = db
          .prepare('SELECT * FROM teachers WHERE id = ? AND school_id = ?')
          .get(alloc.teacher_id, schoolId) as TeacherRow | undefined;
        if (!teacher) continue;
        const otherSumRow = db
          .prepare(
            'SELECT COALESCE(SUM(workload), 0) AS total FROM allocations WHERE school_id = ? AND teacher_id = ? AND id != ?',
          )
          .get(schoolId, teacher.id, alloc.id) as { total: number };
        const projected = round2(Number(otherSumRow.total) + d.workload);
        if (projected > Number(teacher.regencia_hours) + 0.001) {
          res.status(409).json({
            error: `Alteração bloqueada: excederia o limite de regência de ${teacher.full_name} (${teacher.regencia_hours}h).`,
          });
          return;
        }
      }
    }

    const now = new Date().toISOString();
    db.exec('BEGIN');
    try {
      db.prepare(
        `UPDATE subjects SET name = ?, workload = ?, category = ?, updated_at = ?
         WHERE id = ? AND school_id = ?`,
      ).run(d.name, d.workload, d.category, now, subjectId, schoolId);

      if (workloadChanged) {
        db.prepare(
          'UPDATE allocations SET workload = ?, updated_at = ? WHERE school_id = ? AND subject_id = ?',
        ).run(d.workload, now, schoolId, subjectId);
      }
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    res.json({ ok: true });
  },
);

app.delete(
  '/api/schools/:schoolId/subjects/:subjectId',
  requireSchoolAccess,
  (req: AuthedRequest, res: Response) => {
    const schoolId = asTrimmedString(req.params.schoolId);
    const subjectId = asTrimmedString(req.params.subjectId);

    const classes = db
      .prepare('SELECT * FROM classes WHERE school_id = ?')
      .all(schoolId) as unknown as ClassRow[];
    const linked = classes.find((c) => parseSubjectIds(c.subject_ids).includes(subjectId));
    if (linked) {
      res.status(409).json({
        error: `Não é possível excluir: esta disciplina está vinculada à turma "${linked.name}".`,
      });
      return;
    }

    const result = db
      .prepare('DELETE FROM subjects WHERE id = ? AND school_id = ?')
      .run(subjectId, schoolId);
    if (result.changes === 0) {
      res.status(404).json({ error: 'Disciplina não encontrada.' });
      return;
    }
    res.json({ ok: true });
  },
);

// --- Classes Routes ---

function validateClassAndSubjects(
  schoolId: string,
  body: Record<string, unknown>,
): { error: string } | { data: { name: string; totalWorkload: number; subjectIds: string[] } } {
  const name = asTrimmedString(body.name);
  const totalWorkload = asFiniteNumber(body.totalWorkload);
  const rawIds = Array.isArray(body.subjectIds) ? body.subjectIds : [];
  const subjectIds = Array.from(
    new Set(rawIds.filter((v): v is string => typeof v === 'string' && v.trim().length > 0)),
  );

  if (!name || name.length > 120) {
    return { error: 'Informe o nome da turma.' };
  }
  if (totalWorkload === null || totalWorkload <= 0 || totalWorkload > 200) {
    return { error: 'A carga horária da turma deve ser maior que zero e até 200h.' };
  }
  if (subjectIds.length === 0) {
    return { error: 'Selecione ao menos uma disciplina para a turma.' };
  }
  if (subjectIds.length > MAX_SUBJECTS_PER_CLASS) {
    return { error: `Uma turma pode ter no máximo ${MAX_SUBJECTS_PER_CLASS} disciplinas.` };
  }

  const subjects = db
    .prepare('SELECT id, workload FROM subjects WHERE school_id = ?')
    .all(schoolId) as unknown as Array<{ id: string; workload: number }>;
  const subjectMap = new Map(subjects.map((s) => [s.id, Number(s.workload)]));

  let sum = 0;
  for (const sid of subjectIds) {
    const wl = subjectMap.get(sid);
    if (wl === undefined) {
      return { error: 'Uma ou mais disciplinas selecionadas não existem nesta escola.' };
    }
    sum += wl;
  }

  const roundedSum = round2(sum);
  const roundedTotal = round2(totalWorkload);
  if (Math.abs(roundedSum - roundedTotal) > 0.001) {
    return {
      error: `A soma das disciplinas (${roundedSum}h) precisa corresponder exatamente à carga horária da turma (${roundedTotal}h).`,
    };
  }

  return {
    data: {
      name,
      totalWorkload: roundedTotal,
      subjectIds,
    },
  };
}

app.post(
  '/api/schools/:schoolId/classes',
  requireSchoolAccess,
  (req: AuthedRequest, res: Response) => {
    const schoolId = asTrimmedString(req.params.schoolId);
    const validated = validateClassAndSubjects(schoolId, (req.body || {}) as Record<string, unknown>);
    if ('error' in validated) {
      res.status(400).json({ error: validated.error });
      return;
    }

    const d = validated.data;
    const id = createId();
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO classes (id, school_id, name, total_workload, subject_ids, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    ).run(id, schoolId, d.name, d.totalWorkload, JSON.stringify(d.subjectIds), now, now);

    const created = db.prepare('SELECT * FROM classes WHERE id = ?').get(id) as unknown as ClassRow;
    res.status(201).json({ schoolClass: mapClass(created) });
  },
);

app.put(
  '/api/schools/:schoolId/classes/:classId',
  requireSchoolAccess,
  (req: AuthedRequest, res: Response) => {
    const schoolId = asTrimmedString(req.params.schoolId);
    const classId = asTrimmedString(req.params.classId);

    const existing = db
      .prepare('SELECT * FROM classes WHERE id = ? AND school_id = ?')
      .get(classId, schoolId) as ClassRow | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Turma não encontrada.' });
      return;
    }

    const validated = validateClassAndSubjects(schoolId, (req.body || {}) as Record<string, unknown>);
    if ('error' in validated) {
      res.status(400).json({ error: validated.error });
      return;
    }

    const d = validated.data;
    const nextSet = new Set(d.subjectIds);
    const prevIds = parseSubjectIds(existing.subject_ids);
    const removedSubjectIds = prevIds.filter((sid) => !nextSet.has(sid));
    const now = new Date().toISOString();

    db.exec('BEGIN');
    try {
      db.prepare(
        `UPDATE classes SET name = ?, total_workload = ?, subject_ids = ?, updated_at = ?
         WHERE id = ? AND school_id = ?`,
      ).run(d.name, d.totalWorkload, JSON.stringify(d.subjectIds), now, classId, schoolId);

      for (const sid of removedSubjectIds) {
        db.prepare(
          'DELETE FROM allocations WHERE school_id = ? AND class_id = ? AND subject_id = ?',
        ).run(schoolId, classId, sid);
      }
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    res.json({ ok: true });
  },
);

app.delete(
  '/api/schools/:schoolId/classes/:classId',
  requireSchoolAccess,
  (req: AuthedRequest, res: Response) => {
    const schoolId = asTrimmedString(req.params.schoolId);
    const classId = asTrimmedString(req.params.classId);

    const result = db
      .prepare('DELETE FROM classes WHERE id = ? AND school_id = ?')
      .run(classId, schoolId);
    if (result.changes === 0) {
      res.status(404).json({ error: 'Turma não encontrada.' });
      return;
    }
    res.json({ ok: true });
  },
);

// --- Teachers Routes ---

app.post(
  '/api/schools/:schoolId/teachers',
  requireSchoolAccess,
  (req: AuthedRequest, res: Response) => {
    const schoolId = asTrimmedString(req.params.schoolId);
    const validated = validateTeacherInput((req.body || {}) as Record<string, unknown>);
    if ('error' in validated) {
      res.status(400).json({ error: validated.error });
      return;
    }

    const d = validated.data;
    const id = createId();
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO teachers (
        id, school_id, full_name, cpf, regencia_hours, planejamento_hours,
        total_hours, area_atuacao, situacao, telefone, data_entrada, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      id,
      schoolId,
      d.fullName,
      d.cpf,
      d.regenciaHours,
      d.planejamentoHours,
      d.totalHours,
      d.areaAtuacao,
      d.situacao,
      d.telefone,
      d.dataEntrada,
      now,
      now,
    );

    const created = db
      .prepare('SELECT * FROM teachers WHERE id = ?')
      .get(id) as unknown as TeacherRow;
    res.status(201).json({ teacher: mapTeacher(created) });
  },
);

app.put(
  '/api/schools/:schoolId/teachers/:teacherId',
  requireSchoolAccess,
  (req: AuthedRequest, res: Response) => {
    const schoolId = asTrimmedString(req.params.schoolId);
    const teacherId = asTrimmedString(req.params.teacherId);

    const existing = db
      .prepare('SELECT * FROM teachers WHERE id = ? AND school_id = ?')
      .get(teacherId, schoolId) as TeacherRow | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Professor não encontrado.' });
      return;
    }

    const validated = validateTeacherInput((req.body || {}) as Record<string, unknown>);
    if ('error' in validated) {
      res.status(400).json({ error: validated.error });
      return;
    }

    const d = validated.data;
    const allocSumRow = db
      .prepare(
        'SELECT COALESCE(SUM(workload), 0) AS total FROM allocations WHERE school_id = ? AND teacher_id = ?',
      )
      .get(schoolId, teacherId) as { total: number };
    const allocated = round2(Number(allocSumRow.total));

    if (d.regenciaHours + 0.001 < allocated) {
      res.status(409).json({
        error: `Não é possível reduzir a regência para ${d.regenciaHours}h: o professor já possui ${allocated}h lotadas.`,
      });
      return;
    }

    const now = new Date().toISOString();
    db.prepare(
      `UPDATE teachers SET
        full_name = ?, cpf = ?, regencia_hours = ?, planejamento_hours = ?,
        total_hours = ?, area_atuacao = ?, situacao = ?, telefone = ?,
        data_entrada = ?, updated_at = ?
       WHERE id = ? AND school_id = ?`,
    ).run(
      d.fullName,
      d.cpf,
      d.regenciaHours,
      d.planejamentoHours,
      d.totalHours,
      d.areaAtuacao,
      d.situacao,
      d.telefone,
      d.dataEntrada,
      now,
      teacherId,
      schoolId,
    );

    res.json({ ok: true });
  },
);

app.delete(
  '/api/schools/:schoolId/teachers/:teacherId',
  requireSchoolAccess,
  (req: AuthedRequest, res: Response) => {
    const schoolId = asTrimmedString(req.params.schoolId);
    const teacherId = asTrimmedString(req.params.teacherId);

    const result = db
      .prepare('DELETE FROM teachers WHERE id = ? AND school_id = ?')
      .run(teacherId, schoolId);
    if (result.changes === 0) {
      res.status(404).json({ error: 'Professor não encontrado.' });
      return;
    }
    res.json({ ok: true });
  },
);

// --- Allocations Routes (Lotação) ---

app.put(
  '/api/schools/:schoolId/allocations',
  requireSchoolAccess,
  (req: AuthedRequest, res: Response) => {
    const schoolId = asTrimmedString(req.params.schoolId);
    const body = (req.body || {}) as Record<string, unknown>;
    const classId = asTrimmedString(body.classId);
    const subjectId = asTrimmedString(body.subjectId);
    const teacherId = asTrimmedString(body.teacherId);

    if (!classId || !subjectId || !teacherId) {
      res.status(400).json({ error: 'Dados incompletos para realizar a lotação.' });
      return;
    }

    const schoolClass = db
      .prepare('SELECT * FROM classes WHERE id = ? AND school_id = ?')
      .get(classId, schoolId) as ClassRow | undefined;
    if (!schoolClass) {
      res.status(404).json({ error: 'Turma não encontrada.' });
      return;
    }
    if (!parseSubjectIds(schoolClass.subject_ids).includes(subjectId)) {
      res.status(400).json({ error: 'Esta disciplina não pertence à turma selecionada.' });
      return;
    }

    const subject = db
      .prepare('SELECT * FROM subjects WHERE id = ? AND school_id = ?')
      .get(subjectId, schoolId) as SubjectRow | undefined;
    if (!subject) {
      res.status(404).json({ error: 'Disciplina não encontrada.' });
      return;
    }

    const teacher = db
      .prepare('SELECT * FROM teachers WHERE id = ? AND school_id = ?')
      .get(teacherId, schoolId) as TeacherRow | undefined;
    if (!teacher) {
      res.status(404).json({ error: 'Professor não encontrado.' });
      return;
    }

    const allocationId = `${classId}__${subjectId}`;
    const otherSumRow = db
      .prepare(
        'SELECT COALESCE(SUM(workload), 0) AS total FROM allocations WHERE school_id = ? AND teacher_id = ? AND id != ?',
      )
      .get(schoolId, teacherId, allocationId) as { total: number };
    const alreadyAllocated = round2(Number(otherSumRow.total));
    const subjectWorkload = round2(Number(subject.workload));
    const projected = round2(alreadyAllocated + subjectWorkload);
    const limit = round2(Number(teacher.regencia_hours));

    if (projected > limit + 0.001) {
      const available = Math.max(0, round2(limit - alreadyAllocated));
      res.status(409).json({
        error: `Lotação bloqueada: ${teacher.full_name} possui saldo de ${available}h na regência (limite ${limit}h), insuficiente para ${subject.name} (${subjectWorkload}h).`,
      });
      return;
    }

    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO allocations (id, school_id, class_id, subject_id, teacher_id, workload, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         teacher_id = excluded.teacher_id,
         workload = excluded.workload,
         updated_at = excluded.updated_at`,
    ).run(allocationId, schoolId, classId, subjectId, teacherId, subjectWorkload, now, now);

    res.json({ ok: true });
  },
);

app.delete(
  '/api/schools/:schoolId/allocations/:allocationId',
  requireSchoolAccess,
  (req: AuthedRequest, res: Response) => {
    const schoolId = asTrimmedString(req.params.schoolId);
    const allocationId = asTrimmedString(req.params.allocationId);

    const result = db
      .prepare('DELETE FROM allocations WHERE id = ? AND school_id = ?')
      .run(allocationId, schoolId);
    if (result.changes === 0) {
      res.status(404).json({ error: 'Lotação não encontrada.' });
      return;
    }
    res.json({ ok: true });
  },
);

// --- API 404 & Error Handler ---

app.use('/api', (_req: Request, res: Response) => {
  res.status(404).json({ error: 'Rota de API não encontrada.' });
});

app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  console.error('Unhandled server error:', err);
  res.status(500).json({ error: 'Erro interno ao processar a solicitação.' });
});

// --- Frontend Serving (Vite Dev Middleware or Static Dist) ---

async function startServer(): Promise<void> {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SigeEscolar server listening on http://0.0.0.0:${PORT} (SQLite: ${DB_PATH})`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
