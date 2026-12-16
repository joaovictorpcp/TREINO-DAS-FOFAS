import {isCardio,cardioValid,cardioSummary} from '../../services/mixedWorkout';
import {MixedCardioFields} from '../MixedCardioEditor';
import {Activity} from 'lucide-react';
import React from 'react';
import { ArrowLeft, ChevronRight, CheckCircle2, Circle, Clock3, Dumbbell, Save } from 'lucide-react';
import './StudentWorkoutExecution.css';
import ExerciseDemo from '../ExerciseDemo';
import {getBlockColor} from '../../services/blockColors';

const shown = value => value === '' || value == null ? '—' : String(value);
const hasValue = value => value !== '' && value != null;
const number = value => Number(String(value).replace(',', '.'));
const valid = (value, min, max) => hasValue(value) && Number.isFinite(number(value)) && number(value) >= min && number(value) <= max;

export default function StudentWorkoutExecution({
    demoCoachId, category, workoutDate, groups, currentGroup, isConfirmed, allConfirmed,
    prescribed, prescription, onOpen, onBack, onUpdate, onConfirm, onFinish, saving,
    notice, duration, setDuration, effort, setEffort, observations, setObservations
}) {
    const confirmedCount = groups.filter(isConfirmed).length;
    const percent = groups.length ? Math.round(confirmedCount / groups.length * 100) : 0;
    const original = ({ex, index}) => (Array.isArray(prescribed)?prescribed:[]).find(p => p?.id != null && p.id === ex.id) || prescribed?.[index] || ex;
    const canConfirm = currentGroup && currentGroup.items.every(({ex}) =>
        isCardio(ex)?cardioValid(ex,true):valid(ex.sets, 1, 100) && Number.isInteger(number(ex.sets)) &&
        String(ex.reps ?? '').trim().length > 0 &&
        (!hasValue(ex.load) || valid(ex.load, 0, 10000)) &&
        (!hasValue(ex.rpe) || valid(ex.rpe, 0, 10)) &&
        (!hasValue(ex.rir) || (valid(ex.rir, 0, 100) && Number.isInteger(number(ex.rir))))
    );
    const sessionValid = (!hasValue(duration) || (valid(duration, 1, 1440) && Number.isInteger(number(duration)))) &&
        (!hasValue(effort) || valid(effort, 0, 10));
    return <div className="page-container jv-execution">
        <header className="jv-execution-head">
            <div><span className="jv-execution-kicker">JV PERFORMANCE / TREINO DO ALUNO</span>
                <h1>Treino {category}</h1><p>{workoutDate.split('-').reverse().join('/')} · {groups.some(g=>g.items.some(({ex})=>isCardio(ex)))?'Força + aeróbico':'Musculação'}</p></div>
            <span className="jv-execution-status"><Clock3 size={15}/> Em andamento</span>
        </header>
        <section className="jv-execution-progress">
            <div><strong>{confirmedCount} de {groups.length} blocos confirmados</strong><b>{percent}%</b></div>
            <progress value={confirmedCount} max={groups.length || 1} aria-label="Progresso do treino"/>
            <small role="status">{notice || 'O preenchimento é salvo neste navegador.'}</small>
        </section>
        {!currentGroup && (prescription?.mainSet || prescription?.subtitle) && <section className="jv-execution-editor"><h2>Orientações do treinador</h2>{prescription.subtitle && <p>{prescription.subtitle}</p>}{prescription.mainSet && <p style={{whiteSpace:'pre-wrap'}}>{prescription.mainSet}</p>}</section>}
        {currentGroup ? <>
            <button type="button" className="jv-execution-back" onClick={onBack} disabled={saving}><ArrowLeft size={19}/> Voltar ao treino completo</button>
            <section className="jv-execution-editor">
                <h2>{currentGroup.label}</h2>
                {currentGroup.items.map(item => {
                    const {ex,index} = item;
                    const plan = original(item);
                    if(isCardio(ex))return <article className="jv-execution-exercise" key={ex.id??index}><div className="jv-demo-name-row"><h3>{ex.name}</h3><ExerciseDemo name={plan.name||ex.name} coachId={demoCoachId}/></div><p>Prescrito: {cardioSummary(plan)}</p><MixedCardioFields exercise={ex} actual disabled={saving} onChange={(field,value)=>onUpdate(index,field,value)}/><small>Registre duração ou distância e, se disponível, os demais dados realizados.</small></article>;
                    return <article className="jv-execution-exercise" key={ex.id ?? index}>
                        <div className="jv-demo-name-row"><h3>{ex.name}</h3><ExerciseDemo name={plan.name||ex.name} coachId={demoCoachId}/></div>
                        <p>Prescrito: {shown(plan.sets)} × {shown(plan.reps)} · Descanso: {shown(plan.rest)}</p>
                        {hasValue(plan.load) && <p>Carga de referência: {plan.load} kg</p>}
                        {hasValue(plan.targetRpe) && <p>PSE alvo: {plan.targetRpe}</p>}
                        <div className="jv-execution-fields">
                            {[
                                ['sets','Séries realizadas','numeric'],
                                ['reps','Repetições / tempo por série','text'],
                                ['load','Carga final (kg)','decimal'],
                                ['rpe','PSE (0–10)','decimal'],
                                ['rir','RIR','numeric']
                            ].map(([field,label,mode]) => <label key={field}>{label}
                                <input className="input" type="text" inputMode={mode} value={ex[field] ?? ''} placeholder="—" disabled={saving} onChange={e => onUpdate(index, field, e.target.value)}/>
                            </label>)}
                        </div>
                        <small>Registre as repetições (ou tempo) e a carga final utilizada. Não é necessário informar cada série separadamente. PSE, RIR e carga podem ficar em branco quando não aplicáveis.</small>
                    </article>;
                })}
                {!canConfirm && <small role="status">Preencha séries e repetições na força; duração ou distância no aeróbico. Confira os demais valores.</small>}
                <button type="button" className="btn btn-primary jv-execution-primary" disabled={!canConfirm || saving} onClick={() => onConfirm(currentGroup)}><CheckCircle2 size={19}/> Confirmar {currentGroup.label.toLowerCase()}</button>
            </section>
        </> : <>
            <section className="jv-execution-list" aria-label="Treino completo">
                {groups.map(group => {
                    const complete = isConfirmed(group);
                    return <article key={group.key} className="jv-execution-block" style={{borderLeft:'4px solid '+(getBlockColor(group.items[0]?.ex?.block)||'var(--border-subtle)')}}>
                        <button type="button" className="jv-execution-block-head jv-demo-block-open" onClick={()=>onOpen(group.key)} disabled={saving}><span className="jv-execution-block-label" style={{color:getBlockColor(group.items[0]?.ex?.block)||'var(--text-primary)'}}>{isCardio(group.items[0]?.ex)?<Activity size={17}/>:<Dumbbell size={17}/>} {group.label}</span>
                            <span className={complete ? 'jv-execution-done' : 'jv-execution-pending'}>{complete ? <CheckCircle2 size={15}/> : <Circle size={15}/>} {complete ? 'Confirmado' : 'Pendente'}</span></button>
                        {group.items.map(item => {
                            const {ex,index} = item;
                            const plan = original(item);
                            return <div className="jv-execution-summary" key={ex.id ?? index}><button type="button" className="jv-demo-block-open jv-demo-summary-open" onClick={()=>onOpen(group.key)} disabled={saving}><span><strong>{ex.name}</strong><p>Prescrito: {isCardio(plan)?cardioSummary(plan):shown(plan.sets)+' × '+shown(plan.reps)+' · '+shown(plan.rest)+' descanso'}</p>
                                {complete&&isCardio(ex)&&<p>Realizado: {cardioSummary(ex,true)}</p>}{complete&&!isCardio(ex) && <p>Realizado: {shown(ex.sets)} × {shown(ex.reps)} · {hasValue(ex.load) ? ex.load + ' kg' : 'Carga —'} · PSE {shown(ex.rpe)} · RIR {shown(ex.rir)}</p>}</span><ChevronRight size={19}/></button><ExerciseDemo name={plan.name||ex.name} coachId={demoCoachId}/></div>;
                        })}
                    </article>;
                })}
                {!groups.length && <p>Nenhum exercício prescrito neste treino.</p>}
            </section>
            <section className="jv-execution-editor">
                <h2>Resumo da sessão</h2>
                <div className="jv-execution-fields">
                    <label>Duração total (min)<input className="input" type="text" inputMode="numeric" value={duration} disabled={saving} onChange={e => setDuration(e.target.value)}/></label>
                    <label>PSE da sessão (0–10)<input className="input" type="text" inputMode="decimal" value={effort} disabled={saving} onChange={e => setEffort(e.target.value)}/></label>
                </div>
                <label>Observações<textarea className="input" rows={3} value={observations} disabled={saving} onChange={e => setObservations(e.target.value)} placeholder="Como foi o treino?"/></label>
                <button type="button" className="btn btn-primary jv-execution-primary" disabled={!allConfirmed || !sessionValid || saving} onClick={onFinish}><Save size={19}/> {saving ? 'Salvando...' : 'Finalizar treino'}</button>
                <small>{!allConfirmed ? 'Confirme todos os blocos para finalizar.' : !sessionValid ? 'Confira a duração e a PSE.' : 'A finalização envia a sessão ao servidor.'}</small>
            </section>
        </>}
    </div>;
}
