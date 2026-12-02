import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';

// Layouts
import PublicLayout from '../layouts/PublicLayout';
import CustomerLayout from '../layouts/CustomerLayout';
import GymOwnerLayout from '../layouts/GymOwnerLayout';

// Route Guards
import CustomerRoute from './CustomerRoute';
import TrainerRoute from './TrainerRoute';
import GymOwnerRoute from './GymOwnerRoute';

// Public & Customer Pages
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
import CustomerDashboardPage from '../pages/CustomerDashboardPage';
import TrainerDashboardPage from '../pages/TrainerDashboardPage';
import GymOwnerDashboardPage from '../pages/GymOwnerDashboardPage';
import GymOwnerOnboardPage from '../pages/GymOwnerOnboardPage';
import GymOwnerRegisterPage from '../pages/GymOwnerRegisterPage';

export default function AppRoutes() {
  const tenantSubdomain = getTenantSubdomain();
  const activeGymVisitor = typeof window !== 'undefined' &&
    Boolean(window.sessionStorage.getItem('qnox_visitor_active_gym'));
  const isTenantVisitor = Boolean(tenantSubdomain) || activeGymVisitor;

  return (
    <Routes>
      {/* 1. PUBLIC WEBSITE ROUTES */}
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

      {/* 2. CUSTOMER RESIDENCY PORTAL */}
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

      {/* 3. TRAINER PORTAL (With Dedicated Master Trainer Access Gate) */}
      <Route
        path="/trainer"
        element={
          <TrainerRoute>
            <TrainerDashboardPage />
          </TrainerRoute>
        }
      >
        <Route index element={<TrainerDashboardPage />} />
        <Route path="dashboard" element={<TrainerDashboardPage />} />
      </Route>

      {/* Public Onboarding with Pre-Approval Invitation Token */}
      <Route
        path="/gym-owner/register"
        element={isTenantVisitor ? <Navigate to="/" replace /> : <GymOwnerRegisterPage />}
      />
      <Route path="/gym-owner/onboard" element={<GymOwnerOnboardPage />} />

      {/* 4. GYM OWNER PANEL (Protected SaaS Partner Suite) */}
      <Route
        path="/gym-owner"
        element={
          <GymOwnerRoute>
            <GymOwnerLayout />
          </GymOwnerRoute>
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
