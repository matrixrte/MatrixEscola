export type SubjectCategory = 'Base Comum' | 'Diversificada' | 'Flexível';

export const SUBJECT_CATEGORIES: readonly SubjectCategory[] = [
  'Base Comum',
  'Diversificada',
  'Flexível',
];

export type TeacherStatus =
  | 'Efetivo'
  | 'Temporário'
  | 'Substituto'
  | 'Afastado'
  | 'Licença';

export const TEACHER_STATUSES: readonly TeacherStatus[] = [
  'Efetivo',
  'Temporário',
  'Substituto',
  'Afastado',
  'Licença',
];

export const UF_OPTIONS = [
  { code: 'AC', name: 'Acre' },
  { code: 'AL', name: 'Alagoas' },
  { code: 'AP', name: 'Amapá' },
  { code: 'AM', name: 'Amazonas' },
  { code: 'BA', name: 'Bahia' },
  { code: 'CE', name: 'Ceará' },
  { code: 'DF', name: 'Distrito Federal' },
  { code: 'ES', name: 'Espírito Santo' },
  { code: 'GO', name: 'Goiás' },
  { code: 'MA', name: 'Maranhão' },
  { code: 'MT', name: 'Mato Grosso' },
  { code: 'MS', name: 'Mato Grosso do Sul' },
  { code: 'MG', name: 'Minas Gerais' },
  { code: 'PA', name: 'Pará' },
  { code: 'PB', name: 'Paraíba' },
  { code: 'PR', name: 'Paraná' },
  { code: 'PE', name: 'Pernambuco' },
  { code: 'PI', name: 'Piauí' },
  { code: 'RJ', name: 'Rio de Janeiro' },
  { code: 'RN', name: 'Rio Grande do Norte' },
  { code: 'RS', name: 'Rio Grande do Sul' },
  { code: 'RO', name: 'Rondônia' },
  { code: 'RR', name: 'Roraima' },
  { code: 'SC', name: 'Santa Catarina' },
  { code: 'SP', name: 'São Paulo' },
  { code: 'SE', name: 'Sergipe' },
  { code: 'TO', name: 'Tocantins' },
] as const;

export const VALIDATION_RULES = {
  idPattern: /^[a-zA-Z0-9_-]+$/,
  emailPattern: /^[^@\s]+@[^@\s]+\.[^@\s]+$/,
  statePattern: /^[A-Z]{2}$/,
  inepPattern: /^[0-9]{8,12}$/,
  accessCodePattern: /^[A-Z0-9_-]+$/,
  superCodePattern: /^[a-zA-Z0-9_-]+$/,
  cpfPattern: /^[0-9.-]+$/,
  phonePattern: /^[0-9()+\-\s]+$/,
  datePattern: /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/,
  maxSubjectsPerClass: 40,
};

export interface School {
  id: string;
  directorName: string;
  schoolName: string;
  city: string;
  state: string;
  inep: string;
  directorEmail: string;
  accessCode: string;
  active: boolean;
  createdBy: string;
}

export interface Subject {
  id: string;
  schoolId: string;
  name: string;
  workload: number;
  category: SubjectCategory;
}

export interface SchoolClass {
  id: string;
  schoolId: string;
  name: string;
  totalWorkload: number;
  subjectIds: string[];
}

export interface Teacher {
  id: string;
  schoolId: string;
  fullName: string;
  cpf: string;
  regenciaHours: number;
  planejamentoHours: number;
  totalHours: number;
  areaAtuacao: string;
  situacao: TeacherStatus;
  telefone: string;
  dataEntrada: string;
}

export interface Allocation {
  id: string;
  schoolId: string;
  classId: string;
  subjectId: string;
  teacherId: string;
  workload: number;
}

export type ActiveSession =
  | { role: 'superadmin' }
  | { role: 'director'; school: School; viaSuperAdmin?: boolean };
