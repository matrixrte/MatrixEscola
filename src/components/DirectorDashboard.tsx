import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  ClipboardCheck,
  FileBarChart2,
  Layers,
  LayoutDashboard,
  LogOut,
  Menu,
  Plus,
  RefreshCw,
  Users,
  X,
} from 'lucide-react';
import {
  getTeacherAllocatedRegencia,
  loadSchoolBundle,
  type SchoolBundle,
} from '../services/apiService';
import type { School, Subject } from '../types';
import { extractFriendlyError, formatHours } from '../utils/formatters';
import { AllocationTab } from './AllocationTab';
import { ClassesTab } from './ClassesTab';
import { ReportsTab } from './ReportsTab';
import { SubjectsTab } from './SubjectsTab';
import { TeachersTab } from './TeachersTab';

interface DirectorDashboardProps {
  school: School;
  viaSuperAdmin?: boolean;
  onBackToSuperAdmin?: () => void;
  onLogout: () => void;
}

type DirectorTab =
  | 'overview'
  | 'subjects'
  | 'classes'
  | 'teachers'
  | 'allocation'
  | 'reports';

const NAV_ITEMS: { id: DirectorTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'overview', label: 'Visão Geral', icon: LayoutDashboard },
  { id: 'subjects', label: 'Disciplinas', icon: BookOpen },
  { id: 'classes', label: 'Turmas', icon: Layers },
  { id: 'teachers', label: 'Professores', icon: Users },
  { id: 'allocation', label: 'Lotação', icon: ClipboardCheck },
  { id: 'reports', label: 'Consultas e PDF', icon: FileBarChart2 },
];

