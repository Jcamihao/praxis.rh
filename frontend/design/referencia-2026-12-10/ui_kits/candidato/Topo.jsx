function CandTopo({ dias = 14 }) {
  const { Icon } = DS;
  const txt = dias > 1 ? 'Início em ' + dias + ' dias.' : dias === 0 ? 'Início hoje.' : 'Início foi há ' + (-dias) + ' dias.';
  return <div style={{background:'var(--praxis-black)',color:'#fff',padding:'20px 24px 26px',display:'flex',flexDirection:'column',gap:14}}>
    <span style={{fontSize:14,fontWeight:500,color:'var(--ink-text-3)'}}>Sua admissão</span>
    <div style={{display:'flex',flexDirection:'column',gap:4}}><span style={{fontFamily:'var(--font-display)',fontWeight:900,fontSize:30,lineHeight:1.02,letterSpacing:'-0.045em'}}>Padaria Trigo Bom Ltda.</span><span style={{fontSize:17,color:'var(--ink-text-2)'}}>Auxiliar de padeiro</span></div>
    <span style={{alignSelf:'flex-start',display:'inline-flex',alignItems:'center',gap:8,padding:'8px 14px',borderRadius:999,background:'var(--ink-900)',fontSize:15,fontWeight:700}}><Icon name="calendar" size={16} color="var(--praxis-sky)"/>{txt}</span>
  </div>;
}
window.CandTopo = CandTopo;
