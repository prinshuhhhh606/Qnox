import React, { useEffect } from 'react';
import { Routes, Route, Navigate, useNavigate } from 'react-router-dom';
import { Capacitor } from '@capacitor/core';
import { ArrowUpRight } from 'lucide-react';
import { getWebsiteBaseUrl, openExternalWebsite } from '../utils/tenantDomain';

// Layouts
import PublicLayout from '../layouts/PublicLayout';
import CustomerLayout from '../layouts/CustomerLayout';
import TrainerLayout from '../layouts/TrainerLayout';
import AdminLayout from '../layouts/AdminLayout';
import GymOwnerLayout from '../layouts/GymOwnerLayout';

// Route Guards
import CustomerRoute from './CustomerRoute';
import TrainerRoute from './TrainerRoute';
import AdminRoute from './AdminRoute';
import GymOwnerRoute from './GymOwnerRoute';

// Public Pages
import Home from '../pages/Home';
import ClubsPage from '../pages/ClubsPage';
import SanctuariesPage from '../pages/SanctuariesPage';
import MembershipPage from '../pages/MembershipPage';
import TimetablePage from '../pages/TimetablePage';
import TrainersPage from '../pages/TrainersPage';
import PressPage from '../pages/PressPage';
import JoinAsTrainerPage from '../pages/JoinAsTrainerPage';
import ApplicationStatusPage from '../pages/ApplicationStatusPage';
import PublicGymPage from '../pages/PublicGymPage';
import { getTenantSubdomain } from '../utils/tenantDomain';

// Module Pages
import CustomerDashboardPage from '../modules/customer/pages/CustomerDashboardPage';
import TrainerDashboardPage from '../modules/trainer/pages/TrainerDashboardPage';
import AdminDashboardPage from '../modules/admin/pages/AdminDashboardPage';
import GymOwnerDashboardPage from '../pages/GymOwnerDashboardPage';
import GymOwnerOnboardPage from '../pages/GymOwnerOnboardPage';
import GymOwnerRegisterPage from '../pages/GymOwnerRegisterPage';

function NativeWebsitePortalRedirect({ webPath = '/gym-owner', label = 'QNOX Web Portal' }) {
  const navigate = useNavigate();
  const targetUrl = `${getWebsiteBaseUrl()}${webPath}`;

  useEffect(() => {
    openExternalWebsite(targetUrl);
  }, [targetUrl]);

  return (
    <div className="min-h-screen bg-[#050505] text-[#e5e5e5] flex flex-col items-center justify-center p-6 text-center space-y-5">
      <p className="text-[10px] font-mono tracking-[0.28em] uppercase text-[#c5a880]">
        QNOX WEB PORTAL
      </p>
      <h1 className="font-serif text-2xl text-white">{label}</h1>
      <p className="text-xs text-neutral-400 max-w-sm leading-relaxed">
        {label} operates on the QNOX Website. Tap below if your browser did not open automatically.
      </p>
      <div className="flex flex-col sm:flex-row gap-3 w-full max-w-xs">
        <button
          type="button"
          onClick={() => openExternalWebsite(targetUrl)}
          className="w-full py-3 bg-[#c5a880] hover:bg-white text-black font-semibold text-xs uppercase tracking-widest flex items-center justify-center gap-2 transition"
        >
          <span>Open Website</span>
          <ArrowUpRight className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => navigate('/', { replace: true })}
          className="w-full py-3 border border-white/20 text-white text-xs uppercase tracking-widest"
        >
          Back to Customer App
        </button>
      </div>
    </div>
  );
}