export function DirectorDashboard({
  school,
  viaSuperAdmin,
  onBackToSuperAdmin,
  onLogout,
}: DirectorDashboardProps) {
  const [activeTab, setActiveTab] = useState<DirectorTab>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [bundle, setBundle] = useState<SchoolBundle>({
    subjects: [],
    classes: [],
    teachers: [],
    allocations: [],
  });
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Trigger counters to open create modals from the top bar CTA
  const [subjectCreateSignal, setSubjectCreateSignal] = useState(0);
  const [classCreateSignal, setClassCreateSignal] = useState(0);
  const [teacherCreateSignal, setTeacherCreateSignal] = useState(0);

  const refreshData = useCallback(async () => {
    setLoadError(null);
    try {
      const next = await loadSchoolBundle(school.id);
      setBundle(next);
    } catch (err) {
      setLoadError(extractFriendlyError(err, 'Não foi possível carregar os dados da escola.'));
    } finally {
      setLoading(false);
    }
  }, [school.id]);

  useEffect(() => {
    setLoading(true);
    void refreshData();
  }, [refreshData]);

  const subjectMap = useMemo(
    () => new Map(bundle.subjects.map((s) => [s.id, s])),
    [bundle.subjects],
  );

  const overviewStats = useMemo(() => {
    const totalSlots = bundle.classes.reduce((sum, c) => sum + c.subjectIds.length, 0);
    const allocatedSlots = bundle.classes.reduce((sum, cls) => {
      const validIds = cls.subjectIds.filter((id) => subjectMap.has(id));
      const filled = validIds.filter((subId) =>
        bundle.allocations.some((a) => a.classId === cls.id && a.subjectId === subId),
      ).length;
      return sum + filled;
    }, 0);

    const totalRegenciaCapacity = bundle.teachers.reduce((sum, t) => sum + t.regenciaHours, 0);
    const totalRegenciaUsed = bundle.allocations.reduce((sum, a) => sum + a.workload, 0);
    const completionPct = totalSlots > 0 ? Math.round((allocatedSlots / totalSlots) * 100) : 0;

    return {
      totalSlots,
      allocatedSlots,
      pendingSlots: Math.max(0, totalSlots - allocatedSlots),
      totalRegenciaCapacity,
      totalRegenciaUsed,
      totalRegenciaFree: Math.max(0, Math.round((totalRegenciaCapacity - totalRegenciaUsed) * 100) / 100),
      completionPct,
    };
  }, [bundle, subjectMap]);

  const currentNav = NAV_ITEMS.find((item) => item.id === activeTab) ?? NAV_ITEMS[0];

  const handleSelectTab = (tab: DirectorTab) => {
    setActiveTab(tab);
    setMobileMenuOpen(false);
  };

  const renderTopAction = () => {
    if (activeTab === 'subjects') {
      return (
        <button
          type="button"
          onClick={() => setSubjectCreateSignal((n) => n + 1)}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-md hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          Nova Disciplina
        </button>
      );
    }
    if (activeTab === 'classes') {
      return (
        <button
          type="button"
          onClick={() => setClassCreateSignal((n) => n + 1)}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-md hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          Nova Turma
        </button>
      );
    }
    if (activeTab === 'teachers') {
      return (
        <button
          type="button"
          onClick={() => setTeacherCreateSignal((n) => n + 1)}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-md hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          Novo Professor
        </button>
      );
    }
    return (
      <button
        type="button"
        onClick={() => void refreshData()}
        className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
      >
        <RefreshCw className="w-3.5 h-3.5" />
        Atualizar
      </button>
    );
  };

  const sidebarContent = (
    <div className="h-full flex flex-col justify-between bg-slate-900 text-slate-100">
      <div>
        <div className="px-6 py-5 border-b border-slate-800">
          <div className="text-lg font-bold tracking-tight text-white">SigeEscolar</div>
          <div className="mt-2 text-xs font-semibold text-slate-200 leading-snug">
            {school.schoolName}
          </div>
          <div className="mt-1 text-xs text-slate-400">
            {school.city} · {school.state} · INEP{' '}
            <span className="font-mono-num">{school.inep}</span>
          </div>
        </div>

        <nav className="p-3 space-y-1" aria-label="Navegação da escola">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectTab(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-md transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-blue-700 text-white'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                {item.label}
              </button>
            );
          })}
        </nav>
      </div>

      <div className="p-4 border-t border-slate-800 space-y-2.5">
        <div>
          <div className="text-xs font-semibold text-white truncate">{school.directorName}</div>
          <div className="text-xs text-slate-400 truncate mt-0.5">{school.directorEmail}</div>
        </div>

        {viaSuperAdmin && onBackToSuperAdmin && (
          <button
            type="button"
            onClick={onBackToSuperAdmin}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-blue-200 bg-slate-800 border border-slate-700 rounded-md hover:bg-slate-700 transition-colors whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Voltar ao Super Usuário
          </button>
        )}

        <button
          type="button"
          onClick={onLogout}
          className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-200 bg-slate-800 rounded-md hover:bg-slate-700 transition-colors whitespace-nowrap"
        >
          <LogOut className="w-3.5 h-3.5" />
          Sair do Sistema
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-slate-50">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 border-r border-slate-800">
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-72 max-w-[85vw] h-full shadow-xl">{sidebarContent}</div>
          <button
            type="button"
            aria-label="Fechar menu"
            onClick={() => setMobileMenuOpen(false)}
            className="flex-1 bg-slate-900/50"
          />
        </div>
      )}

      {/* Main Viewport */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 px-4 sm:px-8 bg-white border-b border-slate-200 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 rounded-md"
              aria-label="Abrir menu"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>

            <div className="text-sm text-slate-500 truncate">
              <span className="hidden sm:inline">{school.schoolName}</span>
              <span className="hidden sm:inline mx-2 text-slate-300">/</span>
              <span className="font-semibold text-slate-900">{currentNav.label}</span>
            </div>
          </div>

          {renderTopAction()}
        </header>

        <main className="flex-1 p-4 sm:p-8 max-w-7xl w-full mx-auto">
          {loadError && (
            <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-md text-sm text-red-800">
              {loadError}
            </div>
          )}

          {loading ? (
            <div className="bg-white border border-slate-200 rounded-lg p-8 space-y-4">
              <div className="h-6 w-56 bg-slate-100 rounded animate-pulse" />
              <div className="h-12 bg-slate-100 rounded animate-pulse" />
              <div className="h-12 bg-slate-100 rounded animate-pulse" />
              <div className="h-12 bg-slate-100 rounded animate-pulse" />
            </div>
          ) : (
            <>
              {activeTab === 'overview' && (
                <div className="space-y-8">
                  {/* KPI Strip */}
                  <div className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-slate-200 rounded-lg divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
                    <div className="p-5">
                      <div className="text-xs text-slate-500">Disciplinas</div>
                      <div className="mt-1 text-2xl font-bold text-slate-900 font-mono-num">
                        {bundle.subjects.length}
                      </div>
                    </div>
                    <div className="p-5">
                      <div className="text-xs text-slate-500">Turmas Ativas</div>
                      <div className="mt-1 text-2xl font-bold text-slate-900 font-mono-num">
                        {bundle.classes.length}
                      </div>
                    </div>
                    <div className="p-5">
                      <div className="text-xs text-slate-500">Professores</div>
                      <div className="mt-1 text-2xl font-bold text-slate-900 font-mono-num">
                        {bundle.teachers.length}
                      </div>
                    </div>
                    <div className="p-5">
                      <div className="text-xs text-slate-500">Lotação Concluída</div>
                      <div className="mt-1 text-2xl font-bold text-blue-700 font-mono-num">
                        {overviewStats.completionPct}%
                      </div>
                      <div className="mt-0.5 text-xs text-slate-500 font-mono-num">
                        {overviewStats.allocatedSlots}/{overviewStats.totalSlots} componentes
                      </div>
                    </div>
                  </div>

                  {/* Two-Column Operational Overview */}
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                    {/* Classes Allocation Status */}
                    <section className="lg:col-span-7 bg-white border border-slate-200 rounded-lg overflow-hidden">
                      <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
                        <h2 className="text-sm font-bold text-slate-900">
                          Situação da Lotação por Turma
                        </h2>
                        <button
                          type="button"
                          onClick={() => setActiveTab('allocation')}
                          className="text-xs font-semibold text-blue-700 hover:underline whitespace-nowrap"
                        >
                          Ir para Lotação
                        </button>
                      </div>

                      {bundle.classes.length === 0 ? (
                        <div className="p-8 text-center text-sm text-slate-500">
                          Cadastre disciplinas e turmas para acompanhar o preenchimento da lotação.
                        </div>
                      ) : (
                        <div className="divide-y divide-slate-200">
                          {bundle.classes.map((cls) => {
                            const classSubs = cls.subjectIds
                              .map((id) => subjectMap.get(id))
                              .filter((s): s is Subject => Boolean(s));
                            const done = classSubs.filter((s) =>
                              bundle.allocations.some(
                                (a) => a.classId === cls.id && a.subjectId === s.id,
                              ),
                            ).length;
                            const pct =
                              classSubs.length > 0 ? Math.round((done / classSubs.length) * 100) : 0;

                            return (
                              <div
                                key={cls.id}
                                className="px-6 py-3.5 flex items-center justify-between gap-4"
                              >
                                <div className="min-w-0">
                                  <div className="text-sm font-semibold text-slate-900 truncate">
                                    {cls.name}
                                  </div>
                                  <div className="text-xs text-slate-500 font-mono-num">
                                    {done}/{classSubs.length} disciplinas ·{' '}
                                    {formatHours(cls.totalWorkload)}
                                  </div>
                                </div>
                                <div className="flex items-center gap-3 w-40 shrink-0">
                                  <div className="flex-1 h-2 bg-slate-200 rounded-full overflow-hidden">
                                    <div
                                      className={`h-full ${pct === 100 ? 'bg-emerald-600' : 'bg-blue-700'}`}
                                      style={{ width: `${pct}%` }}
                                    />
                                  </div>
                                  <span className="font-mono-num text-xs font-semibold text-slate-700 w-9 text-right">
                                    {pct}%
                                  </span>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </section>

                    {/* Teacher Regência Summary */}
                    <section className="lg:col-span-5 bg-white border border-slate-200 rounded-lg overflow-hidden">
                      <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
                        <h2 className="text-sm font-bold text-slate-900">
                          Capacidade de Regência Docente
                        </h2>
                        <button
                          type="button"
                          onClick={() => setActiveTab('teachers')}
                          className="text-xs font-semibold text-blue-700 hover:underline whitespace-nowrap"
                        >
                          Ver Professores
                        </button>
                      </div>

                      <div className="p-6 border-b border-slate-200 grid grid-cols-3 gap-4 text-center">
                        <div>
                          <div className="text-xs text-slate-500">Limite Total</div>
                          <div className="mt-1 text-base font-bold font-mono-num text-slate-900">
                            {formatHours(overviewStats.totalRegenciaCapacity)}
                          </div>
                        </div>
                        <div>
                          <div className="text-xs text-slate-500">Alocada</div>
                          <div className="mt-1 text-base font-bold font-mono-num text-blue-700">
                            {formatHours(overviewStats.totalRegenciaUsed)}
                          </div>
                        </div>
                        <div>
                          <div className="text-xs text-slate-500">Disponível</div>
                          <div className="mt-1 text-base font-bold font-mono-num text-emerald-700">
                            {formatHours(overviewStats.totalRegenciaFree)}
                          </div>
                        </div>
                      </div>

                      {bundle.teachers.length === 0 ? (
                        <div className="p-8 text-center text-sm text-slate-500">
                          Nenhum professor cadastrado ainda.
                        </div>
                      ) : (
                        <div className="divide-y divide-slate-200 max-h-72 overflow-y-auto">
                          {bundle.teachers.slice(0, 8).map((teacher) => {
                            const used = getTeacherAllocatedRegencia(
                              teacher.id,
                              bundle.allocations,
                            );
                            const remaining = Math.max(
                              0,
                              Math.round((teacher.regenciaHours - used) * 100) / 100,
                            );
                            return (
                              <div
                                key={teacher.id}
                                className="px-6 py-3 flex items-center justify-between gap-3"
                              >
                                <div className="min-w-0">
                                  <div className="text-sm font-medium text-slate-900 truncate">
                                    {teacher.fullName}
                                  </div>
                                  <div className="text-xs text-slate-500 truncate">
                                    {teacher.areaAtuacao}
                                  </div>
                                </div>
                                <div className="text-right font-mono-num text-xs shrink-0">
                                  <div className="font-semibold text-slate-900">
                                    {formatHours(used)} / {formatHours(teacher.regenciaHours)}
                                  </div>
                                  <div
                                    className={
                                      remaining === 0 ? 'text-emerald-700' : 'text-slate-500'
                                    }
                                  >
                                    Saldo: {formatHours(remaining)}
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </section>
                  </div>
                </div>
              )}

              {activeTab === 'subjects' && (
                <SubjectsTab
                  schoolId={school.id}
                  subjects={bundle.subjects}
                  classes={bundle.classes}
                  teachers={bundle.teachers}
                  allocations={bundle.allocations}
                  onRefresh={refreshData}
                  triggerCreateSignal={subjectCreateSignal}
                />
              )}

              {activeTab === 'classes' && (
                <ClassesTab
                  schoolId={school.id}
                  subjects={bundle.subjects}
                  classes={bundle.classes}
                  allocations={bundle.allocations}
                  onRefresh={refreshData}
                  triggerCreateSignal={classCreateSignal}
                />
              )}

              {activeTab === 'teachers' && (
                <TeachersTab
                  schoolId={school.id}
                  teachers={bundle.teachers}
                  allocations={bundle.allocations}
                  onRefresh={refreshData}
                  triggerCreateSignal={teacherCreateSignal}
                />
              )}

              {activeTab === 'allocation' && (
                <AllocationTab
                  schoolId={school.id}
                  classes={bundle.classes}
                  subjects={bundle.subjects}
                  teachers={bundle.teachers}
                  allocations={bundle.allocations}
                  onRefresh={refreshData}
                />
              )}

              {activeTab === 'reports' && (
                <ReportsTab
                  school={school}
                  subjects={bundle.subjects}
                  classes={bundle.classes}
                  teachers={bundle.teachers}
                  allocations={bundle.allocations}
                />
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
