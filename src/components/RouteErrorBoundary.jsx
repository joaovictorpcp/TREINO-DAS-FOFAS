import React from 'react';
import {useLocation} from 'react-router-dom';
class PageBoundary extends React.Component{
 constructor(props){super(props);this.state={failed:false};}
 static getDerivedStateFromError(){return {failed:true};}
 render(){
  if(this.state.failed)return <section className="page-container"><h2>Não foi possível carregar esta tela</h2><p role="alert">O restante do menu continua disponível. Volte à página anterior ou tente abrir novamente. Confira o estado do treino antes de tentar salvar novamente.</p><div style={{display:'flex',gap:8,flexWrap:'wrap'}}><button type="button" className="btn btn-primary" onClick={()=>this.setState({failed:false})}>Tentar novamente</button><button type="button" className="btn" onClick={()=>window.history.back()}>Voltar</button></div></section>;
  return this.props.children;
 }
}
export default function RouteErrorBoundary({children}){const {pathname}=useLocation();return <PageBoundary key={pathname}>{children}</PageBoundary>;}
