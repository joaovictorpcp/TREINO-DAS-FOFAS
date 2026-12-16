import {isCardio,resetCardioExecution} from '../services/mixedWorkout';
import React, { createContext, useContext, useState, useEffect } from 'react';
import { supabase } from '../services/supabase';
import { useAuth } from './AuthContext';
import { exerciseForWeek } from '../services/weeklyProgression';
import {resolveVolume} from '../services/structuredWorkout';
import {preserveCoachStatus} from '../services/coachPrescription';

/* eslint-disable react-refresh/only-export-components */

const WorkoutContext = createContext();

export const useWorkout = () => {
  const context = useContext(WorkoutContext);
  if (!context) {
    throw new Error('useWorkout must be used within a WorkoutProvider');
  }
  return context;
};

export const WorkoutProvider = ({ children }) => {
  const { session,role } = useAuth();
  const uid=session?.user?.id;
  const coach=role==='professor'&&!!uid;
  const athlete=role==='aluno'&&!!uid;
  const canEdit=w=>!!w&&(coach?w.user_id===uid:athlete&&(w.studentId??w.student_id)===uid);
  const [workouts, setWorkouts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let channel;
    let fetchTimeout;

    if (coach||athlete) {
      fetchWorkouts();

      // Real-time synchronization
      channel = supabase
        .channel('public:workouts')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'workouts', filter: (coach?'user_id':'student_id')+'=eq.'+uid }, () => {
          // Debounce the fetch to prevent overload during bulk inserts (e.g Mesocycle Generation)
          clearTimeout(fetchTimeout);
          fetchTimeout = setTimeout(() => {
            fetchWorkouts(); // Re-fetch all to re-calculate stats cleanly
          }, 500);
        })
        .subscribe();
    } else {
      setWorkouts([]);
    }

    return () => {
      clearTimeout(fetchTimeout);
      if (channel) {
        supabase.removeChannel(channel);
      }
    };
  }, [uid,role]);

  const fetchWorkouts = async () => {
    try {
      setLoading(true);
      setError(null);

      // We need to fetch differently based on role if possible, or just fetch what RLS allows.
      // But let's be explicit: If the user is an 'aluno', they should only see where student_id = their id.
      // If they are a 'professor', they see where user_id = their id.
      // Since context doesn't directly expose role easily here, we will just use the OR query, or rely on RLS.
      // However, the prompt specifically asked for `.eq('student_id', session.user.id)` for Alunos.
      // Easiest is to add an explicit OR or just rely on the ID. Let's do an OR query so it works for both.

      const { data, error } = await supabase
        .from('workouts')
        .select('*')
        .eq(coach?'user_id':'student_id',uid)
        .order('date', { ascending: false }); // Latest first

      if (error) {
        console.error('[WorkoutContext] Supabase Error:', error);
        throw error;
      };

      // Map DB columns to App state (student_id -> studentId)
      const mapped = (data || []).map(w => ({
        ...w,
        studentId: w.student_id // critical for filtering
      }));
      setWorkouts(mapped);
    } catch (error) {
      console.error('Error fetching workouts:', error);
      setError(error.message || 'Unknown error');
    } finally {
      setLoading(false);
    }
  };

  const addWorkout = async (workout) => {
    if (!coach&&!(athlete&&workout.studentId===uid)) return false;

    // Ação Exigida: Trava de Segurança
    if (!workout.studentId) {
      alert('Nenhum aluno selecionado! Não é possível salvar o treino.');
      console.error("Cannot add workout without studentId");
      return;
    }

    const newWorkout = {
      user_id: session.user.id,
      student_id: workout.studentId, // Map to column name
      date: workout.date || new Date().toISOString(),
      status: workout.status || 'planned',
      exercises: workout.exercises || [],
      meta: workout.meta || {},

      ...workout, // catch-all

      // Overwrite/Sanitize numerics — ensure correct types for DB columns
      duration_minutes: workout.duration_minutes === "" || workout.duration_minutes == null ? null : parseInt(workout.duration_minutes),
      distance_km: workout.distance_km === "" || workout.distance_km == null ? null : parseFloat(workout.distance_km),
      session_rpe: workout.session_rpe === "" || workout.session_rpe == null ? null : parseFloat(workout.session_rpe),
      volume_load_kg: workout.volume_load_kg === "" || workout.volume_load_kg == null ? null : parseFloat(workout.volume_load_kg),
      normalized_load: workout.normalized_load === "" || workout.normalized_load == null ? null : Math.round(Number(workout.normalized_load)),
    };

    // Remove client-side only fields that might conflict or aren't columns
    delete newWorkout.id; // DB generates ID usually, but we can pass it if we want. Schema uses gen_random_uuid()
    delete newWorkout.studentId; // Mapped to student_id
    newWorkout.user_id=uid;newWorkout.student_id=workout.studentId;
    if(coach)newWorkout.status='planned';

    try {
      const { data, error } = await supabase
        .from('workouts')
        .insert([newWorkout])
        .select()
        .single();

      if (error) throw error;
      setWorkouts(prev => [{ ...data, studentId: data.student_id }, ...prev]);
      return true;
    } catch (error) {
      console.error('Error adding workout:', error);
      alert('Erro ao salvar treino: ' + (error.message || JSON.stringify(error)));
      return false;
    }
  };

  // --- PERFORMANCE LOGIC START ---

  const calculateVolumeLoad = (workout) => {
    if (!workout || !workout.exercises) return 0;
    return workout.exercises.reduce((total, ex) => {
      // Logic: sets * reps * weight
      if(isCardio(ex))return total;
      const sets = parseInt(ex.sets) || 0;

      // Reps: Handle ranges "8-12" -> 10
      let reps = 0;
      const repsStr = String(ex.reps);
      if (repsStr.toLowerCase().includes('falha')) {
        reps = 15; // Assumption for failure
      } else if (repsStr.includes('-')) {
        const parts = repsStr.split('-').map(p => parseInt(p.trim()));
        if (parts.length === 2 && !isNaN(parts[0]) && !isNaN(parts[1])) {
          reps = (parts[0] + parts[1]) / 2;
        } else {
          reps = parseInt(repsStr) || 0;
        }
      } else {
        reps = parseInt(repsStr) || 0;
      }

      // Weight: Handle 0/NaN (Bodyweight)
      let weight = parseFloat(ex.load) || 0;
      if (weight === 0) {
        // Fallback logic for volume load only
        weight = 20;
      }

      const exerciseLoad = sets * reps * weight;
      return total + exerciseLoad;
    }, 0);
  };

  /**
   * Foster Method Normalized Load (sRPE * Duration) scaled to TSS equivalency.
   * Em endurance, 1 hora de treino em limiar = 100 TSS.
   * No método de Foster na musculação, 60 min a RPE 10 = 600 UA.
   * Dividindo por 5 ou calibrando para escala de TSS padrão (0-100 por sessão típica),
   * permitimos que CTL, ATL e TSB operem nas faixas clínicas de TrainingPeaks:
   * CTL 0-100, ATL 0-120, TSB de -40 a +25.
   */
  const calculateNormalizedLoad = (workout) => {
    // Scenario A: Explicit Data
    if (workout.normalized_load) {
      // Se for dado bruto > 150, normaliza dividindo por 5 para escala TSS
      return workout.normalized_load > 150 ? Math.round(workout.normalized_load / 5) : workout.normalized_load;
    }

    // Check if we have fields to calc it on the fly
    const rpe = parseFloat(workout.session_rpe);
    const duration = parseFloat(workout.duration_minutes);

    if (!isNaN(rpe) && !isNaN(duration) && rpe > 0 && duration > 0) {
      // Foster scaled: (duration * rpe) / 5
      // Ex: 60 min @ RPE 7 = 420 / 5 = 84 TSS
      return Math.round((duration * rpe) / 5);
    }

    // Scenario B: Fallback / Estimation for Weightlifting without clear RPE
    if (!workout.exercises || workout.exercises.length === 0) {
      if (!isNaN(rpe) && rpe > 0) return Math.round((45 * rpe) / 5);
      return 0;
    }

    // 1. Estimate Duration: Sets * 3 mins (Se não tiver duração)
    const totalSets = workout.exercises.reduce((acc, ex) => acc + (parseInt(ex.sets) || 0), 0);
    const estimatedDuration = !isNaN(duration) && duration > 0 ? duration : Math.max(totalSets * 3 + workout.exercises.filter(isCardio).reduce((sum,ex)=>sum+(Number(String(ex.actualMinutes||0).replace(",","."))||0),0), 30);

    // 2. Estimate RPE: Avg of exercises RPE, or estimate by Volume
    let rpeSum = 0;
    let rpeCount = 0;
    let fallbackVolumeStress = 0;

    workout.exercises.forEach(ex => {
      const val = parseFloat(isCardio(ex)?ex.actualRpe:ex.rpe);
      if (!isNaN(val) && val > 0) {
        rpeSum += val;
        rpeCount++;
      }

      if (parseInt(ex.sets) > 0 && parseFloat(ex.load) > 0) {
        fallbackVolumeStress += 1;
      }
    });

    let estimatedRpe;
    if (rpeCount > 0) {
      estimatedRpe = rpeSum / rpeCount;
    } else if (!isNaN(rpe) && rpe > 0) {
      estimatedRpe = rpe;
    } else {
      estimatedRpe = fallbackVolumeStress > 3 ? 7.5 : 6;
    }

    // Retorna carga convertida na escala TSS
    return Math.round((estimatedDuration * estimatedRpe) / 5);
  };

  const getPMCData = (studentId) => {
    if (!studentId) return [];

    // 1. Filter & Sort Workouts for Student
    const studentWorkouts = workouts
      .filter(w => {
        const s = (w.status || '').toLowerCase();
        const match = s === 'completed' || s === 'done' || s === 'finished' || w.isCompleted === true;
        return w.studentId === studentId && match;
      })
      .sort((a, b) => new Date(a.date) - new Date(b.date));

    // 2. Aggregate Daily Load
    if (studentWorkouts.length === 0) return [];

    // Create map of date -> normalized load
    const loadMap = {};
    studentWorkouts.forEach(w => {
      // FIX FUSO HORÁRIO E DATAS:
      // Pega "YYYY-MM-DD" da string para evitar que 2024-04-05T00:00:00Z vire 2024-04-04 no Brasil
      let dKey;
      if (w.date && w.date.includes('T')) {
        dKey = w.date.split('T')[0];
      } else {
        const d = new Date(w.date);
        dKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      }

      const load = calculateNormalizedLoad(w);
      loadMap[dKey] = (loadMap[dKey] || 0) + load;
    });

    // Encontra data de início e fim. Usa 12:00:00 (meio dia) local para evitar pulos de Horário de Verão (DST)
    const firstDateParts = Object.keys(loadMap).sort()[0].split('-');
    const startDate = new Date(firstDateParts[0], firstDateParts[1] - 1, firstDateParts[2], 12, 0, 0);

    const today = new Date();
    const endDateToday = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 12, 0, 0);

    const lastWorkoutStr = studentWorkouts[studentWorkouts.length - 1].date;
    const lastDateParts = (lastWorkoutStr.includes('T') ? lastWorkoutStr.split('T')[0] : lastWorkoutStr).split('-');
    const lastDate = new Date(lastDateParts[0], lastDateParts[1] - 1, lastDateParts[2], 12, 0, 0);
    
    // Até o dia atual, ou até o fim do planejamento gravado como concluído (o que for maior)
    const finalEndDate = new Date(Math.max(endDateToday.getTime(), lastDate.getTime()));

    // 3. Calculate True EWMA (Exponential Weighted Moving Average) - Padrão TrainingPeaks
    // Formula exata: CTL_today = CTL_yesterday * exp(-1/42) + Load_today * (1 - exp(-1/42))
    const decayATL = Math.exp(-1 / 7);
    const decayCTL = Math.exp(-1 / 42);

    let currentATL = 0;
    let currentCTL = 0;

    const timeline = [];
    const iterDate = new Date(startDate);
    let limit = 0;

    while (iterDate <= finalEndDate && limit < 10000) {
      const dKey = `${iterDate.getFullYear()}-${String(iterDate.getMonth() + 1).padStart(2, '0')}-${String(iterDate.getDate()).padStart(2, '0')}`;
      const dailyLoad = loadMap[dKey] || 0;

      if (limit === 0) {
        // Inicialização do primeiro dia validamente com matemática pura do EWMA
        currentATL = dailyLoad * (1 - decayATL);
        currentCTL = dailyLoad * (1 - decayCTL);
      } else {
        currentATL = (currentATL * decayATL) + (dailyLoad * (1 - decayATL));
        currentCTL = (currentCTL * decayCTL) + (dailyLoad * (1 - decayCTL));
      }

      // TSB (Training Stress Balance) é a diferença = Fitness (CTL) - Fadiga (ATL)
      const tsb = currentCTL - currentATL; 

      timeline.push({
        date: dKey,
        load: dailyLoad,
        fitness: Math.round(currentCTL), // CTL
        fatigue: Math.round(currentATL), // ATL
        form: Math.round(tsb)            // TSB
      });

      // Avança de 1 em 1 dia no "Meio Dia" para não ter susto com o Fuso.
      iterDate.setDate(iterDate.getDate() + 1);
      limit++;
    }

    return timeline;
  };

  // --- PERFORMANCE LOGIC END ---

  // --- PERFORMANCE LOGIC END ---

  const bulkAddWorkouts = async (newWorkouts) => {
    if (!coach || !Array.isArray(newWorkouts)||newWorkouts.length === 0) return false;

    const formattedWorkouts = newWorkouts.map(w => ({
      user_id: session.user.id,
      student_id: w.studentId,
      date: w.date,
      status: w.status,
      exercises: w.exercises,
      meta: w.meta,
      // Add other fields if necessary
    }));

    try {
      const { data, error } = await supabase
        .from('workouts')
        .insert(formattedWorkouts)
        .select();

      if (error) throw error;
      setWorkouts(prev => [...data, ...prev]);
      return data;
    } catch (error) {
      console.error('Error bulk adding workouts:', error);
    }
  };

  const updateWorkout = async (id, updatedData, expectedPlanned = null) => {
    try {
      // Map studentId to student_id if present
      const dbData = { ...updatedData };

      // Sanitize standard numeric fields (convert "" to null, cast to proper types)
      ['duration_minutes', 'distance_km', 'session_rpe', 'volume_load_kg', 'normalized_load'].forEach(field => {
        if (dbData[field] === "") dbData[field] = null;
      });

      // Cast to proper DB types (integer columns vs numeric columns)
      if (dbData.duration_minutes != null) dbData.duration_minutes = parseInt(dbData.duration_minutes);
      if (dbData.normalized_load != null) dbData.normalized_load = Math.round(Number(dbData.normalized_load));
      if (dbData.session_rpe != null) dbData.session_rpe = parseFloat(dbData.session_rpe);
      if (dbData.volume_load_kg != null) dbData.volume_load_kg = parseFloat(dbData.volume_load_kg);
      if (dbData.distance_km != null) dbData.distance_km = parseFloat(dbData.distance_km);
      if (dbData.average_heart_rate != null) dbData.average_heart_rate = parseInt(dbData.average_heart_rate);
      if (dbData.average_watts != null) dbData.average_watts = parseInt(dbData.average_watts);
      if (dbData.elevation_gain != null) dbData.elevation_gain = parseInt(dbData.elevation_gain);

      if ('studentId' in dbData) {
        if (dbData.studentId) {
          dbData.student_id = dbData.studentId;
        }
        delete dbData.studentId;
      }

      const existing = workouts.find(w => w.id === id);
      if(!canEdit(existing))throw Error('Treino não autorizado.');
      if(dbData.student_id&&dbData.student_id!==(existing.studentId??existing.student_id))throw Error('Não é permitido transferir a sessão para outro atleta.');
      delete dbData.user_id;delete dbData.created_at;

      // Auto-fill student_id from existing state if missing (Common in partial updates like Drag & Drop)
      if (!dbData.student_id) {
        if (existing) {
          dbData.student_id = existing.studentId || existing.student_id;
          // We might also want to fill other non-nullable fields if this is strictly an upsert that acts like insert
          // But for now, student_id is the one causing the specific error.
        }
      }

      // CRITICAL FIX: Ensure student_id is NEVER null for upserts that might act as inserts
      if (!dbData.student_id) {
        alert('Nenhum aluno selecionado! Não é possível salvar o treino (Upsert).');
        console.error("Attempting to save workout without student_id! This will cause RLS issues or missing data.");
        throw new Error("Erro Crítico: ID do Aluno não fornecido ao salvar treino. (student_id missing)");
      }

      // Ensure ID is part of the payload for upsert
      dbData.id = id;

      // STRATEGY: Use an explicit UPDATE (not upsert) so that Supabase RLS policies
      // keyed on student_id = auth.uid() can allow students to update their own workouts,
      // even when the original creator (user_id) was the professor.
      // Remove the 'id' field from the payload for the UPDATE (it's in the .eq() filter).
      const { id: _removeId, ...rawPayload } = dbData;
      const updatePayload=coach?preserveCoachStatus(rawPayload):rawPayload;

      let query = supabase.from('workouts').update(updatePayload).eq('id', id).eq(coach?'user_id':'student_id',uid);
      if(coach)query=query.eq('status',existing.status);
      if (expectedPlanned) {
        const uid=session?.user?.id;
        if (!uid || expectedPlanned.studentId!==uid || updatePayload.student_id!==uid) throw new Error('Sessão de outro aluno.');
        const expectedStatus=expectedPlanned.status||'planned';
        if(expectedStatus!=='planned'&&!(expectedStatus==='completed'&&(existing.activity_type||'weightlifting')==='weightlifting'))throw Error('Estado de sessão inválido.');
        query=query.eq('student_id',uid).eq('status',expectedStatus).eq('date',expectedPlanned.date);
        const revision=expectedPlanned.revision||'';
        query=revision?query.eq('meta->>prescriptionRevision',revision):query.is('meta->>prescriptionRevision',null);
        if(expectedPlanned.snapshotCapturedAt)query=query.eq('prescription_snapshot->>capturedAt',expectedPlanned.snapshotCapturedAt);
      }
      const { data, error } = await query.select().maybeSingle();
      if(!error&&!data)throw new Error('O treino mudou, já foi concluído ou não está acessível. Confira o calendário antes de reenviar.');

      if (error) {
        console.error('[updateWorkout] Update failed:', error);
        throw error;
      }

      // Update local state
      setWorkouts(prev => {
        const exists = prev.find(w => w.id === id);
        if (exists) {
          return prev.map(w => w.id === id ? { ...data, studentId: data.student_id } : w);
        } else {
          return [{ ...data, studentId: data.student_id }, ...prev];
        }
      });
      return true;
    } catch (error) {
      console.error('Error updating workout:', error);
      alert('Erro ao salvar treino: ' + (error.message || JSON.stringify(error)));
      return false;
    }
  };

  // Coach-only planned prescription update. Never routes through the completion handler.
  const updatePlannedWorkout = async (workout, patch) => {
    if (!coach || workout?.user_id !== uid || workout?.status !== 'planned') {
      return {ok:false,message:'Apenas o autor pode ajustar uma sessão ainda planejada.'};
    }
    const allowed = ['date','category','observations','duration_minutes','distance_km','session_rpe','main_set_description','drills_description','exercises','meta'];
    const payload = Object.fromEntries(allowed.filter(k=>Object.hasOwn(patch,k)).map(k=>[k,patch[k]]));
    try {
      let query=supabase.from('workouts').update(payload)
        .eq('id',workout.id).eq('user_id',session.user.id)
        .eq('student_id',workout.studentId??workout.student_id)
        .eq('status','planned').eq('date',workout.date);
      const revision=workout.meta?.prescriptionRevision||'';
      query=revision?query.eq('meta->>prescriptionRevision',revision):query.is('meta->>prescriptionRevision',null);
      if(workout.prescription_snapshot?.capturedAt)query=query.eq('prescription_snapshot->>capturedAt',workout.prescription_snapshot.capturedAt);
      const {data,error}=await query.select().maybeSingle();
      if(error)throw error;
      if(!data)return {ok:false,message:'A sessão mudou ou foi concluída. Atualize o calendário antes de tentar novamente.'};
      setWorkouts(prev=>prev.map(w=>w.id===data.id?{...data,studentId:data.student_id}:w));
      return {ok:true};
    } catch {
      return {ok:false,message:'Não foi possível salvar o ajuste. Confira as permissões e tente novamente.'};
    }
  };

  // Explicit action only: never reopen as a side effect of saving an edit.
  const reopenWorkout = async (workout) => {
    if(!coach||workout?.user_id!==uid||workout?.status!=='completed')return {ok:false,message:'Treino não autorizado ou não concluído.'};
    try{
      const {data,error}=await supabase.from('workouts').update({status:'planned'})
        .eq('id',workout.id).eq('user_id',uid).eq('student_id',workout.studentId??workout.student_id)
        .eq('status','completed').eq('date',workout.date).select().maybeSingle();
      if(error||!data)return {ok:false,message:'O treino mudou ou não foi possível reabrir. Atualize o calendário.'};
      setWorkouts(prev=>prev.map(w=>w.id===data.id?{...data,studentId:data.student_id}:w));
      return {ok:true};
    }catch{return {ok:false,message:'Não foi possível reabrir o treino.'};}
  };

  const deleteWorkout = async (id) => {
    if(!coach||!canEdit(workouts.find(w=>w.id===id)))return false;
    try {
      const { data,error } = await supabase
        .from('workouts')
        .delete()
        .eq('id', id).eq('user_id',uid).select('id').maybeSingle();

      if (error) throw error;
      if(!data)return false;
      await fetchWorkouts();
      return true;
    } catch (error) {
      console.error('Error deleting workout:', error);
      return false;
    }
  };

  // No unrestricted deletion from the browser. Require explicit selected IDs instead.
  const clearWorkouts = async () => {
    alert('Exclusão global desativada. Selecione explicitamente os treinos que deseja remover.');
    return false;
  };

  const bulkDeleteWorkouts = async (ids) => {
    if (!coach||!Array.isArray(ids)||!ids.length||ids.some(id=>!canEdit(workouts.find(w=>w.id===id))))return false;
    try {
      const { data,error } = await supabase
        .from('workouts')
        .delete()
        .in('id', ids).eq('user_id',uid).select('id');

      if (error) throw error;
      await fetchWorkouts();
      if((data||[]).length!==new Set(ids).size){alert('Nem todos os registros foram excluídos. Confira a lista atualizada.');return false;}
      return true;
    } catch (error) {
      console.error('Error bulk deleting:', error);
      alert('Erro ao excluir treinos em massa.');return false;
    }
  };

  const bulkDuplicateWorkouts = async (ids, targetDateStr = null) => {
    if (!coach||!Array.isArray(ids)||!ids.length||ids.some(id=>!canEdit(workouts.find(w=>w.id===id))))return false;
    try {
      const selectedWorkouts = workouts.filter(w => ids.includes(w.id));
      const newWorkouts = selectedWorkouts.map(w => {
        let newDate;
        if (targetDateStr) {
          // Fix: Parse YYYY-MM-DD manually to create a Local Date at NOON to prevent timezone shifts
          const [y, m, d] = targetDateStr.split('-').map(Number);
          newDate = new Date(y, m - 1, d, 12, 0, 0);
        } else {
          newDate = new Date(w.date);
        }

        // If creating on same day, ensure unique ID (Supabase does this)
        // Clean ID, created_at, and frontend-only studentId
        const { id, created_at, studentId, ...rest } = w;

        return {
          ...rest,
          // If we have local studentId, map to student_id for DB
          student_id: w.studentId || w.student_id,
          date: newDate.toISOString(),
          status: 'planned', // Reset status for duplicate? Usually yes.
          exercises: w.exercises.map(ex => ({
            ...resetCardioExecution(ex),
            id: crypto.randomUUID(),
            // Reset performance data for duplication?
            // "Na aba treinos, tenho o calendario e a aba LISTA. No formato lista, que eu possa selecionar os treinos para duplicar e ou apagar."
            // Usually duplication is for Planning.
            rpe: '',
            rir: '',
            vtt: 0,
            suggestProgression: false
          }))
        };
      });

      const { data, error } = await supabase
        .from('workouts')
        .insert(newWorkouts)
        .select();

      if (error) throw error;

      const mappedData = data.map(w => ({
        ...w,
        studentId: w.student_id
      }));

      setWorkouts(prev => [...mappedData, ...prev]);
      return mappedData;
    } catch (error) {
      console.error('Error bulk duplicating:', error);
      alert('Erro ao duplicar treinos.');
    }
  };

  const getWorkoutById = (id) => {
    return workouts.find(w => w.id == id);
  };

  const getExerciseHistory = (exerciseName) => {
    const history = [];
    workouts.forEach(w => {
      w.exercises?.forEach(ex => {
        if (ex.name.toLowerCase() === exerciseName.toLowerCase()) {
          history.push({ date: w.date, ...ex });
        }
      });
    });
    return history.sort((a, b) => new Date(b.date) - new Date(a.date));
  };

  const getRecentAverageVolume = (weeks = 3) => {
    if (workouts.length === 0) return 0;
    const sortedWorkouts = [...workouts].sort((a, b) => new Date(b.date) - new Date(a.date));
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - (weeks * 7));
    const recentWorkouts = sortedWorkouts.filter(w => new Date(w.date) >= cutoffDate);
    if (recentWorkouts.length === 0) return 0;
    const totalVolume = recentWorkouts.reduce((acc, w) => {
      const sessionVol = w.exercises?.reduce((v, ex) => v + (ex.vtt || 0), 0) || 0;
      return acc + sessionVol;
    }, 0);
    return totalVolume / recentWorkouts.length;
  };

  const generateFullMesocycle = async (baseWorkout) => {
    // 1. Check Auth
    if (!coach) return false;

    const newWorkouts = [];
    const baseDate = new Date(baseWorkout.date);
    const meso = baseWorkout.meta?.mesocycle || 1;

    for (let i = 1; i <= 3; i++) {
      const nextWeek = (baseWorkout.meta?.week || 1) + i;
      if (nextWeek > 4) break;

      const clonedExercises = baseWorkout.exercises.map(ex => ({
        ...resetCardioExecution(ex),
        id: Date.now() + Math.random(),
        sets: ex.sets,
        reps: ex.reps, // Keep Reps
        load: ex.load, // Keep Load
        rpe: '',
        rir: '',
        vtt: 0,
        suggestProgression: false
      }));

      const nextDate = new Date(baseDate);
      nextDate.setDate(baseDate.getDate() + (i * 7));

      newWorkouts.push({
        // id: crypto.randomUUID(), // Let DB generate
        user_id: session.user.id,
        student_id: baseWorkout.studentId, // Ensure we use correct ID
        date: nextDate.toISOString(),
        status: 'planned',
        meta: {
          mesocycle: meso,
          week: nextWeek
        },
        exercises: clonedExercises
      });
    }

    // 2. Insert to DB
    try {
      setLoading(true);
      const { data, error } = await supabase
        .from('workouts')
        .insert(newWorkouts)
        .select();

      if (error) throw error;

      // 3. Update State
      const mappedData = data.map(w => ({
        ...w,
        studentId: w.student_id
      }));

      setWorkouts(prev => [...mappedData, ...prev]);
    } catch (err) {
      console.error("Error auto-generating mesocycle:", err);
    } finally {
      setLoading(false);
    }
  };

  const mirrorWeekToMonth = async (studentId, mesocycle) => {
    if (!coach) return false;

    // 1. Get Week 1 Workouts for this Student & Mesocycle
    const week1Workouts = workouts.filter(w =>
      w.studentId === studentId &&
      (w.meta?.mesocycle || 1) === mesocycle &&
      (w.meta?.week || 1) === 1
    );

    if (week1Workouts.length === 0) {
      alert("Nenhum treino encontrado na Semana 1 para espelhar.");
      return;
    }

    const newWorkouts = [];

    // 2. Generate Weeks 2, 3, 4
    for (let w = 2; w <= 4; w++) {
      const weekOffsetDays = (w - 1) * 7;

      week1Workouts.forEach(baseWorkout => {
        const baseDate = new Date(baseWorkout.date);
        const nextDate = new Date(baseDate);
        nextDate.setDate(baseDate.getDate() + weekOffsetDays);

        // Clone Exercises (Reset performance data)
        const clonedExercises = baseWorkout.exercises.map(ex => ({
          ...resetCardioExecution(ex),
          id: Date.now() + Math.random(), // Unique ID
          // Keep load and reps from source (ex)
          load: ex.load,
          reps: ex.reps,
          rpe: '',  // Reset RPE
          rir: '',  // Reset RIR
          vtt: 0,   // Reset Volume
          suggestProgression: false
        }));

        newWorkouts.push({
          // id: crypto.randomUUID(), // Let DB generate
          user_id: session.user.id,
          student_id: baseWorkout.studentId,
          date: nextDate.toISOString(),
          status: 'planned',
          // category removed from root

          meta: {
            mesocycle: mesocycle,
            week: w,
            category: baseWorkout.meta?.category || baseWorkout.category // Fallback or read from meta
          },
          exercises: clonedExercises
        });
      });
    }

    // 3. Insert to DB
    try {
      setLoading(true);
      const { data, error } = await supabase
        .from('workouts')
        .insert(newWorkouts)
        .select();

      if (error) throw error;

      // 4. Update State
      const mappedData = data.map(w => ({
        ...w,
        studentId: w.student_id
      }));

      setWorkouts(prev => [...mappedData, ...prev]);
      alert(`Sucesso! Espelho realizado. ${mappedData.length} novos treinos criados e salvos no banco.`);
    } catch (err) {
      console.error("Error mirroring mesocycle:", err);
      alert("Erro ao espelhar mesociclo: " + err.message);
    } finally {
      setLoading(false);
    }
  };

  const createMesocycle = async (programData) => {
    const { name, weeks, baseWorkouts, studentId, startDate } = programData;
    const newWorkouts = [];
    const programId = crypto.randomUUID();

    // Ensure we have a valid session user
    if (!coach) {
      alert("Apenas um treinador verificado pode criar programas.");
      return;
    }

    // Ação Exigida: Trava de Segurança
    if (!studentId) {
      alert('Nenhum aluno selecionado! Escolha um aluno antes de salvar o mesociclo.');
      return;
    }

    // const mesoId = crypto.randomUUID(); // Unique ID for this specific mesocycle run (optional)
    // We can use a timestamp or increment for the 'mesocycle' number, but let's stick to the user's input or auto-detect
    // For now, let's find the max mesocycle and increment
    const latestMeso = workouts.filter(w => w.studentId === studentId).length > 0
      ? Math.max(...workouts.filter(w => w.studentId === studentId).map(w => w.meta?.mesocycle || 0))
      : 0;
    const nextMesoNum = latestMeso + 1;

    // Fix: Parse YYYY-MM-DD manually to create a Local Date at midnight
    // new Date('2025-01-05') creates UTC midnight, which shows as previous day 21:00 in UTC-3
    const [y, m, d] = startDate.split('-').map(Number);
    const startObj = new Date(y, m - 1, d); // Local Midnight

    if (isNaN(startObj.getTime())) {
      console.error("Invalid start date provided:", startDate);
      throw new Error("Data de início inválida.");
    }

    for (let w = 1; w <= weeks; w++) {
      // Calculate start of this week
      // Week 1 starts on startDate. Week 2 on startDate + 7 days, etc.
      const weekStart = new Date(startObj);
      weekStart.setDate(startObj.getDate() + (w - 1) * 7);

      baseWorkouts.forEach((base, index) => {
        const override = base.weekOverrides?.[w] || {};
        if (override.skip) return;
        const modality = base.activityType || programData.activityType || 'weightlifting';
        if (!['weightlifting','running','cycling','swimming'].includes(modality)) throw new Error('Modalidade inválida.');
        const resolved=resolveVolume(base,override,modality);
        if(modality!=='weightlifting'&&!resolved.valid)throw Error(resolved.error);
        const duration=resolved.duration;
        const distance=resolved.distance;
        const effort = override.rpe || base.session_rpe;
        const mainSet = override.mainSet || base.main_set_description || '';
        const chosenTarget=override.intensityTarget!==undefined?override.intensityTarget:base.intensityTarget;
        const intensityTarget=chosenTarget?.sport===modality?chosenTarget:null;
        // Determine targets: either explicit multiple days, explicit single day, or fallback
        let targetDays = [];

        if (base.scheduledDays && base.scheduledDays.length > 0) {
          targetDays = base.scheduledDays.map(d => parseInt(d));
        } else if (base.scheduledDay !== undefined && base.scheduledDay !== '' && base.scheduledDay !== null) {
          targetDays = [parseInt(base.scheduledDay)];
        }

        // Helper to create workout for a specific date
        const createWorkoutForDate = (dateObj) => {
          const exercises = (modality === 'weightlifting' ? (base.exercises || []) : []).map(ex => exerciseForWeek(ex, override)).map(ex => ({
            ...(isCardio(ex)?resetCardioExecution(ex):{}),
            id: crypto.randomUUID(),
            name: ex.name,
            sets: ex.sets,
            reps: ex.reps || '',
            load: ex.load || '',
            rpe: '',  // Empty — preenchido pelo aluno na execução
            rir: '',  // Empty — preenchido pelo aluno na execução
            vtt: 0,
            suggestProgression: false,
            supersetId: ex.supersetId, // Preserve Superset Link
            // Campos de prescrição (novos) — referência visual para o aluno
            block: ex.block || '',        // Ex: 'A1', 'B2', 'C1'
            rest: ex.rest || '',          // Ex: '60s', '90s', '120s'
            targetRpe: ex.targetRpe || '', // Ex: 'PSE 8', 'PSE 7-8', 'Técnica'
            ...(ex.loadReference?{loadReference:{...ex.loadReference,plannedLoad:ex.load}}:{})
          }));

          const localDate = dateObj.getFullYear() + '-' + String(dateObj.getMonth()+1).padStart(2,'0') + '-' + String(dateObj.getDate()).padStart(2,'0');
          if (programData.targetDate && localDate > programData.targetDate) return;
          newWorkouts.push({
            // Let database generate ID? No, we need it for state maybe. 
            // Currently schema allows gen_random_uuid().
            // But we can generate it here.
            // id: crypto.randomUUID(), // Removed to let Supabase generate (or keep if desired, but let's be consistent)
            // UPDATE: User requested "id" field in upsert/insert. 
            // It's safer to generate UUID here only if we need to reference it immediately, 
            // but bulk insert returns the Created objects with IDs anyway.
            // Let's generate it to be explicit.
            // id: crypto.randomUUID(), // Let's try omitting it and using the returned data.

            // user_id and student_id are top level
            user_id: session.user.id,
            student_id: studentId,
            date: dateObj.toISOString(),
            status: 'planned',

            activity_type: modality,
            category: base.name,
            duration_minutes: modality === 'weightlifting' || duration === '' || duration == null ? null : Math.round(Number(duration)),
            distance_km: modality === 'weightlifting' || distance === '' || distance == null ? null : Number(distance),
            session_rpe: modality === 'weightlifting' || effort === '' || effort == null ? null : Number(effort),
            drills_description: base.drills_description || '',
            main_set_description: mainSet,

            meta: {
              mesocycle: nextMesoNum,
              week: w,
              programName: name,
              programId,
              objective: programData.objective || '',
              phase: override.phase || programData.phase || '',
              targetDate: programData.targetDate || null,
              prescription: {
                duration: modality === 'weightlifting' ? null : (duration || null),
                distance: modality === 'weightlifting' ? null : (distance || null),
                distanceUnit: modality === 'swimming' ? 'm' : 'km',
                effort: modality === 'weightlifting' ? null : (effort || null),
                drills: base.drills_description || '',
                mainSet,
                subtitle: base.subtitle || '',
                ...(intensityTarget?{intensityTarget}:{}),
                ...(resolved.structured&&modality!=='weightlifting'?{blocks:resolved.blocks,structuredVersion:1}:{})
              },
              category: base.name, // Moved to meta
              scheduledDay: dateObj.getDay() // Moved to meta
            },
            exercises: exercises
          });
        };

        if (targetDays.length > 0) {
          // Loop through each target day and create a workout
          targetDays.forEach(targetDay => { // 0-6
            let workoutDate = new Date(weekStart);
            const currentDay = workoutDate.getDay();
            let diff = targetDay - currentDay;
            if (diff < 0) diff += 7; // Ensure future or today
            workoutDate.setDate(workoutDate.getDate() + diff);
            createWorkoutForDate(workoutDate);
          });
        } else {
          // Fallback: Simple spacing logic: 0, 2, 4... if no day selected
          let workoutDate = new Date(weekStart);
          const offset = (index * 2) % 7;
          workoutDate.setDate(weekStart.getDate() + offset);
          createWorkoutForDate(workoutDate);
        }
      });
    }

    if (!newWorkouts.length) throw new Error('O programa não contém sessões dentro do período.');
    // --- BULK INSERT TO DB ---
    try {
      setLoading(true);
      console.log(`[createMesocycle] Bulk inserting ${newWorkouts.length} workouts...`);
      const { data, error } = await supabase
        .from('workouts')
        .insert(newWorkouts)
        .select();

      if (error) throw error;

      // Update Local State with the REAL data from DB (includes IDs)
      // Map data to match local state structure (student_id -> studentId)
      const mappedData = data.map(w => ({
        ...w,
        studentId: w.student_id
      }));

      setWorkouts(prev => [...mappedData, ...prev]);
      console.log(`[createMesocycle] Success! Added ${mappedData.length} workouts.`);

      return nextMesoNum;
    } catch (err) {
      console.error("Error batch inserting mesocycle:", err);
      alert("Erro ao criar o mesociclo no banco de dados: " + err.message);
      throw err; // Propagate to component to stop loading spinners if any
    } finally {
      setLoading(false);
    }
  };

  const importMesocycle = async (fromStudentId, toStudentId, mesocycleNumber, keepData = false) => {
    if (!coach) return false;

    // 1. Get Source Workouts
    const sourceWorkouts = workouts.filter(w =>
      w.studentId === fromStudentId &&
      (w.meta?.mesocycle || 1) === mesocycleNumber
    ).sort((a, b) => new Date(a.date) - new Date(b.date));

    if (sourceWorkouts.length === 0) {
      throw new Error("Nenhum treino encontrado para importar.");
    }

    // 2. Determine Next Mesocycle Number for Target Student
    const targetStudentWorkouts = workouts.filter(w => w.studentId === toStudentId);
    const latestMeso = targetStudentWorkouts.length > 0
      ? Math.max(...targetStudentWorkouts.map(w => w.meta?.mesocycle || 0))
      : 0;
    const newMesoNum = latestMeso + 1;

    // 3. Calculate Date Offset (Start 'Today')
    const today = new Date();
    const sourceStartDate = new Date(sourceWorkouts[0].date);

    // Normalize time components to avoid partial day shifts if desired, 
    // or just calculate raw diff. Let's act like "First workout is today".
    const timeDiff = today.getTime() - sourceStartDate.getTime();

    // 4. Clone Workouts
    const newWorkouts = sourceWorkouts.map(source => {
      const newDate = new Date(new Date(source.date).getTime() + timeDiff);

      const clonedExercises = source.exercises.map(ex => ({
        ...(keepData?ex:resetCardioExecution(ex)),
        id: crypto.randomUUID(),
        load: ex.load, // Always keep load (Plan)
        reps: ex.reps, // Always keep reps (Plan)
        rpe: keepData ? ex.rpe : '',
        rir: keepData ? ex.rir : '',
        vtt: keepData ? (ex.vtt || 0) : 0,
        suggestProgression: false
      }));

      return {
        // id: crypto.randomUUID(), // Let DB generate
        user_id: session.user.id,
        student_id: toStudentId,
        date: newDate.toISOString(),
        // If we want it to count for graph, status might need to be 'completed' if source was completed?
        status: keepData ? source.status : 'planned',

        // Attributes
        activity_type: source.activity_type || 'weightlifting',
        duration_minutes: keepData ? source.duration_minutes : null,
        distance_km: keepData ? source.distance_km : null,
        session_rpe: keepData ? source.session_rpe : null,
        normalized_load: keepData ? source.normalized_load : null,
        drills_description: source.drills_description || null,
        main_set_description: source.main_set_description || null,

        // category removed

        meta: {
          ...source.meta,
          mesocycle: newMesoNum,
          category: source.meta?.category || source.category
        },
        exercises: clonedExercises
      };
    });

    // 5. Insert to DB
    try {
      setLoading(true);
      const { data, error } = await supabase
        .from('workouts')
        .insert(newWorkouts)
        .select();

      if (error) throw error;

      // 6. Update State
      const mappedData = data.map(w => ({
        ...w,
        studentId: w.student_id
      }));

      setWorkouts(prev => [...mappedData, ...prev]);
      return mappedData.length;
    } catch (err) {
      console.error("Error importing mesocycle:", err);
      throw err;
    } finally {
      setLoading(false);
    }
  };

  const duplicateMesocycleToNext = async (studentId, sourceMeso) => {
    if (!coach) return false;

    // 1. Get Source Workouts
    const sourceWorkouts = workouts.filter(w =>
      w.studentId === studentId &&
      (w.meta?.mesocycle || 1) === sourceMeso
    );

    if (sourceWorkouts.length === 0) {
      alert("Nenhum treino encontrado neste mesociclo.");
      return;
    }

    // 2. New Meso Number
    const latestMeso = workouts.filter(w => w.studentId === studentId).length > 0
      ? Math.max(...workouts.filter(w => w.studentId === studentId).map(w => w.meta?.mesocycle || 0))
      : 0;
    const newMesoNum = latestMeso + 1;

    // 3. Clone Logic (Assuming 4 weeks duration for previous, simply add 4 weeks to date)
    // Or simpler: Just create "Plan" for next meso, keeping relative days same but 4 weeks later.
    const newWorkouts = sourceWorkouts.map(source => {
      const sourceDate = new Date(source.date);
      const newDate = new Date(sourceDate);
      newDate.setDate(sourceDate.getDate() + 28); // +4 Weeks

      // Clone Exercises (Reset data)
      const clonedExercises = source.exercises.map(ex => ({
        ...resetCardioExecution(ex),
        id: crypto.randomUUID(),
        load: ex.load, // Keep Load
        reps: ex.reps, // Keep Reps
        rpe: '',
        rir: '',
        vtt: 0,
        suggestProgression: false
      }));

      return {
        // id: crypto.randomUUID(), // Let DB generate
        user_id: session.user.id,
        student_id: studentId,
        date: newDate.toISOString(),
        status: 'planned',

        // category removed

        meta: {
          ...source.meta,
          mesocycle: newMesoNum,
          category: source.meta?.category || source.category
        },
        exercises: clonedExercises
      };
    });

    // 4. Insert to DB
    try {
      setLoading(true);
      const { data, error } = await supabase
        .from('workouts')
        .insert(newWorkouts)
        .select();

      if (error) throw error;

      // 5. Update State
      const mappedData = data.map(w => ({
        ...w,
        studentId: w.student_id
      }));

      setWorkouts(prev => [...mappedData, ...prev]);
      alert(`Mesociclo #${newMesoNum} criado com sucesso! (${mappedData.length} treinos duplicados).`);
      return newMesoNum;
    } catch (err) {
      console.error("Error duplicating mesocycle:", err);
      alert("Erro ao duplicar mesociclo: " + err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <WorkoutContext.Provider value={{
      workouts,
      loading,
      error,
      addWorkout,
      bulkAddWorkouts,
      deleteWorkout,
      updateWorkout,
      updatePlannedWorkout,
      reopenWorkout,
      getWorkoutById,
      clearWorkouts,
      calculateVolumeLoad, // Exposed now
      generateFullMesocycle,
      mirrorWeekToMonth,
      createMesocycle,
      getExerciseHistory,
      getRecentAverageVolume,
      getPMCData,
      importMesocycle,
      duplicateMesocycleToNext,
      bulkDeleteWorkouts,
      bulkDuplicateWorkouts
    }}>
      {children}
    </WorkoutContext.Provider>
  );
};
