// Recorte da tela "painel" de praxis.rh-DP.dc.html
// Modais incluídos: aso
// Definições auxiliares: CLIN, pd, urg, vence, B, valida, notice, empty, rows, btns, sec, go, AF, catOpen, win, VENC, PRAZOS, chips, SC, afCounts, hero, sections, fld, pessoaOpts, dateX, health, md_, cancel, PEOPLE, PNAMES, VALIDA, AJUDA, md, PILL, note, CATS, catSent, cur, denied, showOff, tabs, setF, pick, err

// ---- tela ----
    SC.painel = {
      hero: { title: 'Saúde ocupacional', sub: 'ASO, afastamentos e CAT de todas as empresas.', stats: [
        { v: '4', l: 'ASO vencendo em 30 dias' }, { v: '1', l: 'ASO vencendo em 7 dias', accent: true }, { v: '2', l: 'Ativos sem ASO' }, { v: '2', l: 'Afastamentos abertos' }, { v: String(catOpen), l: 'CAT em aberto' }] },
      zero: true,
      sections: [
        sec('01', 'Ativos sem ASO', 'Pessoas ativas que nunca tiveram ASO.', [rows(['Otávio Lima', 'Larissa Costa'].map(n => ({ ...who(n), acts: [B('Registrar ASO', 'primary', () => this.open('aso', { p: n, tipo: 'Admissional', data: '', res: 'Apto', em: '', obs: '' }), 'plus')] })))],
          { emptyBlocks: [empty('Todos os ativos têm ASO.')] }),
        sec('02', 'ASO vencendo', 'Validade dentro da janela escolhida.', [
          chips('Janela', [[30, '30 dias'], [15, '15 dias'], [7, '7 dias']], win, v => ({ win: v })),
          ...(VENC.filter(v => v[3] <= win).length ? [rows(VENC.filter(v => v[3] <= win).map(([n, tipo, d, dias, det]) => ({ ...who(n), cols: [{ l: 'Tipo', v: tipo }, { l: 'Vencimento', v: d }], pills: [vence(dias)], acts: det ? [B('Ver', 'secondary', go('asoDet'))] : [] })))] : [empty('Nenhum ASO vencendo nesta janela.')]),
          valida()],
          { emptyBlocks: [chips('Janela', [[30, '30 dias'], [15, '15 dias'], [7, '7 dias']], win, v => ({ win: v })), empty('Nenhum ASO vencendo nesta janela.')] }),
        sec('03', 'Prazos', 'Afastamentos e CAT, do mais próximo ao mais distante.', [
          rows(PRAZOS.map(([n, nome, d, dias, dest]) => ({ ...who(n), s: nome, cols: [{ l: 'Data', v: d }], pills: [urg(dias)], acts: [B('Ver', 'secondary', go(dest))] }))), valida()],
          { emptyBlocks: [empty('Nenhum prazo nos próximos dias.')] }),
      ] };

    const afCounts = { todos: AF.length, abertos: AF.filter(a => a[4]).length, fechados: AF.filter(a => !a[4]).length };

