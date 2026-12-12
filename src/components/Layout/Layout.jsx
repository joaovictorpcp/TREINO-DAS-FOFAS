import React, { useEffect, useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { Home, PlusCircle, Activity, Users, TrendingUp, Scale, LogOut, Calculator, Menu, X, Heart, ClipboardList, CalendarDays, FileText, BookOpen } from 'lucide-react';
import clsx from 'clsx';
import { useStudent } from '../../context/StudentContext';
import { useAuth } from '../../context/AuthContext';
import styles from './Layout.module.css';
import {selectedAthleteLabel} from '../../services/athleteIdentity';

const COACH_LINKS = [
    { to: '/dashboard', label: 'Início', icon: Home },
    { to: '/workouts', label: 'Treinos', icon: Activity },
    { to: '/mesocycle-builder', label: 'Criar programa', short: 'Criar', icon: PlusCircle },
    { to: '/performance', label: 'Desempenho', short: 'Evolução', icon: TrendingUp },
    { to: '/weight', label: 'Avaliação corporal', short: 'Medidas', icon: Scale },
    { to: '/calculator', label: 'Calculadoras', icon: Calculator },
    { to: '/students', label: 'Gerenciar alunos', icon: Users },
    { to: '/biblioteca-exercicios', label: 'Biblioteca de exercícios', icon: BookOpen },
    { to: '/perfil-esportivo', label: 'Perfil esportivo', icon: Heart },
    { to: '/avaliacoes-esportivas', label: 'Avaliações esportivas', icon: ClipboardList },
    { to: '/periodizacao', label: 'Periodização', icon: CalendarDays },
    { to: '/relatorios', label: 'Relatórios', icon: FileText }
];
const STUDENT_LINKS = [
    { to: '/area-do-aluno', label: 'Início', icon: Home },
    { to: '/aluno-planejamento', label: 'Planejamento', short: 'Treinos', icon: Activity },
    { to: '/performance', label: 'Desempenho', short: 'Evolução', icon: TrendingUp },
    { to: '/weight', label: 'Medidas corporais', short: 'Medidas', icon: Scale },
    { to: '/perfil-esportivo', label: 'Perfil e recuperação', icon: Heart },
    { to: '/avaliacoes-esportivas', label: 'Avaliações esportivas', icon: ClipboardList },
    { to: '/periodizacao', label: 'Calendário semanal', icon: CalendarDays },
    { to: '/relatorios', label: 'Meus relatórios', icon: FileText },
    { to: '/calculator', label: 'Calculadoras', icon: Calculator }
];

const GROUPS=[
    {label:'Treinamento',paths:['/dashboard','/area-do-aluno','/workouts','/aluno-planejamento','/mesocycle-builder','/periodizacao']},
    {label:'Acompanhamento',paths:['/performance','/relatorios','/weight','/perfil-esportivo','/avaliacoes-esportivas']},
    {label:'Ferramentas e gestão',paths:['/calculator','/students','/biblioteca-exercicios']}
];
const Layout = ({ children }) => {
    const { selectedStudentId, setSelectedStudentId, students, loading:athletesLoading } = useStudent();
    const { session, role, signOut } = useAuth();
    const location = useLocation();
    const navigate = useNavigate();
    const [menuOpen, setMenuOpen] = useState(false);
    const coach = role === 'professor';
    const links = coach ? COACH_LINKS : STUDENT_LINKS;
    const visible = Boolean(session && (coach?(selectedStudentId||['/calculator','/biblioteca-exercicios'].includes(location.pathname)):role==='aluno'));
    const contextLabel=coach?selectedAthleteLabel(students,selectedStudentId,session?.user?.id,athletesLoading):'Área do aluno';
    const home = visible ? (coach ? (selectedStudentId?'/dashboard':'/gateway') : '/area-do-aluno') : (session ? '/gateway' : '/');
    const isWorkoutRoute = location.pathname.startsWith('/edit/') || location.pathname === '/workouts';
    // Keep mobile navigation in the document flow on workout forms, not over input fields.
    const editorRoute = location.pathname.startsWith('/edit/') || ['/create','/mesocycle-builder'].includes(location.pathname);
    const extraActive = links.slice(4).some(item => location.pathname === item.to);
    useEffect(() => { setMenuOpen(false); }, [location.pathname, visible]);
    useEffect(() => {
        if (!menuOpen) return;
        const close = e => { if (e.key === 'Escape') setMenuOpen(false); };
        window.addEventListener('keydown', close);
        return () => window.removeEventListener('keydown', close);
    }, [menuOpen]);

    const changeStudent = () => {
        setMenuOpen(false);
        setSelectedStudentId(null);
        navigate('/gateway');
    };
    const logout = async () => {
        setMenuOpen(false);
        try {
            const {error}=await signOut();
            if(error)throw error;
            setSelectedStudentId(null);
            navigate('/');
        } catch (error) {
            console.error('Erro ao sair:', error);
            alert('Não foi possível encerrar a sessão. Tente novamente.');
        }
    };
    const link = (item, mobile = false) => {
        const Icon = item.icon;
        return <NavLink key={item.to} to={item.to}
            className={({isActive}) => clsx(mobile ? styles.mobileNavItem : styles.navLink,
                (isActive || (isWorkoutRoute && item.to === (coach ? '/workouts' : '/aluno-planejamento'))) && styles.active)}
            title={item.label} aria-label={item.label} onClick={() => setMenuOpen(false)}>
            <Icon size={mobile ? 19 : 18} aria-hidden="true"/>
            <span>{mobile ? (item.short || item.label) : item.label}</span>
        </NavLink>;
    };
    return <div className={clsx(styles.container, editorRoute && styles.editorLayout)}>
        <aside className={clsx(styles.header, !visible && styles.publicHeader)}>
            <div className={styles.logoAndNav}>
                <NavLink to={home} className={styles.logo} aria-label="João Victor Personal Trainer — início">
                    <img src="/logo-jv.png" alt="" className={styles.logoImage}/>
                    <span className={styles.logoText}><strong>JOÃO VICTOR</strong><small>PERSONAL TRAINER</small></span>
                </NavLink>
                {visible && <nav className={styles.nav} aria-label="Menu principal">
                    <span className={styles.navCaption}>{coach ? 'ÁREA DO TREINADOR' : 'ÁREA DO ALUNO'}</span>
                    {coach&&<button type="button" className={styles.athleteContext} onClick={changeStudent} title={String(contextLabel)}><Users size={16}/><span><small>Atleta selecionado</small><strong>{String(contextLabel)}</strong></span></button>}
                    {GROUPS.map(group=>{const items=links.filter(item=>group.paths.includes(item.to));return items.length>0&&<div className={styles.navGroup} key={group.label}><span className={styles.groupLabel}>{group.label}</span>{items.map(item=>link(item))}</div>;})}
                    <div className={styles.navFooter}>
                        {coach && <button type="button" className={styles.navLink} onClick={changeStudent}><Users size={20}/><span>Trocar aluno</span></button>}
                        <button type="button" className={styles.navLink} onClick={logout}><LogOut size={20}/><span>Sair</span></button>
                    </div>
                </nav>}
            </div>
            {visible && <span className={styles.mobileRole}>{coach ? 'Treinador' : 'Aluno'}</span>}
        </aside>
        <main className={clsx(styles.main, visible && styles.withNav)}>{children}</main>
        {visible && <>
            {menuOpen && <div className={styles.menuBackdrop} onClick={() => setMenuOpen(false)}>
                <section className={styles.morePanel} aria-label="Mais opções" onClick={e => e.stopPropagation()}>
                    <div className={styles.moreHead}><strong>Mais opções</strong><button type="button" onClick={() => setMenuOpen(false)} aria-label="Fechar menu"><X size={22}/></button></div>
                    {coach&&<button type="button" className={styles.athleteContext} onClick={changeStudent}><Users size={16}/><span><small>Atleta selecionado</small><strong>{String(contextLabel)}</strong></span></button>}
                    {GROUPS.map(group=>{const items=links.slice(4).filter(item=>group.paths.includes(item.to));return items.length>0&&<div className={styles.navGroup} key={group.label}><span className={styles.groupLabel}>{group.label}</span>{items.map(item=>link(item))}</div>;})}
                    {coach && <button type="button" className={styles.navLink} onClick={changeStudent}><Users size={20}/><span>Trocar aluno</span></button>}
                    <button type="button" className={styles.navLink} onClick={logout}><LogOut size={20}/><span>Sair</span></button>
                </section>
            </div>}
            <nav className={styles.mobileNav} aria-label="Navegação móvel">
                {links.slice(0,4).map(item => link(item,true))}
                <button type="button" aria-expanded={menuOpen} onClick={() => setMenuOpen(v=>!v)}
                    className={clsx(styles.mobileNavItem,(menuOpen||extraActive)&&styles.active)}>
                    <Menu size={20}/><span>Mais</span>
                </button>
            </nav>
        </>}
    </div>;
};

export default Layout;
