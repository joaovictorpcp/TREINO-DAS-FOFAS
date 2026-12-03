import React, { createContext, useContext, useState, useEffect } from 'react';
import { supabase } from '../services/supabase';
import { useAuth } from './AuthContext';

const StudentContext = createContext();

export const useStudent = () => {
    const context = useContext(StudentContext);
    if (!context) {
        throw new Error('useStudent must be used within a StudentProvider');
    }
    return context;
};

export const StudentProvider = ({ children }) => {
    const { session, role } = useAuth();
    const [students, setStudents] = useState([]);
    const [loading, setLoading] = useState(true);

    const selectionKey=session?.user?.id?'jv:selected-athlete:'+session.user.id:null;
    const [selectedStudentId, setSelectedStudentId] = useState(() => {
        if(role==='aluno')return session?.user?.id||null;
        try{return selectionKey?localStorage.getItem(selectionKey):null;}catch{return null;}
    });

    useEffect(() => {
        // Se for aluno logado, o ID selecionado deve ser sempre o dele mesmo
        if (session?.user && role === 'aluno') {
            setSelectedStudentId(session.user.id);
        }
        else if(!session?.user) setSelectedStudentId(null);
    }, [session?.user?.id,role]);

    useEffect(() => {
        let channel;
        if (session?.user && ['aluno','professor'].includes(role)) {
            fetchStudents();

            // Real-time synchronization
            channel = supabase
                .channel('public:profiles')
                .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles' }, (payload) => {
                    // Do not log profile payloads.
                    fetchStudents();
                })
                .subscribe();
        } else {
            setStudents([]);
            setLoading(false);
        }

        return () => {
            if (channel) {
                supabase.removeChannel(channel);
            }
        };
    }, [session?.user?.id,role]);

    const fetchStudents = async () => {
        try {
            setLoading(true);
            let query=supabase.from('profiles').select('*');
            if(role==='aluno')query=query.eq('id',session.user.id).eq('role','aluno');
            else if(role==='professor')query=query.or('role.eq.aluno,id.eq.'+session.user.id);
            const {data,error}=await query.order('id',{ascending:false});

            if (error) throw error;

            // Unificando profile_data. As vezes os dados vêm dentro de profile_data ou root.
            const mapped = (data || []).map(s => {
                const pData = s.profile_data || {};
                return {
                    ...s,
                    ...pData,
                    id:s.id,role:s.role,
                    // Garante consistência de campos chaves
                    birthDate: s.birthDate || s.birth_date || pData.birthDate || pData.birth_date || '',
                    gender: s.gender || pData.gender || '',
                    height: s.height || pData.height || ''
                };
            });

            setStudents(mapped);
        } catch (error) {
            console.error('Error fetching students:', error);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        if(!selectionKey||role!=='professor')return;
        try{if(selectedStudentId)localStorage.setItem(selectionKey,selectedStudentId);else localStorage.removeItem(selectionKey);}catch{/* storage blocked */}
    }, [selectedStudentId,selectionKey,role]);

    const deleteStudent = async (id) => {
        alert('A exclusão de usuários deve ser feita pelo painel administrativo do Supabase.');
    };

    const updateStudent = async (id, updatedData) => {
        const student = students.find(s => s.id === id);
        if (!student) return false;

        const { name, goal, gender, birthDate, birth_date, height, ...profileUpdates } = updatedData;
        const updates = {};
        if (name !== undefined) updates.name = name;
        if (gender !== undefined) updates.gender = gender;
        if (birthDate !== undefined || birth_date !== undefined) {
            updates.birth_date = birthDate || birth_date;
        }

        const mergedProfileData = {
            ...(student.profile_data || {}),
            ...profileUpdates
        };
        if (goal !== undefined) mergedProfileData.goal = goal;
        if (gender !== undefined) mergedProfileData.gender = gender;
        if (birthDate !== undefined || birth_date !== undefined) {
            mergedProfileData.birthDate = birthDate || birth_date;
            mergedProfileData.birth_date = birthDate || birth_date;
        }
        if (height !== undefined) mergedProfileData.height = height;

        updates.profile_data = mergedProfileData;

        try {
            const { data, error } = await supabase
                .from('profiles')
                .update(updates)
                .eq('id', id)
                .select()
                .single();

            if (error) throw error;

            const savedStudent = {
                ...data,
                ...(data.profile_data || {}),
                id:data.id,role:data.role,
                birthDate: data.birth_date || data.profile_data?.birthDate || data.profile_data?.birth_date || '',
                gender: data.gender || data.profile_data?.gender || '',
                height: data.height || data.profile_data?.height || ''
            };
            setStudents(prev => prev.map(s => s.id === id ? savedStudent : s));
            return true;
        } catch (error) {
            console.error('Error updating student:', error);
            return false;
        }
    };

    // --- Body Metrics (Working on profile_data.metrics array) ---
    const getBodyMetrics = (studentId) => {
        const student = students.find(s => s.id === studentId);
        if (!student || !student.profile_data?.metrics) return [];
        return (Array.isArray(student.profile_data.metrics)?student.profile_data.metrics:[]).filter(m=>m&&typeof m==='object').slice().sort((a,b)=>new Date(a.date)-new Date(b.date));
    };

    const addBodyMetric = async (studentId, weight, date, skinfolds = null, bodyFat = null, circumferences = null) => {
        const student = students.find(s => s.id === studentId);
        if (!student) return false;

        const currentMetrics = student.profile_data?.metrics || [];
        const newMetric = {
            id: crypto.randomUUID(),
            studentId,
            weight: parseFloat(weight),
            date,
            skinfolds,
            circumferences,
            bodyFat: bodyFat ? parseFloat(bodyFat) : null,
            created_at: new Date().toISOString()
        };

        const updatedMetrics = [...currentMetrics, newMetric];
        return await updateStudent(studentId, { metrics: updatedMetrics });
    };

    const deleteBodyMetric = async (id) => {
        let targetStudent = students.find(s => Array.isArray(s.profile_data?.metrics)&&s.profile_data.metrics.some(m => m?.id === id));
        if (targetStudent) {
            const currentMetrics = targetStudent.profile_data.metrics || [];
            const updatedMetrics = currentMetrics.filter(m => m.id !== id);
            return await updateStudent(targetStudent.id, { metrics: updatedMetrics });
        }
        return false;
    };

    const updateBodyMetric = async (id, weight, date, skinfolds = null, bodyFat = null, circumferences = null) => {
        let targetStudent = students.find(s => Array.isArray(s.profile_data?.metrics)&&s.profile_data.metrics.some(m => m?.id === id) || s.id === selectedStudentId);
        if (targetStudent) {
            const currentMetrics = targetStudent.profile_data?.metrics || [];
            const updatedMetrics = currentMetrics.map(m => {
                if (m.id === id) {
                    return {
                        ...m,
                        weight: parseFloat(weight),
                        date,
                        skinfolds: skinfolds || m.skinfolds,
                        circumferences: circumferences || m.circumferences,
                        bodyFat: bodyFat !== undefined && bodyFat !== null ? parseFloat(bodyFat) : (bodyFat === null ? null : m.bodyFat)
                    };
                }
                return m;
            });
            return await updateStudent(targetStudent.id, { metrics: updatedMetrics });
        }
        return false;
    };

    const bodyMetrics = React.useMemo(() => {
        return students.flatMap(s => Array.isArray(s.profile_data?.metrics)?s.profile_data.metrics.filter(m=>m&&typeof m==='object'):[]);
    }, [students]);

    return (
        <StudentContext.Provider value={{
            students,
            loading,
            selectedStudentId,
            setSelectedStudentId,
            deleteStudent,
            updateStudent,
            bodyMetrics,
            addBodyMetric,
            getBodyMetrics,
            deleteBodyMetric,
            updateBodyMetric
        }}>
            {children}
        </StudentContext.Provider>
    );
};
