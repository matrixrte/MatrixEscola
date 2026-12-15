import React, { useMemo, useState } from 'react';
import { Edit2, Plus, Search, Trash2, Users, X } from 'lucide-react';
import {
  createTeacher,
  deleteTeacher,
  getTeacherAllocatedRegencia,
  type TeacherInput,
  updateTeacher,
} from '../services/apiService';
import {
  TEACHER_STATUSES,
  type Allocation,
  type Teacher,
  type TeacherStatus,
} from '../types';
import {
  extractFriendlyError,
  formatCpfInput,
  formatDateBr,
  formatHours,
  formatPhoneInput,
  isValidCpfDigits,
} from '../utils/formatters';

interface TeachersTabProps {
  schoolId: string;
  teachers: Teacher[];
  allocations: Allocation[];
  onRefresh: () => Promise<void>;
  triggerCreateSignal: number;
}

const AREA_SUGGESTIONS = [
  'Linguagens e Códigos',
  'Matemática',
  'Ciências da Natureza',
  'Ciências Humanas',
  'Educação Física',
  'Arte',
  'Pedagogia / Anos Iniciais',
  'Formação Técnica e Profissional',
  'Atendimento Educacional Especializado (AEE)',
];

const EMPTY_FORM: TeacherInput = {
  fullName: '',
  cpf: '',
  regenciaHours: 26,
  planejamentoHours: 14,
  areaAtuacao: '',
  situacao: 'Efetivo',
  telefone: '',
  dataEntrada: new Date().toISOString().slice(0, 10),
};

