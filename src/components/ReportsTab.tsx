import React, { useMemo, useState } from 'react';
import { BookOpen, FileDown, Layers, Users } from 'lucide-react';
import { getTeacherAllocatedRegencia } from '../services/apiService';
import type { Allocation, School, SchoolClass, Subject, Teacher } from '../types';
import { formatDateBr, formatHours } from '../utils/formatters';
import {
  exportClassesReportPdf,
  exportSubjectsReportPdf,
  exportTeachersReportPdf,
} from '../utils/pdfReports';

interface ReportsTabProps {
  school: School;
  subjects: Subject[];
  classes: SchoolClass[];
  teachers: Teacher[];
  allocations: Allocation[];
}

type QueryMode = 'teacher' | 'class' | 'subject';

export function ReportsTab({
  school,
  subjects,
  classes,
  teachers,
  allocations,
}: ReportsTabProps) {
  const [mode, setMode] = useState<QueryMode>('teacher');
  const [selectedTeacherId, setSelectedTeacherId] = useState<string>('all');
  const [selectedClassId, setSelectedClassId] = useState<string>('all');
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>('all');

  const classMap = useMemo(() => new Map(classes.map((c) => [c.id, c])), [classes]);
  const subjectMap = useMemo(() => new Map(subjects.map((s) => [s.id, s])), [subjects]);
  const teacherMap = useMemo(() => new Map(teachers.map((t) => [t.id, t])), [teachers]);

  const handleExportPdf = () => {
    if (mode === 'teacher') {
      exportTeachersReportPdf(
        school,
        teachers,
        classes,
        subjects,
        allocations,
        selectedTeacherId,
      );
    } else if (mode === 'class') {
      exportClassesReportPdf(
        school,
        classes,
        subjects,
        teachers,
        allocations,
        selectedClassId,
      );
    } else {
      exportSubjectsReportPdf(
        school,
        subjects,
        classes,
        teachers,
        allocations,
        selectedSubjectId,
      );
    }
  };

  const visibleTeachers = useMemo(
    () =>
      selectedTeacherId === 'all'
        ? teachers
        : teachers.filter((t) => t.id === selectedTeacherId),
    [teachers, selectedTeacherId],
  );

  const visibleClasses = useMemo(
    () =>
      selectedClassId === 'all'
        ? classes
        : classes.filter((c) => c.id === selectedClassId),
    [classes, selectedClassId],
  );

  const visibleSubjects = useMemo(
    () =>
      selectedSubjectId === 'all'
        ? subjects
        : subjects.filter((s) => s.id === selectedSubjectId),
    [subjects, selectedSubjectId],
  );

  return (
    <div className="space-y-6">
      {/* Mode Selector + Filter + PDF Action */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-white border border-slate-200 rounded-lg p-4">
        <div
          role="tablist"
          aria-label="Modo de consulta"
          className="flex items-center gap-1 p-1 bg-slate-100 rounded-md overflow-x-auto"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'teacher'}
            onClick={() => setMode('teacher')}
            className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded transition-colors whitespace-nowrap shrink-0 ${
              mode === 'teacher'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Users className="w-4 h-4" />
            Por Professor
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'class'}
            onClick={() => setMode('class')}
            className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded transition-colors whitespace-nowrap shrink-0 ${
              mode === 'class'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Layers className="w-4 h-4" />
            Por Turma
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'subject'}
            onClick={() => setMode('subject')}
            className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded transition-colors whitespace-nowrap shrink-0 ${
              mode === 'subject'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <BookOpen className="w-4 h-4" />
            Por Disciplina
          </button>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-3">
          {mode === 'teacher' && (
            <select
              value={selectedTeacherId}
              onChange={(e) => setSelectedTeacherId(e.target.value)}
              className="px-3 py-2 text-xs font-medium bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-700"
            >
              <option value="all">Todos os professores ({teachers.length})</option>
              {teachers.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.fullName}
                </option>
              ))}
            </select>
          )}

          {mode === 'class' && (
            <select
              value={selectedClassId}
              onChange={(e) => setSelectedClassId(e.target.value)}
              className="px-3 py-2 text-xs font-medium bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-700"
            >
              <option value="all">Todas as turmas ({classes.length})</option>
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          )}

          {mode === 'subject' && (
            <select
              value={selectedSubjectId}
              onChange={(e) => setSelectedSubjectId(e.target.value)}
              className="px-3 py-2 text-xs font-medium bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-700"
            >
              <option value="all">Todas as disciplinas ({subjects.length})</option>
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.category})
                </option>
              ))}
            </select>
          )}

          <button
            type="button"
            onClick={handleExportPdf}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-md hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
          >
            <FileDown className="w-4 h-4" />
            Exportar Relatório PDF
          </button>
        </div>
      </div>

      {/* Mode 1: Por Professor */}
      {mode === 'teacher' && (
        <div className="space-y-4">
          {visibleTeachers.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-lg p-12 text-center text-sm text-slate-500">
              Nenhum professor cadastrado para consulta.
            </div>
          ) : (
            visibleTeachers.map((teacher) => {
              const teacherAllocs = allocations
                .filter((a) => a.teacherId === teacher.id)
                .map((a) => ({
                  alloc: a,
                  cls: classMap.get(a.classId),
                  sub: subjectMap.get(a.subjectId),
                }))
                .sort((a, b) => (a.cls?.name ?? '').localeCompare(b.cls?.name ?? ''));
              const usedRegencia = getTeacherAllocatedRegencia(teacher.id, allocations);
              const saldo = Math.max(0, Math.round((teacher.regenciaHours - usedRegencia) * 100) / 100);

              return (
                <section
                  key={teacher.id}
                  className="bg-white border border-slate-200 rounded-lg overflow-hidden"
                >
                  <div className="px-6 py-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                    <div>
                      <h3 className="text-base font-bold text-slate-900">{teacher.fullName}</h3>
                      <div className="mt-0.5 text-xs text-slate-500">
                        <span className="font-mono-num">{teacher.cpf}</span> · {teacher.areaAtuacao}{' '}
                        · {teacher.situacao} · {teacher.telefone} · Entrada:{' '}
                        <span className="font-mono-num">{formatDateBr(teacher.dataEntrada)}</span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs font-mono-num">
                      <div>
                        <span className="text-slate-500">Regência: </span>
                        <strong className="text-slate-900">
                          {formatHours(usedRegencia)} / {formatHours(teacher.regenciaHours)}
                        </strong>
                      </div>
                      <div>
                        <span className="text-slate-500">Saldo: </span>
                        <strong className={saldo === 0 ? 'text-emerald-700' : 'text-blue-700'}>
                          {formatHours(saldo)}
                        </strong>
                      </div>
                      <div>
                        <span className="text-slate-500">Planej.: </span>
                        <strong className="text-slate-700">
                          {formatHours(teacher.planejamentoHours)}
                        </strong>
                      </div>
                      <div>
                        <span className="text-slate-500">Total: </span>
                        <strong className="text-slate-900">
                          {formatHours(teacher.totalHours)}
                        </strong>
                      </div>
                    </div>
                  </div>

                  {teacherAllocs.length === 0 ? (
                    <div className="px-6 py-5 text-xs text-slate-500">
                      Este professor ainda não possui turmas ou disciplinas lotadas.
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-sm">
                        <thead>
                          <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                            <th className="py-2.5 px-6">Turma</th>
                            <th className="py-2.5 px-6">Disciplina</th>
                            <th className="py-2.5 px-6">Parte Curricular</th>
                            <th className="py-2.5 px-6 text-right">Carga Horária</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200">
                          {teacherAllocs.map(({ alloc, cls, sub }) => (
                            <tr key={alloc.id}>
                              <td className="py-2.5 px-6 font-medium text-slate-900">
                                {cls?.name ?? '—'}
                              </td>
                              <td className="py-2.5 px-6 text-slate-800">{sub?.name ?? '—'}</td>
                              <td className="py-2.5 px-6 text-xs text-slate-600">
                                {sub?.category ?? '—'}
                              </td>
                              <td className="py-2.5 px-6 text-right font-mono-num font-semibold text-slate-900">
                                {formatHours(alloc.workload)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
              );
            })
          )}
        </div>
      )}

      {/* Mode 2: Por Turma */}
      {mode === 'class' && (
        <div className="space-y-4">
          {visibleClasses.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-lg p-12 text-center text-sm text-slate-500">
              Nenhuma turma cadastrada para consulta.
            </div>
          ) : (
            visibleClasses.map((cls) => {
              const classSubjects = cls.subjectIds
                .map((id) => subjectMap.get(id))
                .filter((s): s is Subject => Boolean(s));
              const classAllocs = allocations.filter((a) => a.classId === cls.id);
              const lotadas = classSubjects.filter((s) =>
                classAllocs.some((a) => a.subjectId === s.id),
              ).length;

              const baseHours = classSubjects
                .filter((s) => s.category === 'Base Comum')
                .reduce((acc, s) => acc + s.workload, 0);
              const divHours = classSubjects
                .filter((s) => s.category === 'Diversificada')
                .reduce((acc, s) => acc + s.workload, 0);
              const flexHours = classSubjects
                .filter((s) => s.category === 'Flexível')
                .reduce((acc, s) => acc + s.workload, 0);

              return (
                <section
                  key={cls.id}
                  className="bg-white border border-slate-200 rounded-lg overflow-hidden"
                >
                  <div className="px-6 py-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                    <div>
                      <h3 className="text-base font-bold text-slate-900">{cls.name}</h3>
                      <div className="mt-0.5 text-xs text-slate-500 font-mono-num">
                        Carga Total: {formatHours(cls.totalWorkload)} · Base Comum:{' '}
                        {formatHours(baseHours)} · Diversificada: {formatHours(divHours)} ·
                        Flexível: {formatHours(flexHours)}
                      </div>
                    </div>
                    <div
                      className={`text-xs font-semibold font-mono-num ${
                        lotadas === classSubjects.length ? 'text-emerald-700' : 'text-amber-700'
                      }`}
                    >
                      {lotadas}/{classSubjects.length} disciplinas lotadas
                    </div>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-sm">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                          <th className="py-2.5 px-6">Disciplina</th>
                          <th className="py-2.5 px-6">Parte Curricular</th>
                          <th className="py-2.5 px-6 text-right">Carga Horária</th>
                          <th className="py-2.5 px-6">Professor Lotado</th>
                          <th className="py-2.5 px-6">Situação</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {classSubjects.map((sub) => {
                          const alloc = classAllocs.find((a) => a.subjectId === sub.id);
                          const teacher = alloc ? teacherMap.get(alloc.teacherId) : undefined;
                          return (
                            <tr key={sub.id}>
                              <td className="py-2.5 px-6 font-medium text-slate-900">{sub.name}</td>
                              <td className="py-2.5 px-6 text-xs text-slate-600">{sub.category}</td>
                              <td className="py-2.5 px-6 text-right font-mono-num font-semibold text-slate-900">
                                {formatHours(sub.workload)}
                              </td>
                              <td className="py-2.5 px-6 text-slate-800">
                                {teacher ? teacher.fullName : '—'}
                              </td>
                              <td className="py-2.5 px-6 text-xs font-semibold">
                                {teacher ? (
                                  <span className="text-emerald-700">Lotada</span>
                                ) : (
                                  <span className="text-amber-700">Pendente</span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </section>
              );
            })
          )}
        </div>
      )}

      {/* Mode 3: Por Disciplina (Alinhamento Curricular) */}
      {mode === 'subject' && (
        <div className="space-y-4">
          {visibleSubjects.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-lg p-12 text-center text-sm text-slate-500">
              Nenhuma disciplina cadastrada para consulta de alinhamento curricular.
            </div>
          ) : (
            visibleSubjects.map((sub) => {
              const offeringClasses = classes.filter((c) => c.subjectIds.includes(sub.id));
              const totalOffered = offeringClasses.length * sub.workload;
              const allocatedHours = offeringClasses.reduce((sum, cls) => {
                const has = allocations.some(
                  (a) => a.classId === cls.id && a.subjectId === sub.id,
                );
                return sum + (has ? sub.workload : 0);
              }, 0);
              const pct =
                totalOffered > 0 ? Math.round((allocatedHours / totalOffered) * 100) : 0;

              return (
                <section
                  key={sub.id}
                  className="bg-white border border-slate-200 rounded-lg overflow-hidden"
                >
                  <div className="px-6 py-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                    <div>
                      <h3 className="text-base font-bold text-slate-900">{sub.name}</h3>
                      <div className="mt-0.5 text-xs text-slate-500">
                        {sub.category} · Carga unitária:{' '}
                        <span className="font-mono-num font-semibold text-slate-700">
                          {formatHours(sub.workload)}
                        </span>{' '}
                        · Ofertada em{' '}
                        <span className="font-mono-num font-semibold text-slate-700">
                          {offeringClasses.length}
                        </span>{' '}
                        {offeringClasses.length === 1 ? 'turma' : 'turmas'}
                      </div>
                    </div>

                    <div className="flex items-center gap-5 text-xs font-mono-num">
                      <span>
                        Ofertado: <strong className="text-slate-900">{formatHours(totalOffered)}</strong>
                      </span>
                      <span>
                        Lotado: <strong className="text-emerald-700">{formatHours(allocatedHours)}</strong>
                      </span>
                      <span
                        className={`font-semibold ${
                          pct === 100 && totalOffered > 0
                            ? 'text-emerald-700'
                            : totalOffered === 0
                              ? 'text-slate-500'
                              : 'text-amber-700'
                        }`}
                      >
                        Cobertura: {pct}%
                      </span>
                    </div>
                  </div>

                  {offeringClasses.length === 0 ? (
                    <div className="px-6 py-5 text-xs text-slate-500">
                      Disciplina ainda não vinculada a nenhuma turma.
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-sm">
                        <thead>
                          <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                            <th className="py-2.5 px-6">Turma</th>
                            <th className="py-2.5 px-6 text-right">Carga Horária</th>
                            <th className="py-2.5 px-6">Professor Responsável</th>
                            <th className="py-2.5 px-6">Situação</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200">
                          {offeringClasses.map((cls) => {
                            const alloc = allocations.find(
                              (a) => a.classId === cls.id && a.subjectId === sub.id,
                            );
                            const teacher = alloc ? teacherMap.get(alloc.teacherId) : undefined;
                            return (
                              <tr key={cls.id}>
                                <td className="py-2.5 px-6 font-medium text-slate-900">
                                  {cls.name}
                                </td>
                                <td className="py-2.5 px-6 text-right font-mono-num font-semibold text-slate-900">
                                  {formatHours(sub.workload)}
                                </td>
                                <td className="py-2.5 px-6 text-slate-800">
                                  {teacher ? teacher.fullName : '—'}
                                </td>
                                <td className="py-2.5 px-6 text-xs font-semibold">
                                  {teacher ? (
                                    <span className="text-emerald-700">Alinhada e lotada</span>
                                  ) : (
                                    <span className="text-amber-700">Sem professor</span>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
