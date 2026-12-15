import type {
  Allocation,
  School,
  SchoolClass,
  Subject,
  SubjectCategory,
  Teacher,
  TeacherStatus,
} from '../types';

// Session Bearer token kept strictly in JS memory (never localStorage/sessionStorage)
let authToken: string | null = null;

export function clearSessionToken(): void {
  authToken = null;
}

async function apiRequest<T>(url: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (authToken) {
    headers.set('Authorization', `Bearer ${authToken}`);
  }

  const response = await fetch(url, {
    ...options,
    headers,
  });

  const data = (await response.json().catch(() => ({}))) as { error?: string } & T;
  if (!response.ok) {
    throw new Error(data.error || 'Erro ao comunicar com o servidor.');
  }
  return data;
}

// --- Auth ---

export async function loginAsSuperAdmin(accessCode: string): Promise<void> {
  const res = await apiRequest<{ token: string; role: 'superadmin' }>('/api/auth/superadmin', {
    method: 'POST',
    body: JSON.stringify({ accessCode }),
  });
  authToken = res.token;
}

export async function loginAsDirector(accessCode: string): Promise<School> {
  const res = await apiRequest<{ token: string; role: 'director'; school: School }>(
    '/api/auth/director',
    {
      method: 'POST',
      body: JSON.stringify({ accessCode }),
    },
  );
  authToken = res.token;
  return res.school;
}

export async function updateSuperUserAccessCode(newCode: string): Promise<void> {
  await apiRequest<{ ok: boolean }>('/api/super/access-code', {
    method: 'PUT',
    body: JSON.stringify({ newCode }),
  });
}

// --- Schools CRUD (Super User) ---

export interface SchoolInput {
  directorName: string;
  schoolName: string;
  city: string;
  state: string;
  inep: string;
  directorEmail: string;
  accessCode: string;
  active: boolean;
}

export async function listAllSchools(): Promise<School[]> {
  const res = await apiRequest<{ schools: School[] }>('/api/super/schools');
  return res.schools;
}

