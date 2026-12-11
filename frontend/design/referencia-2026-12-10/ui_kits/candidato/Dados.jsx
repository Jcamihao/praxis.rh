function CandDados({ onSaved }) {
  const { DotTitle, TextField, Button, Icon } = DS;
  const [f, setF] = React.useState({ cpf: '', rg: '', nasc: '', end: '', tel: '' });
  const [err, setErr] = React.useState({});
  const [busy, setBusy] = React.useState(false);
  const set = k => e => { setF({ ...f, [k]: e.target.value }); setErr({ ...err, [k]: '' }); };
  const save = e => { e.preventDefault(); const er = {}; Object.keys(f).forEach(k => { if (!f[k].trim()) er[k] = 'Preencha este campo.'; });
    if (!er.cpf && f.cpf.replace(/\D/g, '').length !== 11) er.cpf = 'CPF inválido. Confira os números.';
    if (Object.keys(er).length) return setErr(er); setBusy(true); setTimeout(() => { setBusy(false); onSaved(); }, 700); };
  const fill = () => { setF({ cpf: '529.982.247-25', rg: '34.218.774-6', nasc: '14/08/1996', end: 'Rua das Acácias, 118, São Paulo/SP', tel: '(11) 98412-3307' }); setErr({}); };
  return <form onSubmit={save} style={{padding:'24px 24px 32px',display:'flex',flexDirection:'column',gap:18}}>
    <span style={{display:'flex',gap:10,alignItems:'baseline'}}><span style={{fontSize:13,fontWeight:500,color:'var(--text-2)'}}>1 de 2</span><DotTitle size="md">Dados pessoais</DotTitle></span>
    <TextField label="Nome" value="Lucas Ferreira" readOnly size="lg"/>
    <TextField label="CPF" inputMode="numeric" placeholder="000.000.000-00" value={f.cpf} onChange={set('cpf')} error={err.cpf} size="lg"/>
    <TextField label="RG" placeholder="Número do RG" value={f.rg} onChange={set('rg')} error={err.rg} size="lg"/>
    <TextField label="Data de nascimento" inputMode="numeric" placeholder="dd/mm/aaaa" value={f.nasc} onChange={set('nasc')} error={err.nasc} size="lg"/>
    <TextField label="Endereço" placeholder="Rua, número, bairro, cidade, CEP" value={f.end} onChange={set('end')} error={err.end} size="lg"/>
    <TextField label="Telefone" inputMode="tel" placeholder="(00) 00000-0000" value={f.tel} onChange={set('tel')} error={err.tel} size="lg"/>
    <Button type="submit" size="xl" fullWidth loading={busy}>{busy ? 'Salvando…' : 'Salvar'}</Button>
    <Button variant="link" onClick={fill} style={{alignSelf:'center',fontSize:14,color:'var(--text-2)'}}>Preencher com dados de exemplo</Button>
  </form>;
}
window.CandDados = CandDados;
