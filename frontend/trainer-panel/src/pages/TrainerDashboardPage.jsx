import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Capacitor } from '@capacitor/core';
import TrainerDashboard from '../components/TrainerDashboard';
import { useAuth } from '../hooks/useAuth';
import { useNotifications } from '../hooks/useNotifications';
import APP_CONFIG from '../config/appConfig';

export default function TrainerDashboardPage() {
  const { currentUser, logout } = useAuth();
  const { showToast } = useNotifications();
  const navigate = useNavigate();

  const handleBackToSite = () => {
    if (Capacitor.isNativePlatform()) {
      const target = APP_CONFIG.VISITOR_APP_URL || 'https://qnox.vercel.app';
      window.open(target, '_system', 'noopener,noreferrer') || window.open(target, '_blank', 'noopener,noreferrer');
      return;
    }
    if (window.location.port === '3002') {
      window.location.href = 'http://localhost:3000';
    } else {
      window.location.assign(APP_CONFIG.VISITOR_APP_URL || 'https://qnox.vercel.app');
    }
  };

  const handleLogout = () => {
    logout();
    navigate('/');
  };

  return (
    <div className="min-h-screen bg-[#050505]">
      <TrainerDashboard
        currentUser={currentUser}
        onBackToSite={handleBackToSite}
        onLogout={handleLogout}
        onShowToast={(msg, type) => showToast({ type: type || 'info', message: msg })}
      />
    </div>
  );
}