export async function createSchool(input: SchoolInput): Promise<School> {
  const res = await apiRequest<{ school: School }>('/api/super/schools', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return res.school;
}

export async function updateSchool(existingSchool: School, input: SchoolInput): Promise<School> {
  const res = await apiRequest<{ school: School }>(
    `/api/super/schools/${encodeURIComponent(existingSchool.id)}`,
    {
      method: 'PUT',
      body: JSON.stringify(input),
    },
  );
  return res.school;
}

export async function deleteSchool(school: School): Promise<void> {
  await apiRequest<{ ok: boolean }>(`/api/super/schools/${encodeURIComponent(school.id)}`, {
    method: 'DELETE',
  });
}

// --- School Bundle ---

export interface SchoolBundle {
  subjects: Subject[];
  classes: SchoolClass[];
  teachers: Teacher[];
  allocations: Allocation[];
}

export async function loadSchoolBundle(schoolId: string): Promise<SchoolBundle> {
  return apiRequest<SchoolBundle>(`/api/schools/${encodeURIComponent(schoolId)}/bundle`);
}

// --- Subjects CRUD ---

export interface SubjectInput {
  name: string;
  workload: number;
  category: SubjectCategory;
}

export async function createSubject(schoolId: string, input: SubjectInput): Promise<Subject> {
  const res = await apiRequest<{ subject: Subject }>(
    `/api/schools/${encodeURIComponent(schoolId)}/subjects`,
    {
      method: 'POST',
      body: JSON.stringify(input),
    },
  );
  return res.subject;
}

export async function updateSubject(
  schoolId: string,
  subjectId: string,
  input: SubjectInput,
  _currentAllocations: Allocation[],
  _teachers: Teacher[],
): Promise<void> {
  await apiRequest<{ ok: boolean }>(
    `/api/schools/${encodeURIComponent(schoolId)}/subjects/${encodeURIComponent(subjectId)}`,
    {
      method: 'PUT',
      body: JSON.stringify(input),
    },
  );
}

export async function deleteSubject(
  schoolId: string,
  subjectId: string,
  _classes: SchoolClass[],
): Promise<void> {
  await apiRequest<{ ok: boolean }>(
    `/api/schools/${encodeURIComponent(schoolId)}/subjects/${encodeURIComponent(subjectId)}`,
    {
      method: 'DELETE',
    },
  );
}

// --- Classes CRUD ---

export interface ClassInput {
  name: string;
  totalWorkload: number;
  subjectIds: string[];
}

export async function createSchoolClass(
  schoolId: string,
  input: ClassInput,
  _subjects: Subject[],
): Promise<SchoolClass> {
  const res = await apiRequest<{ schoolClass: SchoolClass }>(
    `/api/schools/${encodeURIComponent(schoolId)}/classes`,
    {
      method: 'POST',
      body: JSON.stringify(input),
    },
  );
  return res.schoolClass;
}

export async function updateSchoolClass(
  schoolId: string,
  existingClass: SchoolClass,
  input: ClassInput,
  _subjects: Subject[],
  _allocations: Allocation[],
): Promise<void> {
  await apiRequest<{ ok: boolean }>(
    `/api/schools/${encodeURIComponent(schoolId)}/classes/${encodeURIComponent(existingClass.id)}`,
    {
      method: 'PUT',
      body: JSON.stringify(input),
    },
  );
}

export async function deleteSchoolClass(
  schoolId: string,
  classId: string,
  _allocations: Allocation[],
): Promise<void> {
  await apiRequest<{ ok: boolean }>(
    `/api/schools/${encodeURIComponent(schoolId)}/classes/${encodeURIComponent(classId)}`,
    {
      method: 'DELETE',
    },
  );
}

// --- Teachers CRUD ---

export interface TeacherInput {
  fullName: string;
  cpf: string;
  regenciaHours: number;
  planejamentoHours: number;
  areaAtuacao: string;
  situacao: TeacherStatus;
  telefone: string;
  dataEntrada: string;
}

export async function createTeacher(schoolId: string, input: TeacherInput): Promise<Teacher> {
  const res = await apiRequest<{ teacher: Teacher }>(
    `/api/schools/${encodeURIComponent(schoolId)}/teachers`,
    {
      method: 'POST',
      body: JSON.stringify(input),
    },
  );
  return res.teacher;
}

export async function updateTeacher(
  schoolId: string,
  teacherId: string,
  input: TeacherInput,
  _allocations: Allocation[],
): Promise<void> {
  await apiRequest<{ ok: boolean }>(
    `/api/schools/${encodeURIComponent(schoolId)}/teachers/${encodeURIComponent(teacherId)}`,
    {
      method: 'PUT',
      body: JSON.stringify(input),
    },
  );
}

export async function deleteTeacher(
  schoolId: string,
  teacherId: string,
  _allocations: Allocation[],
): Promise<void> {
  await apiRequest<{ ok: boolean }>(
    `/api/schools/${encodeURIComponent(schoolId)}/teachers/${encodeURIComponent(teacherId)}`,
    {
      method: 'DELETE',
    },
  );
}

// --- Allocations (Lotação) ---

export function getTeacherAllocatedRegencia(
  teacherId: string,
  allocations: Allocation[],
  excludeAllocationId?: string,
): number {
  return allocations
    .filter((a) => a.teacherId === teacherId && a.id !== excludeAllocationId)
    .reduce((sum, a) => sum + a.workload, 0);
}

export async function assignTeacherToSlot(
  schoolId: string,
  classId: string,
  subject: Subject,
  teacher: Teacher,
  allocations: Allocation[],
): Promise<void> {
  const allocationId = `${classId}__${subject.id}`;
  const alreadyAllocatedOtherSlots = getTeacherAllocatedRegencia(
    teacher.id,
    allocations,
    allocationId,
  );
  const projected = Math.round((alreadyAllocatedOtherSlots + subject.workload) * 100) / 100;

  if (projected > teacher.regenciaHours) {
    const available = Math.max(
      0,
      Math.round((teacher.regenciaHours - alreadyAllocatedOtherSlots) * 100) / 100,
    );
    throw new Error(
      `Lotação bloqueada: ${teacher.fullName} possui saldo de ${available}h na regência (limite ${teacher.regenciaHours}h), insuficiente para ${subject.name} (${subject.workload}h).`,
    );
  }

  await apiRequest<{ ok: boolean }>(`/api/schools/${encodeURIComponent(schoolId)}/allocations`, {
    method: 'PUT',
    body: JSON.stringify({
      classId,
      subjectId: subject.id,
      teacherId: teacher.id,
    }),
  });
}

export async function removeAllocation(schoolId: string, allocationId: string): Promise<void> {
  await apiRequest<{ ok: boolean }>(
    `/api/schools/${encodeURIComponent(schoolId)}/allocations/${encodeURIComponent(allocationId)}`,
    {
      method: 'DELETE',
    },
  );
}
