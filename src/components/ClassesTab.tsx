import React, { useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2, Edit2, Layers, Plus, Search, Trash2, X } from 'lucide-react';
import {
  createSchoolClass,
  deleteSchoolClass,
  updateSchoolClass,
} from '../services/apiService';
import {
  SUBJECT_CATEGORIES,
  type Allocation,
  type SchoolClass,
  type Subject,
  type SubjectCategory,
} from '../types';
import { extractFriendlyError, formatHours } from '../utils/formatters';

interface ClassesTabProps {
  schoolId: string;
  subjects: Subject[];
  classes: SchoolClass[];
  allocations: Allocation[];
  onRefresh: () => Promise<void>;
  triggerCreateSignal: number;
}

export function ClassesTab({
  schoolId,
  subjects,
  classes,
  allocations,
  onRefresh,
  triggerCreateSignal,
}: ClassesTabProps) {
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<SchoolClass | null>(null);

  // Form state
  const [name, setName] = useState('');
  const [totalWorkload, setTotalWorkload] = useState<number>(30);
  const [selectedSubjectIds, setSelectedSubjectIds] = useState<string[]>([]);
  const [subjectSearch, setSubjectSearch] = useState('');
  const [subjectCatFilter, setSubjectCatFilter] = useState<'all' | SubjectCategory>('all');

  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<SchoolClass | null>(null);
  const [deleting, setDeleting] = useState(false);

  const subjectMap = useMemo(() => new Map(subjects.map((s) => [s.id, s])), [subjects]);

  React.useEffect(() => {
    if (triggerCreateSignal > 0) {
      openCreate();
    }
  }, [triggerCreateSignal]);

  const openCreate = () => {
    setEditing(null);
    setName('');
    setTotalWorkload(30);
    setSelectedSubjectIds([]);
    setSubjectSearch('');
    setSubjectCatFilter('all');
    setFormError(null);
    setModalOpen(true);
  };

  const openEdit = (cls: SchoolClass) => {
    setEditing(cls);
    setName(cls.name);
    setTotalWorkload(cls.totalWorkload);
    setSelectedSubjectIds(cls.subjectIds.filter((id) => subjectMap.has(id)));
    setSubjectSearch('');
    setSubjectCatFilter('all');
    setFormError(null);
    setModalOpen(true);
  };

  const toggleSubject = (subjectId: string) => {
    setSelectedSubjectIds((prev) =>
      prev.includes(subjectId) ? prev.filter((id) => id !== subjectId) : [...prev, subjectId],
    );
  };

  const selectedSum = useMemo(
    () =>
      Math.round(
        selectedSubjectIds.reduce((sum, id) => sum + (subjectMap.get(id)?.workload ?? 0), 0) * 100,
      ) / 100,
    [selectedSubjectIds, subjectMap],
  );

  const diff = Math.round((totalWorkload - selectedSum) * 100) / 100;
  const isExactMatch = selectedSubjectIds.length > 0 && Math.abs(diff) < 0.001 && totalWorkload > 0;

  const filteredModalSubjects = useMemo(() => {
    const q = subjectSearch.trim().toLowerCase();
    return subjects.filter((s) => {
      if (subjectCatFilter !== 'all' && s.category !== subjectCatFilter) return false;
      if (!q) return true;
      return s.name.toLowerCase().includes(q);
    });
  }, [subjects, subjectSearch, subjectCatFilter]);

  const filteredClasses = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return classes;
    return classes.filter((c) => c.name.toLowerCase().includes(q));
  }, [classes, search]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!isExactMatch) {
      setFormError(
        `A soma das disciplinas (${formatHours(selectedSum)}) precisa bater exatamente com a carga horária da turma (${formatHours(totalWorkload)}).`,
      );
      return;
    }

    setSaving(true);
    try {
      const payload = {
        name,
        totalWorkload,
        subjectIds: selectedSubjectIds,
      };
      if (editing) {
        await updateSchoolClass(schoolId, editing, payload, subjects, allocations);
      } else {
        await createSchoolClass(schoolId, payload, subjects);
      }
      await onRefresh();
      setModalOpen(false);
    } catch (err) {
      setFormError(extractFriendlyError(err, 'Erro ao salvar turma.'));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteSchoolClass(schoolId, deleteTarget.id, allocations);
      await onRefresh();
      setDeleteTarget(null);
    } catch (err) {
      setFormError(extractFriendlyError(err, 'Erro ao excluir turma.'));
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar turma..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-700"
          />
        </div>
        <div className="text-xs text-slate-500 font-mono-num">
          {classes.length} {classes.length === 1 ? 'turma cadastrada' : 'turmas cadastradas'}
        </div>
      </div>

      {/* Table */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        {filteredClasses.length === 0 ? (
          <div className="p-12 text-center">
            <Layers className="w-8 h-8 text-slate-300 mx-auto mb-3" />
            <h3 className="text-base font-semibold text-slate-900">
              {classes.length === 0 ? 'Nenhuma turma cadastrada' : 'Nenhuma turma encontrada'}
            </h3>
            <p className="mt-1 text-sm text-slate-500 max-w-md mx-auto">
              {subjects.length === 0
                ? 'Cadastre primeiro as disciplinas na aba Disciplinas para montar a grade horária das turmas.'
                : 'Crie uma turma definindo a carga horária total e selecionando disciplinas cuja soma feche exatamente o total.'}
            </p>
            {subjects.length > 0 && classes.length === 0 && (
              <button
                type="button"
                onClick={openCreate}
                className="mt-5 inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-md hover:bg-blue-800"
              >
                <Plus className="w-4 h-4" />
                Cadastrar Primeira Turma
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Turma</th>
                  <th className="py-3 px-4">Disciplinas da Grade</th>
                  <th className="py-3 px-4 text-right">Carga da Turma</th>
                  <th className="py-3 px-4 text-right">Soma Disciplinas</th>
                  <th className="py-3 px-4">Conferência</th>
                  <th className="py-3 px-4 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {filteredClasses.map((cls) => {
                  const classSubjects = cls.subjectIds
                    .map((id) => subjectMap.get(id))
                    .filter((s): s is Subject => Boolean(s));
                  const sum =
                    Math.round(classSubjects.reduce((acc, s) => acc + s.workload, 0) * 100) / 100;
                  const aligned = Math.abs(sum - cls.totalWorkload) < 0.001;

                  return (
                    <tr key={cls.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3.5 px-4 font-semibold text-slate-900 whitespace-nowrap">
                        {cls.name}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-600 max-w-md">
                        <span className="font-semibold text-slate-900 font-mono-num">
                          {classSubjects.length}
                        </span>{' '}
                        {classSubjects.length === 1 ? 'disciplina' : 'disciplinas'}
                        {classSubjects.length > 0 && (
                          <span className="text-slate-500">
                            {' · '}
                            {classSubjects.map((s) => s.name).join(', ')}
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono-num font-semibold text-slate-900 whitespace-nowrap">
                        {formatHours(cls.totalWorkload)}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono-num text-slate-700 whitespace-nowrap">
                        {formatHours(sum)}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        {aligned ? (
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Fechada
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700">
                            <AlertCircle className="w-3.5 h-3.5" />
                            Divergente
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEdit(cls)}
                            title="Editar turma"
                            className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded transition-colors"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(cls)}
                            title="Excluir turma"
                            className="p-1.5 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create/Edit Class Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="w-full max-w-3xl max-h-[90vh] flex flex-col bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between shrink-0">
              <h2 className="text-base font-bold text-slate-900">
                {editing ? 'Editar Turma e Grade Curricular' : 'Cadastrar Nova Turma'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="flex flex-col min-h-0 flex-1">
              <div className="p-6 overflow-y-auto space-y-5 flex-1">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Nome da Turma
                    </label>
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Ex: 1º Ano A — Manhã, 9º Ano B"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-700"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Carga Horária da Turma (h)
                    </label>
                    <input
                      type="number"
                      required
                      min="1"
                      max="4000"
                      step="0.5"
                      value={totalWorkload}
                      onChange={(e) => setTotalWorkload(Number(e.target.value))}
                      className="w-full px-3 py-2 text-sm font-mono-num border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-700"
                    />
                  </div>
                </div>

                {/* Live Workload Verification Bar */}
                <div
                  className={`p-4 rounded-md border ${
                    isExactMatch
                      ? 'bg-emerald-50 border-emerald-200'
                      : diff < 0
                        ? 'bg-red-50 border-red-200'
                        : 'bg-amber-50 border-amber-200'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="font-semibold text-slate-900">
                      Conferência de Carga Horária da Turma
                    </div>
                    <div className="font-mono-num font-bold text-slate-900">
                      Selecionado: {formatHours(selectedSum)} / Meta: {formatHours(totalWorkload)}
                    </div>
                  </div>
                  <div className="mt-2 h-2 bg-white/80 rounded-full overflow-hidden border border-slate-200/80">
                    <div
                      className={`h-full transition-all ${
                        isExactMatch
                          ? 'bg-emerald-600'
                          : diff < 0
                            ? 'bg-red-600'
                            : 'bg-amber-500'
                      }`}
                      style={{
                        width: `${Math.min(100, totalWorkload > 0 ? (selectedSum / totalWorkload) * 100 : 0)}%`,
                      }}
                    />
                  </div>
                  <div className="mt-2 text-xs font-medium">
                    {isExactMatch ? (
                      <span className="text-emerald-800">
                        Carga horária fechada exatamente ({selectedSubjectIds.length} disciplinas selecionadas).
                      </span>
                    ) : diff > 0 ? (
                      <span className="text-amber-900">
                        Faltam {formatHours(diff)} em disciplinas para fechar a carga horária da turma.
                      </span>
                    ) : (
                      <span className="text-red-800">
                        Excedeu {formatHours(Math.abs(diff))} da carga horária da turma. Remova disciplinas ou ajuste a meta.
                      </span>
                    )}
                  </div>
                </div>

                {/* Subject Selector */}
                <div>
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3">
                    <label className="text-xs font-semibold text-slate-700">
                      Selecione as Disciplinas Cadastradas
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={subjectSearch}
                        onChange={(e) => setSubjectSearch(e.target.value)}
                        placeholder="Filtrar disciplina..."
                        className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-700"
                      />
                      <select
                        value={subjectCatFilter}
                        onChange={(e) =>
                          setSubjectCatFilter(e.target.value as 'all' | SubjectCategory)
                        }
                        className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-blue-700"
                      >
                        <option value="all">Todas as partes</option>
                        {SUBJECT_CATEGORIES.map((cat) => (
                          <option key={cat} value={cat}>
                            {cat}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {subjects.length === 0 ? (
                    <div className="p-6 text-center border border-slate-200 rounded-md text-xs text-slate-500">
                      Nenhuma disciplina cadastrada ainda. Cadastre disciplinas primeiro na aba Disciplinas.
                    </div>
                  ) : (
                    <div className="border border-slate-200 rounded-md divide-y divide-slate-200 max-h-64 overflow-y-auto">
                      {filteredModalSubjects.map((sub) => {
                        const checked = selectedSubjectIds.includes(sub.id);
                        return (
                          <label
                            key={sub.id}
                            className={`flex items-center justify-between gap-3 px-4 py-2.5 cursor-pointer transition-colors ${
                              checked ? 'bg-blue-50/60' : 'hover:bg-slate-50'
                            }`}
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggleSubject(sub.id)}
                                className="w-4 h-4 rounded border-slate-300 text-blue-700 focus:ring-blue-700 shrink-0"
                              />
                              <div className="min-w-0">
                                <div className="text-sm font-medium text-slate-900 truncate">
                                  {sub.name}
                                </div>
                                <div className="text-xs text-slate-500">{sub.category}</div>
                              </div>
                            </div>
                            <span className="font-mono-num text-xs font-semibold text-slate-900 shrink-0">
                              {formatHours(sub.workload)}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  )}
                </div>

                {formError && (
                  <div className="p-3 bg-red-50 border border-red-200 rounded-md text-xs text-red-800">
                    {formError}
                  </div>
                )}
              </div>

              <div className="px-6 py-4 border-t border-slate-200 flex items-center justify-end gap-3 shrink-0 bg-slate-50">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving || !isExactMatch}
                  className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-md hover:bg-blue-800 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                >
                  {saving ? 'Salvando...' : editing ? 'Salvar Turma' : 'Cadastrar Turma'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-lg p-6">
            <h3 className="text-base font-bold text-slate-900">Excluir Turma</h3>
            <p className="mt-2 text-sm text-slate-600">
              Confirma a exclusão da turma{' '}
              <span className="font-semibold text-slate-900">{deleteTarget.name}</span>? As lotações vinculadas a esta turma também serão removidas.
            </p>
            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => void handleDelete()}
                className="px-4 py-2 text-xs font-semibold text-white bg-red-700 rounded-md hover:bg-red-800 disabled:opacity-60"
              >
                {deleting ? 'Excluindo...' : 'Excluir Turma'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
