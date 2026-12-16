import React, { useState, useEffect, useCallback, useRef, memo } from 'react';
import { useWorkout } from '../context/WorkoutContext';
import { useAuth } from '../context/AuthContext';
import { useNavigate, useParams } from 'react-router-dom';
import { Plus, Trash2, Save, AlertTriangle, BookOpen, HelpCircle, Layers, Link as LinkIcon, Activity, Dumbbell, Bike, Footprints, Waves, ChevronDown, ChevronUp } from 'lucide-react';
import clsx from 'clsx';
import Tooltip from '../components/ui/Tooltip';
import Modal from '../components/ui/Modal';
import styles from './CreateWorkout.module.css';
import MixedCardioEditor from '../components/MixedCardioEditor';
import {isCardio,createCardio,cardioValid,insertCardioAfter,executionGroups} from '../services/mixedWorkout';
import ExerciseDemo from '../components/ExerciseDemo';
import StudentWorkoutExecution from '../components/Student/StudentWorkoutExecution';
import { getStoredPrescription, getEndurancePrescription, isPlannedEndurance, derivePace } from '../services/endurancePrescription';
import { powerStress } from '../services/enduranceCalculators';
import ActivityImport from '../components/Student/ActivityImport';
import WorkoutExport from '../components/WorkoutExport';
import {targetLabel} from '../services/prescriptionTargets';
import {StructuredPreview} from '../components/StructuredWorkoutEditor';
import {executionDraftKey,ownedEditableDraft,readDraft,writeDraft,matchesRevision,prescriptionRevisionOf} from '../services/workoutDrafts';

import { useStudent } from '../context/StudentContext';
import {isCoachPrescription,buildPrescriptionPatch,coachSaveStatus} from '../services/coachPrescription';

/* ============================================================
   BLOCK COLOR MAP — colored left border per block letter
   ============================================================ */
import {getBlockColor} from '../services/blockColors';

/* ============================================================
   MEMOIZED EXERCISE ROW COMPONENT
   Prevents re-render of ALL exercises when editing a single one.
   ============================================================ */
const ExerciseRow = memo(({
    ex,
    index,
    isSuperset,
    isStart,
    isEnd,
    onUpdate,
    onRemove,
    onAddSuperset,
    calculateVTT,
    isHighStress,
    demoCoachId, onAddCardio, coachPrescription
}) => {
    const vtt = calculateVTT(ex.sets, ex.reps, ex.load);
    const highStress = isHighStress(ex.rpe, ex.rir);
    const [showDetails, setShowDetails] = useState(
        () => !!(ex.rpe || ex.rir) // Start open if data already exists
    );
    const inputRefs = useRef({});

    // Smooth scroll when focusing a field on mobile
    const handleFocus = useCallback((e) => {
        // Small delay to wait for keyboard to appear
        setTimeout(() => {
            e.target.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }, 300);
    }, []);

    // Navigate to next field on Enter
    const handleKeyDown = useCallback((e, fieldOrder) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            const fields = ['block', 'name', 'sets', 'reps', 'rest', 'load', 'rpe', 'rir'];
            const nextIdx = fields.indexOf(fieldOrder) + 1;
            if (nextIdx < fields.length) {
                const nextRef = inputRefs.current[fields[nextIdx]];
                if (nextRef) nextRef.focus();
            }
        }
    }, []);

    const setRef = useCallback((field) => (el) => {
        inputRefs.current[field] = el;
    }, []);

    const blockColor = getBlockColor(ex.block);

    if(isCardio(ex))return <MixedCardioEditor exercise={ex} actual={!coachPrescription} coachId={demoCoachId} onChange={(k,v)=>onUpdate(ex.id,k,v)} onRemove={()=>onRemove(ex.id)}/>;
    return (
        <div
            className={clsx(styles.gridRow, highStress && styles.highStressRow)}
            style={{
                animation: `fadeIn 0.3s ease forwards`,
                animationDelay: `${index * 50}ms`,
                marginLeft: isSuperset ? '12px' : '0',
                borderLeft: isSuperset
                    ? '4px solid var(--accent-primary)'
                    : blockColor
                        ? `4px solid ${blockColor}`
                        : 'none',
                borderRadius: isSuperset
                    ? (isStart ? '8px 8px 0 0' : (isEnd ? '0 0 8px 8px' : '0'))
                    : '8px',
                marginBottom: (isSuperset && !isEnd) ? '1px' : (isSuperset ? '0' : '1px'),
                background: 'var(--bg-secondary)',
                borderBottom: (isSuperset && !isEnd) ? '1px solid var(--border-subtle)' : '1px solid var(--border-subtle)'
            }}
        >
            {/* Block Badge */}
            <div className={clsx(styles.colBlock)}>
                {/* Mobile: block badge at top of card */}
                {ex.block && (
                    <span
                        className={styles.blockBadgeMobile}
                        style={{
                            background: blockColor ? `${blockColor}22` : 'var(--bg-tertiary)',
                            color: blockColor || 'var(--text-muted)',
                            border: `1px solid ${blockColor || 'var(--border-subtle)'}`,
                        }}
                    >
                        {ex.block}
                    </span>
                )}
                <input
                    ref={setRef('block')}
                    type="text"
                    className={clsx('input', styles.blockInput)}
                    placeholder="-"
                    value={ex.block}
                    onChange={(e) => onUpdate(ex.id, 'block', e.target.value.toUpperCase())}
                    onFocus={handleFocus}
                    onKeyDown={(e) => handleKeyDown(e, 'block')}
                    enterKeyHint="next"
                    autoComplete="off"
                    maxLength={3}
                    style={{
                        background: blockColor ? `${blockColor}11` : 'var(--bg-primary)',
                        color: blockColor || 'var(--text-primary)',
                        border: `1px solid ${blockColor || 'var(--border-subtle)'}`,
                        fontWeight: 800,
                        textTransform: 'uppercase',
                        textAlign: 'center',
                        fontSize: '0.8rem',
                        padding: '4px 6px',
                    }}
                />
            </div>

            {/* Exercise Name — Full Width */}
            <div className={styles.colName}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', width: '100%' }}>
                    {isSuperset && (
                        <div title="Conjugado" style={{ color: 'var(--accent-primary)' }}>
                            <LinkIcon size={14} />
                        </div>
                    )}
                    <div style={{ flex: 1 }}>
                        <span className={styles.mobileLabel} style={{ color: 'var(--text-muted)' }}>Exercício</span>
                        <input
                            ref={setRef('name')}
                            type="text"
                            className="input"
                            placeholder={isSuperset ? (isStart ? "Exercício 1 (Conjugado)" : "Exercício + (Conjugado)") : "Nome do exercício..."}
                            value={ex.name}
                            onChange={(e) => onUpdate(ex.id, 'name', e.target.value)}
                            onFocus={handleFocus}
                            onKeyDown={(e) => handleKeyDown(e, 'name')}
                            enterKeyHint="next"
                            autoComplete="off"
                            style={{ fontWeight: '500', width: '100%', background: 'transparent', border: 'none', color: 'var(--text-primary)' }}
                        />
                    </div>
                        <ExerciseDemo name={ex.name} coachId={demoCoachId}/>
                </div>
            </div>

            {/* Row 1: Séries + Reps */}
            <div className={styles.colNum}>
                <span className={styles.mobileLabel} style={{ color: 'var(--text-muted)' }}>Séries</span>
                <input
                    ref={setRef('sets')}
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    className="input"
                    placeholder="0"
                    value={ex.sets}
                    onChange={(e) => onUpdate(ex.id, 'sets', e.target.value)}
                    onFocus={handleFocus}
                    onKeyDown={(e) => handleKeyDown(e, 'sets')}
                    enterKeyHint="next"
                    autoComplete="off"
                    style={{ background: 'var(--bg-primary)', color: 'var(--text-primary)', border: '1px solid var(--border-subtle)' }}
                />
            </div>
            <div className={styles.colNum}>
                <span className={styles.mobileLabel} style={{ color: 'var(--text-muted)' }}>Reps</span>
                <input
                    ref={setRef('reps')}
                    type="text"
                    inputMode="numeric"
                    className="input"
                    placeholder="8-12"
                    value={ex.reps}
                    onChange={(e) => onUpdate(ex.id, 'reps', e.target.value)}
                    onFocus={handleFocus}
                    onKeyDown={(e) => handleKeyDown(e, 'reps')}
                    enterKeyHint="next"
                    autoComplete="off"
                    style={{ background: 'var(--bg-primary)', color: 'var(--text-primary)', border: '1px solid var(--border-subtle)' }}
                />
            </div>

            {/* Rest (Descanso) — between Reps and Carga */}
            <div className={styles.colNum}>
                <span className={styles.mobileLabel} style={{ color: 'var(--text-muted)' }}>Descanso</span>
                <input
                    ref={setRef('rest')}
                    type="text"
                    className="input"
                    placeholder="60s"
                    value={ex.rest}
                    onChange={(e) => onUpdate(ex.id, 'rest', e.target.value)}
                    onFocus={handleFocus}
                    onKeyDown={(e) => handleKeyDown(e, 'rest')}
                    enterKeyHint="next"
                    autoComplete="off"
                    style={{ background: 'var(--bg-primary)', color: 'var(--text-primary)', border: '1px solid var(--border-subtle)' }}
                />
            </div>

            {/* Row 2: Carga + RPE (or collapsed) */}
            <div className={styles.colNum}>
                <span className={styles.mobileLabel} style={{ color: 'var(--text-muted)' }}>Carga</span>
                <input
                    ref={setRef('load')}
                    type="text"
                    inputMode="decimal"
                    className={clsx("input", ex.suggestProgression && styles.suggestedLoad)}
                    placeholder="kg"
                    value={ex.load}
                    onChange={(e) => onUpdate(ex.id, 'load', e.target.value)}
                    onFocus={handleFocus}
                    onKeyDown={(e) => handleKeyDown(e, 'load')}
                    enterKeyHint="next"
                    autoComplete="off"
                    style={{ background: 'var(--bg-primary)', color: 'var(--text-primary)', border: '1px solid var(--border-subtle)' }}
                />
            </div>

            {/* RPE - visible on desktop, toggleable on mobile */}
            <div className={styles.colNum}>
                <span className={styles.mobileLabel} style={{ color: 'var(--text-muted)' }}>RPE</span>
                <input
                    ref={setRef('rpe')}
                    type="text"
                    inputMode="decimal"
                    className="input"
                    placeholder="-"
                    value={ex.rpe}
                    onChange={(e) => onUpdate(ex.id, 'rpe', e.target.value)}
                    onFocus={handleFocus}
                    onKeyDown={(e) => handleKeyDown(e, 'rpe')}
                    enterKeyHint="next"
                    autoComplete="off"
                    style={{
                        background: 'var(--bg-primary)',
                        color: 'var(--text-primary)',
                        border: '1px solid var(--border-subtle)',
                        borderColor: ex.rpe > 9 ? '#fca5a5' : 'var(--border-subtle)'
                    }}
                />
                {ex.targetRpe && (
                    <span className={styles.targetRpeRef}>ref: PSE {ex.targetRpe}</span>
                )}
            </div>

            {/* RIR */}
            <div className={styles.colNum}>
                <span className={styles.mobileLabel} style={{ color: 'var(--text-muted)' }}>RIR</span>
                <input
                    ref={setRef('rir')}
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    className="input"
                    placeholder="-"
                    value={ex.rir}
                    onChange={(e) => onUpdate(ex.id, 'rir', e.target.value)}
                    onFocus={handleFocus}
                    enterKeyHint="done"
                    autoComplete="off"
                    style={{ background: 'var(--bg-primary)', color: 'var(--text-primary)', border: '1px solid var(--border-subtle)' }}
                />
            </div>

            {/* VTT (desktop only via CSS) */}
            <div className={styles.colVtt}>
                <span className={styles.mobileLabel} style={{ color: 'var(--text-muted)' }}>Volume Total</span>
                <span style={{ fontWeight: '700', color: 'var(--text-muted)' }}>{vtt > 0 ? vtt.toLocaleString() : '-'}</span>
            </div>

            {/* Actions */}
            <div className={styles.colAction}>
                <div style={{ display: 'flex', flexDirection: 'row', gap: '8px' }}>
                    <button onClick={() => onRemove(ex.id)} className={styles.iconBtn} title="Remover" style={{ color: 'var(--text-muted)' }}><Trash2 size={18} /></button>
                    {coachPrescription&&<button type="button" onClick={()=>onAddCardio(index)} className={styles.iconBtn} title="Inserir aeróbico após este bloco" aria-label="Inserir aeróbico após este bloco"><Activity size={18}/></button>}
                    <button onClick={() => onAddSuperset(index)} className={styles.iconBtn} style={{ color: 'var(--accent-primary)', borderColor: 'rgba(74, 222, 128, 0.3)' }} title="Conjugar"><Plus size={18} /></button>
                </div>
            </div>
        </div>
    );
});

