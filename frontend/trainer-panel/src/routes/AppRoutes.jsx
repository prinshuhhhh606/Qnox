import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import TrainerRoute from './TrainerRoute';
import TrainerDashboardPage from '../pages/TrainerDashboardPage';
import JoinAsTrainerPage from '../pages/JoinAsTrainerPage';
import ApplicationStatusPage from '../pages/ApplicationStatusPage';

export default function AppRoutes() {
  return (
    <Routes>
      <Route path="/join-as-trainer" element={<JoinAsTrainerPage />} />
      <Route path="/trainer/join-as-trainer" element={<JoinAsTrainerPage />} />
      <Route path="/application-status" element={<ApplicationStatusPage />} />
      <Route path="/trainer/application-status" element={<ApplicationStatusPage />} />
      <Route
        path="/"
        element={
          <TrainerRoute>
            <TrainerDashboardPage />
          </TrainerRoute>
        }
      />
      <Route
        path="/trainer/*"
        element={
          <TrainerRoute>
            <TrainerDashboardPage />
          </TrainerRoute>
        }
      />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
