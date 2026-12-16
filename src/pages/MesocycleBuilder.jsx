import React, { useState, useRef, useEffect } from 'react';
import MixedCardioEditor,{MixedCardioFields} from '../components/MixedCardioEditor';
import {isCardio,createCardio,cardioValid,insertCardioAfter} from '../services/mixedWorkout';
import ExerciseDemo from '../components/ExerciseDemo';
import { useWorkout } from '../context/WorkoutContext';
import { useStudent } from '../context/StudentContext';
import { useNavigate } from 'react-router-dom';
import { Plus, Trash2, Save, ArrowRight, ArrowLeft, Dumbbell, Footprints, Bike, Waves, Clock, Activity, MapPin, AlignLeft, Link } from 'lucide-react';
import styles from './MesocycleBuilder.module.css';
import {generateProgression,progressionOptions,exerciseForWeek} from '../services/weeklyProgression';
import PrescriptionAssistant,{usePrescriptionReferences} from '../components/PrescriptionAssistant';
import {targetLabel} from '../services/prescriptionTargets';
import {hybridHistory,baseVolume,hybridDecision} from '../services/hybridProgression';
import StructuredWorkoutEditor from '../components/StructuredWorkoutEditor';
import {resolveVolume,effectiveBlocks} from '../services/structuredWorkout';

// ── Cores por letra de bloco (A, B, C, D...) ──
import {getBlockColor as colorForBlock} from '../services/blockColors';
const getBlockColor=label=>colorForBlock(label)||'#CCFF00';