export function TeachersTab({
  schoolId,
  teachers,
  allocations,
  onRefresh,
  triggerCreateSignal,
}: TeachersTabProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | TeacherStatus>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Teacher | null>(null);
  const [form, setForm] = useState<TeacherInput>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Teacher | null>(null);
  const [deleting, setDeleting] = useState(false);

  React.useEffect(() => {
    if (triggerCreateSignal > 0) {
      openCreate();
    }
  }, [triggerCreateSignal]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      ...EMPTY_FORM,
      dataEntrada: new Date().toISOString().slice(0, 10),
    });
    setFormError(null);
    setModalOpen(true);
  };

  const openEdit = (teacher: Teacher) => {
    setEditing(teacher);
    setForm({
      fullName: teacher.fullName,
      cpf: teacher.cpf,
      regenciaHours: teacher.regenciaHours,
      planejamentoHours: teacher.planejamentoHours,
      areaAtuacao: teacher.areaAtuacao,
      situacao: teacher.situacao,
      telefone: teacher.telefone,
      dataEntrada: teacher.dataEntrada,
    });
    setFormError(null);
    setModalOpen(true);
  };

  const computedTotal = Math.round((Number(form.regenciaHours || 0) + Number(form.planejamentoHours || 0)) * 100) / 100;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return teachers.filter((t) => {
      if (statusFilter !== 'all' && t.situacao !== statusFilter) return false;
      if (!q) return true;
      return (
        t.fullName.toLowerCase().includes(q) ||
        t.cpf.includes(q) ||
        t.areaAtuacao.toLowerCase().includes(q) ||
        t.telefone.includes(q)
      );
    });
  }, [teachers, search, statusFilter]);

  const totals = useMemo(() => {
    const totalRegencia = teachers.reduce((s, t) => s + t.regenciaHours, 0);
    const totalPlanejamento = teachers.reduce((s, t) => s + t.planejamentoHours, 0);
    const totalAllocated = allocations.reduce((s, a) => s + a.workload, 0);
    return {
      count: teachers.length,
      totalRegencia,
      totalPlanejamento,
      totalAllocated,
    };
  }, [teachers, allocations]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!isValidCpfDigits(form.cpf)) {
      setFormError('CPF inválido. Verifique os 11 dígitos informados.');
      return;
    }

    setSaving(true);
    try {
      if (editing) {
        await updateTeacher(schoolId, editing.id, form, allocations);
      } else {
        await createTeacher(schoolId, form);
      }
      await onRefresh();
      setModalOpen(false);
    } catch (err) {
      setFormError(extractFriendlyError(err, 'Erro ao salvar cadastro do professor.'));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteTeacher(schoolId, deleteTarget.id, allocations);
      await onRefresh();
      setDeleteTarget(null);
    } catch (err) {
      setFormError(extractFriendlyError(err, 'Erro ao excluir professor.'));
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
          <div className="text-xs text-slate-500">Professores Cadastrados</div>
          <div className="mt-1 text-2xl font-bold text-slate-900 font-mono-num">
            {totals.count}
          </div>
        </div>
        <div className="p-5">
          <div className="text-xs text-slate-500">Regência Total Disponível</div>
          <div className="mt-1 text-2xl font-bold text-blue-700 font-mono-num">
            {formatHours(totals.totalRegencia)}
          </div>
        </div>
        <div className="p-5">
          <div className="text-xs text-slate-500">Regência Alocada</div>
          <div className="mt-1 text-2xl font-bold text-emerald-700 font-mono-num">
            {formatHours(totals.totalAllocated)}
          </div>
        </div>
        <div className="p-5">
          <div className="text-xs text-slate-500">Planejamento Total</div>
          <div className="mt-1 text-2xl font-bold text-slate-700 font-mono-num">
            {formatHours(totals.totalPlanejamento)}
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por nome, CPF ou área de atuação..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-700"
          />
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-md overflow-x-auto">
          <button
            type="button"
            onClick={() => setStatusFilter('all')}
            className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
              statusFilter === 'all'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Todos
          </button>
          {TEACHER_STATUSES.map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                statusFilter === st
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-12 text-center">
            <Users className="w-8 h-8 text-slate-300 mx-auto mb-3" />
            <h3 className="text-base font-semibold text-slate-900">
              {teachers.length === 0
                ? 'Nenhum professor cadastrado'
                : 'Nenhum professor encontrado'}
            </h3>
            <p className="mt-1 text-sm text-slate-500 max-w-md mx-auto">
              {teachers.length === 0
                ? 'Cadastre os docentes com CPF, carga horária de regência e planejamento, área de atuação, situação e contato.'
                : 'Ajuste os filtros para localizar o docente desejado.'}
            </p>
            {teachers.length === 0 && (
              <button
                type="button"
                onClick={openCreate}
                className="mt-5 inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-md hover:bg-blue-800"
              >
                <Plus className="w-4 h-4" />
                Cadastrar Primeiro Professor
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Professor / CPF</th>
                  <th className="py-3 px-4">Área de Atuação</th>
                  <th className="py-3 px-4">Situação</th>
                  <th className="py-3 px-4 text-right">Regência (Lotada / Limite)</th>
                  <th className="py-3 px-4 text-right">Planejamento</th>
                  <th className="py-3 px-4 text-right">Total</th>
                  <th className="py-3 px-4">Contato / Entrada</th>
                  <th className="py-3 px-4 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {filtered.map((teacher) => {
                  const allocated = getTeacherAllocatedRegencia(teacher.id, allocations);
                  const remaining = Math.max(0, Math.round((teacher.regenciaHours - allocated) * 100) / 100);
                  return (
                    <tr key={teacher.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-slate-900">{teacher.fullName}</div>
                        <div className="text-xs font-mono-num text-slate-500 mt-0.5">
                          {teacher.cpf}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-slate-700">{teacher.areaAtuacao}</td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span
                          className={`text-xs font-semibold ${
                            teacher.situacao === 'Efetivo'
                              ? 'text-emerald-700'
                              : teacher.situacao === 'Afastado' || teacher.situacao === 'Licença'
                                ? 'text-red-700'
                                : 'text-amber-700'
                          }`}
                        >
                          {teacher.situacao}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="font-mono-num text-xs font-semibold text-slate-900">
                          {formatHours(allocated)} / {formatHours(teacher.regenciaHours)}
                        </div>
                        <div className="text-xs text-slate-500 font-mono-num">
                          Saldo: {formatHours(remaining)}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono-num text-slate-700 whitespace-nowrap">
                        {formatHours(teacher.planejamentoHours)}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono-num font-semibold text-slate-900 whitespace-nowrap">
                        {formatHours(teacher.totalHours)}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-600 whitespace-nowrap">
                        <div>{teacher.telefone}</div>
                        <div className="text-slate-400 font-mono-num mt-0.5">
                          {formatDateBr(teacher.dataEntrada)}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEdit(teacher)}
                            title="Editar professor"
                            className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded transition-colors"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(teacher)}
                            title="Excluir professor"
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

      {/* Create/Edit Teacher Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="w-full max-w-2xl max-h-[90vh] flex flex-col bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between shrink-0">
              <h2 className="text-base font-bold text-slate-900">
                {editing ? 'Editar Professor' : 'Cadastrar Professor'}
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
              <div className="p-6 overflow-y-auto space-y-4 flex-1">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Nome Completo
                    </label>
                    <input
                      type="text"
                      required
                      value={form.fullName}
                      onChange={(e) => setForm((p) => ({ ...p, fullName: e.target.value }))}
                      placeholder="Ex: Carlos Eduardo Mendes"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-700"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      CPF
                    </label>
                    <input
                      type="text"
                      required
                      value={form.cpf}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, cpf: formatCpfInput(e.target.value) }))
                      }
                      placeholder="000.000.000-00"
                      className="w-full px-3 py-2 text-sm font-mono-num border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-700"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Área de Atuação
                    </label>
                    <input
                      type="text"
                      required
                      list="areas-atuacao-list"
                      value={form.areaAtuacao}
                      onChange={(e) => setForm((p) => ({ ...p, areaAtuacao: e.target.value }))}
                      placeholder="Ex: Matemática"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-700"
                    />
                    <datalist id="areas-atuacao-list">
                      {AREA_SUGGESTIONS.map((area) => (
                        <option key={area} value={area} />
                      ))}
                    </datalist>
                  </div>

                  {/* Workload Breakdown */}
                  <div className="sm:col-span-2 p-4 bg-slate-50 border border-slate-200 rounded-md">
                    <div className="text-xs font-semibold text-slate-700 mb-3">
                      Carga Horária (Regência + Planejamento = Total)
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div>
                        <label className="block text-xs text-slate-600 mb-1">
                          Regência (h)
                        </label>
                        <input
                          type="number"
                          required
                          min="0"
                          max="1000"
                          step="0.5"
                          value={form.regenciaHours}
                          onChange={(e) =>
                            setForm((p) => ({ ...p, regenciaHours: Number(e.target.value) }))
                          }
                          className="w-full px-3 py-2 text-sm font-mono-num bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-700"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-slate-600 mb-1">
                          Planejamento (h)
                        </label>
                        <input
                          type="number"
                          required
                          min="0"
                          max="1000"
                          step="0.5"
                          value={form.planejamentoHours}
                          onChange={(e) =>
                            setForm((p) => ({ ...p, planejamentoHours: Number(e.target.value) }))
                          }
                          className="w-full px-3 py-2 text-sm font-mono-num bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-700"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-slate-600 mb-1">
                          Carga Horária Total
                        </label>
                        <div className="px-3 py-2 text-sm font-mono-num font-bold text-blue-700 bg-white border border-slate-200 rounded-md">
                          {formatHours(computedTotal)}
                        </div>
                      </div>
                    </div>
                    <p className="mt-2.5 text-xs text-slate-500">
                      Apenas a carga horária de regência ({formatHours(Number(form.regenciaHours || 0))}) é utilizada como limite na lotação de turmas e disciplinas.
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Situação
                    </label>
                    <select
                      value={form.situacao}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, situacao: e.target.value as TeacherStatus }))
                      }
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-blue-700"
                    >
                      {TEACHER_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Telefone
                    </label>
                    <input
                      type="text"
                      required
                      value={form.telefone}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, telefone: formatPhoneInput(e.target.value) }))
                      }
                      placeholder="(85) 99999-0000"
                      className="w-full px-3 py-2 text-sm font-mono-num border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-700"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Data de Entrada
                    </label>
                    <input
                      type="date"
                      required
                      value={form.dataEntrada}
                      onChange={(e) => setForm((p) => ({ ...p, dataEntrada: e.target.value }))}
                      className="w-full px-3 py-2 text-sm font-mono-num border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-700"
                    />
                  </div>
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
                  disabled={saving}
                  className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-md hover:bg-blue-800 disabled:opacity-60"
                >
                  {saving ? 'Salvando...' : editing ? 'Salvar Alterações' : 'Cadastrar Professor'}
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
            <h3 className="text-base font-bold text-slate-900">Excluir Professor</h3>
            <p className="mt-2 text-sm text-slate-600">
              Tem certeza que deseja excluir{' '}
              <span className="font-semibold text-slate-900">{deleteTarget.fullName}</span>? Todas as lotações deste docente serão desvinculadas.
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
                {deleting ? 'Excluindo...' : 'Excluir Professor'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
