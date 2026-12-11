function CandConfirmacao({ docs, onDocs }) {
  const { Button, Icon } = DS;
  return <div style={{padding:'28px 24px 32px',display:'flex',flexDirection:'column',gap:20}}>
    <span style={{width:56,height:56,borderRadius:'50%',background:'var(--praxis-sky)',display:'grid',placeItems:'center'}}><Icon name="check" size={26} color="var(--praxis-black)"/></span>
    <h2 style={{margin:0,fontFamily:'var(--font-display)',fontWeight:900,fontSize:36,lineHeight:1.02,letterSpacing:'-0.045em'}}>Tudo certo. Seu RH vai conferir os documentos.</h2>
    <div style={{background:'#fff',borderRadius:20,padding:'6px 16px'}}>{docs.filter(d => d.s === 'enviado').map(d => <div key={d.tipo} style={{display:'flex',alignItems:'center',gap:10,minHeight:44,borderBottom:'1px solid var(--border-row)',fontSize:15}}><Icon name="check" size={16}/><span style={{flex:1}}>{d.tipo}</span><span style={{fontSize:13,color:'var(--text-2)'}}>Enviado</span></div>)}</div>
    <span style={{fontSize:15,lineHeight:1.5,color:'var(--text-2)'}}>Se o RH pedir, você pode reenviar qualquer documento por este mesmo link.</span>
    <Button variant="secondary" size="lg" fullWidth onClick={onDocs}>Ver meus documentos</Button>
  </div>;
}
window.CandConfirmacao = CandConfirmacao;