ExerciseRow.displayName = 'ExerciseRow';


/* ============================================================
   MAIN TRAINING LOG COMPONENT
   ============================================================ */
const TrainingLog = () => {
    const navigate = useNavigate();
    const { id } = useParams(); // Get ID from URL if editing
    const { addWorkout, updateWorkout, getWorkoutById, generateFullMesocycle, updatePlannedWorkout, reopenWorkout } = useWorkout();
    const { role, session } = useAuth();
    const { selectedStudentId } = useStudent();

    // Edit Mode State
    const [isEditing, setIsEditing] = useState(false);

    // Cycle State
    const [mesocycle, setMesocycle] = useState(1);
    const [week, setWeek] = useState(1);
    const [autoGenerate, setAutoGenerate] = useState(false);
    const [workoutDate, setWorkoutDate] = useState(() => {
        const d = new Date();
        return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    }); // Default to today Local YYYY-MM-DD
    const [category, setCategory] = useState('A'); // Default Category A
    const [observations, setObservations] = useState('');
    const [sessionRpe, setSessionRpe] = useState('');
    const [durationMinutes, setDurationMinutes] = useState('');

    const [exercises, setExercises] = useState([
        { id: Date.now(), name: '', sets: '', reps: '', load: '', rpe: '', rir: '', block: '', rest: '', targetRpe: '', suggestProgression: false }
    ]);

    // Activity State
    const [activityType, setActivityType] = useState('weightlifting'); // 'weightlifting', 'running', 'cycling', 'swimming'

    // Cardio Specific Fields
    const [distance, setDistance] = useState('');
    const [avgHr, setAvgHr] = useState('');
    const [avgWatts, setAvgWatts] = useState('');
    const [activityImport,setActivityImport]=useState(null);
    const [normalizedPower, setNormalizedPower] = useState('');
    const [sessionFtp, setSessionFtp] = useState('');
    const powerResult = activityType === 'cycling' ? powerStress(durationMinutes,normalizedPower,sessionFtp) : null;
    const [avgPace, setAvgPace] = useState('');
    const [elevation, setElevation] = useState('');

    // Student workout drafts are isolated by authenticated user and workout.
    const workoutSource = id ? getWorkoutById(id) : null;
    const draftKey = role === 'aluno' ? executionDraftKey(session?.user?.id,workoutSource) : null;
    const [hydratedKey, setHydratedKey] = useState(null);
    const [confirmed, setConfirmed] = useState({});
    const [activeBlock, setActiveBlock] = useState(null);
    const [draftNotice, setDraftNotice] = useState('');
    const [draftConflict,setDraftConflict]=useState(false);
    const [pendingSync,setPendingSync]=useState(false);
    const [online,setOnline]=useState(()=>navigator.onLine);
    useEffect(()=>{const update=()=>setOnline(navigator.onLine);window.addEventListener('online',update);window.addEventListener('offline',update);return()=>{window.removeEventListener('online',update);window.removeEventListener('offline',update);};},[]);
    const [saving, setSaving] = useState(false);
    const savingRef = useRef(false);
    const initialized = useRef(null);
    const coachPrescription = isCoachPrescription(role,workoutSource);
    const plannedCardio = role === 'aluno' && isPlannedEndurance(workoutSource);
    const prescription = getEndurancePrescription(workoutSource) || getStoredPrescription(workoutSource);
    const localDraft = Boolean(draftKey && ownedEditableDraft(workoutSource,session?.user?.id));
    const progressive = Boolean(localDraft && (workoutSource.activity_type || 'weightlifting') === 'weightlifting');
    const progressGroups = executionGroups(exercises);
    const signature = group => JSON.stringify(group.items.map(({ex}) => ex));
    const isConfirmed = group => confirmed[group.key] === signature(group);
    const allConfirmed = progressGroups.length > 0 && progressGroups.every(isConfirmed);
    const currentGroup = progressGroups.find(g => g.key === activeBlock) || null;
    const persistDraft = (nextConfirmed = confirmed, nextBlock = activeBlock, pending = pendingSync, exerciseValues = exercises) => {
        if (!localDraft || hydratedKey !== draftKey || draftConflict) return false;
        try {
            writeDraft(localStorage,draftKey,{exercises:exerciseValues,observations,sessionRpe,durationMinutes,workoutDate,category,confirmed:nextConfirmed,activeBlock:nextBlock,prescriptionRevision:prescriptionRevisionOf(workoutSource),activityType,distance,avgHr,avgWatts,avgPace,elevation,normalizedPower,sessionFtp,activityImport,pendingSync:pending});
            setDraftNotice(pending?'Treino salvo neste dispositivo; envio pendente.':'Rascunho salvo neste dispositivo.');
            return true;
        } catch {
            setDraftNotice('Não foi possível salvar o rascunho neste dispositivo. Mantenha a tela aberta.');
            return false;
        }
    };
    useEffect(() => {
        if (localDraft && hydratedKey === draftKey && !savingRef.current && !draftConflict && initialized.current === draftKey+':'+(prescriptionRevisionOf(workoutSource))) persistDraft();
        // Persist every edited field after initial hydration; never overwrite a draft with default state.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [localDraft, hydratedKey, draftKey, exercises, observations, sessionRpe, durationMinutes, workoutDate, category, confirmed, activeBlock, activityType,distance,avgHr,avgWatts,avgPace,elevation,normalizedPower,sessionFtp,activityImport,pendingSync,draftConflict]);
    const confirmBlock = group => {
        const next = { ...confirmed, [group.key]: signature(group) };
        if (persistDraft(next, null)) {
            setConfirmed(next);
            setActiveBlock(null);
        }
    };

    // Load Data if Editing
    useEffect(() => {
        if (id) {
            
            const workoutToEdit = getWorkoutById(id);
            
            if (workoutToEdit) {
                const initKey = (draftKey || 'edit:' + id) + ':' + prescriptionRevisionOf(workoutToEdit);
                if (initialized.current === initKey) return;
                initialized.current = initKey;
                setHydratedKey(null);
                setDraftConflict(false);
                setPendingSync(false);
                setActivityImport(null);
                setConfirmed({});
                setActiveBlock(null);
                setIsEditing(true);
                setMesocycle(workoutToEdit.meta?.mesocycle || 1);
                setWeek(workoutToEdit.meta?.week || 1);
                setExercises(Array.isArray(workoutToEdit.exercises)?workoutToEdit.exercises.filter(ex=>ex&&typeof ex==='object').map(ex=>({...ex,name:String(ex.name||'')})):[]);
                if (workoutToEdit.date) {
                    const d = new Date(workoutToEdit.date);
                    const localDateStr = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
                    setWorkoutDate(localDateStr);
                }
                setCategory(workoutToEdit.category || workoutToEdit.meta?.category || 'A');
                setObservations(workoutToEdit.observations || '');
                const separateActual = role === 'aluno' && isPlannedEndurance(workoutToEdit);
                setSessionRpe(separateActual ? '' : (workoutToEdit.session_rpe ?? ''));
                setDurationMinutes(separateActual ? '' : (workoutToEdit.duration_minutes ?? ''));

                // Load Activity Data
                setActivityType(workoutToEdit.activity_type || 'weightlifting');
                setDistance(separateActual ? '' : (workoutToEdit.distance_km ?? ''));
                setAvgHr(separateActual ? '' : (workoutToEdit.average_heart_rate ?? ''));
                setAvgWatts(separateActual ? '' : (workoutToEdit.average_watts ?? ''));
                setNormalizedPower(separateActual ? '' : (workoutToEdit.meta?.powerMetrics?.np ?? ''));
                setSessionFtp(separateActual ? '' : (workoutToEdit.meta?.powerMetrics?.ftp ?? ''));
                setAvgPace(separateActual ? '' : (workoutToEdit.average_pace ?? ''));
                setElevation(separateActual ? '' : (workoutToEdit.elevation_gain ?? ''));
                if (draftKey && ownedEditableDraft(workoutToEdit,session?.user?.id)) {
                    try {
                        const draft=readDraft(localStorage,draftKey);
                        if (draft) {
                            if (!matchesRevision(draft,workoutToEdit)) {
                                setDraftConflict(true);
                                return; // Never silently overwrite the old local draft with a revised prescription.
                            }
                            if (Array.isArray(draft.exercises)) setExercises(draft.exercises.filter(ex=>ex&&typeof ex==='object').map(ex=>({...ex,name:String(ex.name||'')})));
                            setObservations(draft.observations ?? workoutToEdit.observations ?? '');
                            setSessionRpe(draft.sessionRpe ?? (separateActual?'':workoutToEdit.session_rpe??''));
                            setDurationMinutes(draft.durationMinutes ?? (separateActual?'':workoutToEdit.duration_minutes??''));
                            if(separateActual){setDistance(draft.distance??'');setAvgHr(draft.avgHr??'');setAvgWatts(draft.avgWatts??'');setAvgPace(draft.avgPace??'');setElevation(draft.elevation??'');setNormalizedPower(draft.normalizedPower??'');setSessionFtp(draft.sessionFtp??'');setActivityImport(draft.activityImport||null);}
                            setPendingSync(!!draft.pendingSync);
                            if (draft.workoutDate) setWorkoutDate(draft.workoutDate);
                            if (draft.category) setCategory(draft.category);
                            setConfirmed(draft.confirmed || {});
                            setActiveBlock(null);
                            setDraftNotice(draft.pendingSync?'Treino recuperado; envio pendente.':'Rascunho recuperado neste dispositivo.');
                        }
                    } catch {
                        setDraftNotice('Não foi possível recuperar o rascunho local. Reinicie somente se desejar descartá-lo.');
                        setDraftConflict(true);return;
                    }
                    setHydratedKey(draftKey);
                }
            }
        }
    }, [id, getWorkoutById, draftKey, role]);

    // --- Helpers & Handlers (memoized for ExerciseRow) ---
    const calculateVTT = useCallback((sets, reps, load) => {
        const s = parseInt(sets) || 0;
        const r = parseInt(reps) || 0;
        const l = parseFloat(load) || 0;
        return s * r * l;
    }, []);

    const isHighStress = useCallback((rpe, rir) => {
        const rpeVal = parseFloat(rpe) || 0;
        // If rir is empty string, treat as "safe"/high. If '0', it's high stress.
        const rirVal = rir === '' || rir === null ? 5 : parseFloat(rir);
        return rpeVal >= 9 || rirVal <= 1;
    }, []);

    const updateExercise = useCallback((id, field, value) => {
        setExercises(prev => prev.map(ex => {
            if (ex.id === id) {
                return { ...ex, [field]: value };
            }
            return ex;
        }));
    }, []);

    const addRow = useCallback(() => {
        setExercises(prev => [
            ...prev,
            { id: Date.now(), name: '', sets: '', reps: '', load: '', rpe: '', rir: '', block: '', rest: '', targetRpe: '', suggestProgression: false }
        ]);
    }, []);

    const addCardio = useCallback(index=>setExercises(prev=>insertCardioAfter(prev,index??prev.length-1,createCardio(crypto.randomUUID()))),[]);
    const removeRow = useCallback((id) => {
        setExercises(prev => {
            if (prev.length <= 1) return prev;
            return prev.filter(ex => ex.id !== id);
        });
    }, []);

    const addSuperset = useCallback((index) => {
        setExercises(prev => {
            const newArr = [...prev];
            const parent = newArr[index];
            const ssid = parent.supersetId || crypto.randomUUID();

            // Link Parent
            newArr[index] = { ...parent, supersetId: ssid };

            // Create Child — copy block, rest, targetRpe from parent
            const child = {
                id: Date.now() + Math.random(),
                name: '',
                sets: parent.sets,
                reps: parent.reps,
                load: '',
                rpe: '',
                rir: '',
                block: parent.block || '',
                rest: parent.rest || '',
                targetRpe: parent.targetRpe || '',
                suggestProgression: false,
                supersetId: ssid
            };

            newArr.splice(index + 1, 0, child);
            return newArr;
        });
    }, []);

    const handleActivityChange = useCallback((type) => {
        setActivityType(prev => {
            if (type !== 'weightlifting' && prev === 'weightlifting') {
                setExercises([{ id: Date.now(), name: '', sets: '', reps: '', load: '', rpe: '', rir: '', block: '', rest: '', targetRpe: '', suggestProgression: false }]);
            }
            return type;
        });
    }, []);

    // Helper to constructing Local Date correctly
    const getLocalISO = (dateStr) => {
        if (!dateStr) return new Date().toISOString();
        const [y, m, d] = dateStr.split('-').map(Number);
        const dateObj = new Date(y, m - 1, d); // Starts at 00:00 Local
        return dateObj.toISOString();
    };

    const handleSubmit = async () => {
        if (savingRef.current || draftConflict || (localDraft&&hydratedKey!==draftKey)) return;
        if(id&&(!workoutSource||!isEditing||initialized.current!==((draftKey||'edit:'+id)+':'+prescriptionRevisionOf(workoutSource))))return;
        if(id&&!(role==='aluno'?(workoutSource.studentId??workoutSource.student_id)===session?.user?.id:role==='professor'&&workoutSource.user_id===session?.user?.id))return;
        if (progressive && !allConfirmed) {
            alert('Confirme todos os blocos antes de finalizar o treino.');
            return;
        }
        savingRef.current = true;
        setSaving(true);
        try {
            if (coachPrescription) {
                const patch=buildPrescriptionPatch(workoutSource,{date:workoutSource&&workoutDate===new Date(workoutSource.date).toLocaleDateString('en-CA')?workoutSource.date:getLocalISO(workoutDate),category,activityType,exercises,observations,duration:durationMinutes,effort:sessionRpe,distance,mesocycle,week});
                if(workoutSource){
                    const result=await updatePlannedWorkout(workoutSource,patch);
                    if(!result.ok){alert(result.message);return;}
                }else{
                    const data={...patch,activity_type:activityType,studentId:selectedStudentId,status:'planned'};
                    if(!await addWorkout(data))return;
                    if(autoGenerate&&week===1&&activityType==='weightlifting')await generateFullMesocycle(data);
                }
                navigate('/dashboard');
                return;
            }
            let normalizedLoad = 0;
            const dur = parseFloat(durationMinutes);
            const rpe = parseFloat(sessionRpe);

            if (activityType === 'weightlifting') {
                // Weightlifting Logic
                const validExercises = exercises.filter(ex => ex.name.trim() !== '');
                if(validExercises.some(ex=>isCardio(ex)&&!cardioValid(ex,true))){alert('Confira os dados realizados dos aeróbicos.');return;}
                if (validExercises.length === 0) {
                    alert("Adicione pelo menos um exercício.");
                    return;
                }

                if (!isNaN(dur) && !isNaN(rpe)) {
                    normalizedLoad = Math.round(dur * rpe);
                } else {
                    // Fallback Estimation
                    const totalSets = validExercises.reduce((acc, ex) => acc + (parseInt(ex.sets) || 0), 0);
                    const estDur = totalSets * 3 + validExercises.filter(isCardio).reduce((sum,ex)=>sum+(Number(String(ex.actualMinutes||0).replace(",","."))||0),0);
                    let rpeSum = 0;
                    let rpeCount = 0;
                    validExercises.forEach(ex => {
                        const val = parseFloat(isCardio(ex)?ex.actualRpe:ex.rpe);
                        if (!isNaN(val) && val > 0) {
                            rpeSum += val;
                            rpeCount++;
                        }
                    });
                    const estRpe = rpeCount > 0 ? (rpeSum / rpeCount) : 6;
                    normalizedLoad = Math.round(estDur * estRpe);
                }

                // Para alunos: selectedStudentId é setado via useEffect no StudentContext.
                // Se ainda não tiver sido setado (race condition), usa session.user.id como fallback.
                // Em modo edição, também lê o studentId do treino existente.
                const existingWorkout = isEditing ? getWorkoutById(id) : null;
                const resolvedStudentId = progressive
                    ? (existingWorkout?.studentId || existingWorkout?.student_id || session?.user?.id)
                    : (existingWorkout?.studentId || existingWorkout?.student_id || (role==='aluno'?session?.user?.id:selectedStudentId));

                const workoutData = {
                    id: isEditing ? id : undefined,
                    activity_type: 'weightlifting',
                    date: getLocalISO(workoutDate),
                    status: role === 'professor' ? coachSaveStatus(existingWorkout) : 'completed',
                    category,
                    observations,
                    session_rpe: sessionRpe ? parseFloat(sessionRpe) : null,
                    duration_minutes: durationMinutes ? parseInt(durationMinutes) : null,
                    normalized_load: Math.round(normalizedLoad),
                    volume_load_kg: parseFloat(validExercises.reduce((acc, ex) => acc + (calculateVTT(ex.sets, ex.reps, ex.load)), 0).toFixed(2)),
                    meta: { ...(existingWorkout?.meta || {}), mesocycle, week },
                    studentId: resolvedStudentId,
                    exercises: validExercises.map(ex => ({
                        ...ex,
                        vtt: calculateVTT(ex.sets, ex.reps, ex.load)
                    }))
                };
                await saveAndRedirect(workoutData);

            } else {
                // Cardio Logic
                if (activityType === 'cycling' && [normalizedPower,sessionFtp].some(v => String(v??'').trim() !== '' && (!Number.isFinite(Number(v)) || Number(v)<=0))) { alert('NP e FTP, quando informados, devem ser positivos.'); return; }
                if ([distance,avgHr,avgWatts,elevation].some(v => String(v??'').trim() !== '' && (!Number.isFinite(Number(v)) || Number(v)<0))) { alert('Confira os valores numéricos da execução.'); return; }
                if (durationMinutes === '' || sessionRpe === '' || !Number.isFinite(Number(durationMinutes)) || Number(durationMinutes) <= 0 || !Number.isInteger(Number(durationMinutes)) || !Number.isFinite(Number(sessionRpe)) || Number(sessionRpe) < 0 || Number(sessionRpe) > 10) {
                    alert('Informe duração inteira positiva e PSE entre 0 e 10.');
                    return;
                }

                normalizedLoad = Math.round((parseFloat(durationMinutes) || 0) * (parseFloat(sessionRpe) || 0));

                const existingWorkoutCardio = isEditing ? getWorkoutById(id) : null;
                const resolvedStudentIdCardio = existingWorkoutCardio?.studentId || existingWorkoutCardio?.student_id || (role === 'aluno' ? session?.user?.id : selectedStudentId);

                const workoutData = {
                    id: isEditing ? id : undefined,
                    activity_type: activityType,
                    date: getLocalISO(workoutDate),
                    status: role === 'professor' ? coachSaveStatus(existingWorkoutCardio) : 'completed',
                    category: category || activityType.charAt(0).toUpperCase() + activityType.slice(1),
                    observations,
                    session_rpe: sessionRpe ? parseFloat(sessionRpe) : null,
                    duration_minutes: durationMinutes ? parseInt(durationMinutes) : null,
                    normalized_load: Math.round(normalizedLoad),

                    // Cardio Specifics
                    distance_km: parseFloat(distance) || 0,
                    average_heart_rate: parseInt(avgHr) || 0,
                    average_watts: parseInt(avgWatts) || 0,
                    average_pace: String(avgPace ?? '').trim() || derivePace(durationMinutes,distance,activityType),
                    elevation_gain: parseInt(elevation) || 0,

                    meta: { ...(existingWorkoutCardio?.meta || {}), ...(activityImport?.sport===activityType ? { activityImport: {format:activityImport.format, importedAt:activityImport.importedAt, cadenceReported:activityImport.cadence, sourceTimeKind:activityImport.timeKind, sourceSeconds:activityImport.seconds} } : {}), ...(prescription ? { prescription } : {}), ...(activityType === 'cycling' ? {powerMetrics:{np:normalizedPower === '' ? null : Number(normalizedPower),ftp:sessionFtp === '' ? null : Number(sessionFtp),if:powerResult?.intensity??null,tss:powerResult?.tss??null,method:'power-tss-v1'}} : {}), mesocycle, week },
                    studentId: resolvedStudentIdCardio,
                    exercises: []
                };

                
                await saveAndRedirect(workoutData);
            }
        } catch (error) {
            console.error("Error saving workout:", error);
            alert("Erro ao salvar treino: " + error.message);
        } finally {
            savingRef.current = false;
            setSaving(false);
        }
    };

    const saveAndRedirect = async (data) => {
        if (isEditing && id) {
            if(localDraft){
                const persisted=persistDraft(confirmed,activeBlock,true);
                if(persisted)setPendingSync(true);
                if(!navigator.onLine){setDraftNotice(persisted?'Sem conexão. Treino salvo neste dispositivo; finalize novamente quando voltar à internet.':'Sem conexão e sem armazenamento local. Mantenha esta tela aberta.');return;}
            }
            const expected=localDraft?{studentId:session.user.id,status:workoutSource.status,date:workoutSource.date,revision:workoutSource.meta?.prescriptionRevision||'',snapshotCapturedAt:workoutSource.prescription_snapshot?.capturedAt||null}:null;
            const ok = await updateWorkout(id, data,expected);
            if (!ok) {if(localDraft)setDraftNotice('Envio não confirmado. Confira a conexão ou se o treino já foi concluído; o rascunho permanece neste dispositivo se o armazenamento estiver disponível.');return;}
        } else {
            const ok = await addWorkout(data);
            if (!ok) return;
            if (autoGenerate && week === 1 && activityType === 'weightlifting') {
                generateFullMesocycle(data);
            }
        }

        if (draftKey) {
            try { localStorage.removeItem(draftKey); } catch { /* Final workout already saved remotely. */ }
        }
        // Se for aluno logado, volta para a área do aluno ao invés do dashboard do prof.
        if (role === 'aluno') {
            navigate('/area-do-aluno');
        } else {
            navigate('/dashboard');
        }
    };

    // --- Build exercise blocks for rendering ---
    const exerciseBlocks = (() => {
        const blocks = [];
        let currentBlock = null;

        exercises.forEach((ex, i) => {
            if (ex.supersetId) {
                if (currentBlock && currentBlock.isSuperset && currentBlock.supersetId === ex.supersetId) {
                    currentBlock.items.push({ ex, index: i });
                } else {
                    if (currentBlock) blocks.push(currentBlock);
                    currentBlock = {
                        isSuperset: true,
                        supersetId: ex.supersetId,
                        items: [{ ex, index: i }]
                    };
                }
            } else {
                if (currentBlock) blocks.push(currentBlock);
                currentBlock = {
                    isSuperset: false,
                    supersetId: null,
                    items: [{ ex, index: i }]
                };
                blocks.push(currentBlock);
                currentBlock = null;
            }
        });
        if (currentBlock) blocks.push(currentBlock);
        return blocks;
    })();

    // --- Progress counter for mobile ---
    const filledCount = exercises.filter(ex => String(ex?.name||'').trim() !== '').length;

    if (id && (!workoutSource||!(role==='aluno'?(workoutSource.studentId??workoutSource.student_id)===session?.user?.id:role==='professor'&&workoutSource.user_id===session?.user?.id))) {
        return <div className="page-container"><p role="status">Treino indisponível ou ainda carregando. Volte à área do aluno e tente novamente.</p><button type="button" className="btn btn-primary" onClick={() => navigate(role==='professor'?'/workouts':'/area-do-aluno')}>Voltar aos treinos</button></div>;
    }
    if (localDraft) {
        if (draftConflict) return <div className="page-container"><h2>Treino atualizado pelo treinador</h2><p>Existe um rascunho anterior neste dispositivo. Para evitar misturar prescrições, volte e converse com o treinador ou reinicie com a versão atual.</p><div style={{display:'flex',flexWrap:'wrap',gap:10,marginTop:16}}><button type="button" className="btn" onClick={()=>navigate('/area-do-aluno')}>Voltar sem perder rascunho</button><button type="button" className="btn btn-primary" onClick={()=>{if(!window.confirm('Descartar o rascunho anterior e iniciar com a prescrição atual?'))return;try{localStorage.removeItem(draftKey);setDraftConflict(false);setPendingSync(false);setHydratedKey(draftKey);}catch{setDraftNotice('Não foi possível remover o rascunho.');}}}>Reiniciar treino</button></div>{draftNotice&&<p role="status">{draftNotice}</p>}</div>;
        if (hydratedKey !== draftKey) return <div className="page-container"><p role="status">Carregando treino...</p></div>;
    }
    if (progressive) {
        return <StudentWorkoutExecution
            demoCoachId={workoutSource.user_id} category={category} workoutDate={workoutDate} groups={progressGroups} currentGroup={currentGroup}
            isConfirmed={isConfirmed} allConfirmed={allConfirmed} prescribed={prescription?.exercises || workoutSource.exercises || []} prescription={prescription}
            onOpen={key => setActiveBlock(key)}
            onBack={() => { if (persistDraft(confirmed, null)) setActiveBlock(null); }}
            onUpdate={(index, field, value) => { const next=exercises.map((ex,i)=>i===index?{...ex,[field]:value.replace(',', '.')}:ex); persistDraft(confirmed,activeBlock,pendingSync,next); setExercises(next); }}
            onConfirm={confirmBlock} onFinish={handleSubmit} saving={saving} notice={(!online?'Sem conexão · ':'')+(draftNotice||'Rascunho neste dispositivo.')}
            duration={durationMinutes} setDuration={setDurationMinutes}
            effort={sessionRpe} setEffort={value => setSessionRpe(value.replace(',', '.'))}
            observations={observations} setObservations={setObservations}
        />;
    }

    if(localDraft&&saving)return <div className="page-container"><p role="status">Verificando e enviando treino...</p></div>;
    return (
        <div className={clsx("page-container animate-fade-in", isEditing && styles.editingMode)}>
            {role==='professor'&&<div className="glass-panel" role="status" style={{padding:14,marginBottom:16,display:'grid',gap:8}}><strong>{coachPrescription?'Modo prescrição · treino planejado':'Registro concluído · correção de histórico'}</strong><small>{coachPrescription?'Salvar alterações não conclui o treino do aluno.':'Salvar correções mantém o status concluído. Se a sessão foi encerrada por engano, reabra-a antes de editar a prescrição.'}</small>{workoutSource?.status==='completed'&&<button type="button" className="btn" disabled={saving} onClick={async()=>{if(savingRef.current||!window.confirm('Reabrir este treino? Ele voltará a ficar pendente e deixará de contar como concluído. Os dados já registrados serão mantidos.'))return;savingRef.current=true;setSaving(true);try{const result=await reopenWorkout(workoutSource);if(!result.ok)alert(result.message);else navigate('/dashboard');}finally{savingRef.current=false;setSaving(false);}}}>Reabrir treino para o aluno</button>}</div>}
            {localDraft&&<div className="glass-panel" role="status" style={{padding:12,marginBottom:12,fontSize:'.85rem'}}>{!online?'Sem conexão · ':''}{draftNotice||'Preenchimento salvo neste dispositivo.'}{pendingSync&&online?' Conexão disponível: finalize novamente para enviar.':''}</div>}

            {/* MAIN ACTIVITY SELECTOR - TOP LEVEL (Controlled Visibility) */}
            {!isEditing && (
                <div style={{ marginBottom: '1.5rem' }}>
                    <h2 style={{ fontSize: '0.9rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '12px' }}>
                        1. Escolha a Modalidade
                    </h2>
                    <div className="glass-panel" style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '12px', padding: '8px', border: '1px solid var(--border-subtle)' }}>
                        <button
                            type="button"
                            onClick={() => handleActivityChange('weightlifting')}
                            className={clsx(styles.typeBtn, activityType === 'weightlifting' && styles.activeType)}
                            style={{
                                height: 'auto', padding: '16px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px',
                                borderRadius: '12px', border: activityType === 'weightlifting' ? '2px solid var(--accent-primary)' : '1px solid var(--border-subtle)',
                                background: activityType === 'weightlifting' ? 'rgba(74, 222, 128, 0.1)' : 'transparent'
                            }}
                        >
                            <Dumbbell size={24} color={activityType === 'weightlifting' ? 'var(--accent-primary)' : 'var(--text-muted)'} />
                            <span style={{ fontSize: '0.9rem', fontWeight: 600, color: activityType === 'weightlifting' ? 'var(--accent-primary)' : 'var(--text-secondary)' }}>Musculação</span>
                        </button>

                        <button
                            type="button"
                            onClick={() => handleActivityChange('running')}
                            className={clsx(styles.typeBtn, activityType === 'running' && styles.activeType)}
                            style={{
                                height: 'auto', padding: '16px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px',
                                borderRadius: '12px', border: activityType === 'running' ? '2px solid var(--accent-primary)' : '1px solid var(--border-subtle)',
                                background: activityType === 'running' ? 'rgba(74, 222, 128, 0.1)' : 'transparent'
                            }}
                        >
                            <Footprints size={24} color={activityType === 'running' ? 'var(--accent-primary)' : 'var(--text-muted)'} />
                            <span style={{ fontSize: '0.9rem', fontWeight: 600, color: activityType === 'running' ? 'var(--accent-primary)' : 'var(--text-secondary)' }}>Corrida</span>
                        </button>

                        <button
                            type="button"
                            onClick={() => handleActivityChange('cycling')}
                            className={clsx(styles.typeBtn, activityType === 'cycling' && styles.activeType)}
                            style={{
                                height: 'auto', padding: '16px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px',
                                borderRadius: '12px', border: activityType === 'cycling' ? '2px solid var(--accent-primary)' : '1px solid var(--border-subtle)',
                                background: activityType === 'cycling' ? 'rgba(74, 222, 128, 0.1)' : 'transparent'
                            }}
                        >
                            <Bike size={24} color={activityType === 'cycling' ? 'var(--accent-primary)' : 'var(--text-muted)'} />
                            <span style={{ fontSize: '0.9rem', fontWeight: 600, color: activityType === 'cycling' ? 'var(--accent-primary)' : 'var(--text-secondary)' }}>Ciclismo</span>
                        </button>

                        <button
                            type="button"
                            onClick={() => handleActivityChange('swimming')}
                            className={clsx(styles.typeBtn, activityType === 'swimming' && styles.activeType)}
                            style={{
                                height: 'auto', padding: '16px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px',
                                borderRadius: '12px', border: activityType === 'swimming' ? '2px solid var(--accent-primary)' : '1px solid var(--border-subtle)',
                                background: activityType === 'swimming' ? 'rgba(74, 222, 128, 0.1)' : 'transparent'
                            }}
                        >
                            <Waves size={24} color={activityType === 'swimming' ? 'var(--accent-primary)' : 'var(--text-muted)'} />
                            <span style={{ fontSize: '0.9rem', fontWeight: 600, color: activityType === 'swimming' ? 'var(--accent-primary)' : 'var(--text-secondary)' }}>Natação</span>
                        </button>
                    </div>
                </div>
            )}

            {/* Editing Header Context */}
            {isEditing && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '1rem', background: 'var(--bg-secondary)', borderRadius: '12px', border: '1px solid var(--border-subtle)', marginBottom: '1.5rem' }}>
                    <div style={{
                        width: '40px', height: '40px', borderRadius: '50%', background: 'rgba(74, 222, 128, 0.1)', color: 'var(--accent-primary)',
                        display: 'flex', alignItems: 'center', justifyContent: 'center'
                    }}>
                        {activityType === 'weightlifting' && <Dumbbell size={20} />}
                        {activityType === 'running' && <Footprints size={20} />}
                        {activityType === 'cycling' && <Bike size={20} />}
                        {activityType === 'swimming' && <Waves size={20} />}
                    </div>
                    <div>
                        <span style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Modalidade</span>
                        <div style={{ fontSize: '1.1rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                            {activityType === 'weightlifting' ? 'Musculação' :
                                activityType === 'running' ? 'Corrida' :
                                    activityType === 'cycling' ? 'Ciclismo' : 'Natação'}
                        </div>
                    </div>
                </div>
            )}

            {/* Header with Details */}
            <header className={styles.header} style={{ flexWrap: 'wrap', gap: '1rem', marginTop: '0' }}>
                <div style={{ flex: 1, minWidth: '200px' }}>
                    <h1 className={styles.title} style={{ fontSize: '1.5rem', color: 'var(--text-primary)' }}>{isEditing ? 'Editar Detalhes' : 'Detalhes do Treino'}</h1>
                    <p className={styles.subtitle} style={{ color: 'var(--text-secondary)' }}>
                        Data, Ciclo e Categoria
                    </p>
                </div>

                <div className={styles.headerControls}>
                    {/* Date Picker */}
                    <div className={styles.controlGroup}>
                        <label className={styles.label} style={{ color: 'var(--text-secondary)' }}>Data</label>
                        <input
                            type="date"
                            className="input"
                            value={workoutDate}
                            onChange={(e) => setWorkoutDate(e.target.value)}
                            style={{ background: 'var(--bg-secondary)', color: 'var(--text-primary)', border: '1px solid var(--border-subtle)' }}
                        />
                    </div>

                    {/* Category Selector */}
                    <div className={styles.controlGroup}>
                        <label className={styles.label} style={{ color: 'var(--text-secondary)' }}>Ref/Tipo</label>
                        <div className={styles.typeSelector}>
                            {['A', 'B', 'C'].map((cat) => (
                                <button
                                    key={cat}
                                    type="button"
                                    onClick={() => setCategory(cat)}
                                    className={clsx(styles.typeBtn, category === cat && styles.activeType)}
                                    style={{
                                        background: category === cat ? 'var(--accent-primary)' : 'var(--bg-secondary)',
                                        color: category === cat ? '#000' : 'var(--text-secondary)',
                                        border: '1px solid var(--border-subtle)'
                                    }}
                                >
                                    {cat}
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* Cycle Selectors */}
                    <div className={styles.controlGroup}>
                        <label className={styles.label} style={{ color: 'var(--text-secondary)' }}>Meso</label>
                        <select
                            className="input"
                            value={mesocycle}
                            onChange={(e) => setMesocycle(Number(e.target.value))}
                            disabled={isEditing}
                            style={{ background: 'var(--bg-secondary)', color: 'var(--text-primary)', border: '1px solid var(--border-subtle)' }}
                        >
                            {[1, 2, 3, 4, 5, 6].map(n => <option key={n} value={n}>{n}</option>)}
                        </select>
                    </div>

                    <div className={styles.controlGroup}>
                        <label className={styles.label} style={{ color: 'var(--text-secondary)' }}>Semana</label>
                        <select
                            className="input"
                            value={week}
                            onChange={(e) => setWeek(Number(e.target.value))}
                            disabled={isEditing}
                            style={{ background: 'var(--bg-secondary)', color: 'var(--text-primary)', border: '1px solid var(--border-subtle)' }}
                        >
                            {[1, 2, 3, 4].map(n => <option key={n} value={n}>{n}</option>)}
                        </select>
                    </div>
                </div>
            </header >

            {activityType === 'weightlifting' ? (
                <>
                    {/* Auto Generation Option (Only for Week 1 New Workouts) */}
                    {
                        !isEditing && week === 1 && (
                            <div className="glass-panel" style={{ marginBottom: '20px', padding: '15px', display: 'flex', alignItems: 'center', gap: '10px', border: '1px solid var(--accent-primary)' }}>
                                <input
                                    type="checkbox"
                                    id="autoGen"
                                    checked={autoGenerate}
                                    onChange={(e) => setAutoGenerate(e.target.checked)}
                                    style={{ width: '18px', height: '18px', accentColor: 'var(--accent-primary)' }}
                                />
                                <label htmlFor="autoGen" style={{ fontWeight: 500, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--text-primary)' }}>
                                    <Layers size={18} color="var(--accent-primary)" />
                                    Gerar automaticamente as próximas 3 semanas? (Replica os exercícios)
                                </label>
                            </div>
                        )
                    }

                    {/* Weightlifting Table */}
                    <div className={`glass-panel ${styles.tableContainer}`} style={{ overflow: 'hidden' }}>
                        {/* ... Table Header ... */}
                        <div className={`${styles.gridRow} ${styles.desktopHeader}`} style={{ background: 'rgba(20, 20, 20, 0.8)', fontWeight: '600', color: 'var(--text-secondary)', borderBottom: '1px solid var(--border-subtle)' }}>
                            <div className={styles.colBlock}>Bloco</div>
                            <div className={styles.colName} style={{ paddingLeft: '1rem' }}>Exercício</div>
                            <div className={styles.colNum}>Séries</div>
                            <div className={styles.colNum}>Reps</div>
                            <div className={styles.colNum}>Descanso</div>
                            <div className={styles.colNum}>Carga (kg)</div>
                            <div className={styles.colNum}>RPE</div>
                            <div className={styles.colNum}>RIR</div>
                            <div className={styles.colVtt}>
                                <div className={styles.headerWithHelp} style={{ justifyContent: 'flex-end', color: 'var(--text-muted)' }}>
                                    Total
                                </div>
                            </div>
                            <div className={styles.colAction}></div>
                        </div>

                        {/* Rows */}
                        <div className={styles.rowsContainer}>
                            {exerciseBlocks.map((block, bIndex) => {
                                if (block.isSuperset && block.items.length > 1) {
                                    // Render as a Superset Block
                                    return (
                                        <div key={`ss-${block.supersetId}-${bIndex}`} className={styles.supersetGroup}>
                                            {block.items.map(({ ex, index }, itemIndex) => (
                                                <ExerciseRow
                                                    key={ex.id}
                                                    ex={ex}
                                                    index={index}
                                                    isSuperset={true}
                                                    isStart={itemIndex === 0}
                                                    isEnd={itemIndex === block.items.length - 1}
                                                    onUpdate={updateExercise}
                                                    onRemove={removeRow}
                                                    onAddSuperset={addSuperset}
                                                    calculateVTT={calculateVTT}
                                                    isHighStress={isHighStress}
                                                    demoCoachId={workoutSource?.user_id} coachPrescription={coachPrescription} onAddCardio={addCardio}
                                                />
                                            ))}
                                        </div>
                                    );
                                } else {
                                    // Render as Single Exercise
                                    return block.items.map(({ ex, index }) => (
                                        <ExerciseRow
                                            key={ex.id}
                                            ex={ex}
                                            index={index}
                                            isSuperset={false}
                                            isStart={false}
                                            isEnd={false}
                                            onUpdate={updateExercise}
                                            onRemove={removeRow}
                                            onAddSuperset={addSuperset}
                                            calculateVTT={calculateVTT}
                                            isHighStress={isHighStress}
                                                    demoCoachId={workoutSource?.user_id} coachPrescription={coachPrescription} onAddCardio={addCardio}
                                        />
                                    ));
                                }
                            })}
                        </div>
                        {/* Footer Actions */}
                        <div className={styles.footerActions} style={{ padding: '1rem', borderTop: '1px solid var(--border-subtle)' }}>
                            <button onClick={addRow} className={`btn`} style={{ width: '100%', border: '2px dashed var(--border-subtle)', color: 'var(--text-secondary)', padding: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', borderRadius: '12px', fontWeight: '600', background: 'transparent' }}>
                                <Plus size={20} /> Adicionar Novo Exercício
                            </button>
                            {coachPrescription&&<button type="button" className="jv-mixed-insert" onClick={()=>addCardio()}><Activity size={17}/> Adicionar aeróbico</button>}
                        </div>
                    </div>
                </>
            ) : (
                // CARDIO FORM
                <div className="glass-panel" style={{ padding: '2rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '2rem', borderBottom: '1px solid var(--border-subtle)', paddingBottom: '1rem' }}>
                        {activityType === 'running' && <Footprints size={32} color="var(--accent-primary)" />}
                        {activityType === 'cycling' && <Bike size={32} color="var(--accent-primary)" />}
                        {activityType === 'swimming' && <Waves size={32} color="var(--accent-primary)" />}
                        <div>
                            <h2 style={{ fontSize: '1.25rem', fontWeight: 700, margin: 0, color: 'var(--text-primary)' }}>
                                Detalhes do Treino de {activityType === 'running' ? 'Corrida' : activityType === 'cycling' ? 'Ciclismo' : 'Natação'}
                            </h2>
                            <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>Preencha os dados da sessão</p>
                        </div>
                    </div>

                    {prescription && <section className="glass-panel" style={{padding:16,marginBottom:20,display:'grid',gap:10}}>
                        <h3 style={{fontSize:'1.1rem'}}>Prescrição do treinador</h3>
                        <div style={{display:'flex',flexWrap:'wrap',gap:12,color:'var(--text-secondary)'}}>
                            {prescription.duration != null && <span>{prescription.duration} min</span>}
                            {prescription.distance != null && <span>{prescription.distance} {prescription.distanceUnit}</span>}
                            {prescription.effort != null && <span>PSE {prescription.effort}/10</span>}
                            {prescription.pace && <span>Pace {prescription.pace}</span>}
                            {prescription.heartRate > 0 && <span>FC {prescription.heartRate} bpm</span>}
                            {targetLabel(prescription.intensityTarget)&&<strong>Alvo: {targetLabel(prescription.intensityTarget)}</strong>}
                        </div>
                        {prescription.subtitle && <p>{prescription.subtitle}</p>}
                        <StructuredPreview blocks={prescription.blocks} sport={activityType}/>
                        {prescription.drills && <div><strong>Aquecimento / educativos</strong><p style={{whiteSpace:'pre-wrap'}}>{prescription.drills}</p></div>}
                        {prescription.mainSet && <div><strong>Parte principal e orientações</strong><p style={{whiteSpace:'pre-wrap'}}>{prescription.mainSet}</p></div>}
                        {prescription.legacy && <small style={{color:'var(--text-secondary)'}}>Prescrição recuperada do planejamento antigo. Apenas os campos existentes são exibidos.</small>}
                        {plannedCardio && <small style={{color:'var(--text-secondary)'}}>Preencha abaixo apenas os dados realmente executados.</small>}
                    </section>}
                    {plannedCardio&&workoutSource&&<WorkoutExport key={'export:'+workoutSource.id+':'+prescriptionRevisionOf(workoutSource)} workout={workoutSource}/>}
                    {!coachPrescription&&<ActivityImport key={String(id||'new')+':'+activityType} sport={activityType} workoutDate={workoutDate} disabled={saving} onApply={(fields,summary)=>{
                        if(fields.duration!==null)setDurationMinutes(String(fields.duration));
                        if(fields.distance!==null)setDistance(String(fields.distance));
                        if(fields.hr!==null)setAvgHr(String(fields.hr));
                        if(fields.power!==null)setAvgWatts(String(fields.power));
                        if(fields.np!==null)setNormalizedPower(String(fields.np));
                        if(fields.ascent!==null)setElevation(String(fields.ascent));
                        if(fields.distance!==null||fields.duration!==null)setAvgPace('');
                        setActivityImport({sport:activityType,format:summary.format,importedAt:new Date().toISOString(),cadence:summary.cadence,timeKind:summary.timeKind,seconds:summary.seconds});
                    }}/>} 
                    <h3 style={{fontSize:'1rem',marginBottom:12}}>{coachPrescription?'Metas da sessão':plannedCardio ? 'O que foi realizado' : 'Dados da execução'}</h3>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%,200px), 1fr))', gap: '1rem' }}>
                        {/* Essential Fields */}
                        <div>
                            <label className="label" style={{ color: 'var(--text-secondary)' }}>{coachPrescription?'Duração prevista (minutos)':'Duração Total (minutos) *'}</label>
                            <input type="text" inputMode="numeric" pattern="[0-9]*" className="input" placeholder="ex: 45" value={durationMinutes} onChange={e => setDurationMinutes(e.target.value)} style={{ fontSize: '1.1rem', background: 'var(--bg-secondary)', color: 'var(--text-primary)', border: '1px solid var(--border-subtle)' }} />
                        </div>

                        <div>
                            <label className="label" style={{ color: 'var(--text-secondary)' }}>
                                {coachPrescription?'PSE alvo (0-10)':'RPE da Sessão (0-10) *'}
                                <Tooltip text="Percepção de Esforço Média"><HelpCircle size={14} style={{ marginLeft: '6px' }} /></Tooltip>
                            </label>
                            <input type="text" inputMode="decimal" className="input" placeholder="ex: 7" value={sessionRpe} onChange={e => setSessionRpe(e.target.value)} style={{ fontSize: '1.1rem', background: 'var(--bg-secondary)', color: 'var(--text-primary)', border: '1px solid var(--border-subtle)' }} />
                        </div>

                        <div>
                            <label className="label" style={{ color: 'var(--text-secondary)' }}>Distância ({activityType === 'swimming' ? 'metros' : 'km'})</label>
                            <input type="text" inputMode="decimal" className="input" placeholder={activityType === 'swimming' ? "ex: 1500" : "ex: 5.5"} value={distance} onChange={e => setDistance(e.target.value)} style={{ background: 'var(--bg-secondary)', color: 'var(--text-primary)', border: '1px solid var(--border-subtle)' }} />
                        </div>

                        {!coachPrescription&&<><div>
                            <label className="label" style={{ color: 'var(--text-secondary)' }}>Freq. Cardíaca Média (bpm)</label>
                            <input type="text" inputMode="numeric" pattern="[0-9]*" className="input" placeholder="ex: 145" value={avgHr} onChange={e => setAvgHr(e.target.value)} style={{ background: 'var(--bg-secondary)', color: 'var(--text-primary)', border: '1px solid var(--border-subtle)' }} />
                        </div>

                        {/* Sport Specifics */}
                        {activityType === 'cycling' && (
                            <div>
                                <label className="label" style={{ color: 'var(--text-secondary)' }}>Potência Média (Watts)</label>
                                <input type="text" inputMode="numeric" pattern="[0-9]*" className="input" placeholder="ex: 200" value={avgWatts} onChange={e => setAvgWatts(e.target.value)} style={{ background: 'var(--bg-secondary)', color: 'var(--text-primary)', border: '1px solid var(--border-subtle)' }} />
                            </div>
                        )}

                        {(activityType === 'running' || activityType === 'swimming') && (
                            <div>
                                <label className="label" style={{ color: 'var(--text-secondary)' }}>Pace Médio {activityType === 'swimming' ? '(min/100m)' : '(min/km)'}</label>
                                <input type="text" className="input" placeholder={derivePace(durationMinutes,distance,activityType) || "ex: 5:30"} value={avgPace} onChange={e => setAvgPace(e.target.value)} style={{ background: 'var(--bg-secondary)', color: 'var(--text-primary)', border: '1px solid var(--border-subtle)' }} />
                            </div>
                        )}

                        <div>
                            <label className="label" style={{ color: 'var(--text-secondary)' }}>Ganho de Elevação (m)</label>
                            <input type="text" inputMode="numeric" pattern="[0-9]*" className="input" placeholder="ex: 120" value={elevation} onChange={e => setElevation(e.target.value)} style={{ background: 'var(--bg-secondary)', color: 'var(--text-primary)', border: '1px solid var(--border-subtle)' }} />
                        </div></>}
                    </div>
                </div>
            )}

            {!coachPrescription&&activityType === 'cycling' && <details className="glass-panel" style={{padding:16,marginTop:12}}>
                <summary style={{cursor:'pointer',fontWeight:600}}>Potência avançada (opcional)</summary>
                <p style={{fontSize:'.85rem',color:'var(--text-secondary)',margin:'10px 0'}}>Somente para sessões com potenciômetro. Informe a NP do dispositivo e o FTP válido na data da sessão. A potência média não é NP.</p>
                <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,160px),1fr))',gap:12}}>
                    <label>NP (W)<input className="input" type="number" min="1" step="any" value={normalizedPower} onChange={e=>setNormalizedPower(e.target.value)}/></label>
                    <label>FTP (W)<input className="input" type="number" min="1" step="any" value={sessionFtp} onChange={e=>setSessionFtp(e.target.value)}/></label>
                </div>
                <p style={{marginTop:10}}>IF: {powerResult?powerResult.intensity.toFixed(2):'—'} · TSS: {powerResult?powerResult.tss.toFixed(1):'—'}</p>
            </details>}
            {/* Common Data (Observations & Save) */}
            <div className="glass-panel" style={{ marginTop: '1.5rem', padding: '1.5rem' }}>
                {activityType === 'weightlifting' && (
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1.5rem', marginBottom: '1.5rem', paddingBottom: '1.5rem', borderBottom: '1px solid var(--border-subtle)' }}>
                        <div>
                            <label className="label" style={{ color: 'var(--text-secondary)' }}>Duração (minutos)</label>
                            <input type="text" inputMode="numeric" pattern="[0-9]*" className="input" placeholder="ex: 45" value={durationMinutes} onChange={e => setDurationMinutes(e.target.value)} style={{ background: 'var(--bg-secondary)', color: 'var(--text-primary)', border: '1px solid var(--border-subtle)' }} />
                        </div>
                        <div>
                            <label className="label" style={{ color: 'var(--text-secondary)' }}>RPE da Sessão (0-10)</label>
                            <input type="text" inputMode="decimal" className="input" placeholder="ex: 7" value={sessionRpe} onChange={e => setSessionRpe(e.target.value)} style={{ background: 'var(--bg-secondary)', color: 'var(--text-primary)', border: '1px solid var(--border-subtle)' }} />
                        </div>
                    </div>
                )}

                <h3 style={{ fontSize: '1.1rem', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <Activity size={20} color="var(--accent-primary)" /> Observações
                </h3>
                <textarea
                    className="input"
                    value={observations}
                    onChange={(e) => setObservations(e.target.value)}
                    placeholder={coachPrescription?'Orientações e observações para o aluno':'Como foi o treino? Dor? Recorde? Clima?'}
                    rows={4}
                    style={{ width: '100%', resize: 'vertical', minHeight: '100px', background: 'var(--bg-secondary)', color: 'var(--text-primary)', border: '1px solid var(--border-subtle)' }}
                />
            </div>

            {/* Save Button — sticky on mobile via CSS */}
            <div className={styles.pageActions}>
                <button onClick={handleSubmit} disabled={saving} className="btn-primary" style={{ minWidth: '200px', fontSize: '1.1rem' }}>
                    <Save size={20} style={{ marginRight: '8px' }} /> {saving ? 'Salvando...' : coachPrescription?'Salvar prescrição':role==='professor'?'Salvar correções':localDraft ? (online?'Finalizar treino':'Guardar para enviar depois') : isEditing ? 'Atualizar Treino' : 'Salvar Treino'}
                </button>
            </div>
        </div>
    );
};


export default TrainingLog;
