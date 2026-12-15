import React, { useState } from 'react';
import { ArrowRight, Building2, Eye, EyeOff, KeyRound, ShieldCheck } from 'lucide-react';
import { loginAsDirector, loginAsSuperAdmin } from '../services/apiService';
import type { ActiveSession } from '../types';
import { extractFriendlyError } from '../utils/formatters';

interface LoginViewProps {
  onAuthenticated: (session: ActiveSession) => void;
}

type AccessMode = 'director' | 'superadmin';

export function LoginView({ onAuthenticated }: LoginViewProps) {
  const [mode, setMode] = useState<AccessMode>('director');
  const [accessCode, setAccessCode] = useState('');
  const [showCode, setShowCode] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleModeChange = (nextMode: AccessMode) => {
    setMode(nextMode);
    setAccessCode('');
    setShowCode(false);
    setErrorMessage(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const trimmedCode = accessCode.trim();
    if (!trimmedCode) {
      setErrorMessage('Informe o código de acesso para continuar.');
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'superadmin') {
        await loginAsSuperAdmin(trimmedCode);
        onAuthenticated({ role: 'superadmin' });
        return;
      }

      const school = await loginAsDirector(trimmedCode);
      onAuthenticated({ role: 'director', school });
    } catch (err) {
      setErrorMessage(extractFriendlyError(err, 'Código de acesso inválido.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-slate-50">
      {/* Left Institutional Panel */}
      <aside className="lg:col-span-5 bg-slate-900 text-slate-100 p-8 sm:p-12 lg:p-14 flex flex-col justify-between">
        <div>
          <div className="text-lg font-bold tracking-tight text-white">SigeEscolar</div>

          <div className="mt-14 max-w-md">
            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-white leading-tight">
              Gestão curricular e lotação docente com controle real de regência.
            </h1>
            <p className="mt-5 text-sm sm:text-base text-slate-300 leading-relaxed">
              Sistema administrativo para diretores escolares e gestão de rede. Organize matrizes curriculares, feche turmas com carga horária exata e aloque professores respeitando o limite de regência.
            </p>
          </div>

          <div className="mt-12 border-t border-slate-800 pt-8 space-y-5 max-w-md">
            <div>
              <h2 className="text-sm font-semibold text-white">
                01. Matriz Curricular e Turmas
              </h2>
              <p className="mt-1 text-xs text-slate-400 leading-relaxed">
                Cadastro de disciplinas da Base Comum, Diversificada e Flexível com validação automática da carga horária total de cada turma.
              </p>
            </div>
            <div>
              <h2 className="text-sm font-semibold text-white">
                02. Lotação com Bloqueio de Regência
              </h2>
              <p className="mt-1 text-xs text-slate-400 leading-relaxed">
                Separação clara entre Regência e Planejamento. O sistema impede alocação acima do limite de regência de cada professor.
              </p>
            </div>
            <div>
              <h2 className="text-sm font-semibold text-white">
                03. Consultas Integradas e Relatórios em PDF
              </h2>
              <p className="mt-1 text-xs text-slate-400 leading-relaxed">
                Visão por professor, grade completa por turma e alinhamento curricular por disciplina com exportação pronta para impressão.
              </p>
            </div>
          </div>
        </div>

        <div className="mt-12 pt-6 border-t border-slate-800 text-xs text-slate-400">
          SigeEscolar · Gestão Administrativa Escolar
        </div>
      </aside>

      {/* Right Access Form */}
      <main className="lg:col-span-7 flex items-center justify-center p-6 sm:p-12">
        <div className="w-full max-w-md bg-white border border-slate-200 rounded-lg p-8 sm:p-10">
          <div className="mb-7">
            <h2 className="text-2xl font-bold tracking-tight text-slate-900">
              Acesso ao Sistema
            </h2>
            <p className="mt-1.5 text-sm text-slate-600">
              Selecione o perfil e informe apenas o código de acesso.
            </p>
          </div>

          {/* Segmented Access Switch */}
          <div
            role="tablist"
            aria-label="Tipo de acesso"
            className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-md mb-6"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'director'}
              onClick={() => handleModeChange('director')}
              className={`flex items-center justify-center gap-2 py-2.5 px-3 text-xs font-semibold rounded transition-colors whitespace-nowrap shrink-0 ${
                mode === 'director'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Building2 className="w-4 h-4 shrink-0" />
              Diretor Escolar
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'superadmin'}
              onClick={() => handleModeChange('superadmin')}
              className={`flex items-center justify-center gap-2 py-2.5 px-3 text-xs font-semibold rounded transition-colors whitespace-nowrap shrink-0 ${
                mode === 'superadmin'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ShieldCheck className="w-4 h-4 shrink-0" />
              Super Usuário
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label
                htmlFor="access-code-input"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Código de Acesso
              </label>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="access-code-input"
                  type={mode === 'superadmin' && !showCode ? 'password' : 'text'}
                  autoComplete="off"
                  value={accessCode}
                  onChange={(e) => {
                    setAccessCode(e.target.value);
                    if (errorMessage) setErrorMessage(null);
                  }}
                  placeholder={
                    mode === 'superadmin'
                      ? 'Digite o código de acesso'
                      : 'Digite o código de acesso da escola'
                  }
                  className="w-full pl-10 pr-10 py-2.5 text-sm font-mono-num bg-white border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 placeholder:font-sans focus:outline-none focus:ring-2 focus:ring-blue-700 focus:border-blue-700"
                />
                {mode === 'superadmin' && (
                  <button
                    type="button"
                    onClick={() => setShowCode((v) => !v)}
                    aria-label={showCode ? 'Ocultar código' : 'Mostrar código'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                  >
                    {showCode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                )}
              </div>
              <p className="mt-1.5 text-xs text-slate-500">
                {mode === 'superadmin'
                  ? 'Acesso administrativo exclusivo por código.'
                  : 'Informe o código fornecido pelo Super Usuário.'}
              </p>
            </div>

            {errorMessage && (
              <div
                role="alert"
                className="p-3.5 rounded-md bg-red-50 border border-red-200 text-xs text-red-800 leading-relaxed"
              >
                {errorMessage}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-semibold text-white bg-blue-700 rounded-md hover:bg-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 disabled:opacity-60 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
            >
              {submitting ? (
                'Validando código...'
              ) : (
                <>
                  Entrar no Sistema
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>
        </div>
      </main>
    </div>
  );
}
