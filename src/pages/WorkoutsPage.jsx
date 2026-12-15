import React, { useState } from 'react';
import { useWorkout } from '../context/WorkoutContext';
import { useNavigate } from 'react-router-dom';
import { Calendar, List, Download, X, StickyNote, CheckCircle, Circle, ArrowRight, Dumbbell, Bike, Footprints, Waves, Clock, MapPin, LayoutGrid, CheckSquare, Square, Trash2, Copy } from 'lucide-react';
import { useStudent } from '../context/StudentContext';
import { useAuth } from '../context/AuthContext';
import styles from './WorkoutsPage.module.css';
import AttendanceCalendar from '../components/Student/AttendanceCalendar';

const WorkoutsPage = () => {
    const { workouts, clearWorkouts, importMesocycle, bulkDeleteWorkouts, bulkDuplicateWorkouts } = useWorkout();
    const { selectedStudentId, students } = useStudent();
    const { session, role } = useAuth();
    const navigate = useNavigate();

    const activeId = role === 'aluno' ? session?.user?.id : selectedStudentId;

    const [viewMode, setViewMode] = useState('calendar'); // 'calendar' | 'list'

    // Import Modal State
    const [isImportModalOpen, setIsImportModalOpen] = useState(false);
    const [importSourceStudentId, setImportSourceStudentId] = useState('');
    const [importSourceMeso, setImportSourceMeso] = useState('');
    const [keepData, setKeepData] = useState(false);

    // Derived state for import options
    const sourceStudentWorkouts = importSourceStudentId
        ? workouts.filter(w => w.studentId === importSourceStudentId)
        : [];
    const sourceMesocycles = [...new Set(sourceStudentWorkouts.map(w => w.meta?.mesocycle || 1))].sort((a, b) => b - a);

    const handleImportWrapper = () => {
        if (!importSourceStudentId || !importSourceMeso) return;
        try {
            const count = importMesocycle(importSourceStudentId, selectedStudentId, parseInt(importSourceMeso), keepData);
            alert(`${count} treinos importados com sucesso!`);
            setIsImportModalOpen(false);
            setImportSourceStudentId('');
            setImportSourceMeso('');
            setKeepData(false);
        } catch (error) {
            alert(error.message);
        }
    };

    // Filter by Student
    const displayedWorkouts = activeId
        ? workouts.filter(w => w.studentId === activeId)
        : workouts;

    const handleClearAll = () => {
        if (window.confirm("Tem certeza que deseja apagar TODOS os treinos exibidos?")) {
            clearWorkouts(activeId);
        }
    };

    // Bulk Selection State
    const [selectedWorkouts, setSelectedWorkouts] = useState([]);

    const toggleSelection = (id) => {
        setSelectedWorkouts(prev =>
            prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
        );
    };

    const handleSelectAll = (ids) => {
        const allSelected = ids.every(id => selectedWorkouts.includes(id));
        if (allSelected) {
            setSelectedWorkouts(prev => prev.filter(id => !ids.includes(id)));
        } else {
            setSelectedWorkouts(prev => [...new Set([...prev, ...ids])]);
        }
    };

    const handleBulkDeleteWrapper = async () => {
        if (window.confirm(`Tem certeza que deseja excluir ${selectedWorkouts.length} treinos?`)) {
            await bulkDeleteWorkouts(selectedWorkouts);
            setSelectedWorkouts([]);
        }
    };

    const handleBulkDuplicateWrapper = async () => {
        const dateStr = window.prompt("Para qual data deseja duplicar? (YYYY-MM-DD)\nDeixe em branco para duplicar no mesmo dia.", "");
        if (dateStr !== null) {
            await bulkDuplicateWorkouts(selectedWorkouts, dateStr || null);
            setSelectedWorkouts([]);
            alert("Treinos duplicados com sucesso!");
        }
    };

    // Group by Mesocycle (List View Logic)
    const groupedWorkouts = displayedWorkouts.reduce((acc, w) => {
        const meso = w.meta?.mesocycle || 1;
        if (!acc[meso]) acc[meso] = [];
        acc[meso].push(w);
        return acc;
    }, {});
    const sortedMesos = Object.keys(groupedWorkouts).sort((a, b) => b - a);

    return (
        <div className="page-container animate-fade-in">
            <header style={{ marginBottom: '2rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                    <div>
                        <h1 className={styles.title} style={{ color: 'var(--text-primary)' }}>Meus Treinos</h1>
                        <p className={styles.subtitle} style={{ color: 'var(--text-secondary)' }}>Planejamento e Histórico</p>
                    </div>
                </div>

                {/* Toolbar */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
                    {/* View Switcher */}
                    <div style={{ display: 'flex', background: 'var(--bg-secondary)', padding: '4px', borderRadius: '8px' }}>
                        <button
                            type="button"
                            aria-pressed={viewMode === 'calendar'}
                            className="jv-view-toggle"
                            onClick={() => setViewMode('calendar')}
                            style={{
                                display: 'flex', alignItems: 'center', gap: '6px',
                                padding: '6px 16px', borderRadius: '6px', border: 'none',
                                background: viewMode === 'calendar' ? 'var(--accent-primary)' : 'transparent',
                                color: viewMode === 'calendar' ? 'var(--text-on-accent)' : 'var(--text-secondary)',
                                fontWeight: 600, cursor: 'pointer', boxShadow: viewMode === 'calendar' ? '0 1px 2px rgba(0,0,0,0.1)' : 'none',
                                transition: 'all 0.2s'
                            }}
                        >
                            <LayoutGrid size={16} /> Calendário
                        </button>
                        <button
                            type="button"
                            aria-pressed={viewMode === 'list'}
                            className="jv-view-toggle"
                            onClick={() => setViewMode('list')}
                            style={{
                                display: 'flex', alignItems: 'center', gap: '6px',
                                padding: '6px 16px', borderRadius: '6px', border: 'none',
                                background: viewMode === 'list' ? 'var(--accent-primary)' : 'transparent',
                                color: viewMode === 'list' ? 'var(--text-on-accent)' : 'var(--text-secondary)',
                                fontWeight: 600, cursor: 'pointer', boxShadow: viewMode === 'list' ? '0 1px 2px rgba(0,0,0,0.1)' : 'none',
                                transition: 'all 0.2s'
                            }}
                        >
                            <List size={16} /> Lista
                        </button>
                    </div>

                    <div style={{ display: 'flex', gap: '8px' }}>
                        {selectedWorkouts.length > 0 ? (
                            <>
                                <button
                                    onClick={handleBulkDuplicateWrapper}
                                    className="btn"
                                    style={{ display: 'flex', alignItems: 'center', gap: '6px', border: '1px solid var(--accent-primary)', color: 'var(--accent-primary)', fontSize: '0.9rem', background: 'rgba(204, 255, 0, 0.1)' }}
                                >
                                    <Copy size={16} /> Duplicar ({selectedWorkouts.length})
                                </button>
                                <button
                                    onClick={handleBulkDeleteWrapper}
                                    className="btn"
                                    style={{ display: 'flex', alignItems: 'center', gap: '6px', border: '1px solid var(--accent-danger)', color: 'var(--accent-danger)', fontSize: '0.9rem', background: 'rgba(255, 61, 0, 0.1)' }}
                                >
                                    <Trash2 size={16} /> Excluir ({selectedWorkouts.length})
                                </button>
                            </>
                        ) : (
                            <>
                                {role !== 'aluno' && (
                                    <button
                                        onClick={() => setIsImportModalOpen(true)}
                                        className="btn"
                                        style={{ display: 'flex', alignItems: 'center', gap: '6px', border: '1px dashed var(--border-subtle)', color: 'var(--text-secondary)', fontSize: '0.9rem', background: 'transparent' }}
                                    >
                                        <Download size={16} /> Importar Ciclo
                                    </button>
                                )}

                                {workouts.length > 0 && viewMode === 'list' && (
                                    <button onClick={handleClearAll} className="btn" style={{ color: '#ef4444', border: '1px solid #7f1d1d', background: 'rgba(239, 68, 68, 0.1)', fontSize: '0.9rem' }}>
                                        Limpar
                                    </button>
                                )}
                            </>
                        )}
                    </div>
                </div>
            </header>

            {/* CONTENT AREA */}
            {viewMode === 'calendar' ? (
                <div className="animate-fade-in">
                    <AttendanceCalendar
                        fullPageMode={true}
                        onDayClick={(id) => navigate(`/edit/${id}`)}
                    />
                </div>
            ) : (
                <div className="animate-fade-in">
                    {sortedMesos.length === 0 ? (
                        <div style={{ textAlign: 'center', marginTop: '4rem', color: 'var(--text-muted)' }}>
                            <p>Nenhum treino registrado.</p>
                            <button onClick={() => navigate('/mesocycle-builder')} className="btn btn-primary" style={{ marginTop: '1rem' }}>
                                Começar Novo Ciclo
                            </button>
                        </div>
                    ) : (
                        sortedMesos.map((meso, index) => {
                            const mesoWorkouts = groupedWorkouts[meso].sort((a, b) => (a.meta?.week || 0) - (b.meta?.week || 0));
                            const firstWorkoutDate = mesoWorkouts[0]?.date ? new Date(mesoWorkouts[0].date) : new Date();
                            const monthName = firstWorkoutDate.toLocaleString('pt-BR', { month: 'long' });
                            const capitalizedMonth = monthName.charAt(0).toUpperCase() + monthName.slice(1);

                            return (
                                <div key={meso} className={styles.mesoSection}>
                                    {index > 0 && <div className={styles.mesoDivider} style={{ borderColor: 'var(--border-subtle)' }}></div>}

                                    <h2 className={styles.mesoTitle} style={{ color: 'var(--text-primary)' }}>
                                        <span className={styles.mesoNumber} style={{ color: 'var(--accent-primary)' }}>Mesociclo {meso}</span>
                                        <span className={styles.mesoMonth} style={{ color: 'var(--text-secondary)' }}>{capitalizedMonth}</span>
                                    </h2>

                                    <div className={styles.grid}>
                                        {mesoWorkouts.map(w => {
                                            const isPlanned = w.status === 'planned';
                                            return (
                                                <div
                                                    key={w.id}
                                                    className={`glass-panel ${styles.card} ${isPlanned ? styles.planned : styles.completed}`}
                                                    onClick={() => navigate(`/edit/${w.id}`)}
                                                    style={{
                                                        cursor: 'pointer',
                                                        border: isPlanned ? '1px solid var(--border-subtle)' : '1px solid var(--accent-primary)',
                                                        background: 'rgba(20, 20, 20, 0.6)'
                                                    }}
                                                >
                                                    <div className={styles.cardHeader}>
                                                        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                                                            {/* Checkbox for Bulk Selection */}
                                                            {viewMode === 'list' && (
                                                                <div
                                                                    onClick={(e) => { e.stopPropagation(); toggleSelection(w.id); }}
                                                                    style={{ cursor: 'pointer', marginRight: '4px', display: 'flex', alignItems: 'center' }}
                                                                >
                                                                    {selectedWorkouts.includes(w.id)
                                                                        ? <CheckSquare size={20} color="var(--accent-primary)" />
                                                                        : <Square size={20} color="var(--text-muted)" />
                                                                    }
                                                                </div>
                                                            )}

                                                            <span className={styles.weekBadge} style={{ background: 'var(--bg-secondary)', color: 'var(--text-secondary)' }}>Semana {w.meta?.week}</span>
                                                            <div style={{
                                                                display: 'flex', alignItems: 'center', justifyContent: 'center',
                                                                width: '24px', height: '24px', borderRadius: '50%',
                                                                background: w.status === 'completed' ? 'rgba(204, 255, 0, 0.2)' : 'rgba(255, 61, 0, 0.2)',
                                                                color: w.status === 'completed' ? 'var(--accent-primary)' : 'var(--accent-danger)'
                                                            }}>
                                                                {(!w.activity_type || w.activity_type === 'weightlifting') && <Dumbbell size={14} />}
                                                                {w.activity_type === 'running' && <Footprints size={14} />}
                                                                {w.activity_type === 'cycling' && <Bike size={14} />}
                                                                {w.activity_type === 'swimming' && <Waves size={14} />}
                                                            </div>

                                                            {w.category && (
                                                                <span style={{
                                                                    fontSize: '0.75rem',
                                                                    fontWeight: 700,
                                                                    color: 'var(--text-primary)',
                                                                    background: 'var(--bg-secondary)',
                                                                    padding: '2px 8px',
                                                                    borderRadius: '12px'
                                                                }}>
                                                                    {w.category}
                                                                </span>
                                                            )}
                                                        </div>
                                                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                                            {w.observations && (
                                                                <div title="Possui observações salvas" style={{ color: '#F59E0B' }}>
                                                                    <StickyNote size={16} fill="#F59E0B" fillOpacity={0.2} />
                                                                </div>
                                                            )}
                                                            {isPlanned ? <Circle size={18} color="var(--text-muted)" /> : <CheckCircle size={18} color="#10b981" />}
                                                        </div>
                                                    </div>

                                                    <div className={styles.cardContent}>
                                                        <div className={styles.date} style={{ color: 'var(--text-muted)' }}>
                                                            <Calendar size={14} />
                                                            {new Date(w.date).toLocaleDateString('pt-BR')}
                                                        </div>
                                                        <div className={styles.exercises} style={{ color: 'var(--text-secondary)' }}>
                                                            {w.activity_type && w.activity_type !== 'weightlifting' ? (
                                                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                                                    <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}><Clock size={14} /> {w.duration_minutes || '-'}min</span>
                                                                    {w.distance_km > 0 && (
                                                                        <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}><MapPin size={14} /> {w.distance_km}km</span>
                                                                    )}
                                                                </div>
                                                            ) : (
                                                                <>{w.exercises?.length} Exercícios</>
                                                            )}
                                                        </div>
                                                    </div>

                                                    {isPlanned && (
                                                        <button className={styles.fillBtn}>
                                                            Preencher Agora <ArrowRight size={14} />
                                                        </button>
                                                    )}
                                                </div>
                                            );
                                        })}
                                    </div>
                                </div>
                            );
                        })
                    )}
                </div>
            )}

            {/* Import Modal */}
            {isImportModalOpen && (
                <div style={{
                    position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
                    background: 'rgba(0,0,0,0.8)', zIndex: 1000,
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    backdropFilter: 'blur(4px)'
                }}>
                    <div className="glass-panel" style={{
                        padding: '2rem', borderRadius: '16px',
                        width: '90%', maxWidth: '400px',
                        boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.5)',
                        background: 'var(--bg-primary)',
                        border: '1px solid var(--border-subtle)'
                    }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
                            <h2 style={{ fontSize: '1.25rem', fontWeight: 700, color: 'var(--text-primary)' }}>Importar Treino</h2>
                            <button onClick={() => setIsImportModalOpen(false)} style={{ background: 'none', border: 'none', cursor: 'pointer' }}>
                                <X size={24} color="var(--text-muted)" />
                            </button>
                        </div>

                        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                            <div>
                                <label style={{ display: 'block', fontSize: '0.9rem', fontWeight: 500, marginBottom: '4px', color: 'var(--text-secondary)' }}>
                                    Copiar de qual aluno?
                                </label>
                                <select
                                    value={importSourceStudentId}
                                    onChange={e => setImportSourceStudentId(e.target.value)}
                                    className="input"
                                    style={{ width: '100%', padding: '10px', borderRadius: '8px', border: '1px solid var(--border-subtle)', backgroundColor: 'var(--bg-secondary)', color: 'var(--text-primary)' }}
                                >
                                    <option value="" style={{ backgroundColor: '#0A0A0A', color: '#FAFAFA' }}>Selecione...</option>
                                    {students.filter(s => s.id !== selectedStudentId).map(s => (
                                        <option key={s.id} value={s.id} style={{ backgroundColor: '#0A0A0A', color: '#FAFAFA' }}>
                                            {s.name || s.full_name || s.email || 'Aluno(a)'}
                                        </option>
                                    ))}
                                </select>
                            </div>

                            {importSourceStudentId && (
                                <div>
                                    <label style={{ display: 'block', fontSize: '0.9rem', fontWeight: 500, marginBottom: '4px', color: 'var(--text-secondary)' }}>
                                        Qual Mesociclo?
                                    </label>
                                    <select
                                        value={importSourceMeso}
                                        onChange={e => setImportSourceMeso(e.target.value)}
                                        className="input"
                                        style={{ width: '100%', padding: '10px', borderRadius: '8px', border: '1px solid var(--border-subtle)', backgroundColor: 'var(--bg-secondary)', color: 'var(--text-primary)' }}
                                    >
                                        <option value="" style={{ backgroundColor: '#0A0A0A', color: '#FAFAFA' }}>Selecione...</option>
                                        {sourceMesocycles.length === 0 && <option disabled style={{ backgroundColor: '#0A0A0A', color: '#FAFAFA' }}>Nenhum treino encontrado</option>}
                                        {sourceMesocycles.map(m => (
                                            <option key={m} value={m} style={{ backgroundColor: '#0A0A0A', color: '#FAFAFA' }}>Mesociclo #{m}</option>
                                        ))}
                                    </select>
                                </div>
                            )}

                            {importSourceMeso && (
                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '0.5rem' }}>
                                    <input
                                        type="checkbox"
                                        id="keepData"
                                        checked={keepData}
                                        onChange={(e) => setKeepData(e.target.checked)}
                                        style={{ width: '16px', height: '16px', cursor: 'pointer' }}
                                    />
                                    <label htmlFor="keepData" style={{ cursor: 'pointer', color: 'var(--text-primary)', fontSize: '0.9rem' }}>
                                        Manter cargas e dados preenchidos?
                                    </label>
                                </div>
                            )}

                            <button
                                onClick={handleImportWrapper}
                                disabled={!importSourceStudentId || !importSourceMeso}
                                className="btn btn-primary"
                                style={{ marginTop: '1rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', opacity: (!importSourceStudentId || !importSourceMeso) ? 0.5 : 1 }}
                            >
                                <Download size={18} /> Confirmar Importação
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default WorkoutsPage;