// ---- modal: aso ----
    } else if (s.modal === 'aso') {
      const corr = !!s.mctx.corr;
      md_ = { title: corr ? 'Corrigir ASO' : 'Registrar ASO', notices: corr ? [notice('info', 'O registro anterior fica guardado e marcado como corrigido.')] : [],
        fields: [fld('p', 'Pessoa e vínculo', 'select', { opts: pessoaOpts }), fld('tipo', 'Tipo', 'radio', { opts: ['Admissional', 'Periódico', 'Retorno ao trabalho', 'Mudança de risco', 'Demissional'] }),
          fld('data', 'Data de realização', 'text', dateX), fld('res', 'Resultado', 'radio', { opts: ['Apto', 'Inapto'], health: true }),
          fld('em', 'Emissor', 'text', { max: 120, health: true, ph: 'Nome do médico e CRM', hint: 'Nome do médico e CRM, como estão no atestado.', hintIcon: 'info' }),
          fld('obs', 'Observação', 'area', { opt: true, max: 300, ...health })],
        btns: [cancel, B(corr ? 'Salvar correção' : 'Registrar ASO', 'primary', () => { const e = {};
          if (!pd(F.data)) e.data = 'Data inválida. Use dd/mm/aaaa.'; if (!(F.em || '').trim()) e.em = 'Informe o emissor.'; if (CLIN.test(F.obs || '')) e.obs = 'Observação com conteúdo clínico.';
          if (Object.keys(e).length) return this.setState({ ferr: e });
          if (corr) { this.setState({ modal: null, sig: 'corr' }); this.t('ASO corrigido. O anterior ficou guardado.'); }
          else { this.setState({ modal: null, novos: [...s.novos, { p: F.p, tipo: F.tipo, data: F.data, res: F.res }] }); this.t('ASO registrado.'); } })] };

// ---- auxiliares ----
const CLIN = /\b(cid|diagn[oó]stic|doen[cç]a|depress|ansiedade|c[aâ]ncer|covid|gripe|fratura|h[eé]rnia|lombalgia)/i;

const pd = s => { const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(s || ''); if (!m) return null; const d = new Date(+m[3], +m[2] - 1, +m[1]); return d.getMonth() === +m[2] - 1 && d.getDate() === +m[1] ? d : null; };

const urg = dias => dias < 0 ? PILL.vencido('Vencido há ' + (-dias) + (dias === -1 ? ' dia' : ' dias')) : dias <= 7 ? PILL.perto('Faltam ' + dias + (dias === 1 ? ' dia' : ' dias')) : PILL.ok('Faltam ' + dias + ' dias');

const vence = dias => dias < 0 ? PILL.vencido('Vencido') : dias <= 7 ? PILL.perto('Vence em ' + dias + (dias === 1 ? ' dia' : ' dias')) : PILL.ok('Vence em ' + dias + ' dias');

const B = (l, kind, go, icon) => ({ btn: true, l, go, icon: icon || '', ...({
  primary: { bg: '#38B6FF', fg: '#0B0B0C', bd: 'none', fw: '700' },
  secondary: { bg: 'transparent', fg: '#0B0B0C', bd: 'inset 0 0 0 1px #C9C9C5', fw: '500' },
  dark: { bg: '#0B0B0C', fg: '#FFFFFF', bd: 'none', fw: '700' },
  heroSec: { bg: 'transparent', fg: '#FFFFFF', bd: 'inset 0 0 0 1px #55555A', fw: '500' },
}[kind]) });

const valida = () => note(VALIDA);

const notice = (kind, t, d) => ({ isNotice: true, t, d: d || '', ...({
  info: { bg: '#FFFFFF', fg: '#0B0B0C', bd: 'inset 0 0 0 1px #DEDEDA', fw: '500', icon: 'info', role: 'note' },
  err: { bg: '#F7CDEA', fg: '#0B0B0C', bd: 'inset 0 0 0 2px #0B0B0C', fw: '700', icon: 'circle-alert', role: 'alert' },
  dark: { bg: '#0B0B0C', fg: '#FFFFFF', bd: 'none', fw: '700', icon: 'shield-alert', role: 'note' },
}[kind]) });

const empty = (t, a, go) => ({ isEmpty: true, t, a: a || '', go });

const rows = list => {

const btns = list => ({ isBtns: true, btns: list });

const sec = (n, t, d, blocks, extra) => ({ n, t, d: d || '', health: false, blocks, emptyBlocks: null, ...(extra || {}) });

    const go = (k, x) => () => this.go(k, x);

    const AF = [
      ['Bruno Carvalho', 'Acidente de trabalho', '01/12/2026', s.afEnc ? s.afFim : s.afFim, !s.afEnc, urg(5), 'Concessão em 5 dias', true],
      ['Isabela Rocha', 'Auxílio-doença', '05/12/2026', '', true, urg(9), 'Concessão em 9 dias'],
      ['Camila Duarte', 'Outra', '03/11/2026', '05/11/2026', false],
      ['Larissa Costa', 'Maternidade', '10/06/2026', '07/10/2026', false],
    ];

    const catOpen = CATS.filter(c => !catSent(c[5])).length;

    const win = s.win;

    const VENC = [['Felipe Souza', 'Periódico', '16/12/2026', 5, true], ['Henrique Alves', 'Periódico', '23/12/2026', 12], ['Bruno Carvalho', 'Periódico', '31/12/2026', 20], ['Marcos Teixeira', 'Periódico', '08/01/2027', 28]];

    const PRAZOS = [
      ['Felipe Souza', 'Prazo da CAT', '14/12/2026', 3, 'cat'],
      ['Bruno Carvalho', 'Concessão acima de 15 dias', '16/12/2026', 5, 'afastDet'],
      ['Bruno Carvalho', 'Fim do afastamento', s.afFim, 7, 'afastDet'],
      ['Isabela Rocha', 'Concessão acima de 15 dias', '20/12/2026', 9, 'afast'],
    ];

    const chips = (label, opts, cur, set) => ({ isChips: true, label, chips: opts.map(([v, l]) => ({ l, on: cur === v, ...chipStyle(cur === v), go: () => this.setState(set(v)) })) });

    const SC = {};

    const afCounts = { todos: AF.length, abertos: AF.filter(a => a[4]).length, fechados: AF.filter(a => !a[4]).length };

    const hero = { back: '', acts: [], stats: [], tabs: [], health: false, ...cur.hero };
    if (denied || showOff || s.est === 'err') { hero.acts = []; }
    if (s.est === 'err' && cur.errT) { hero.title = hero.back; hero.sub = ''; hero.health = false; }
    hero.stats = (s.est === 'empty' && cur.zero ? hero.stats.map(x => ({ ...x, v: '0' })) : hero.stats).map(x => ({ ...x, c: x.accent && x.v !== '0' ? '#38B6FF' : '#FFFFFF' }));
    hero.tabs = hero.tabs.map(t => ({ ...t, fg: t.on ? '#FFFFFF' : '#8A8A8F', bar: t.on ? '#38B6FF' : 'transparent' }));

    let sections = cur.sections;
    if (s.est === 'empty') sections = sections.map(x => ({ ...x, blocks: x.emptyBlocks || x.blocks }));
    if (showOff) sections = [sec('', 'DP desligado', '', [notice('info', 'O DP não está ligado nesta conta.', 'Fale com a gente para ligar o módulo.')])];
    sections = sections.map((x, i) => ({ ...x, bt: i ? '1px solid #DEDEDA' : '0' }));

    const fld = (id, l, kind, x) => { const err = E[id] || ''; const val = F[id] == null ? '' : F[id];
      const base = { id: 'f-' + id, l, opt: false, health: false, max: 0, len: String(val).length, maxLen: 500, val, set: setF(id, x && x.mask), ph: '', im: 'text', hint: '', hintIcon: 'lock', err, bad: !!err, bd: err ? '2px solid #0B0B0C' : '1.5px solid #D6D6D2',
        isText: kind === 'text', isArea: kind === 'area', isSelect: kind === 'select', isRadio: kind === 'radio', isFiles: kind === 'files', opts: [], ...(x || {}) };
      if (base.max) base.maxLen = base.max;
      if (kind === 'radio') base.opts = (x.opts || []).map(o => ({ l: o, on: val === o, ...chipStyle(val === o), go: pick(id, o) }));
      if (kind === 'select') base.opts = (x.opts || []).map(o => typeof o === 'string' ? { v: o, l: o } : o);
      return base; };

    const pessoaOpts = PNAMES.map(n => ({ v: n, l: n + ' · ' + PEOPLE[n][2] + ' · ' + PEOPLE[n][3] }));

    const dateX = { mask: md, ph: 'dd/mm/aaaa', im: 'numeric', maxLen: 10 };

    const health = { health: true, hint: AJUDA, hintIcon: 'lock' };

    let md_ = null;

    const cancel = B('Cancelar', 'secondary', () => this.close());

const PEOPLE = {
  'Bruno Carvalho': ['BC', '#A9BFEA', 'Dev back-end', 'Acme Pessoas Ltda'],
  'Camila Duarte': ['CD', '#C3D2F0', 'Executiva de contas', 'Acme Pessoas Ltda'],
  'Diego Martins': ['DM', '#F7CDEA', 'Dev front-end', 'Acme Pessoas Ltda'],
  'Felipe Souza': ['FS', '#EDD47A', 'Executivo de contas', 'Acme Pessoas Ltda'],
  'Henrique Alves': ['HA', '#A9BFEA', 'Tech lead', 'Acme Pessoas Ltda'],
  'Isabela Rocha': ['IR', '#AEBB7F', 'Analista de marketing', 'Acme Pessoas Ltda'],
  'Larissa Costa': ['LC', '#AEBB7F', 'Pré-vendas', 'Acme Pessoas Ltda'],
  'Marcos Teixeira': ['MT', '#F4D56A', 'Auxiliar de padeiro', 'Padaria Trigo Bom Ltda.'],
  'Otávio Lima': ['OL', '#EDD47A', 'Estoquista', 'Padaria Trigo Bom Ltda.'],
  'Patrícia Nunes': ['PN', '#C3D2F0', 'Analista financeiro', 'Acme Pessoas Ltda'],
};

const PNAMES = Object.keys(PEOPLE);

const VALIDA = 'Prazos calculados por regras ainda em validação.';

const AJUDA = 'Não escreva diagnóstico, CID nem nome de doença. Descreva só o necessário.';

const md = v => { const d = (v || '').replace(/\D/g, '').slice(0, 8); return d.length > 4 ? d.slice(0, 2) + '/' + d.slice(2, 4) + '/' + d.slice(4) : d.length > 2 ? d.slice(0, 2) + '/' + d.slice(2) : d; };

const PILL = {
  perto: l => P(l, '#F4D56A', 'fill'), vencido: l => P(l, '#F7CDEA', 'sqo'), ok: l => P(l, '#C3D2F0', 'fill'),
  Aberto: P('Aberto', '#F4D56A', 'ring'), Fechado: P('Fechado', '#A9BFEA', 'sq'),
  Apto: P('Apto', '#C3D2F0', 'fill'), Inapto: P('Inapto', '#F7CDEA', 'sqo'),
  'Em aberto': P('Em aberto', '#F4D56A', 'ring'), Enviada: P('Enviada', '#C3D2F0', 'fill'),
  Pendente: P('Pendente', '#F4D56A', 'ring'), Feito: P('Feito', '#C3D2F0', 'fill'), Atrasado: P('Atrasado', '#F7CDEA', 'sqo'),
  Sugerida: P('Sugerida', '#F4D56A', 'ring'), Aceita: P('Aceita', '#C3D2F0', 'fill'), Dispensada: P('Dispensada', '#EDEDEA', 'dash'), Resolvida: P('Resolvida', '#A9BFEA', 'sq'),
};

const note = t => ({ isNote: true, t });

    const CATS = [
      ['Felipe Souza', 'Trajeto', '11/12/2026 08:40', '14/12/2026', 3, 'f'],
      ['Marcos Teixeira', 'Trabalho', '04/12/2026 16:20', '07/12/2026', -4, 'm'],
      ['Bruno Carvalho', 'Trabalho', '01/12/2026 09:15', '02/12/2026', null, 'b'],
    ];

    const catSent = k => k === 'b' || !!s.catSent[k];

    const cur = SC[s.scr];

    const denied = !!cur.denied && s.est !== 'load';

    const showOff = (off || (s.scr === 'pessoa' && cur.off)) && !denied;

    const tabs = [['inicio', 'Início', 'house'], ['pessoas', 'Pessoas', 'users'], ['ponto', 'Ponto', 'clock'], ['aus', 'Ausências', 'calendar'], ['mais', 'Mais', 'ellipsis']].map(([k, l, icon]) => ({ l, icon, cur: k === tabAct ? 'page' : undefined, fg: k === tabAct ? '#0B0B0C' : '#8A8A8F', dot: k === tabAct ? '#38B6FF' : 'transparent',
      go: () => k === 'mais' ? this.setState({ sheet: true }) : k === 'pessoas' ? this.go('pessoa') : this.t(l + ' fica nas telas já aprovadas.') }));

    const setF = (k, mask) => ev => this.setState({ f: { ...F, [k]: mask ? mask(ev.target.value) : ev.target.value }, ferr: { ...E, [k]: '' }, merr: '' });

    const pick = (k, v) => () => this.setState({ f: { ...F, [k]: v }, ferr: { ...E, [k]: '' }, merr: '' });

    const err = (k, m) => ({ [k]: m });