export default function AppRoutes() {
  const isNativeApp = Capacitor.isNativePlatform();
  const tenantSubdomain = getTenantSubdomain();
  const activeGymVisitor = typeof window !== 'undefined' &&
    Boolean(window.sessionStorage.getItem('qnox_visitor_active_gym'));
  const isTenantVisitor = Boolean(tenantSubdomain) || activeGymVisitor;

  return (
    <Routes>
      {/* 1. PUBLIC ROUTES */}
      <Route element={<PublicLayout />}>
        <Route
          path="/"
          element={tenantSubdomain ? <PublicGymPage identifierOverride={tenantSubdomain} /> : <Home />}
        />
        <Route path="/clubs" element={<ClubsPage />} />
        <Route path="/sanctuaries" element={<SanctuariesPage />} />
        <Route path="/membership" element={tenantSubdomain ? <PublicGymPage identifierOverride={tenantSubdomain} page="membership" /> : <MembershipPage />} />
        <Route path="/timetable" element={tenantSubdomain ? <PublicGymPage identifierOverride={tenantSubdomain} page="timetable" /> : <TimetablePage />} />
        <Route path="/trainers" element={tenantSubdomain ? <PublicGymPage identifierOverride={tenantSubdomain} page="trainers" /> : <TrainersPage />} />
        <Route path="/facilities" element={tenantSubdomain ? <PublicGymPage identifierOverride={tenantSubdomain} page="facilities" /> : <Navigate to="/" replace />} />
        <Route path="/gallery" element={tenantSubdomain ? <PublicGymPage identifierOverride={tenantSubdomain} page="gallery" /> : <Navigate to="/" replace />} />
        <Route path="/sanctuary" element={tenantSubdomain ? <PublicGymPage identifierOverride={tenantSubdomain} page="sanctuary" /> : <Navigate to="/" replace />} />
        <Route path="/location" element={tenantSubdomain ? <PublicGymPage identifierOverride={tenantSubdomain} page="location" /> : <Navigate to="/" replace />} />
        <Route path="/press" element={<PressPage />} />
        <Route path="/join-as-trainer" element={<JoinAsTrainerPage />} />
        <Route path="/trainer/application-status" element={<ApplicationStatusPage />} />
        <Route path="/gym/:identifier" element={<PublicGymPage />} />
        <Route path="/gym/:identifier/:section" element={<PublicGymPage />} />
        <Route path="/club/:identifier" element={<PublicGymPage />} />
        <Route path="/club/:identifier/:section" element={<PublicGymPage />} />
      </Route>

      {/* 2. CUSTOMER PANEL (Protected) */}
      <Route
        path="/customer"
        element={
          <CustomerRoute>
            <CustomerLayout />
          </CustomerRoute>
        }
      >
        <Route index element={<CustomerDashboardPage />} />
        <Route path="dashboard" element={<CustomerDashboardPage />} />
      </Route>
      <Route
        path="/portal"
        element={
          <CustomerRoute>
            <CustomerLayout />
          </CustomerRoute>
        }
      >
        <Route index element={<CustomerDashboardPage />} />
      </Route>

      {/* 3. TRAINER PANEL (Protected & Approved Only) */}
      <Route
        path="/trainer"
        element={
          <TrainerRoute>
            <TrainerLayout />
          </TrainerRoute>
        }
      >
        <Route index element={<TrainerDashboardPage />} />
        <Route path="dashboard" element={<TrainerDashboardPage />} />
      </Route>

      {/* 4. ADMIN PANEL (Website-only inside Customer APK) */}
      <Route
        path="/admin/*"
        element={
          isNativeApp ? (
            <NativeWebsitePortalRedirect webPath="/admin" label="Super Admin Web Portal" />
          ) : (
            <AdminRoute>
              <AdminLayout />
            </AdminRoute>
          )
        }
      >
        <Route index element={<AdminDashboardPage />} />
        <Route path="dashboard" element={<AdminDashboardPage />} />
      </Route>

      {/* Public Onboarding & Gym Owner Panel (Website-only inside Customer APK) */}
      <Route
        path="/onboard"
        element={
          isNativeApp ? (
            <NativeWebsitePortalRedirect webPath="/onboard" label="Gym Owner Onboarding Website" />
          ) : (
            <GymOwnerOnboardPage />
          )
        }
      />
      <Route
        path="/gym-owner/register"
        element={
          isNativeApp ? (
            <NativeWebsitePortalRedirect webPath="/gym-owner/register" label="Gym Owner Registration Website" />
          ) : isTenantVisitor ? (
            <Navigate to="/" replace />
          ) : (
            <GymOwnerRegisterPage />
          )
        }
      />
      <Route
        path="/gym-owner/onboard"
        element={
          isNativeApp ? (
            <NativeWebsitePortalRedirect webPath="/onboard" label="Gym Owner Onboarding Website" />
          ) : (
            <GymOwnerOnboardPage />
          )
        }
      />

      {/* 5. GYM OWNER PANEL (Protected SaaS Partner Suite) */}
      <Route
        path="/gym-owner"
        element={
          isNativeApp ? (
            <NativeWebsitePortalRedirect webPath="/gym-owner" label="Gym Owner Web Portal" />
          ) : (
            <GymOwnerRoute>
              <GymOwnerLayout />
            </GymOwnerRoute>
          )
        }
      >
        <Route index element={<GymOwnerDashboardPage />} />
        <Route path="dashboard" element={<GymOwnerDashboardPage />} />
      </Route>

      {/* Fallback */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
