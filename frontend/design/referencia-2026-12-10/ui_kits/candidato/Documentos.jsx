function CandDocumentos({ docs, setDocs, onDone }) {
  const { DotTitle, StatusPill, Button, Icon } = DS;
  const [picker, setPicker] = React.useState(null);
  const send = (i, file) => { setPicker(null); setDocs(d => d.map((x, j) => j === i ? { ...x, s: 'enviado', file } : x)); };
  const allReq = docs.filter(d => d.obrig).every(d => d.s === 'enviado');
  const SRC = [['camera','Câmera','foto-camera.jpg'],['image','Galeria','IMG_2041.jpg'],['file','Arquivos','documento.pdf']];
  return <div style={{padding:'24px 24px 32px',display:'flex',flexDirection:'column',gap:14}}>
    <span style={{display:'flex',gap:10,alignItems:'baseline'}}><span style={{fontSize:13,fontWeight:500,color:'var(--text-2)'}}>2 de 2</span><DotTitle size="md">Documentos</DotTitle></span>
    <span style={{fontSize:15,lineHeight:1.5,color:'var(--text-2)'}}>Envie foto ou PDF de cada documento. PDF, JPG ou PNG, até 5 MB.</span>
    {docs.map((d, i) => <div key={d.tipo} style={{background:'#fff',borderRadius:20,padding:16,display:'flex',flexDirection:'column',gap:12,boxShadow:picker === i ? 'var(--shadow-selected-outline)' : 'none'}}>
      <div style={{display:'flex',justifyContent:'space-between',alignItems:'flex-start',gap:10}}>
        <span style={{fontSize:17,fontWeight:700,lineHeight:1.3}}>{d.tipo}{!d.obrig && <span style={{fontWeight:400,color:'var(--text-2)'}}> (opcional)</span>}</span>
        {React.createElement(DS.Tag, { tone: d.s === 'enviado' ? 'blue' : d.s === 'ilegivel' ? 'pink' : 'gray', dashed: d.s === 'falta' }, { falta: 'Falta', enviado: 'Enviado', ilegivel: 'Ilegível' }[d.s])}
      </div>
      {d.file && <span style={{display:'flex',alignItems:'center',gap:8,fontSize:14,color:'var(--text-2)'}}><Icon name="file" size={16}/>{d.file}</span>}
      {d.s === 'ilegivel' && <span style={{fontSize:15,lineHeight:1.45,fontWeight:500}}>Envie uma foto mais nítida ou um arquivo legível.</span>}
      {picker === i && <div style={{display:'grid',gridTemplateColumns:'repeat(3,1fr)',gap:8}}>{SRC.map(([ic,l,f]) => <button key={l} onClick={() => send(i, f)} style={{cursor:'pointer',border:0,borderRadius:14,background:'var(--gray-100)',minHeight:72,display:'flex',flexDirection:'column',alignItems:'center',justifyContent:'center',gap:6,fontFamily:'var(--font-text)',fontSize:14,fontWeight:700,color:'var(--praxis-black)'}}><Icon name={ic} size={22}/>{l}</button>)}</div>}
      <Button variant={picker === i || d.s === 'enviado' ? 'secondary' : 'primary'} size="lg" fullWidth icon="upload" onClick={() => setPicker(picker === i ? null : i)}>{picker === i ? 'Fechar' : d.s === 'falta' ? 'Enviar' : 'Reenviar'}</Button>
    </div>)}
    {allReq && <Button variant="dark" size="xl" fullWidth onClick={onDone}>Concluir</Button>}
  </div>;
}
window.CandDocumentos = CandDocumentos;
