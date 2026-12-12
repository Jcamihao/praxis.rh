function AdmissoesScreen({ go, filter }) {
  const { StatusPill, EmptyState, Button } = DS;
  const rows = PX.admissions.filter(a => filter === 'todas' || a.status === filter);
  if (!rows.length) return <EmptyState title="Nenhuma admissão com esse status." action={<Button variant="secondary">Limpar filtros</Button>}/>;
  return <section style={{background:'#fff',borderRadius:20,padding:'4px 24px'}}>
    {rows.map((a, i) => <button key={a.name} onClick={() => go('det')} style={{width:'100%',textAlign:'left',border:0,borderTop:i?'1px solid var(--border-row)':0,background:'transparent',cursor:'pointer',display:'flex',flexWrap:'wrap',alignItems:'center',gap:'8px 20px',padding:'16px 0',fontFamily:'var(--font-text)',color:'inherit'}}>
      <span style={{flex:'1 1 220px',display:'flex',flexDirection:'column',gap:2}}><span style={{fontFamily:'var(--font-display)',fontWeight:700,fontSize:19,letterSpacing:'-0.02em'}}>{a.name}</span><span style={{fontSize:13,color:'var(--text-2)'}}>{a.cargo} · {a.empresa}</span></span>
      <span style={{flex:'0 0 170px',fontSize:13,fontWeight:700,color:'var(--text-2)'}}>{['exportada','cancelada'].includes(a.status) ? '—' : diasLabel(a.d)}</span>
      <span style={{flex:'0 0 200px'}}><StatusTag s={a.status}/></span>
    </button>)}
  </section>;
}
window.AdmissoesScreen = AdmissoesScreen;
