import React, { useEffect, useMemo, useState } from 'react';
import {
  Building2,
  Check,
  Copy,
  Edit2,
  ExternalLink,
  KeyRound,
  LogOut,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  createSchool,
  deleteSchool,
  listAllSchools,
  type SchoolInput,
  updateSchool,
  updateSuperUserAccessCode,
} from '../services/apiService';
import { UF_OPTIONS, type School } from '../types';
import {
  extractFriendlyError,
  formatInepInput,
  generateDirectorAccessCode,
  normalizeAccessCode,
} from '../utils/formatters';

interface SuperAdminDashboardProps {
  onEnterSchool: (school: School) => void;
  onLogout: () => void;
}

type SuperTab = 'schools' | 'settings';

const EMPTY_FORM: SchoolInput = {
  directorName: '',
  schoolName: '',
  city: '',
  state: 'CE',
  inep: '',
  directorEmail: '',
  accessCode: '',
  active: true,
};

export function SuperAdminDashboard({
  onEnterSchool,
  onLogout,
}: SuperAdminDashboardProps) {
  const [activeTab, setActiveTab] = useState<SuperTab>('schools');
  const [schools, setSchools] = useState<School[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Filters
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingSchool, setEditingSchool] = useState<School | null>(null);
  const [form, setForm] = useState<SchoolInput>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Delete confirmation modal
  const [deleteTarget, setDeleteTarget] = useState<School | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Super user code settings
  const [newSuperCode, setNewSuperCode] = useState('');
  const [savingSuperCode, setSavingSuperCode] = useState(false);
  const [superCodeFeedback, setSuperCodeFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const fetchSchools = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const list = await listAllSchools();
      setSchools(list);
    } catch (err) {
      setLoadError(extractFriendlyError(err, 'Erro ao carregar escolas cadastradas.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchSchools();
  }, []);

  const filteredSchools = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return schools.filter((s) => {
      if (statusFilter === 'active' && !s.active) return false;
      if (statusFilter === 'inactive' && s.active) return false;
      if (!q) return true;
      return (
        s.schoolName.toLowerCase().includes(q) ||
        s.directorName.toLowerCase().includes(q) ||
        s.city.toLowerCase().includes(q) ||
        s.state.toLowerCase().includes(q) ||
        s.inep.includes(q) ||
        s.directorEmail.toLowerCase().includes(q) ||
        s.accessCode.toLowerCase().includes(q)
      );
    });
  }, [schools, searchTerm, statusFilter]);

  const metrics = useMemo(() => {
    const activeCount = schools.filter((s) => s.active).length;
    const statesSet = new Set(schools.map((s) => s.state));
    return {
      total: schools.length,
      active: activeCount,
      inactive: schools.length - activeCount,
      states: statesSet.size,
    };
  }, [schools]);

  const openCreateModal = () => {
    setEditingSchool(null);
    setForm(EMPTY_FORM);
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (school: School) => {
    setEditingSchool(school);
    setForm({
      directorName: school.directorName,
      schoolName: school.schoolName,
      city: school.city,
      state: school.state,
      inep: school.inep,
      directorEmail: school.directorEmail,
      accessCode: school.accessCode,
      active: school.active,
    });
    setFormError(null);
    setModalOpen(true);
  };

  const handleGenerateCode = () => {
    setForm((prev) => ({
      ...prev,
      accessCode: generateDirectorAccessCode(prev.schoolName, prev.inep),
    }));
  };

  const handleSaveSchool = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSaving(true);
    try {
      if (editingSchool) {
        const updated = await updateSchool(editingSchool, form);
        setSchools((prev) =>
          prev
            .map((item) => (item.id === updated.id ? updated : item))
            .sort((a, b) => a.schoolName.localeCompare(b.schoolName)),
        );
      } else {
        const created = await createSchool(form);
        setSchools((prev) =>
          [...prev, created].sort((a, b) => a.schoolName.localeCompare(b.schoolName)),
        );
      }
      setModalOpen(false);
    } catch (err) {
      setFormError(extractFriendlyError(err, 'Erro ao salvar cadastro do diretor.'));
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (school: School) => {
    try {
      const updated = await updateSchool(school, {
        directorName: school.directorName,
        schoolName: school.schoolName,
        city: school.city,
        state: school.state,
        inep: school.inep,
        directorEmail: school.directorEmail,
        accessCode: school.accessCode,
        active: !school.active,
      });
      setSchools((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
    } catch (err) {
      setLoadError(extractFriendlyError(err, 'Erro ao alterar situação do acesso.'));
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteSchool(deleteTarget);
      setSchools((prev) => prev.filter((s) => s.id !== deleteTarget.id));
      setDeleteTarget(null);
    } catch (err) {
      setLoadError(extractFriendlyError(err, 'Erro ao excluir escola.'));
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  const handleCopyCode = async (school: School) => {
    try {
      await navigator.clipboard.writeText(school.accessCode);
      setCopiedId(school.id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const handleSaveSuperCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setSuperCodeFeedback(null);
    if (!newSuperCode.trim()) {
      setSuperCodeFeedback({
        type: 'error',
        text: 'Informe o novo código de acesso.',
      });
      return;
    }
    setSavingSuperCode(true);
    try {
      await updateSuperUserAccessCode(newSuperCode.trim());
      setNewSuperCode('');
      setSuperCodeFeedback({
        type: 'success',
        text: 'Código de acesso do Super Usuário atualizado com sucesso.',
      });
    } catch (err) {
      setSuperCodeFeedback({
        type: 'error',
        text: extractFriendlyError(err, 'Não foi possível atualizar o código.'),
      });
    } finally {
      setSavingSuperCode(false);
    }
  };

  return (
    <div className="min-h-screen flex bg-slate-50">
      {/* Sidebar */}
      <aside className="w-64 shrink-0 bg-slate-900 text-slate-100 flex flex-col justify-between border-r border-slate-800">
        <div>
          <div className="px-6 py-5 border-b border-slate-800">
            <div className="text-lg font-bold tracking-tight text-white">SigeEscolar</div>
            <div className="mt-1 text-xs text-slate-400">Painel do Super Usuário</div>
          </div>

          <nav className="p-3 space-y-1" aria-label="Menu do Super Usuário">
            <button
              type="button"
              onClick={() => setActiveTab('schools')}
              className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-md transition-colors whitespace-nowrap ${
                activeTab === 'schools'
                  ? 'bg-blue-700 text-white'
                  : 'text-slate-300 hover:bg-slate-800 hover:text-white'
              }`}
            >
              <Building2 className="w-4 h-4 shrink-0" />
              Diretores e Escolas
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('settings')}
              className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-md transition-colors whitespace-nowrap ${
                activeTab === 'settings'
                  ? 'bg-blue-700 text-white'
                  : 'text-slate-300 hover:bg-slate-800 hover:text-white'
              }`}
            >
              <KeyRound className="w-4 h-4 shrink-0" />
              Código do Super Usuário
            </button>
          </nav>
        </div>

        <div className="p-4 border-t border-slate-800">
          <div className="text-xs font-medium text-white truncate">Super Usuário</div>
          <div className="text-xs text-slate-400 truncate mt-0.5">Gestão de Rede</div>
          <button
            type="button"
            onClick={onLogout}
            className="mt-3 w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-200 bg-slate-800 rounded-md hover:bg-slate-700 transition-colors whitespace-nowrap"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sair do Painel
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="h-16 px-8 bg-white border-b border-slate-200 flex items-center justify-between gap-6 shrink-0">
          <div className="text-sm text-slate-500 truncate">
            <span>Administração</span>
            <span className="mx-2 text-slate-300">/</span>
            <span className="font-semibold text-slate-900">
              {activeTab === 'schools'
                ? 'Diretores e Escolas'
                : 'Código de Acesso do Super Usuário'}
            </span>
          </div>

          {activeTab === 'schools' && (
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-md hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              Novo Diretor
            </button>
          )}
        </header>

        <main className="flex-1 p-8 max-w-7xl w-full mx-auto">
          {activeTab === 'schools' ? (
            <>
              {/* Metrics Strip */}
              <div className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-slate-200 rounded-lg divide-y lg:divide-y-0 lg:divide-x divide-slate-200 mb-6">
                <div className="p-5">
                  <div className="text-xs text-slate-500">Escolas Cadastradas</div>
                  <div className="mt-1 text-2xl font-bold text-slate-900 font-mono-num">
                    {metrics.total}
                  </div>
                </div>
                <div className="p-5">
                  <div className="text-xs text-slate-500">Acessos Ativos</div>
                  <div className="mt-1 text-2xl font-bold text-emerald-700 font-mono-num">
                    {metrics.active}
                  </div>
                </div>
                <div className="p-5">
                  <div className="text-xs text-slate-500">Acessos Inativos</div>
                  <div className="mt-1 text-2xl font-bold text-slate-700 font-mono-num">
                    {metrics.inactive}
                  </div>
                </div>
                <div className="p-5">
                  <div className="text-xs text-slate-500">Estados Atendidos</div>
                  <div className="mt-1 text-2xl font-bold text-slate-900 font-mono-num">
                    {metrics.states}
                  </div>
                </div>
              </div>

              {loadError && (
                <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-md text-sm text-red-800">
                  {loadError}
                </div>
              )}

              {/* Filter Toolbar */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4">
                <div className="relative flex-1 max-w-md">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Buscar por diretor, escola, cidade, INEP ou código..."
                    className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-700 focus:border-blue-700"
                  />
                </div>

                <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-md self-start sm:self-auto">
                  {(
                    [
                      { id: 'all', label: 'Todos' },
                      { id: 'active', label: 'Ativos' },
                      { id: 'inactive', label: 'Inativos' },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setStatusFilter(item.id)}
                      className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                        statusFilter === item.id
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Schools Table */}
              <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                {loading ? (
                  <div className="p-8 space-y-3">
                    {[1, 2, 3].map((row) => (
                      <div key={row} className="h-10 bg-slate-100 rounded animate-pulse" />
                    ))}
                  </div>
                ) : filteredSchools.length === 0 ? (
                  <div className="p-12 text-center">
                    <Building2 className="w-8 h-8 text-slate-300 mx-auto mb-3" />
                    <h3 className="text-base font-semibold text-slate-900">
                      {schools.length === 0
                        ? 'Nenhum diretor cadastrado'
                        : 'Nenhum resultado encontrado'}
                    </h3>
                    <p className="mt-1 text-sm text-slate-500 max-w-md mx-auto">
                      {schools.length === 0
                        ? 'Crie o primeiro login de diretor informando escola, município, INEP, e-mail e código de acesso.'
                        : 'Ajuste a busca ou o filtro para localizar o cadastro desejado.'}
                    </p>
                    {schools.length === 0 && (
                      <button
                        type="button"
                        onClick={openCreateModal}
                        className="mt-5 inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-md hover:bg-blue-800 transition-colors"
                      >
                        <Plus className="w-4 h-4" />
                        Cadastrar Primeiro Diretor
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                          <th className="py-3 px-4">Escola e Diretor</th>
                          <th className="py-3 px-4">Cidade / UF</th>
                          <th className="py-3 px-4">INEP</th>
                          <th className="py-3 px-4">E-mail</th>
                          <th className="py-3 px-4">Código de Acesso</th>
                          <th className="py-3 px-4">Situação</th>
                          <th className="py-3 px-4 text-right">Ações</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 text-sm">
                        {filteredSchools.map((school) => (
                          <tr key={school.id} className="hover:bg-slate-50/70 transition-colors">
                            <td className="py-3.5 px-4">
                              <div className="font-semibold text-slate-900">
                                {school.schoolName}
                              </div>
                              <div className="text-xs text-slate-500 mt-0.5">
                                {school.directorName}
                              </div>
                            </td>
                            <td className="py-3.5 px-4 text-slate-700 whitespace-nowrap">
                              {school.city} · {school.state}
                            </td>
                            <td className="py-3.5 px-4 font-mono-num text-xs text-slate-700 whitespace-nowrap">
                              {school.inep}
                            </td>
                            <td className="py-3.5 px-4 text-xs text-slate-600">
                              {school.directorEmail}
                            </td>
                            <td className="py-3.5 px-4 whitespace-nowrap">
                              <div className="inline-flex items-center gap-2">
                                <span className="font-mono-num text-xs font-semibold text-slate-900">
                                  {school.accessCode}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => void handleCopyCode(school)}
                                  title="Copiar código de acesso"
                                  className="p-1 text-slate-400 hover:text-slate-700 rounded transition-colors"
                                >
                                  {copiedId === school.id ? (
                                    <Check className="w-3.5 h-3.5 text-emerald-700" />
                                  ) : (
                                    <Copy className="w-3.5 h-3.5" />
                                  )}
                                </button>
                              </div>
                            </td>
                            <td className="py-3.5 px-4 whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => void handleToggleActive(school)}
                                className={`text-xs font-semibold hover:underline ${
                                  school.active ? 'text-emerald-700' : 'text-red-700'
                                }`}
                              >
                                {school.active ? 'Ativo' : 'Inativo'}
                              </button>
                            </td>
                            <td className="py-3.5 px-4 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => onEnterSchool(school)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-blue-700 hover:bg-blue-50 rounded transition-colors"
                                >
                                  <ExternalLink className="w-3.5 h-3.5" />
                                  Abrir
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openEditModal(school)}
                                  title="Editar diretor"
                                  className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded transition-colors"
                                >
                                  <Edit2 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDeleteTarget(school)}
                                  title="Excluir diretor e escola"
                                  className="p-1.5 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded transition-colors"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="max-w-xl bg-white border border-slate-200 rounded-lg p-8">
              <h2 className="text-lg font-bold text-slate-900">
                Alterar Código do Super Usuário
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Defina um novo código de acesso para o painel do Super Usuário. O código é armazenado com hash seguro no servidor.
              </p>

              <form onSubmit={handleSaveSuperCode} className="mt-6 space-y-4">
                <div>
                  <label
                    htmlFor="super-code-field"
                    className="block text-xs font-semibold text-slate-700 mb-1.5"
                  >
                    Novo Código de Acesso
                  </label>
                  <input
                    id="super-code-field"
                    type="password"
                    autoComplete="new-password"
                    value={newSuperCode}
                    onChange={(e) => setNewSuperCode(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm font-mono-num border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-700 focus:border-blue-700"
                    placeholder="Digite o novo código de acesso"
                  />
                  <p className="mt-1 text-xs text-slate-500">
                    Use de 3 a 40 caracteres (letras, números, hífen ou sublinhado).
                  </p>
                </div>

                {superCodeFeedback && (
                  <div
                    className={`p-3 rounded-md text-xs border ${
                      superCodeFeedback.type === 'success'
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                        : 'bg-red-50 border-red-200 text-red-800'
                    }`}
                  >
                    {superCodeFeedback.text}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={savingSuperCode}
                  className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-md hover:bg-blue-800 disabled:opacity-60 transition-colors"
                >
                  {savingSuperCode ? 'Salvando...' : 'Atualizar Código'}
                </button>
              </form>
            </div>
          )}
        </main>
      </div>

      {/* Create/Edit School Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="w-full max-w-2xl bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">
                {editingSchool ? 'Editar Acesso do Diretor' : 'Novo Login de Diretor Escolar'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveSchool} className="p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Nome do Diretor
                  </label>
                  <input
                    type="text"
                    required
                    value={form.directorName}
                    onChange={(e) => setForm((p) => ({ ...p, directorName: e.target.value }))}
                    placeholder="Ex: Maria Aparecida da Silva"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-700"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Nome da Escola
                  </label>
                  <input
                    type="text"
                    required
                    value={form.schoolName}
                    onChange={(e) => setForm((p) => ({ ...p, schoolName: e.target.value }))}
                    placeholder="Ex: E.E.M.T.I. Paulo Freire"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-700"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Cidade
                  </label>
                  <input
                    type="text"
                    required
                    value={form.city}
                    onChange={(e) => setForm((p) => ({ ...p, city: e.target.value }))}
                    placeholder="Ex: Fortaleza"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-700"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Estado (UF)
                  </label>
                  <select
                    value={form.state}
                    onChange={(e) => setForm((p) => ({ ...p, state: e.target.value }))}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-blue-700"
                  >
                    {UF_OPTIONS.map((uf) => (
                      <option key={uf.code} value={uf.code}>
                        {uf.code} — {uf.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Código INEP
                  </label>
                  <input
                    type="text"
                    required
                    value={form.inep}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, inep: formatInepInput(e.target.value) }))
                    }
                    placeholder="Ex: 23065412"
                    className="w-full px-3 py-2 text-sm font-mono-num border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-700"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    E-mail do Diretor
                  </label>
                  <input
                    type="email"
                    required
                    value={form.directorEmail}
                    onChange={(e) => setForm((p) => ({ ...p, directorEmail: e.target.value }))}
                    placeholder="diretor@escola.gov.br"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-700"
                  />
                </div>

                <div className="sm:col-span-2">
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-semibold text-slate-700">
                      Código de Acesso do Diretor
                    </label>
                    <button
                      type="button"
                      onClick={handleGenerateCode}
                      className="text-xs font-medium text-blue-700 hover:underline"
                    >
                      Gerar automaticamente
                    </button>
                  </div>
                  <input
                    type="text"
                    required
                    value={form.accessCode}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, accessCode: normalizeAccessCode(e.target.value) }))
                    }
                    placeholder="Ex: ESC-5412-A1"
                    className="w-full px-3 py-2 text-sm font-mono-num border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-700"
                  />
                  <p className="mt-1 text-xs text-slate-500">
                    O diretor entrará no sistema informando apenas este código de acesso.
                  </p>
                </div>

                <div className="sm:col-span-2 flex items-center gap-2 pt-1">
                  <input
                    id="school-active-check"
                    type="checkbox"
                    checked={form.active}
                    onChange={(e) => setForm((p) => ({ ...p, active: e.target.checked }))}
                    className="w-4 h-4 rounded border-slate-300 text-blue-700 focus:ring-blue-700"
                  />
                  <label htmlFor="school-active-check" className="text-sm text-slate-700">
                    Acesso ativo para este diretor
                  </label>
                </div>
              </div>

              {formError && (
                <div className="p-3 rounded-md bg-red-50 border border-red-200 text-xs text-red-800">
                  {formError}
                </div>
              )}

              <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-md hover:bg-blue-800 disabled:opacity-60 transition-colors"
                >
                  {saving ? 'Salvando...' : editingSchool ? 'Salvar Alterações' : 'Criar Acesso'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-lg p-6">
            <h3 className="text-base font-bold text-slate-900">Excluir Escola e Acesso</h3>
            <p className="mt-2 text-sm text-slate-600 leading-relaxed">
              Tem certeza que deseja excluir{' '}
              <span className="font-semibold text-slate-900">{deleteTarget.schoolName}</span> (diretor{' '}
              {deleteTarget.directorName})? Todas as disciplinas, turmas, professores e lotações vinculadas a esta escola serão removidos.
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
                onClick={() => void handleConfirmDelete()}
                className="px-4 py-2 text-xs font-semibold text-white bg-red-700 rounded-md hover:bg-red-800 disabled:opacity-60"
              >
                {deleting ? 'Excluindo...' : 'Excluir Escola'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
