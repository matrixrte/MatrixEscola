import React, { useState } from 'react';
import { DirectorDashboard } from './components/DirectorDashboard';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LoginView } from './components/LoginView';
import { SuperAdminDashboard } from './components/SuperAdminDashboard';
import { clearSessionToken } from './services/apiService';
import type { ActiveSession, School } from './types';

function AppShell() {
  const [session, setSession] = useState<ActiveSession | null>(null);

  const handleLogout = () => {
    clearSessionToken();
    setSession(null);
  };

  const handleEnterSchoolFromSuper = (school: School) => {
    setSession({ role: 'director', school, viaSuperAdmin: true });
  };

  const handleBackToSuperAdmin = () => {
    setSession({ role: 'superadmin' });
  };

  if (!session) {
    return <LoginView onAuthenticated={(nextSession) => setSession(nextSession)} />;
  }

  if (session.role === 'superadmin') {
    return (
      <SuperAdminDashboard
        onEnterSchool={handleEnterSchoolFromSuper}
        onLogout={handleLogout}
      />
    );
  }

  return (
    <DirectorDashboard
      school={session.school}
      viaSuperAdmin={session.viaSuperAdmin}
      onBackToSuperAdmin={handleBackToSuperAdmin}
      onLogout={handleLogout}
    />
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppShell />
    </ErrorBoundary>
  );
}
