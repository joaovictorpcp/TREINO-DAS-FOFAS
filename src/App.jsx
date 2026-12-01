import React from 'react';
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import { WorkoutProvider } from './context/WorkoutContext';
import { StudentProvider } from './context/StudentContext';
import { ExerciseProvider } from './context/ExerciseContext';
import Layout from './components/Layout/Layout';
import Dashboard from './pages/Dashboard';
import CreateWorkout from './pages/CreateWorkout';
import WorkoutsPage from './pages/WorkoutsPage';
import StudentsPage from './pages/StudentsPage';
import StudentGateway from './pages/StudentGateway';
import MesocycleBuilder from './pages/MesocycleBuilder';
import PerformancePage from './pages/PerformancePage';
import WeightTrackerPage from './pages/WeightTrackerPage';
import CalculatorPage from './pages/CalculatorPage';
import './styles/index.css';
import { AuthProvider,useAuth } from './context/AuthContext';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import ProtectedRoute from './components/Auth/ProtectedRoute';
import AdminRoute from './components/Auth/AdminRoute';
import NotFoundPage from './pages/NotFoundPage';
import StudentArea from './pages/StudentArea';
import StudentPlanningPage from './pages/StudentPlanningPage';
import ResetPasswordPage from './pages/ResetPasswordPage';
import AthleteProfilePage from './pages/AthleteProfilePage';
import SportAssessmentsPage from './pages/SportAssessmentsPage';
import PeriodizationPage from './pages/PeriodizationPage';
import ReportsPage from './pages/ReportsPage';
import RouteErrorBoundary from './components/RouteErrorBoundary';

function App() {
  return (
    <AuthProvider>
      <AccountData/>
    </AuthProvider>
  );
}

// Remount data providers when account or verified access role changes.
function AccountData(){const {session,role}=useAuth();const key=(session?.user?.id||'guest')+':'+(role||'unverified');return <StudentProvider key={key}><ExerciseProvider><WorkoutProvider><Router><MainContent/></Router></WorkoutProvider></ExerciseProvider></StudentProvider>;}

// Separate component to access useStudent context
const MainContent = () => {
  return (
    <Layout>
      <RouteErrorBoundary><Routes>
        <Route path="/" element={<LoginPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        <Route path="/gateway" element={<ProtectedRoute><StudentGateway /></ProtectedRoute>} />
        <Route path="/register" element={<RegisterPage />} />

        {/* ALUNO AREA */}
        <Route path="/area-do-aluno" element={<ProtectedRoute><StudentArea /></ProtectedRoute>} />
        <Route path="/aluno-planejamento" element={<ProtectedRoute><StudentPlanningPage /></ProtectedRoute>} />

        {/* Protected COACH Routes */}
        <Route path="/dashboard" element={<AdminRoute><Dashboard /></AdminRoute>} />
        <Route path="/create" element={<AdminRoute><CreateWorkout /></AdminRoute>} />
        <Route path="/mesocycle-builder" element={<AdminRoute><MesocycleBuilder /></AdminRoute>} />
        <Route path="/students" element={<AdminRoute><StudentsPage /></AdminRoute>} />

        {/* SHARED Routes (Accessible by both, provided they have student context selected) */}
        <Route path="/workouts" element={<ProtectedRoute><WorkoutsPage /></ProtectedRoute>} />
        <Route path="/edit/:id" element={<ProtectedRoute><CreateWorkout /></ProtectedRoute>} />
        <Route path="/performance" element={<ProtectedRoute><PerformancePage /></ProtectedRoute>} />
        <Route path="/perfil-esportivo" element={<ProtectedRoute><AthleteProfilePage /></ProtectedRoute>} />
        <Route path="/avaliacoes-esportivas" element={<ProtectedRoute><SportAssessmentsPage /></ProtectedRoute>} />
        <Route path="/periodizacao" element={<ProtectedRoute><PeriodizationPage /></ProtectedRoute>} />
        <Route path="/relatorios" element={<ProtectedRoute><ReportsPage /></ProtectedRoute>} />
        <Route path="/weight" element={<ProtectedRoute><WeightTrackerPage /></ProtectedRoute>} />
        <Route path="/calculator" element={<ProtectedRoute><CalculatorPage /></ProtectedRoute>} />

        {/* 404 Catch-All */}
        <Route path="*" element={<NotFoundPage />} />
      </Routes></RouteErrorBoundary>
    </Layout>
  );
};

export default App;
