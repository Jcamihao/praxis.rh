function PessoasScreen() {
  const { EditorialSection, ExpandableRow, DetailGrid, StatusPill } = DS;
  const [open, setOpen] = React.useState(null);
  const depts = [...new Set(PX.people.map(p => p.dept))].sort();
  return <>{depts.map((d, i) => { const ps = PX.people.filter(p => p.dept === d);
    return <EditorialSection key={d} num={String(i + 1).padStart(2, '0')} title={d} subtitle={ps.length + ' pessoas'} last={i === depts.length - 1}>
      {ps.map(p => <ExpandableRow key={p.name} title={p.name} subtitle={p.role} open={open === p.name} onToggle={() => setOpen(open === p.name ? null : p.name)}
        meta={<><span style={{flex:'0 0 60px',fontVariantNumeric:'tabular-nums'}}>{p.entrada}</span><span style={{flex:'0 0 120px'}}><StatusTag s={p.status}/></span></>}>
        <DetailGrid items={[{label:'Na empresa desde',value:p.since},{label:'Gestor',value:p.manager},{label:'Saldo de férias',value:p.vacation},{label:'Banco de horas',value:p.bank}]}/>
      </ExpandableRow>)}
    </EditorialSection>; })}</>;
}
window.PessoasScreen = PessoasScreen;
