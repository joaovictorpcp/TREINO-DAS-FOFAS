import React from 'react';
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import { WorkoutProvider } from './context/WorkoutContext';
import { StudentProvider } from './context/StudentContext';
import { ExerciseProvider } from './context/ExerciseContext';
import Layout from './components/Layout/Layout';









import './styles/index.css';
import { AuthProvider,useAuth } from './context/AuthContext';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import ProtectedRoute from './components/Auth/ProtectedRoute';
import AdminRoute from './components/Auth/AdminRoute';
import NotFoundPage from './pages/NotFoundPage';


import ResetPasswordPage from './pages/ResetPasswordPage';




import RouteErrorBoundary from './components/RouteErrorBoundary';

const Dashboard=React.lazy(()=>import('./pages/Dashboard'));
const CreateWorkout=React.lazy(()=>import('./pages/CreateWorkout'));
const WorkoutsPage=React.lazy(()=>import('./pages/WorkoutsPage'));
const StudentsPage=React.lazy(()=>import('./pages/StudentsPage'));
const StudentGateway=React.lazy(()=>import('./pages/StudentGateway'));
const MesocycleBuilder=React.lazy(()=>import('./pages/MesocycleBuilder'));
const PerformancePage=React.lazy(()=>import('./pages/PerformancePage'));
const WeightTrackerPage=React.lazy(()=>import('./pages/WeightTrackerPage'));
const CalculatorPage=React.lazy(()=>import('./pages/CalculatorPage'));
const StudentArea=React.lazy(()=>import('./pages/StudentArea'));
const StudentPlanningPage=React.lazy(()=>import('./pages/StudentPlanningPage'));
const AthleteProfilePage=React.lazy(()=>import('./pages/AthleteProfilePage'));
const SportAssessmentsPage=React.lazy(()=>import('./pages/SportAssessmentsPage'));
const PeriodizationPage=React.lazy(()=>import('./pages/PeriodizationPage'));
const ExerciseLibraryPage=React.lazy(()=>import('./pages/ExerciseLibraryPage'));
const ReportsPage=React.lazy(()=>import('./pages/ReportsPage'));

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
      <RouteErrorBoundary><React.Suspense fallback={<div className="page-container"><p role="status" aria-live="polite">Carregando página...</p></div>}><Routes>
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
        <Route path="/biblioteca-exercicios" element={<AdminRoute><ExerciseLibraryPage /></AdminRoute>} />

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
      </Routes></React.Suspense></RouteErrorBoundary>
    </Layout>
  );
};

export default App;
