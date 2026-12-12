function InicioScreen({ go }) {
  const { EditorialSection, StatusPill, Button, Card, BarRow } = DS;
  const open = PX.admissions.filter(a => ['aguardando','conferencia','completa'].includes(a.status));
  const late = open.filter(a => a.d < 0);
  const kpis = [[open.length,'Admissões abertas'],[open.filter(a => a.d >= 0 && a.d <= 7).length,'Começam em até 7 dias'],[3,'Com documento para conferir'],[late.length,'Atrasadas']];
  const counts = ['aguardando','conferencia','completa','exportada'].map(k => [k, PX.admissions.filter(a => a.status === k).length]);
  return <>
    <EditorialSection num="01" title="Hoje" subtitle="Toque num número para ver a lista.">
      <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(150px,1fr))',gap:12}}>
        {kpis.map(([v,l]) => <Card key={l} interactive onClick={() => go('adm')} style={{minHeight:132,justifyContent:'space-between'}}>
          <span style={{fontFamily:'var(--font-display)',fontWeight:900,fontSize:56,lineHeight:.85,letterSpacing:'-0.05em'}}>{v}</span>
          <span style={{fontSize:15,fontWeight:500}}>{l}</span></Card>)}
      </div>
    </EditorialSection>
    <EditorialSection num="02" title="Precisa de você" subtitle="Das mais urgentes para as menos.">
      {open.sort((a,b) => a.d - b.d).map(a => { const hl = a.d <= 7 && a.status !== 'completa'; const lt = a.d < 0;
        return <div key={a.name} style={{display:'flex',flexWrap:'wrap',alignItems:'center',gap:'8px 20px',padding:'14px 0',borderTop:'1px solid var(--border-divider)'}}>
          <div style={{flex:'1 1 220px',display:'flex',flexDirection:'column',gap:2}}><span style={{fontFamily:'var(--font-display)',fontWeight:700,fontSize:20,letterSpacing:'-0.02em'}}>{a.name}</span><span style={{fontSize:13,color:'var(--text-2)'}}>{a.cargo} · {a.empresa}</span></div>
          <span style={{flex:'0 0 160px'}}><span style={{display:'inline-flex',padding:hl?'4px 11px':0,borderRadius:999,fontSize:13,fontWeight:700,background:hl?(lt?'var(--praxis-black)':'var(--praxis-sky)'):'transparent',color:hl&&lt?'#fff':hl?'#0B0B0C':'var(--text-2)'}}>{diasLabel(a.d)}</span></span>
          <span style={{flex:'1 1 200px',fontSize:14,fontWeight:500}}>{a.falta}</span>
          <Button variant="secondary" size="sm" onClick={() => go('det')} style={{marginLeft:'auto'}}>Abrir</Button>
        </div>; })}
    </EditorialSection>
    <EditorialSection num="03" title="Andamento" subtitle="Admissões por etapa, este mês." last>
      {counts.map(([k,n]) => <BarRow key={k} label={{aguardando:'Aguardando candidato',conferencia:'Em conferência',completa:'Completa',exportada:'Exportada'}[k]} shape={{aguardando:'outline',conferencia:'accent',completa:'filled',exportada:'square'}[k]} value={n} max={3}/>)}
    </EditorialSection>
  </>;
}
window.InicioScreen = InicioScreen;
