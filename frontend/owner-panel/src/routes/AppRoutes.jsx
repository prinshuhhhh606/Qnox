import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import GymOwnerLayout from '../layouts/GymOwnerLayout';
import GymOwnerRoute from './GymOwnerRoute';
import GymOwnerDashboardPage from '../pages/GymOwnerDashboardPage';
import GymOwnerRegisterPage from '../pages/GymOwnerRegisterPage';
import GymOwnerOnboardPage from '../pages/GymOwnerOnboardPage';

export default function AppRoutes() {
  return (
    <Routes>
      {/* Partner Registration & Invitation Onboarding */}
      <Route path="/register" element={<GymOwnerRegisterPage />} />
      <Route path="/gym-owner/register" element={<GymOwnerRegisterPage />} />
      <Route path="/onboard" element={<GymOwnerOnboardPage />} />
      <Route path="/gym-owner/onboard" element={<GymOwnerOnboardPage />} />

      {/* Dedicated Protected Gym Owner Command Suite */}
      <Route
        path="/"
        element={
          <GymOwnerRoute>
            <GymOwnerLayout />
          </GymOwnerRoute>
        }
      >
        <Route index element={<GymOwnerDashboardPage />} />
        <Route path="dashboard" element={<GymOwnerDashboardPage />} />
      </Route>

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
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>

      {/* Fallback */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
