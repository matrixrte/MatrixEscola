import React, { useMemo, useState } from 'react';
import { BookOpen, Edit2, Plus, Search, Trash2, X } from 'lucide-react';
import {
  createSubject,
  deleteSubject,
  type SubjectInput,
  updateSubject,
} from '../services/apiService';
import {
  SUBJECT_CATEGORIES,
  type Allocation,
  type SchoolClass,
  type Subject,
  type SubjectCategory,
  type Teacher,
} from '../types';
import { extractFriendlyError, formatHours } from '../utils/formatters';

interface SubjectsTabProps {
  schoolId: string;
  subjects: Subject[];
  classes: SchoolClass[];
  teachers: Teacher[];
  allocations: Allocation[];
  onRefresh: () => Promise<void>;
  triggerCreateSignal: number;
}

const EMPTY_FORM: SubjectInput = {
  name: '',
  workload: 4,
  category: 'Base Comum',
};

export function SubjectsTab({
  schoolId,
  subjects,
  classes,
  teachers,
  allocations,
  onRefresh,
  triggerCreateSignal,
}: SubjectsTabProps) {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | SubjectCategory>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Subject | null>(null);
  const [form, setForm] = useState<SubjectInput>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [pageError, setPageError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Subject | null>(null);
  const [deleting, setDeleting] = useState(false);

  React.useEffect(() => {
    if (triggerCreateSignal > 0) {
      openCreate();
    }
  }, [triggerCreateSignal]);

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setFormError(null);
    setModalOpen(true);
  };

  const openEdit = (subject: Subject) => {
    setEditing(subject);
    setForm({
      name: subject.name,
      workload: subject.workload,
      category: subject.category,
    });
    setFormError(null);
    setModalOpen(true);
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return subjects.filter((s) => {
      if (categoryFilter !== 'all' && s.category !== categoryFilter) return false;
      if (!q) return true;
      return s.name.toLowerCase().includes(q) || s.category.toLowerCase().includes(q);
    });
  }, [subjects, search, categoryFilter]);

  const summary = useMemo(() => {
    const base = subjects.filter((s) => s.category === 'Base Comum').length;
    const div = subjects.filter((s) => s.category === 'Diversificada').length;
    const flex = subjects.filter((s) => s.category === 'Flexível').length;
    const totalHours = subjects.reduce((sum, s) => sum + s.workload, 0);
    return { base, div, flex, totalHours };
  }, [subjects]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSaving(true);
    try {
      if (editing) {
        await updateSubject(schoolId, editing.id, form, allocations, teachers);
      } else {
        await createSubject(schoolId, form);
      }
      await onRefresh();
      setModalOpen(false);
    } catch (err) {
      setFormError(extractFriendlyError(err, 'Erro ao salvar disciplina.'));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setPageError(null);
    try {
      await deleteSubject(schoolId, deleteTarget.id, classes);
      await onRefresh();
      setDeleteTarget(null);
    } catch (err) {
      setPageError(extractFriendlyError(err, 'Não foi possível excluir a disciplina.'));
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-slate-200 rounded-lg divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
        <div className="p-5">
          <div className="text-xs text-slate-500">Base Comum</div>
          <div className="mt-1 text-2xl font-bold text-slate-900 font-mono-num">
            {summary.base}
          </div>
        </div>
        <div className="p-5">
          <div className="text-xs text-slate-500">Diversificada</div>
          <div className="mt-1 text-2xl font-bold text-slate-900 font-mono-num">
            {summary.div}
          </div>
        </div>
        <div className="p-5">
          <div className="text-xs text-slate-500">Flexível</div>
          <div className="mt-1 text-2xl font-bold text-slate-900 font-mono-num">
            {summary.flex}
          </div>
        </div>
        <div className="p-5">
          <div className="text-xs text-slate-500">Carga Cadastrada</div>
          <div className="mt-1 text-2xl font-bold text-blue-700 font-mono-num">
            {formatHours(summary.totalHours)}
          </div>
        </div>
      </div>

      {pageError && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-md text-sm text-red-800 flex items-start justify-between gap-4">
          <span>{pageError}</span>
          <button
            type="button"
            onClick={() => setPageError(null)}
            className="text-red-700 hover:text-red-900 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Search & Category Filter */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar disciplina..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-700"
          />
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-md overflow-x-auto">
          <button
            type="button"
            onClick={() => setCategoryFilter('all')}
            className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
              categoryFilter === 'all'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Todas
          </button>
          {SUBJECT_CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                categoryFilter === cat
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-12 text-center">
            <BookOpen className="w-8 h-8 text-slate-300 mx-auto mb-3" />
            <h3 className="text-base font-semibold text-slate-900">
              {subjects.length === 0
                ? 'Nenhuma disciplina cadastrada'
                : 'Nenhuma disciplina encontrada'}
            </h3>
            <p className="mt-1 text-sm text-slate-500 max-w-md mx-auto">
              {subjects.length === 0
                ? 'Cadastre as disciplinas da Base Comum, Diversificada e Flexível com suas respectivas cargas horárias.'
                : 'Tente alterar os filtros de busca.'}
            </p>
            {subjects.length === 0 && (
              <button
                type="button"
                onClick={openCreate}
                className="mt-5 inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-md hover:bg-blue-800"
              >
                <Plus className="w-4 h-4" />
                Cadastrar Primeira Disciplina
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Disciplina</th>
                  <th className="py-3 px-4">Parte Curricular</th>
                  <th className="py-3 px-4 text-right">Carga Horária</th>
                  <th className="py-3 px-4 text-right">Turmas Vinculadas</th>
                  <th className="py-3 px-4 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {filtered.map((subject) => {
                  const classCount = classes.filter((c) => c.subjectIds.includes(subject.id)).length;
                  return (
                    <tr key={subject.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-4 font-semibold text-slate-900">{subject.name}</td>
                      <td className="py-3 px-4 text-slate-700">{subject.category}</td>
                      <td className="py-3 px-4 text-right font-mono-num font-semibold text-slate-900">
                        {formatHours(subject.workload)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono-num text-slate-600">
                        {classCount}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEdit(subject)}
                            title="Editar disciplina"
                            className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded transition-colors"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(subject)}
                            title="Excluir disciplina"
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

      {/* Create/Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">
                {editing ? 'Editar Disciplina' : 'Nova Disciplina'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nome da Disciplina
                </label>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                  placeholder="Ex: Língua Portuguesa, Matemática, Projeto de Vida"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-700"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Carga Horária (h)
                  </label>
                  <input
                    type="number"
                    required
                    min="0.5"
                    max="2000"
                    step="0.5"
                    value={form.workload}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, workload: Number(e.target.value) }))
                    }
                    className="w-full px-3 py-2 text-sm font-mono-num border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-700"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Parte Curricular
                  </label>
                  <select
                    value={form.category}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, category: e.target.value as SubjectCategory }))
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-blue-700"
                  >
                    {SUBJECT_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {formError && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-md text-xs text-red-800">
                  {formError}
                </div>
              )}

              <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-md hover:bg-blue-800 disabled:opacity-60"
                >
                  {saving ? 'Salvando...' : editing ? 'Salvar Alterações' : 'Cadastrar Disciplina'}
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
            <h3 className="text-base font-bold text-slate-900">Excluir Disciplina</h3>
            <p className="mt-2 text-sm text-slate-600">
              Confirma a exclusão da disciplina{' '}
              <span className="font-semibold text-slate-900">{deleteTarget.name}</span>?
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
                {deleting ? 'Excluindo...' : 'Excluir'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