const Builder = ({selectedStudentId}) => {
    const { createMesocycle, workouts } = useWorkout();
    const references=usePrescriptionReferences(selectedStudentId);
    const navigate = useNavigate();

    const [saving, setSaving] = useState(false);
    const [progression,setProgression]=useState({growth:'5',deloadEvery:'4',deload:'25',taper:'0',strengthGrowth:'0'});
    const [progressionNotice,setProgressionNotice]=useState('');
    const [progressionMode,setProgressionMode]=useState('hybrid');
    const [review,setReview]=useState('unknown');
    useEffect(()=>setReview('unknown'),[references.status,references.recovery]);
    const savingRef = useRef(false);
    const [step, setStep] = useState(1); // 1: Config, 2: Base Week

    // ── Configuração do mesociclo ──
    const [config, setConfig] = useState({
        name: '',
        weeks: 4,
        startDate: new Date().toISOString().split('T')[0],
        activityType: 'weightlifting', objective: '', phase: '', targetDate: ''
    });

    // ── Treinos base com campo subtitle ──
    const [baseWorkouts, setBaseWorkouts] = useState([
        { id: 'A', name: 'Treino A', subtitle: '', exercises: [], duration: '', distance: '', rpe: '', drills: '', mainSet: '', scheduledDays: [], activityType: 'weightlifting', weekOverrides: {} }
    ]);

    const [activeTab, setActiveTab] = useState('A');

    // ── Estado do novo exercício (schema atualizado) ──
    const [newExercise, setNewExercise] = useState({
        name: '', sets: '3', reps: '8-12', rest: '60s', targetRpe: '7-8', block: ''
    });

    if (!selectedStudentId) {
        return <div className="p-8 text-center">Selecione um aluno primeiro.</div>;
    }

    // ── Obtém o tracker de bloco atual dinamicamente com base nos exercícios existentes ──
    const getCurrentTracker = () => {
        const activeWorkout = baseWorkouts.find(w => w.id === activeTab);
        const exercises = activeWorkout ? activeWorkout.exercises : [];
        if (!exercises || !exercises.some(ex=>!isCardio(ex))) {
            return { letter: 'A', number: 1 };
        }
        
        const lastExercise = exercises.filter(ex=>!isCardio(ex)).at(-1);
        if(!lastExercise)return {letter:'A',number:1};
        const lastBlock = lastExercise.block || 'A1';
        
        const match = lastBlock.match(/^([A-Za-z]+)(\d+)$/);
        if (match) {
            const letter = match[1].toUpperCase();
            const number = parseInt(match[2], 10);
            return { letter, number };
        }
        
        return { letter: 'A', number: 1 };
    };

    // ── Obtém a sugestão de bloco para o próximo exercício ──
    const getNextTracker = () => {
        const tracker = getCurrentTracker();
        const activeWorkout = baseWorkouts.find(w => w.id === activeTab);
        const exercises = activeWorkout ? activeWorkout.exercises : [];
        if (!exercises || !exercises.some(ex=>!isCardio(ex))) {
            return { letter: 'A', number: 1 };
        }
        if(isCardio(exercises.at(-1)))return getNextLetterTracker();
        return { letter: tracker.letter, number: tracker.number + 1 };
    };

    // ── Obtém o tracker do próximo bloco de letra (A→B→C...) ──
    const getNextLetterTracker = () => {
        const tracker = getCurrentTracker();
        const activeWorkout = baseWorkouts.find(w => w.id === activeTab);
        const exercises = activeWorkout ? activeWorkout.exercises : [];
        if (!exercises || !exercises.some(ex=>!isCardio(ex))) {
            return { letter: 'A', number: 1 };
        }
        const nextLetter = String.fromCharCode(tracker.letter.charCodeAt(0) + 1);
        return { letter: nextLetter, number: 1 };
    };

    // ── Avança para o próximo bloco (Adiciona um exercício com a próxima letra) ──
    const handleNewBlock = () => {
        const tracker = getNextLetterTracker();
        const autoBlock = `${tracker.letter}${tracker.number}`;

        setBaseWorkouts(prev => prev.map(w => {
            if (w.id === activeTab) {
                return {
                    ...w,
                    exercises: [...w.exercises, {
                        id: crypto.randomUUID(),
                        block: autoBlock,
                        name: '',
                        sets: '3',
                        reps: '8-12',
                        rest: '60s',
                        targetRpe: '7-8',
                    }]
                };
            }
            return w;
        }));
    };

    // ── Adicionar aba de treino ──
    const handleAddWorkoutTab = () => {
        const nextLetter = String.fromCharCode(65 + baseWorkouts.length); // A, B, C...
        const newTabId = nextLetter;
        setBaseWorkouts([...baseWorkouts, {
            id: newTabId,
            name: `Treino ${nextLetter}`,
            subtitle: '',
            exercises: [],
            duration: '',
            distance: '',
            rpe: '',
            drills: '',
            mainSet: '',
            scheduledDays: [], activityType: config.activityType === 'mixed' ? 'running' : config.activityType, weekOverrides: {}
        }]);
        setActiveTab(newTabId);
    };

    // ── Alterar campo de treino base ──
    const handleBaseWorkoutChange = (workoutId, field, value) => {
        setBaseWorkouts(prev => prev.map(w => {
            if (w.id === workoutId) {
                return { ...w, [field]: value, ...(field==='activityType'&&value!==w.activityType?{intensityTarget:null}: {}) };
            }
            return w;
        }));
    };

    // ── Adicionar exercício com auto-block sugerido ──
    const handleAddExercise = () => {
        const tracker = getNextTracker();
        const autoBlock = `${tracker.letter}${tracker.number}`;

        setBaseWorkouts(prev => prev.map(w => {
            if (w.id === activeTab) {
                return {
                    ...w,
                    exercises: [...w.exercises, {
                        id: crypto.randomUUID(),
                        block: autoBlock,
                        name: '',
                        sets: '3',
                        reps: '8-12',
                        rest: '60s',
                        targetRpe: '7-8',
                    }]
                };
            }
            return w;
        }));
    };

    const addCardio = index => setBaseWorkouts(prev=>prev.map(w=>w.id===activeTab?{...w,exercises:insertCardioAfter(w.exercises,index??w.exercises.length-1,createCardio(crypto.randomUUID()))}:w));

    // ── Remover exercício ──
    const handleRemoveExercise = (workoutId, exerciseId) => {
        setBaseWorkouts(prev => prev.map(w => {
            if (w.id === workoutId) {
                return { ...w, exercises: w.exercises.filter(e => e.id !== exerciseId) };
            }
            return w;
        }));
    };

    // ── Gerar mesociclo (validação e envio) ──
    const modalityOf = w => config.activityType === 'mixed' ? (w.activityType || 'weightlifting') : config.activityType;
    const updateWeek = (number, field, value) => setBaseWorkouts(prev => prev.map(w => {
        if(w.id!==activeTab)return w;
        const old=w.weekOverrides?.[number]||{};
        const manual=old.manualFields||Object.keys(old).filter(k=>!['generated','manualFields'].includes(k)&&!old.generated);
        return {...w,weekOverrides:{...w.weekOverrides,[number]:{...old,[field]:value,manualFields:[...new Set([...manual,field])]}}};
    }));
    const autoProgress = all => {
        if(!progressionOptions(progression)){setProgressionNotice('Confira os limites de progressão.');return;}
        if(progressionMode==='manual')return;
        setBaseWorkouts(prev=>prev.map(w=>{
            if(!all&&w.id!==activeTab)return w;
            const sport=modalityOf(w);
            const decision=hybridDecision(hybridHistory(workouts,selectedStudentId,sport),baseVolume(prev,sport,modalityOf),sport,review,progression.growth);
            const options=progressionMode==='hybrid'?{...progression,growth:String(decision.growth),strengthGrowth:'0',maxBuildSteps:decision.maxBuildSteps}:progression;
            const first=w.weekOverrides?.[1]||{};
            const effective={...w,...(progressionMode==='hybrid'?{duration:first.duration||w.duration,distance:first.distance||w.distance,rpe:first.rpe||w.rpe,exercises:(w.exercises||[]).map(ex=>exerciseForWeek(ex,first))}:{}),blocks:effectiveBlocks(w,first)};
            if(progressionMode==='hybrid'&&first.skip)return w;
            return {...w,weekOverrides:generateProgression(effective,sport,config.weeks,options)||w.weekOverrides};
        }));
        setProgressionNotice(progressionMode==='hybrid'?'Sugestões híbridas preenchidas conforme histórico e revisão. Alterações manuais preservadas. Reavalie semanalmente; não há adaptação automática após publicação.':'Sugestões preenchidas. Campos ajustados manualmente foram preservados. Revise todos os volumes e as orientações antes de finalizar.');
    };
    const handleGenerate = async () => {
        if (savingRef.current) return;
        if (!config.name.trim() || !config.startDate || !Number.isInteger(config.weeks) || config.weeks < 1 || config.weeks > 24) {
            alert('Informe nome, data de início e duração entre 1 e 24 semanas.'); return;
        }
        if (config.targetDate && config.targetDate < config.startDate) {
            alert('A data do objetivo não pode anteceder o início.'); return;
        }
        const positive = value => value !== '' && value != null && Number.isFinite(Number(value)) && Number(value) > 0;
        const optionalRange = (value, min, max) => value === '' || value == null || (Number.isFinite(Number(value)) && Number(value) >= min && Number(value) <= max);
        for (const w of baseWorkouts) {
            if (!w.name.trim() || !w.scheduledDays.length) { alert('Informe o nome e os dias de todos os treinos.'); return; }
            if (modalityOf(w) === 'weightlifting') {
                if (!w.exercises.length || w.exercises.some(ex => !String(ex.name || '').trim())) {
                    alert('Preencha todos os exercícios de ' + w.name + '.'); return;
                }
                for(let n=1;n<=config.weeks;n++){const override=w.weekOverrides?.[n];if(override?.skip)continue;if(w.exercises.some(ex=>isCardio(ex)&&!cardioValid(exerciseForWeek(ex,override)))){alert(w.name+' · semana '+n+': informe duração ou distância e confira os campos dos aeróbicos.');return;}}
            } else {
                for (let n=1; n<=config.weeks; n++) {
                    const o = w.weekOverrides?.[n] || {};
                    if (o.skip) continue;
                    const resolved=resolveVolume(w,o,modalityOf(w));
                    if(!resolved.valid){alert(w.name+' · semana '+n+': '+resolved.error);return;}
                    const {duration,distance}=resolved;
                    const rpe = o.rpe || w.rpe;
                    if ((!positive(duration) && !positive(distance)) || !optionalRange(duration,1,1440) || !optionalRange(distance,0.01,100000) || !optionalRange(rpe,0,10)) {
                        alert('Confira duração, distância e PSE de ' + w.name + ', semana ' + n + '.'); return;
                    }
                }
            }
        }
        savingRef.current = true; setSaving(true);
        try {
            const resultMeso = await createMesocycle({
                ...config, studentId: selectedStudentId,
                baseWorkouts: baseWorkouts.map(w => ({
                    ...w, activityType: modalityOf(w),
                    duration_minutes: w.duration, distance_km: w.distance, session_rpe: w.rpe,
                    drills_description: w.drills, main_set_description: w.mainSet
                }))
            });
            if (resultMeso == null) throw new Error('O servidor não confirmou a criação.');
            alert('Programa criado com sucesso! Mesociclo #' + resultMeso);
            navigate('/workouts');
        } catch (error) {
            alert('Não foi possível criar o programa: ' + error.message);
        } finally { savingRef.current = false; setSaving(false); }
    };

    // ── Adicionar exercício conjugado (superset/bi-set) ──
    const handleAddSupersetExercise = (workoutId, insertAtIndex) => {
        setBaseWorkouts(prev => prev.map(w => {
            if (w.id === workoutId) {
                const parent = w.exercises[insertAtIndex];
                const ssid = parent.supersetId || crypto.randomUUID();

                // Atualiza o pai com o supersetId
                const updatedParent = { ...parent, supersetId: ssid };

                // Novo exercício encadeado — herda o bloco do pai
                const chainedExercise = {
                    id: crypto.randomUUID(),
                    block: parent.block || '',
                    name: '',
                    sets: parent.sets,
                    reps: parent.reps,
                    rest: parent.rest || '0s',
                    targetRpe: parent.targetRpe || '',
                    supersetId: ssid
                };

                const newExercises = [...w.exercises];
                newExercises[insertAtIndex] = updatedParent;
                newExercises.splice(insertAtIndex + 1, 0, chainedExercise);

                return { ...w, exercises: newExercises };
            }
            return w;
        }));
    };

    // ── Alterar campo de exercício individual ──
    const handleExerciseChange = (workoutId, exerciseId, field, value) => {
        setBaseWorkouts(prev => prev.map(w => {
            if (w.id === workoutId) {
                return {
                    ...w,
                    exercises: w.exercises.map(ex => {
                        if (ex.id === exerciseId) {
                            return { ...ex, [field]: value, ...(['name','load'].includes(field)?{loadReference:undefined}:{}) };
                        }
                        return ex;
                    })
                };
            }
            return w;
        }));
    };

    // Treino ativo no momento
    const currentWorkout = baseWorkouts.find(w => w.id === activeTab) || baseWorkouts[0];
    const currentType = modalityOf(currentWorkout);
    const hybridData=hybridHistory(workouts,selectedStudentId,currentType);
    const hybridBase=baseVolume(baseWorkouts,currentType,modalityOf);
    const hybrid=hybridDecision(hybridData,hybridBase,currentType,review,progression.growth);
    const preview = (() => {
        if (!config.startDate || !Number.isInteger(config.weeks) || config.weeks < 1 || config.weeks > 24) return [];
        const start = new Date(config.startDate + 'T12:00:00');
        if (!Number.isFinite(start.getTime())) return [];
        const dateKey = d => d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0');
        return Array.from({length:config.weeks},(_,i)=>{
            const weekStart = new Date(start); weekStart.setDate(start.getDate()+i*7);
            const weekEnd = new Date(weekStart); weekEnd.setDate(weekStart.getDate()+6);
            const row = {week:i+1, start:dateKey(weekStart), end:dateKey(weekEnd), total:0, run:0, bike:0, swim:0, strength:0, runKm:0, bikeMin:0, swimM:0};
            for (const w of baseWorkouts) {
                const o=w.weekOverrides?.[i+1] || {};
                if (o.skip) continue;
                const resolved=resolveVolume(w,o,modalityOf(w));
                for (const day of w.scheduledDays) {
                    const d=new Date(weekStart);d.setDate(d.getDate()+(day-d.getDay()+7)%7);
                    if (config.targetDate && dateKey(d)>config.targetDate) continue;
                    row.total++;
                    switch (modalityOf(w)) {
                        case 'running': row.run++; row.runKm+=Math.max(0,Number(resolved.distance)||0); break;
                        case 'cycling': row.bike++; row.bikeMin+=Math.max(0,Number(resolved.duration)||0); break;
                        case 'swimming': row.swim++; row.swimM+=Math.max(0,Number(resolved.distance)||0); break;
                        case 'weightlifting': row.strength++; break;
                    }
                }
            }
            return row;
        });
    })();

    return (
        <div className={`page-container animate-fade-in ${styles.container}`}>
            <header className={styles.header}>
                <h1 className={styles.title} style={{ color: 'var(--text-primary)' }}>Novo Programa</h1>
                <p className={styles.subtitle} style={{ color: 'var(--text-secondary)' }}>Construtor de Mesociclo</p>

                {/* Barras de progresso */}
                <div style={{ display: 'flex', gap: '10px', marginTop: '1rem' }}>
                    <div style={{
                        flex: 1, height: '4px', borderRadius: '2px',
                        background: step >= 1 ? 'var(--accent-primary)' : 'var(--bg-secondary)'
                    }} />
                    <div style={{
                        flex: 1, height: '4px', borderRadius: '2px',
                        background: step >= 2 ? 'var(--accent-primary)' : 'var(--bg-secondary)'
                    }} />
                </div>
            </header>

            <div className="glass-panel" style={{ padding: '2rem' }}>
                {/* ════════════════════════════════════════
                    ETAPA 1: CONFIGURAÇÃO (SEM ALTERAÇÕES)
                   ════════════════════════════════════════ */}
                {step === 1 && (
                    <div className="animate-fade-in">
                        <h2 style={{ fontSize: '1.2rem', fontWeight: 600, marginBottom: '1.5rem', color: 'var(--text-primary)' }}>Etapa 1: Criar</h2>

                        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>

                            {/* SELETOR DE MODALIDADE */}
                            <div>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.8rem' }}>
                                    <label style={{ fontWeight: 600, color: 'var(--text-secondary)' }}>Modalidade Principal</label>
                                </div>
                                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(100px, 1fr))', gap: '12px' }}>
                                    {[
                                        { id: 'weightlifting', label: 'Musculação', icon: <Dumbbell size={24} /> },
                                        { id: 'running', label: 'Corrida', icon: <Footprints size={24} /> },
                                        { id: 'cycling', label: 'Ciclismo', icon: <Bike size={24} /> },
                                        { id: 'swimming', label: 'Natação', icon: <Waves size={24} /> },
                                        { id: 'mixed', label: 'Multiesportivo', icon: <Activity size={24} /> }

                                    ].map(type => (
                                        <button
                                            key={type.id}
                                            type="button"
                                            onClick={() => setConfig({ ...config, activityType: type.id })}
                                            style={{
                                                padding: '16px', borderRadius: '12px',
                                                border: config.activityType === type.id ? '2px solid var(--accent-primary)' : '1px solid var(--border-subtle)',
                                                background: config.activityType === type.id ? 'rgba(74, 222, 128, 0.1)' : 'var(--bg-secondary)',
                                                color: config.activityType === type.id ? 'var(--accent-primary)' : 'var(--text-secondary)',
                                                display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px',
                                                cursor: 'pointer', transition: 'all 0.2s',
                                                fontWeight: 600, fontSize: '0.9rem'
                                            }}
                                        >
                                            {type.icon}
                                            {type.label}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            <div>
                                <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 500, color: 'var(--text-secondary)' }}>Nome do Mesociclo</label>
                                <input
                                    type="text"
                                    value={config.name}
                                    onChange={e => setConfig({ ...config, name: e.target.value })}
                                    placeholder="Ex: Força Pura, Hipertrofia Fase 1"
                                    className="input"
                                    style={{ width: '100%', padding: '12px', borderRadius: '8px', border: '1px solid var(--border-subtle)', background: 'var(--bg-secondary)', color: 'var(--text-primary)' }}
                                />
                            </div>

                            <div className={styles.configGrid}>
                                <div>
                                    <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 500, color: 'var(--text-secondary)' }}>Tempo (Semanas)</label>
                                    <input
                                        type="number"
                                        value={config.weeks}
                                        onChange={e => setConfig({ ...config, weeks: parseInt(e.target.value) })}
                                        min="1" max="24"
                                        className="input"
                                        style={{ width: '100%', padding: '12px', borderRadius: '8px', border: '1px solid var(--border-subtle)', background: 'var(--bg-secondary)', color: 'var(--text-primary)' }}
                                    />
                                </div>
                                <div>
                                    <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 500, color: 'var(--text-secondary)' }}>Data de Início</label>
                                    <input
                                        type="date"
                                        value={config.startDate}
                                        onChange={e => setConfig({ ...config, startDate: e.target.value })}
                                        className="input"
                                        style={{
                                            width: '100%',
                                            padding: '12px',
                                            borderRadius: '8px',
                                            border: '1px solid var(--border-subtle)',
                                            cursor: 'pointer',
                                            background: 'var(--bg-secondary)',
                                            color: 'var(--text-primary)'
                                        }}
                                    />
                                </div>
                            </div>

                            <div className={styles.configGrid}>
                                <label>Objetivo do ciclo<input className="input" value={config.objective} onChange={e=>setConfig({...config,objective:e.target.value})} placeholder="Ex.: meia maratona"/></label>
                                <label>Fase / mesociclo<input className="input" value={config.phase} onChange={e=>setConfig({...config,phase:e.target.value})} placeholder="Ex.: base, específico, taper"/></label>
                                <label>Data da prova (opcional)<input type="date" className="input" value={config.targetDate} onChange={e=>setConfig({...config,targetDate:e.target.value})}/></label>
                            </div>
                            <div style={{ marginTop: '1rem', display: 'flex', justifyContent: 'flex-end' }}>
                                <button
                                    type="button"
                                    onClick={() => setStep(2)}
                                    className="btn-primary"
                                    style={{ display: 'flex', alignItems: 'center', gap: '8px' }}
                                >
                                    Próximo <ArrowRight size={18} />
                                </button>
                            </div>
                        </div>
                    </div>
                )}

                {/* ════════════════════════════════════════
                    ETAPA 2: PLANEJAR BASE SEMANAL (REESCRITA)
                   ════════════════════════════════════════ */}
                {step === 2 && (
                    <div className="animate-slide-in">
                        {/* Cabeçalho da etapa */}
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
                            <div className="flex items-center gap-4">
                                <h2 style={{ fontSize: '1.2rem', fontWeight: 600, color: 'var(--text-primary)' }}>Etapa 2: Planejar Base Semanal</h2>
                            </div>

                            <button type="button" onClick={() => setStep(1)} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px' }}>
                                <ArrowLeft size={16} /> Voltar
                            </button>
                        </div>

                        {/* ── Abas de Treino ── */}
                        <div style={{ display: 'flex', gap: '8px', marginBottom: '1.5rem', overflowX: 'auto', paddingBottom: '4px' }}>
                            {baseWorkouts.map(w => (
                                <button
                                    key={w.id}
                                    onClick={() => setActiveTab(w.id)}
                                    style={{
                                        padding: '8px 16px',
                                        borderRadius: '20px',
                                        border: 'none',
                                        background: activeTab === w.id ? 'var(--accent-primary)' : 'var(--bg-secondary)',
                                        color: activeTab === w.id ? '#000' : 'var(--text-secondary)',
                                        fontWeight: 600,
                                        cursor: 'pointer',
                                        whiteSpace: 'nowrap'
                                    }}
                                >
                                    {w.name} ({modalityOf(w) === 'weightlifting' ? w.exercises.length : (w.duration ? w.duration + ' min' : '-')})
                                </button>
                            ))}
                            <button
                                onClick={handleAddWorkoutTab}
                                style={{
                                    padding: '8px 12px',
                                    borderRadius: '20px',
                                    border: '1px dashed var(--border-subtle)',
                                    background: 'transparent',
                                    color: 'var(--text-secondary)',
                                    cursor: 'pointer'
                                }}
                            >
                                + Adicionar
                            </button>
                        </div>

                        {/* ── Seletor de Dias da Semana ── */}
                        <div style={{ marginBottom: '1rem', background: 'var(--bg-secondary)', padding: '1rem', borderRadius: '8px', border: '1px solid var(--border-subtle)' }}>
                            <label style={{ display: 'block', marginBottom: '10px', fontWeight: 600, color: 'var(--text-primary)' }}>Dias de Treino:</label>

                            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                                {[
                                    { id: 1, label: 'Seg' },
                                    { id: 2, label: 'Ter' },
                                    { id: 3, label: 'Qua' },
                                    { id: 4, label: 'Qui' },
                                    { id: 5, label: 'Sex' },
                                    { id: 6, label: 'Sáb' },
                                    { id: 0, label: 'Dom' }
                                ].map(day => {
                                    const cw = baseWorkouts.find(w => w.id === activeTab);
                                    const isSelected = cw?.scheduledDays?.includes(day.id);

                                    return (
                                        <button
                                            key={day.id}
                                            onClick={() => {
                                                setBaseWorkouts(prev => prev.map(w => {
                                                    if (w.id === activeTab) {
                                                        const currentDays = w.scheduledDays || [];
                                                        const newDays = currentDays.includes(day.id)
                                                            ? currentDays.filter(d => d !== day.id)
                                                            : [...currentDays, day.id];
                                                        return { ...w, scheduledDays: newDays };
                                                    }
                                                    return w;
                                                }));
                                            }}
                                            style={{
                                                padding: '8px 16px',
                                                borderRadius: '8px',
                                                border: isSelected ? '1px solid var(--accent-primary)' : '1px solid var(--border-subtle)',
                                                background: isSelected ? 'rgba(74, 222, 128, 0.2)' : 'var(--bg-primary)',
                                                color: isSelected ? 'var(--accent-primary)' : 'var(--text-secondary)',
                                                fontWeight: isSelected ? 600 : 400,
                                                cursor: 'pointer',
                                                transition: 'all 0.2s',
                                                flex: 1
                                            }}
                                        >
                                            {day.label}
                                        </button>
                                    );
                                })}
                            </div>
                            <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)', display: 'block', marginTop: '8px' }}>
                                * Selecione os dias da semana em que este treino se repete.
                            </span>
                        </div>

                        {/* ── Conteúdo do Treino Ativo ── */}
                        <div style={{ background: 'rgba(20, 20, 20, 0.4)', borderRadius: '12px', padding: '1.5rem', marginBottom: '1.5rem', border: '1px solid var(--border-subtle)' }}>

                            {config.activityType === 'mixed' && <label style={{display:'grid',gap:8,marginBottom:16}}>
                                Modalidade desta sessão
                                <select className="input" value={currentType} onChange={e=>handleBaseWorkoutChange(activeTab,'activityType',e.target.value)}>
                                    <option value="weightlifting">Musculação</option><option value="running">Corrida</option><option value="cycling">Ciclismo</option><option value="swimming">Natação</option>
                                </select>
                            </label>}
                            {/* Nome do treino */}
                            <div style={{ marginBottom: '1rem' }}>
                                <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Nome do Treino</label>
                                <input
                                    type="text"
                                    value={currentWorkout?.name || ''}
                                    onChange={(e) => {
                                        setBaseWorkouts(prev => prev.map(w => {
                                            if (w.id === activeTab) {
                                                return { ...w, name: e.target.value };
                                            }
                                            return w;
                                        }));
                                    }}
                                    placeholder={`Ex: Treino ${activeTab}, Perna, Superiores...`}
                                    className="input"
                                    style={{
                                        width: '100%', padding: '10px', borderRadius: '6px',
                                        border: '1px solid var(--border-subtle)', fontSize: '1rem',
                                        background: 'var(--bg-secondary)', color: 'var(--text-primary)'
                                    }}
                                />
                            </div>

                            {/* Subtítulo do treino (NOVO) */}
                            <div style={{ marginBottom: '1.5rem' }}>
                                <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 500, color: 'var(--text-muted)', fontSize: '0.85rem' }}>Subtítulo (Opcional)</label>
                                <input
                                    type="text"
                                    value={currentWorkout?.subtitle || ''}
                                    onChange={(e) => handleBaseWorkoutChange(activeTab, 'subtitle', e.target.value)}
                                    placeholder="Ex: Dominância de Quadril & Retração Escapular"
                                    className={styles.subtitleInput}
                                />
                            </div>

                            {/* ── Banner colorido do treino ── */}
                            <div
                                className={styles.trainingHeader}
                                style={{ borderLeft: `4px solid ${getBlockColor(activeTab)}` }}
                            >
                                <span className={styles.trainingHeaderTitle}>
                                    {currentWorkout?.name || `Treino ${activeTab}`}
                                    {currentWorkout?.subtitle && (
                                        <span className={styles.trainingHeaderSubtitle}>
                                            {' — '}{currentWorkout.subtitle}
                                        </span>
                                    )}
                                </span>
                            </div>

                            {/* ── CONTEÚDO CONDICIONAL POR MODALIDADE ── */}
                            {currentType === 'weightlifting' ? (
                                <>
                                    {/* ════════════════════════════════════
                                        TABELA PLANILHA — MUSCULAÇÃO
                                       ════════════════════════════════════ */}

                                    {currentWorkout.exercises.length === 0 ? (
                                        /* Estado vazio */
                                        <div className={styles.spreadsheetTable}>
                                            <div className={styles.emptyMessage}>
                                                Nenhum exercício adicionado ainda. Clique em "+ Adicionar Exercício" abaixo.
                                            </div>
                                        </div>
                                    ) : (
                                        /* Tabela com exercícios */
                                        <div className={styles.spreadsheetTable}>
                                            {/* Cabeçalho da tabela (desktop only, escondido no mobile via CSS) */}
                                            <div className={styles.spreadsheetHeader}>
                                                <span>Bloco</span>
                                                <span>Exercício</span>
                                                <span>Séries</span>
                                                <span>Repetições</span>
                                                <span>Descanso</span>
                                                <span>PSE Alvo</span>
                                                <span style={{ textAlign: 'center' }}>Ações</span>
                                            </div>

                                            {/* Linhas de exercícios */}
                                            {currentWorkout.exercises.map((ex, index, arr) => {
                                                // ── Lógica de superset (conjugado) ──
                                                if(isCardio(ex))return <MixedCardioEditor key={ex.id} exercise={ex} onChange={(field,value)=>handleExerciseChange(activeTab,ex.id,field,value)} onRemove={()=>handleRemoveExercise(activeTab,ex.id)}/>;
                                                const isSuperset = !!ex.supersetId;
                                                const prevIsSame = index > 0 && arr[index - 1].supersetId === ex.supersetId;
                                                const nextIsSame = index < arr.length - 1 && arr[index + 1].supersetId === ex.supersetId;
                                                const isLinked = isSuperset && (prevIsSame || nextIsSame);

                                                // Cor do bloco baseada na primeira letra
                                                const blockColor = getBlockColor(ex.block);

                                                return (
                                                    <div
                                                        key={ex.id}
                                                        className={`${styles.spreadsheetRow} ${isLinked ? styles.spreadsheetRowSuperset : ''}`}
                                                    >
                                                        {/* ── LAYOUT DESKTOP (via CSS Grid) ── */}

                                                        {/* Coluna: Bloco */}
                                                        <div>
                                                            <input
                                                                type="text"
                                                                value={ex.block || ''}
                                                                onChange={(e) => handleExerciseChange(activeTab, ex.id, 'block', e.target.value.toUpperCase())}
                                                                className={styles.blockBadge}
                                                                style={{
                                                                    color: blockColor,
                                                                    background: `${blockColor}15`,
                                                                    border: `1px solid ${blockColor}40`,
                                                                    textAlign: 'center',
                                                                    fontWeight: '800',
                                                                    textTransform: 'uppercase',
                                                                    cursor: 'text'
                                                                }}
                                                                maxLength={3}
                                                                placeholder="A1"
                                                            />
                                                        </div>

                                                        {/* Coluna: Nome do exercício */}
                                                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                                            <input
                                                                type="text"
                                                                value={ex.name}
                                                                onChange={(e) => handleExerciseChange(activeTab, ex.id, 'name', e.target.value)}
                                                                className={styles.cellInputName}
                                                                placeholder="Nome do exercício"
                                                            />
                                                            <ExerciseDemo name={ex.name}/>{isLinked && <span className={styles.supersetBadge}>Conj.</span>}
                                                        </div>

                                                        {/* Coluna: Séries */}
                                                        <div>
                                                            <input
                                                                type="text"
                                                                value={ex.sets}
                                                                onChange={(e) => handleExerciseChange(activeTab, ex.id, 'sets', e.target.value)}
                                                                className={styles.cellInputSmall}
                                                                placeholder="3"
                                                            />
                                                        </div>

                                                        {/* Coluna: Repetições */}
                                                        <div>
                                                            <input
                                                                type="text"
                                                                value={ex.reps}
                                                                onChange={(e) => handleExerciseChange(activeTab, ex.id, 'reps', e.target.value)}
                                                                className={styles.cellInputSmall}
                                                                placeholder="8-12"
                                                            />
                                                        </div>

                                                        {/* Coluna: Descanso */}
                                                        <div>
                                                            <input
                                                                type="text"
                                                                value={ex.rest || ''}
                                                                onChange={(e) => handleExerciseChange(activeTab, ex.id, 'rest', e.target.value)}
                                                                className={styles.cellInputSmall}
                                                                placeholder="60s"
                                                            />
                                                        </div>

                                                        {/* Coluna: PSE Alvo */}
                                                        <div>
                                                            <input
                                                                type="text"
                                                                value={ex.targetRpe || ''}
                                                                onChange={(e) => handleExerciseChange(activeTab, ex.id, 'targetRpe', e.target.value)}
                                                                className={styles.cellInputSmall}
                                                                placeholder="7-8"
                                                            />
                                                        </div>

                                                        {/* Coluna: Ações */}
                                                        <div className={styles.actionCell}>
                                                            <button
                                                                onClick={() => handleAddSupersetExercise(activeTab, index)}
                                                                title="Adicionar exercício conjugado (Bi-set/Tri-set)"
                                                                className={styles.supersetBtn}
                                                            >
                                                                <Link size={14} />
                                                            </button>
                                                            <button type="button" onClick={()=>addCardio(index)} className={styles.supersetBtn} title="Inserir aeróbico após este bloco" aria-label="Inserir aeróbico após este bloco"><Activity size={16}/></button>
                                                            <button
                                                                onClick={() => handleRemoveExercise(activeTab, ex.id)}
                                                                title="Remover exercício"
                                                                className={styles.actionBtn}
                                                            >
                                                                <Trash2 size={14} />
                                                            </button>
                                                        </div>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    )}

                                    {/* ── Barra de ações: Novo Bloco + Adicionar Exercício ── */}
                                    <div className={styles.tableActions}>
                                        <button
                                            onClick={handleNewBlock}
                                            className={styles.newBlockBtn}
                                            title="Iniciar novo bloco de exercícios"
                                        >
                                            <Plus size={14} />
                                            Novo Bloco ({getNextLetterTracker().letter})
                                        </button>
                                    </div>

                                    <button
                                        onClick={handleAddExercise}
                                        className={styles.addRowBtn}
                                    >
                                        <Plus size={16} />
                                        Adicionar Exercício ({getNextTracker().letter}{getNextTracker().number})
                                    </button>
                                    <button type="button" className="jv-mixed-insert" onClick={()=>addCardio()}><Activity size={17}/> Adicionar aeróbico</button>
                                </>
                            ) : (
                                /* ════════════════════════════════════
                                   FORMULÁRIO CARDIO (Corrida, Ciclismo, Natação)
                                   ════════════════════════════════════ */
                                <div className="cardio-base-form animate-fade-in">
                                    <div style={{
                                        display: 'flex', alignItems: 'center', gap: '10px', padding: '10px',
                                        background: 'rgba(2, 132, 199, 0.1)', borderRadius: '8px', marginBottom: '1.5rem',
                                        border: '1px solid rgba(2, 132, 199, 0.2)'
                                    }}>
                                        <Activity size={20} color="var(--accent-primary)" />
                                        <span style={{ fontSize: '0.9rem', color: 'var(--accent-primary)' }}>
                                            Defina os parâmetros principais do treino de {
                                                currentType === 'running' ? 'Corrida' :
                                                    currentType === 'cycling' ? 'Ciclismo' : 'Natação'
                                            }.
                                        </span>
                                    </div>

                                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', marginBottom: '1rem' }}>
                                        <div>
                                            <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 500, color: 'var(--text-secondary)' }}>
                                                <Clock size={16} style={{ display: 'inline', marginRight: '6px', verticalAlign: 'text-bottom' }} />
                                                Duração Plan. (min)
                                            </label>
                                            <input
                                                type="number"
                                                value={baseWorkouts.find(w => w.id === activeTab)?.duration || ''}
                                                onChange={(e) => handleBaseWorkoutChange(activeTab, 'duration', e.target.value)}
                                                placeholder="Ex: 45"
                                                className="input"
                                                style={{ width: '100%', padding: '10px', borderRadius: '6px', border: '1px solid var(--border-subtle)', background: 'var(--bg-secondary)', color: 'var(--text-primary)' }}
                                            />
                                        </div>
                                        <div>
                                            <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 500, color: 'var(--text-secondary)' }}>
                                                <MapPin size={16} style={{ display: 'inline', marginRight: '6px', verticalAlign: 'text-bottom' }} />
                                                Distância ({currentType === 'swimming' ? 'm' : 'km'})
                                            </label>
                                            <input
                                                type="number"
                                                step="0.1"
                                                value={baseWorkouts.find(w => w.id === activeTab)?.distance || ''}
                                                onChange={(e) => handleBaseWorkoutChange(activeTab, 'distance', e.target.value)}
                                                placeholder={currentType === 'swimming' ? "Ex: 1500" : "Ex: 5.5"}
                                                className="input"
                                                style={{ width: '100%', padding: '10px', borderRadius: '6px', border: '1px solid var(--border-subtle)', background: 'var(--bg-secondary)', color: 'var(--text-primary)' }}
                                            />
                                        </div>
                                    </div>

                                    <div style={{ marginBottom: '1rem' }}>
                                        <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 500, color: 'var(--text-secondary)' }}>
                                            RPE / Intensidade Alvo (0-10)
                                        </label>
                                        <input
                                            type="number"
                                            min="1" max="10"
                                            value={baseWorkouts.find(w => w.id === activeTab)?.rpe || ''}
                                            onChange={(e) => handleBaseWorkoutChange(activeTab, 'rpe', e.target.value)}
                                            placeholder="Ex: 7"
                                            className="input"
                                            style={{ width: '100%', padding: '10px', borderRadius: '6px', border: '1px solid var(--border-subtle)', background: 'var(--bg-secondary)', color: 'var(--text-primary)' }}
                                        />
                                    </div>

                                    <div style={{ marginBottom: '1rem' }}>
                                        <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 500, color: 'var(--text-secondary)' }}>
                                            <AlignLeft size={16} style={{ display: 'inline', marginRight: '6px', verticalAlign: 'text-bottom' }} />
                                            Aquecimento / Educativos (Drills)
                                        </label>
                                        <textarea
                                            value={baseWorkouts.find(w => w.id === activeTab)?.drills || ''}
                                            onChange={(e) => handleBaseWorkoutChange(activeTab, 'drills', e.target.value)}
                                            placeholder="Descreva o aquecimento e exercícios técnicos..."
                                            rows={3}
                                            className="input"
                                            style={{ width: '100%', padding: '10px', borderRadius: '6px', border: '1px solid var(--border-subtle)', resize: 'vertical', background: 'var(--bg-secondary)', color: 'var(--text-primary)' }}
                                        />
                                    </div>

                                    <div style={{ marginBottom: '1rem' }}>
                                        <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 500, color: 'var(--text-secondary)' }}>
                                            <Activity size={16} style={{ display: 'inline', marginRight: '6px', verticalAlign: 'text-bottom' }} />
                                            Parte Principal (Main Set)
                                        </label>
                                        <textarea
                                            value={baseWorkouts.find(w => w.id === activeTab)?.mainSet || ''}
                                            onChange={(e) => handleBaseWorkoutChange(activeTab, 'mainSet', e.target.value)}
                                            placeholder="Descreva a parte principal do treino (ex: 4x 1km @ 4:30/km)..."
                                            rows={5}
                                            className="input"
                                            style={{ width: '100%', padding: '10px', borderRadius: '6px', border: '1px solid var(--border-subtle)', resize: 'vertical', background: 'var(--bg-secondary)', color: 'var(--text-primary)' }}
                                        />
                                    </div>
                                </div>
                            )}

                        </div>

                        <PrescriptionAssistant key={activeTab+':'+currentType} sport={currentType} workout={currentWorkout} athleteId={selectedStudentId} workouts={workouts} refs={references}
                            onApply={t=>handleBaseWorkoutChange(activeTab,'intensityTarget',t)}
                            onClear={()=>handleBaseWorkoutChange(activeTab,'intensityTarget',null)}
                            onLoad={(exerciseId,t)=>setBaseWorkouts(prev=>prev.map(w=>w.id===activeTab?{...w,exercises:w.exercises.map(ex=>ex.id===exerciseId?{...ex,load:String(t.low),loadReference:t}:ex)}:w))}/>
                        {currentType!=='weightlifting'&&<StructuredWorkoutEditor key={activeTab+':'+currentType} blocks={currentWorkout.blocks||[]} sport={currentType} intensityTarget={currentWorkout.intensityTarget} onChange={blocks=>handleBaseWorkoutChange(activeTab,'blocks',blocks)}/>}
                        <details className="glass-panel" style={{padding:16,marginBottom:16}}>
                            <summary style={{cursor:'pointer',fontWeight:700}}>Progressão por semana · {currentWorkout.name}</summary>
                            <p style={{color:'var(--text-secondary)',fontSize:'.85rem'}}>Preencha a semana base e gere sugestões para as seguintes. Campos vazios mantêm a base. Alterações manuais são preservadas ao gerar novamente.</p>
                            <div style={{display:'flex',flexWrap:'wrap',gap:8,margin:'10px 0'}}>{[['manual','Manual'],['automatic','Automática'],['hybrid','Híbrida · histórico']].map(([k,l])=><button type="button" key={k} className="btn" aria-pressed={progressionMode===k} onClick={()=>{setProgressionMode(k);setProgressionNotice('');}}>{l}</button>)}</div>
                            {progressionMode==='hybrid'&&<div style={{display:'grid',gap:9,padding:12,border:'1px solid var(--border-subtle)',borderRadius:8,fontSize:'.85rem'}}>
                              <strong>Histórico · 28 dias completos anteriores a hoje</strong>
                              <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(100px,1fr))',gap:8}}>{hybridData.blocks.map((b,i)=><div key={b.start}><small>Janela {i+1} · {b.start.slice(8,10)}/{b.start.slice(5,7)}</small><div><strong>{b.volume===null?'—':b.volume.toLocaleString('pt-BR',{maximumFractionDigits:1})+' '+hybridData.unit}</strong></div><small>{b.known}/{b.sessions} registros</small></div>)}</div>
                              <p>Média semanal registrada: {hybridData.mean===null?'—':hybridData.mean.toLocaleString('pt-BR',{maximumFractionDigits:1})+' '+hybridData.unit} · Base de toda a modalidade: {hybridBase===null?'—':hybridBase.toLocaleString('pt-BR',{maximumFractionDigits:1})+' '+hybridData.unit}.</p>
                              <small>PSE/duração: {hybridData.loadKnown}/{hybridData.sessions} sessões · Adesão identificável: {hybridData.adherence===null?'—':Math.round(hybridData.adherence*100)+'%'} · PSE ≥2 acima do alvo: {hybridData.above}/{hybridData.compared} comparáveis.</small>
                              {currentType==='cycling'&&<small>NP e FTP registrados: {hybridData.powerKnown}/{hybridData.sessions} pedais. Potência não determina progressão sem contexto.</small>}
                              <small>Outras modalidades nos últimos 7 dias: {hybridData.otherSessions} sessões, {hybridData.otherLoad===null?'—':Math.round(hybridData.otherLoad)+' UA'} de Session-RPE ({hybridData.otherKnown}/{hybridData.otherSessions} com dados).</small>
                              <div style={{borderTop:'1px solid var(--border-subtle)',paddingTop:9,display:'grid',gap:5}}>
                                <strong>Recuperação · últimos 7 dias</strong>
                                {references.status==='ready'&&references.recovery?<><small>{references.recovery.days}/7 dias registrados. Médias apenas dos campos preenchidos.</small><div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(100px,1fr))',gap:8}}>{[['Sono','sleep','h'],['Fadiga','fatigue','/10'],['Desconforto','discomfort','/10'],['FC repouso','resting','bpm']].map(([label,k,unit])=>{const d=references.recovery[k];return <div key={k}><small>{label}</small><div><strong>{d.mean===null?'—':d.mean.toLocaleString('pt-BR',{maximumFractionDigits:1})+' '+unit}</strong></div><small>{d.count}/7 registros{d.latest===null?'':' · último '+d.latest+' '+unit}</small></div>})}</div></>:<small>{references.status==='manual'?'Armazenamento de recuperação ainda não ativado.':references.status==='loading'?'Consultando dados autorizados...':'Dados indisponíveis ou acesso não autorizado.'} Revise com o atleta antes de progredir.</small>}
                                <small>Sem nota automática de prontidão. O treinador interpreta sintomas, mudanças e contexto antes de autorizar a progressão.</small>
                              </div>
                              <label>Revisão do treinador<select className="input" value={review} onChange={e=>setReview(e.target.value)}><option value="unknown">Ainda não revisei recuperação e contexto</option><option value="favorable">Revisei e considero apropriado progredir</option><option value="concern">Intercorrência / preciso revisar ou reduzir</option></select></label>
                              <strong>{hybrid.action} · {hybrid.growth}% por semana de construção</strong>
                              {hybrid.reasons.map(reason=><small key={reason}>{reason}</small>)}
                              <small>Regra inicial de apoio, não modelo validado. No modo híbrido, a progressão fica limitada a 5% e a três aumentos; são escolhas iniciais de prudência, não limites clínicos. Sessões omitidas na semana 1 precisam de ajuste manual. A intensidade não aumenta automaticamente. Se houver sinais de alerta, não publique sem revisar.</small>
                            </div>}
                            {progressionMode!=='manual'&&<><div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(145px,1fr))',gap:10,margin:'14px 0'}}>
                                {[
                                    ['growth',progressionMode==='hybrid'?'Limite de progressão (%)':'Progressão de volume (%)',0,15],
                                    ['deloadEvery','Descarga a cada N semanas (0 = não)',0,8],
                                    ['deload','Redução na descarga (%)',10,60],
                                    ['taper','Redução na última semana (%)',0,60],
                                    ...(progressionMode==='hybrid'?[]:[['strengthGrowth','Progressão de carga de força (%)',0,5]])
                                ].map(([k,label,min,max])=><label key={k} style={{display:'grid',gap:5,fontSize:'.82rem'}}>{label}<input className="input" type="number" min={min} max={max} step={k==='deloadEvery'?1:0.5} value={progression[k]} onChange={e=>setProgression(p=>({...p,[k]:e.target.value}))}/></label>)}
                            </div>
                            <div style={{display:'flex',flexWrap:'wrap',gap:8}}>
                                <button type="button" className="btn btn-primary" onClick={()=>autoProgress(false)}>Gerar semanas deste treino</button>
                                <button type="button" className="btn" onClick={()=>autoProgress(true)}>Gerar todos os treinos</button>
                            </div>
                            <small style={{display:'block',margin:'10px 0',color:'var(--text-secondary)'}}>Sugestão matemática, não regra fisiológica: mantém a intensidade alvo e não reescreve intervalos. Na força, a carga não aumenta por padrão; descarga reduz séries. Para etapas estruturadas, só blocos contínuos autorizados são ajustados; os demais exigem revisão manual. Confira carga recente, recuperação e coerência entre volume e parte principal. Nenhuma sessão é publicada ao gerar.</small>
                            {progressionNotice&&<p role="status">{progressionNotice}</p>}</>}
                            {Array.from({length:Math.min(24,Math.max(0,config.weeks || 0))},(_,i)=>i+1).map(n=>{
                                const o = currentWorkout.weekOverrides?.[n] || {};
                                return <div key={n} style={{borderTop:'1px solid var(--border-subtle)',padding:'12px 0',display:'grid',gap:8}}>
                                    <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:8}}>
                                        <strong>Semana {n} {o.phase?' · '+o.phase:''}{o.manualFields?.length?' · editada':''}</strong>
                                        <label><input type="checkbox" checked={!!o.skip} onChange={e=>updateWeek(n,'skip',e.target.checked)}/> Sem sessão</label>
                                    </div>
                                    {!o.skip && <>
                                        {currentType !== 'weightlifting' && <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(110px,1fr))',gap:8}}>
                                            <label>Duração (min)<input type="number" className="input" min="1" value={o.duration ?? ''} onChange={e=>updateWeek(n,'duration',e.target.value)} placeholder={currentWorkout.duration}/></label>
                                            <label>Distância ({currentType==='swimming'?'m':'km'})<input type="number" step="any" className="input" min="0.01" value={o.distance ?? ''} onChange={e=>updateWeek(n,'distance',e.target.value)} placeholder={currentWorkout.distance}/></label>
                                            <label>PSE alvo<input type="number" className="input" min="0" max="10" step="0.5" value={o.rpe ?? ''} onChange={e=>updateWeek(n,'rpe',e.target.value)} placeholder={currentWorkout.rpe}/></label>
                                        </div>}
                                        {currentType==='weightlifting'&&<div style={{display:'grid',gap:8}}>
                                            {currentWorkout.exercises.map(ex=>{const effective=exerciseForWeek(ex,o);return <div key={ex.id} style={{display:'grid',gap:5}}>
                                                <strong style={{fontSize:'.82rem'}}>{ex.name||'Exercício'}</strong>
                                                {isCardio(ex)?<MixedCardioFields exercise={effective} onChange={(k,value)=>updateWeek(n,'exerciseOverrides',{...o.exerciseOverrides,[ex.id]:{...o.exerciseOverrides?.[ex.id],[k]:value}})}/>:<div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(85px,1fr))',gap:6}}>
                                                    {['sets','reps','load','targetRpe'].map(k=><label key={k} style={{fontSize:'.75rem'}}>{{sets:'Séries',reps:'Reps',load:'Carga (kg)',targetRpe:'PSE alvo'}[k]}<input className="input" value={effective[k]??''} onChange={e=>updateWeek(n,'exerciseOverrides',{...o.exerciseOverrides,[ex.id]:{...o.exerciseOverrides?.[ex.id],[k]:e.target.value}})}/></label>)}
                                                </div>}
                                            </div>})}
                                        </div>}
                                        {currentType!=='weightlifting'&&currentWorkout.intensityTarget?.sport===currentType&&<label style={{display:'flex',gap:8,alignItems:'center'}}><input type="checkbox" checked={o.intensityTarget!==null} onChange={e=>updateWeek(n,'intensityTarget',e.target.checked?undefined:null)}/> Manter alvo {targetLabel(o.intensityTarget===null?currentWorkout.intensityTarget:(o.intensityTarget||currentWorkout.intensityTarget))} nesta semana</label>}
                                        {currentType!=='weightlifting'&&<StructuredWorkoutEditor blocks={effectiveBlocks(currentWorkout,o)} sport={currentType} intensityTarget={o.intensityTarget===null?null:o.intensityTarget||currentWorkout.intensityTarget} title="Etapas desta semana" onChange={blocks=>updateWeek(n,'blocks',blocks)}/>}
                                        {currentType!=='weightlifting'&&effectiveBlocks(currentWorkout,o).length>0&&(()=>{const r=resolveVolume(currentWorkout,o,currentType);return <small>{r.valid?'Volume utilizado: '+(r.duration??'—')+' min · '+(r.distance??'—')+' '+(currentType==='swimming'?'m':'km'):r.error}</small>})()}
                                        <label>Orientação específica<textarea className="input" rows={2} value={o.mainSet ?? ''} onChange={e=>updateWeek(n,'mainSet',e.target.value)} placeholder="Ex.: descarga, intervalos, ajuste de carga"/></label>
                                    </>}
                                </div>;
                            })}
                        </details>
                        <details className="glass-panel" style={{padding:16,marginBottom:16}}>
                            <summary style={{cursor:'pointer',fontWeight:700}}>Revisão do calendário · {preview.reduce((sum,row)=>sum+row.total,0)} sessões</summary>
                            <div style={{overflowX:'auto',marginTop:12}}>
                                <table style={{width:'100%',borderCollapse:'collapse',whiteSpace:'nowrap',fontSize:'.8rem',textAlign:'left'}}>
                                    <thead><tr>{['Semana','Início','Corrida (km / sessões)','Bike (min / sessões)','Natação (m / sessões)','Força','Total'].map(t=><th key={t} style={{padding:8,borderBottom:'1px solid var(--border-subtle)'}}>{t}</th>)}</tr></thead>
                                    <tbody>{preview.map(row=><tr key={row.week}>{[row.week,row.start.split('-').reverse().join('/'),row.runKm.toFixed(1)+' / '+row.run,row.bikeMin+' / '+row.bike,row.swimM+' / '+row.swim,row.strength,row.total].map((v,i)=><td key={i} style={{padding:8,borderBottom:'1px solid var(--border-subtle)'}}>{v}</td>)}</tr>)}</tbody>
                                </table>
                            </div>
                            <small>Os totais consideram os dias selecionados, ajustes por semana e a data-limite. Um volume zero pode significar que a sessão foi prescrita apenas por tempo ou distância.</small>
                        </details>
                        <p style={{color:'var(--text-secondary)',fontSize:'.85rem'}}>A criação grava todas as sessões no calendário do aluno selecionado. Revise as datas e os volumes antes de confirmar.</p>
                        {/* ── Botão Finalizar ── */}
                        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '2rem' }}>
                            <button
                                type="button"
                                onClick={handleGenerate}
                                disabled={saving}
                                className="btn-primary"
                                style={{
                                    padding: '12px 24px',
                                    borderRadius: '8px',
                                    fontSize: '1rem',
                                    display: 'flex', alignItems: 'center', gap: '8px',
                                    border: '2px solid var(--accent-primary)'
                                }}
                            >
                                <Save size={20} />
                                {saving ? 'SALVANDO...' : 'FINALIZAR PROGRAMA'}
                            </button>
                        </div>
                    </div>
                )}
            </div>

        </div>
    );
};

export default function MesocycleBuilder(){const {selectedStudentId}=useStudent();return <Builder key={selectedStudentId||'none'} selectedStudentId={selectedStudentId}/>;}
