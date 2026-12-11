function DetalheScreen({ toast }) {
  const { EditorialSection, StatusPill, Button, DetailGrid, Dialog, Notice } = DS;
  const [docs, setDocs] = React.useState(PX.docs.map(([tipo, obrig, s]) => ({ tipo, obrig, s })));
  const [ex, setEx] = React.useState(false);
  const set = (i, s) => setDocs(d => d.map((x, j) => j === i ? { ...x, s } : x));
  const done = docs.filter(d => d.obrig).every(d => d.s === 'aprovado');
  return <>
    {done ? <Notice title="Admissão completa. Falta exportar." icon="check" action={<Button icon="download" onClick={() => setEx(true)}>Exportar CSV</Button>}>Todos os documentos obrigatórios foram aprovados.</Notice> : null}
    <EditorialSection num="01" title="Documentos" subtitle={docs.filter(d => d.s === 'conferir').length + ' para conferir.'}>
      {docs.map((d, i) => <div key={d.tipo} style={{display:'flex',flexWrap:'wrap',alignItems:'center',gap:'10px 24px',padding:'16px 0',borderTop:'1px solid var(--border-divider)'}}>
        <div style={{flex:'1 1 220px',display:'flex',flexDirection:'column',gap:2}}><span style={{fontFamily:'var(--font-display)',fontWeight:700,fontSize:20,letterSpacing:'-0.02em'}}>{d.tipo}</span><span style={{fontSize:13,color:'var(--text-2)'}}>{d.obrig ? 'Obrigatório' : 'Opcional'}</span></div>
        <span style={{flex:'0 0 150px'}}><StatusTag s={d.s}/></span>
        <div style={{marginLeft:'auto',display:'flex',gap:8}}>
          {d.s !== 'falta' && <Button variant="link" icon="eye" size="sm">Ver arquivo</Button>}
          {(d.s === 'conferir' || d.s === 'aprovado') && <Button variant="secondary" size="sm" onClick={() => { set(i, 'ilegivel'); toast('Marcado como ilegível.'); }}>Marcar ilegível</Button>}
          {d.s === 'conferir' && <Button size="sm" onClick={() => { set(i, 'aprovado'); toast('Documento aprovado.'); }}>Aprovar</Button>}
        </div>
      </div>)}
    </EditorialSection>
    <EditorialSection num="02" title="Dados da pessoa" subtitle="Preenchidos pelo candidato." last>
      <DetailGrid min={220} items={[{label:'CPF',value:'529.982.247-25'},{label:'RG',value:'34.218.774-6'},{label:'Nascimento',value:'14/08/1996'},{label:'Telefone'},{label:'Endereço',value:'Rua das Acácias, 118, apto 32 · São Paulo/SP',full:true}]}/>
    </EditorialSection>
    <Dialog open={ex} title="Exportar CSV" onClose={() => setEx(false)} actions={<><Button variant="secondary" onClick={() => setEx(false)}>Cancelar</Button><Button icon="download" onClick={() => { setEx(false); toast('CSV baixado.'); }}>Baixar CSV</Button></>}>
      <span style={{fontSize:15,lineHeight:1.5}}>Depois de exportar, a admissão passa a Exportada. Você pode baixar de novo quando precisar.</span>
      <Notice tone="serious">O arquivo sai com CPF, RG e endereço em texto aberto. Guarde com cuidado e apague depois de usar.</Notice>
    </Dialog>
  </>;
}
window.DetalheScreen = DetalheScreen;
