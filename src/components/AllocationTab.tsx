import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ClipboardCheck,
  Search,
  UserCheck,
  UserMinus,
  UserPlus,
  X,
} from 'lucide-react';
import {
  assignTeacherToSlot,
  getTeacherAllocatedRegencia,
  removeAllocation,
} from '../services/apiService';
import type { Allocation, SchoolClass, Subject, Teacher } from '../types';
import { extractFriendlyError, formatHours } from '../utils/formatters';

interface AllocationTabProps {
  schoolId: string;
  classes: SchoolClass[];
  subjects: Subject[];
  teachers: Teacher[];
  allocations: Allocation[];
  onRefresh: () => Promise<void>;
}

export function AllocationTab({
  schoolId,
  classes,
  subjects,
  teachers,
  allocations,
  onRefresh,
}: AllocationTabProps) {
  const [selectedClassId, setSelectedClassId] = useState<string | null>(null);
  const [pickerSubject, setPickerSubject] = useState<Subject | null>(null);
  const [teacherSearch, setTeacherSearch] = useState('');
  const [onlyAvailable, setOnlyAvailable] = useState(false);
  const [working, setWorking] = useState(false);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);

  const subjectMap = useMemo(() => new Map(subjects.map((s) => [s.id, s])), [subjects]);
  const teacherMap = useMemo(() => new Map(teachers.map((t) => [t.id, t])), [teachers]);

  const selectedClass = useMemo(
    () => classes.find((c) => c.id === selectedClassId) ?? null,
    [classes, selectedClassId],
  );

  const selectedClassSubjects = useMemo(() => {
    if (!selectedClass) return [];
    return selectedClass.subjectIds
      .map((id) => subjectMap.get(id))
      .filter((s): s is Subject => Boolean(s));
  }, [selectedClass, subjectMap]);

  const openTeacherPicker = (subject: Subject) => {
    setPickerSubject(subject);
    setTeacherSearch('');
    setOnlyAvailable(false);
    setFeedbackError(null);
  };

  const handleAssignTeacher = async (teacher: Teacher) => {
    if (!selectedClass || !pickerSubject) return;
    setWorking(true);
    setFeedbackError(null);
    try {
      await assignTeacherToSlot(schoolId, selectedClass.id, pickerSubject, teacher, allocations);
      await onRefresh();
      setPickerSubject(null);
    } catch (err) {
      setFeedbackError(extractFriendlyError(err, 'Não foi possível concluir a lotação.'));
    } finally {
      setWorking(false);
    }
  };

  const handleRemoveAllocation = async (classId: string, subjectId: string) => {
    const allocationId = `${classId}__${subjectId}`;
    setWorking(true);
    setFeedbackError(null);
    try {
      await removeAllocation(schoolId, allocationId);
      await onRefresh();
    } catch (err) {
      setFeedbackError(extractFriendlyError(err, 'Erro ao remover lotação.'));
    } finally {
      setWorking(false);
    }
  };

  // Teachers list evaluated against the currently opened subject slot
  const pickerTeacherRows = useMemo(() => {
    if (!selectedClass || !pickerSubject) return [];
    const currentSlotId = `${selectedClass.id}__${pickerSubject.id}`;
    const currentSlotAllocation = allocations.find((a) => a.id === currentSlotId);
    const q = teacherSearch.trim().toLowerCase();

    return teachers
      .map((teacher) => {
        const allocatedOther = getTeacherAllocatedRegencia(teacher.id, allocations, currentSlotId);
        const remaining = Math.max(0, Math.round((teacher.regenciaHours - allocatedOther) * 100) / 100);
        const projected = Math.round((allocatedOther + pickerSubject.workload) * 100) / 100;
        const canFit = projected <= teacher.regenciaHours;
        const isCurrent = currentSlotAllocation?.teacherId === teacher.id;
        return {
          teacher,
          allocatedOther,
          remaining,
          projected,
          canFit,
          isCurrent,
        };
      })
      .filter((row) => {
        if (onlyAvailable && !row.canFit) return false;
        if (!q) return true;
        return (
          row.teacher.fullName.toLowerCase().includes(q) ||
          row.teacher.areaAtuacao.toLowerCase().includes(q) ||
          row.teacher.cpf.includes(q)
        );
      })
      .sort((a, b) => {
        if (a.isCurrent !== b.isCurrent) return a.isCurrent ? -1 : 1;
        if (a.canFit !== b.canFit) return a.canFit ? -1 : 1;
        return b.remaining - a.remaining;
      });
  }, [selectedClass, pickerSubject, teachers, allocations, teacherSearch, onlyAvailable]);

  // Empty state if no classes exist yet
  if (classes.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-lg p-12 text-center">
        <ClipboardCheck className="w-8 h-8 text-slate-300 mx-auto mb-3" />
        <h3 className="text-base font-semibold text-slate-900">
          Nenhuma turma disponível para lotação
        </h3>
        <p className="mt-1 text-sm text-slate-500 max-w-md mx-auto">
          Cadastre primeiro as disciplinas, turmas e professores para realizar a lotação docente respeitando o limite de regência.
        </p>
      </div>
    );
  }

  // Class Detail View (All subjects of the selected class)
  if (selectedClass) {
    const classAllocs = allocations.filter((a) => a.classId === selectedClass.id);
    const allocatedSubjectsCount = selectedClassSubjects.filter((s) =>
      classAllocs.some((a) => a.subjectId === s.id),
    ).length;
    const allocatedHours = selectedClassSubjects.reduce((sum, s) => {
      const exists = classAllocs.some((a) => a.subjectId === s.id);
      return sum + (exists ? s.workload : 0);
    }, 0);

    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                setSelectedClassId(null);
                setFeedbackError(null);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              <ArrowLeft className="w-4 h-4" />
              Todas as Turmas
            </button>
            <div>
              <h2 className="text-lg font-bold text-slate-900">{selectedClass.name}</h2>
              <div className="text-xs text-slate-500 font-mono-num">
                {allocatedSubjectsCount}/{selectedClassSubjects.length} disciplinas lotadas ·{' '}
                {formatHours(allocatedHours)} / {formatHours(selectedClass.totalWorkload)}
              </div>
            </div>
          </div>

          <div className="text-xs font-medium text-slate-600">
            Regra ativa: alocação limitada exclusivamente à carga horária de regência.
          </div>
        </div>

        {feedbackError && (
          <div className="p-4 bg-red-50 border border-red-200 rounded-md text-sm text-red-800 flex items-start justify-between gap-4">
            <span>{feedbackError}</span>
            <button
              type="button"
              onClick={() => setFeedbackError(null)}
              className="text-red-700 hover:text-red-900 shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Disciplina</th>
                  <th className="py-3 px-4">Parte Curricular</th>
                  <th className="py-3 px-4 text-right">Carga Horária</th>
                  <th className="py-3 px-4">Professor Lotado</th>
                  <th className="py-3 px-4 text-right">Uso da Regência</th>
                  <th className="py-3 px-4 text-right">Ação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {selectedClassSubjects.map((subject) => {
                  const alloc = classAllocs.find((a) => a.subjectId === subject.id);
                  const teacher = alloc ? teacherMap.get(alloc.teacherId) : undefined;
                  const teacherUsed = teacher
                    ? getTeacherAllocatedRegencia(teacher.id, allocations)
                    : 0;

                  return (
                    <tr key={subject.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3.5 px-4 font-semibold text-slate-900">{subject.name}</td>
                      <td className="py-3.5 px-4 text-slate-600">{subject.category}</td>
                      <td className="py-3.5 px-4 text-right font-mono-num font-semibold text-slate-900">
                        {formatHours(subject.workload)}
                      </td>
                      <td className="py-3.5 px-4">
                        {teacher ? (
                          <div>
                            <div className="font-semibold text-slate-900">{teacher.fullName}</div>
                            <div className="text-xs text-slate-500">
                              {teacher.areaAtuacao} · {teacher.situacao}
                            </div>
                          </div>
                        ) : (
                          <span className="text-xs font-medium text-amber-700">
                            Aguardando lotação
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono-num text-xs">
                        {teacher ? (
                          <div>
                            <span className="font-semibold text-slate-900">
                              {formatHours(teacherUsed)} / {formatHours(teacher.regenciaHours)}
                            </span>
                            <div className="text-slate-500">
                              Saldo: {formatHours(Math.max(0, teacher.regenciaHours - teacherUsed))}
                            </div>
                          </div>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            disabled={working}
                            onClick={() => openTeacherPicker(subject)}
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                              teacher
                                ? 'text-slate-700 bg-white border border-slate-300 hover:bg-slate-50'
                                : 'text-white bg-blue-700 hover:bg-blue-800'
                            }`}
                          >
                            {teacher ? (
                              <>
                                <UserCheck className="w-3.5 h-3.5" />
                                Alterar Professor
                              </>
                            ) : (
                              <>
                                <UserPlus className="w-3.5 h-3.5" />
                                Selecionar Professor
                              </>
                            )}
                          </button>
                          {teacher && (
                            <button
                              type="button"
                              disabled={working}
                              onClick={() =>
                                void handleRemoveAllocation(selectedClass.id, subject.id)
                              }
                              title="Remover professor desta disciplina"
                              className="p-1.5 text-slate-400 hover:text-red-700 hover:bg-red-50 rounded transition-colors"
                            >
                              <UserMinus className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Teacher Selection Modal */}
        {pickerSubject && (
          <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
            <div className="w-full max-w-3xl max-h-[88vh] flex flex-col bg-white border border-slate-200 rounded-lg overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-4 shrink-0">
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Selecionar Professor — {pickerSubject.name}
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-600">
                    Turma: <span className="font-semibold text-slate-900">{selectedClass.name}</span>{' '}
                    · {pickerSubject.category} · Carga exigida na regência:{' '}
                    <span className="font-mono-num font-bold text-blue-700">
                      {formatHours(pickerSubject.workload)}
                    </span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setPickerSubject(null)}
                  className="p-1 text-slate-400 hover:text-slate-700 rounded"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Search & Availability Filter */}
              <div className="px-6 py-3 bg-slate-50 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={teacherSearch}
                    onChange={(e) => setTeacherSearch(e.target.value)}
                    placeholder="Buscar professor por nome, área ou CPF..."
                    className="w-full pl-9 pr-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-700"
                  />
                </div>
                <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 whitespace-nowrap cursor-pointer">
                  <input
                    type="checkbox"
                    checked={onlyAvailable}
                    onChange={(e) => setOnlyAvailable(e.target.checked)}
                    className="w-4 h-4 rounded border-slate-300 text-blue-700 focus:ring-blue-700"
                  />
                  Mostrar apenas com saldo suficiente
                </label>
              </div>

              {feedbackError && (
                <div className="mx-6 mt-4 p-3 bg-red-50 border border-red-200 rounded-md text-xs text-red-800">
                  {feedbackError}
                </div>
              )}

              {/* Teacher Roster */}
              <div className="flex-1 overflow-y-auto divide-y divide-slate-200">
                {teachers.length === 0 ? (
                  <div className="p-10 text-center text-sm text-slate-500">
                    Nenhum professor cadastrado na escola. Cadastre docentes na aba Professores.
                  </div>
                ) : pickerTeacherRows.length === 0 ? (
                  <div className="p-10 text-center text-sm text-slate-500">
                    Nenhum professor encontrado com os filtros aplicados.
                  </div>
                ) : (
                  pickerTeacherRows.map(
                    ({ teacher, allocatedOther, remaining, projected, canFit, isCurrent }) => {
                      const pct =
                        teacher.regenciaHours > 0
                          ? Math.min(100, (allocatedOther / teacher.regenciaHours) * 100)
                          : 100;
                      const isAway =
                        teacher.situacao === 'Afastado' || teacher.situacao === 'Licença';

                      return (
                        <div
                          key={teacher.id}
                          className={`px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                            !canFit ? 'bg-slate-50/80' : 'hover:bg-slate-50/70'
                          }`}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-semibold text-sm text-slate-900">
                                {teacher.fullName}
                              </span>
                              <span className="text-xs text-slate-500">
                                · {teacher.areaAtuacao} · {teacher.situacao}
                              </span>
                              {isCurrent && (
                                <span className="text-xs font-semibold text-blue-700">
                                  · Lotado atualmente neste componente
                                </span>
                              )}
                            </div>

                            <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-1 text-xs font-mono-num text-slate-600">
                              <span>
                                Regência usada:{' '}
                                <strong className="text-slate-900">
                                  {formatHours(allocatedOther)} / {formatHours(teacher.regenciaHours)}
                                </strong>
                              </span>
                              <span>
                                Saldo regência:{' '}
                                <strong className={canFit ? 'text-emerald-700' : 'text-red-700'}>
                                  {formatHours(remaining)}
                                </strong>
                              </span>
                              <span>
                                Planejamento: {formatHours(teacher.planejamentoHours)} (Total:{' '}
                                {formatHours(teacher.totalHours)})
                              </span>
                            </div>

                            <div className="mt-2 max-w-sm h-1.5 bg-slate-200 rounded-full overflow-hidden">
                              <div
                                className={`h-full ${canFit ? 'bg-blue-700' : 'bg-red-600'}`}
                                style={{ width: `${pct}%` }}
                              />
                            </div>

                            {!canFit ? (
                              <div className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-red-700">
                                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                                Excede limite de regência: ficaria com {formatHours(projected)} (máx.{' '}
                                {formatHours(teacher.regenciaHours)}).
                              </div>
                            ) : (
                              <div className="mt-1.5 text-xs text-slate-500">
                                Após lotar esta disciplina: {formatHours(projected)} /{' '}
                                {formatHours(teacher.regenciaHours)} de regência
                                {isAway ? ' · Atenção: docente em afastamento/licença.' : ''}
                              </div>
                            )}
                          </div>

                          <div className="shrink-0">
                            <button
                              type="button"
                              disabled={!canFit || working}
                              onClick={() => void handleAssignTeacher(teacher)}
                              className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                                !canFit
                                  ? 'bg-slate-200 text-slate-500 cursor-not-allowed'
                                  : isCurrent
                                    ? 'bg-slate-900 text-white hover:bg-slate-800'
                                    : 'bg-blue-700 text-white hover:bg-blue-800'
                              }`}
                            >
                              {!canFit
                                ? 'Limite Excedido'
                                : isCurrent
                                  ? 'Manter Professor'
                                  : 'Lotar Professor'}
                            </button>
                          </div>
                        </div>
                      );
                    },
                  )
                )}
              </div>

              <div className="px-6 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-end shrink-0">
                <button
                  type="button"
                  onClick={() => setPickerSubject(null)}
                  className="px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50"
                >
                  Fechar
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // Class Cards / Table Overview to Open a Class for Allocation
  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-bold text-slate-900">
            Selecione uma Turma para Realizar a Lotação
          </h2>
          <p className="text-xs text-slate-600 mt-0.5">
            Ao abrir uma turma, todas as disciplinas cadastradas aparecerão com opção de escolher o professor dentro do limite de regência.
          </p>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4">Turma</th>
                <th className="py-3 px-4 text-right">Disciplinas Lotadas</th>
                <th className="py-3 px-4 text-right">Carga Horária Lotada</th>
                <th className="py-3 px-4">Progresso</th>
                <th className="py-3 px-4">Situação</th>
                <th className="py-3 px-4 text-right">Ação</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-sm">
              {classes.map((cls) => {
                const classSubjects = cls.subjectIds
                  .map((id) => subjectMap.get(id))
                  .filter((s): s is Subject => Boolean(s));
                const classAllocs = allocations.filter((a) => a.classId === cls.id);
                const doneCount = classSubjects.filter((s) =>
                  classAllocs.some((a) => a.subjectId === s.id),
                ).length;
                const doneHours = classSubjects.reduce(
                  (sum, s) =>
                    sum + (classAllocs.some((a) => a.subjectId === s.id) ? s.workload : 0),
                  0,
                );
                const pct =
                  classSubjects.length > 0
                    ? Math.round((doneCount / classSubjects.length) * 100)
                    : 0;
                const complete = classSubjects.length > 0 && doneCount === classSubjects.length;

                return (
                  <tr
                    key={cls.id}
                    onClick={() => setSelectedClassId(cls.id)}
                    className="hover:bg-slate-50 cursor-pointer transition-colors"
                  >
                    <td className="py-4 px-4 font-semibold text-slate-900">{cls.name}</td>
                    <td className="py-4 px-4 text-right font-mono-num text-slate-700">
                      {doneCount} / {classSubjects.length}
                    </td>
                    <td className="py-4 px-4 text-right font-mono-num text-slate-900 font-semibold">
                      {formatHours(doneHours)} / {formatHours(cls.totalWorkload)}
                    </td>
                    <td className="py-4 px-4 w-44">
                      <div className="flex items-center gap-2.5">
                        <div className="flex-1 h-2 bg-slate-200 rounded-full overflow-hidden">
                          <div
                            className={`h-full ${complete ? 'bg-emerald-600' : 'bg-blue-700'}`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <span className="font-mono-num text-xs text-slate-600 w-9 text-right">
                          {pct}%
                        </span>
                      </div>
                    </td>
                    <td className="py-4 px-4 whitespace-nowrap">
                      {complete ? (
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Completa
                        </span>
                      ) : (
                        <span className="text-xs font-semibold text-amber-700">
                          {classSubjects.length - doneCount} pendente
                          {classSubjects.length - doneCount === 1 ? '' : 's'}
                        </span>
                      )}
                    </td>
                    <td className="py-4 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedClassId(cls.id);
                        }}
                        className="px-3 py-1.5 text-xs font-semibold text-white bg-blue-700 rounded-md hover:bg-blue-800 transition-colors"
                      >
                        Abrir Lotação
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
