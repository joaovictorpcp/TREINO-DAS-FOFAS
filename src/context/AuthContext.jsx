import React, { createContext, useContext, useState, useEffect } from 'react';
import { supabase } from '../services/supabase';

/* eslint-disable react-refresh/only-export-components */

const AuthContext = createContext();

export const useAuth = () => {
    return useContext(AuthContext);
};

export const AuthProvider = ({ children }) => {
    const [session, setSession] = useState(null);
    const [role, setRole] = useState(null);
    const [loading, setLoading] = useState(true);

    const [roleError,setRoleError]=useState('');
    useEffect(()=>{
        let active=true,sequence=0,timer=null,currentId=null,resolved=false,inFlight=false;
        const apply=next=>{
            const uid=next?.user?.id||null;
            setSession(next||null);
            if(uid===currentId&&resolved)return;
            if(uid===currentId&&(timer!==null||inFlight))return;
            currentId=uid;resolved=false;inFlight=false;
            const token=++sequence;
            clearTimeout(timer);timer=null;
            setRole(null);setRoleError('');setLoading(Boolean(uid));
            if(!uid){resolved=true;return;}
            // Never call a Supabase query while the auth callback holds its internal lock.
            timer=setTimeout(async()=>{
                timer=null;inFlight=true;
                try{
                    const controller=new AbortController();
                    const timeout=setTimeout(()=>controller.abort(),10000);
                    let result;
                    try{result=await supabase.from('profiles').select('role').eq('id',uid).abortSignal(controller.signal).maybeSingle();}
                    finally{clearTimeout(timeout);}
                    if(result.error||!['aluno','professor'].includes(result.data?.role))throw Error('Perfil de acesso indisponível');
                    if(active&&token===sequence){setRole(result.data.role);resolved=true;}
                }catch{if(active&&token===sequence){setRoleError('Não foi possível verificar seu perfil de acesso. Recarregue ou entre novamente.');setRole(null);}}
                finally{if(active&&token===sequence){inFlight=false;setLoading(false);}}
            },0);
        };
        let observed=false;
        const {data:listener}=supabase.auth.onAuthStateChange((event,next)=>{
            if(!active)return;
            observed=true;apply(next);
        });
        supabase.auth.getSession().then(({data,error})=>{
            if(!active||observed)return;
            if(error){setRoleError('Não foi possível iniciar a sessão.');setLoading(false);return;}
            apply(data.session);
        }).catch(()=>{if(active&&!observed){setRoleError('Não foi possível iniciar a sessão.');setLoading(false);}});
        return()=>{active=false;sequence++;clearTimeout(timer);listener?.subscription?.unsubscribe();};
    },[]);

    const signIn = async (email, password) => {
        return supabase.auth.signInWithPassword({ email, password });
    };

    const signOut = async () => {
        return supabase.auth.signOut();
    };

    const logout = async () => {
        try {
            const {error}=await supabase.auth.signOut();
            if(error)throw error;
            window.location.href = '/'; // Força a volta para a tela inicial de Login
        } catch (error) {
            console.error("Erro ao sair:", error);
        }
    };

    const value = {
        session,
        user: session?.user ?? null,
        role,
        loading,
        roleError,
        signIn,
        signUp: (email, password, name, role = 'aluno', extraData = {}) => supabase.auth.signUp({
            email,
            password,
            options: {
                emailRedirectTo: window.location.origin,
                data: {
                    full_name: name,
                    name: name,
                    role: 'aluno',
                    gender: extraData.gender || null,
                    birth_date: extraData.birthDate || null,
                    // Never copy caller-controlled role or other arbitrary metadata.
                    birthDate: extraData.birthDate || null
                }
            }
        }),
        signOut,
        logout
    };

    return (
        <AuthContext.Provider value={value}>
            {children}
        </AuthContext.Provider>
    );
};
