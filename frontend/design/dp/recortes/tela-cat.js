// Recorte da tela "cat" de praxis.rh-DP.dc.html
// Modais incluídos: cat
// Definições auxiliares: VALIDA, CLIN, mdh, pdh, PILL, B, valida, notice, empty, rows, btns, sec, go, STEPS, late, stepSt, doneN, lateN, CATS, catSent, catRow, catOpen, SC, pending, CARDS, shownCards, hero, sections, tabs, fld, pessoaOpts, md_, cancel, HOJE, PEOPLE, PNAMES, md, pd, urg, note, cur, denied, showOff, tabAct, setF, pick, health, err

// ---- tela ----
    SC.cat = {
      hero: { title: 'CAT', sub: 'Comunicações de acidente de trabalho e prazo de envio.', acts: [B('Registrar CAT', 'primary', () => this.open('cat', { p: 'Felipe Souza', dh: '', tipo: 'Trabalho', nat: '', af: '' }), 'plus')],
        tabs: [['aberto', 'Em aberto', catOpen], ['enviada', 'Enviadas', CATS.length - catOpen]].map(([k, l, n]) => ({ l, n: String(n), on: s.catTab === k, go: () => this.setState({ catTab: k }) })) },
      sections: [sec('01', 'Comunicações', 'O praxis.rh registra a CAT. O envio ao governo é feito por você, fora do sistema.', [
        ...(CATS.filter(c => (s.catTab === 'enviada') === catSent(c[5])).length ? [rows(CATS.filter(c => (s.catTab === 'enviada') === catSent(c[5])).map(catRow))] : [empty(s.catTab === 'enviada' ? 'Nenhuma CAT enviada.' : 'Nenhuma CAT em aberto.')]),
        valida()], { emptyBlocks: [empty('Nenhuma CAT registrada.', 'Registrar CAT', () => this.open('cat', { p: 'Felipe Souza', dh: '', tipo: 'Trabalho', nat: '', af: '' }))] })] };

    const pending = STEPS.filter(x => !s.steps[x[0]]).sort((a, b) => a[2].localeCompare(b[2])).slice(0, 2).map(x => ({ t: x[1], prazo: 'até ' + x[2], p: PILL[stepSt(x)] }));
    const CARDS = [
      { ...who('Patrícia Nunes'), s: 'Concluída em 10/12/2026', n: doneN, next: pending, late: lateN > 0 },
      { ...who('Otávio Lima'), s: 'Concluída em 01/12/2026', n: 4, next: [{ t: 'Benefícios', prazo: 'até 08/12', p: PILL.Atrasado }], late: true },
      { ...who('Larissa Costa'), s: 'Concluída em 18/11/2026', n: 5, next: [], late: false },
    ].map(c => ({ ...c, pct: (c.n / 5 * 100) + '%', allDone: c.n === 5, go: go('admissao') }));
    const shownCards = s.soAtras ? CARDS.filter(c => c.late) : CARDS;

// ---- modal: cat ----
    } else if (s.modal === 'cat') {
      md_ = { title: 'Registrar CAT', notices: [notice('info', VALIDA)],
        fields: [fld('p', 'Pessoa e vínculo', 'select', { opts: pessoaOpts }), fld('dh', 'Data e hora da ocorrência', 'text', { mask: mdh, ph: 'dd/mm/aaaa hh:mm', im: 'numeric', maxLen: 16 }),
          fld('tipo', 'Tipo', 'radio', { opts: ['Trabalho', 'Trajeto', 'Doença ocupacional'] }), fld('nat', 'Natureza', 'text', { max: 120, ...health }),
          fld('af', 'Afastamento ligado', 'select', { opt: true, opts: [{ v: '', l: 'Nenhum' }, { v: 'b', l: 'Bruno Carvalho · 01/12/2026 a ' + s.afFim }, { v: 'i', l: 'Isabela Rocha · desde 05/12/2026' }] })],
        btns: [cancel, B('Registrar CAT', 'primary', () => { const e = {};
          if (!pdh(F.dh)) e.dh = 'Data e hora inválidas. Use dd/mm/aaaa hh:mm.'; if (!(F.nat || '').trim()) e.nat = 'Informe a natureza.'; else if (CLIN.test(F.nat)) e.nat = 'Natureza com conteúdo clínico.';
          if (Object.keys(e).length) return this.setState({ ferr: e }); this.close(); this.t('CAT registrada.'); })] };

// ---- auxiliares ----
const VALIDA = 'Prazos calculados por regras ainda em validação.';

const CLIN = /\b(cid|diagn[oó]stic|doen[cç]a|depress|ansiedade|c[aâ]ncer|covid|gripe|fratura|h[eé]rnia|lombalgia)/i;

const mdh = v => { const d = (v || '').replace(/\D/g, '').slice(0, 12); const a = md(d.slice(0, 8)); if (d.length <= 8) return a; const h = d.slice(8); return a + ' ' + (h.length > 2 ? h.slice(0, 2) + ':' + h.slice(2) : h); };

const pdh = s => { const m = /^(\d{2}\/\d{2}\/\d{4}) (\d{2}):(\d{2})$/.exec(s || ''); return m && pd(m[1]) && +m[2] < 24 && +m[3] < 60; };

const PILL = {
  perto: l => P(l, '#F4D56A', 'fill'), vencido: l => P(l, '#F7CDEA', 'sqo'), ok: l => P(l, '#C3D2F0', 'fill'),
  Aberto: P('Aberto', '#F4D56A', 'ring'), Fechado: P('Fechado', '#A9BFEA', 'sq'),
  Apto: P('Apto', '#C3D2F0', 'fill'), Inapto: P('Inapto', '#F7CDEA', 'sqo'),
  'Em aberto': P('Em aberto', '#F4D56A', 'ring'), Enviada: P('Enviada', '#C3D2F0', 'fill'),
  Pendente: P('Pendente', '#F4D56A', 'ring'), Feito: P('Feito', '#C3D2F0', 'fill'), Atrasado: P('Atrasado', '#F7CDEA', 'sqo'),
  Sugerida: P('Sugerida', '#F4D56A', 'ring'), Aceita: P('Aceita', '#C3D2F0', 'fill'), Dispensada: P('Dispensada', '#EDEDEA', 'dash'), Resolvida: P('Resolvida', '#A9BFEA', 'sq'),
};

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

    const STEPS = [
      ['aso', 'ASO admissional', '10/12', 'Analista', 'analista', 'no dia da conclusão'],
      ['contrato', 'Contrato assinado', '14/12', 'Administrador', 'admin', '+2 dias úteis'],
      ['cbo', 'Cadastro CBO/sindicato', '15/12', 'Analista', 'analista', '+3 dias úteis'],
      ['benef', 'Benefícios', '17/12', 'Administrador', 'admin', '+5 dias úteis'],
      ['gestor', 'Comunicação ao gestor', '10/12', 'Analista', 'analista', 'no dia da conclusão'],
    ];

    const late = d => +d.split('/')[1] * 100 + +d.split('/')[0] < 1211;

    const stepSt = ([k, , d]) => s.steps[k] ? 'Feito' : late(d) ? 'Atrasado' : 'Pendente';

    const doneN = STEPS.filter(x => s.steps[x[0]]).length;

    const lateN = STEPS.filter(x => stepSt(x) === 'Atrasado').length;

    const CATS = [
      ['Felipe Souza', 'Trajeto', '11/12/2026 08:40', '14/12/2026', 3, 'f'],
      ['Marcos Teixeira', 'Trabalho', '04/12/2026 16:20', '07/12/2026', -4, 'm'],
      ['Bruno Carvalho', 'Trabalho', '01/12/2026 09:15', '02/12/2026', null, 'b'],
    ];

    const catSent = k => k === 'b' || !!s.catSent[k];

    const catRow = ([n, tipo, quando, ate, dias, k]) => { const sent = catSent(k); return { ...who(n),
      cols: [{ l: 'Tipo', v: tipo }, { l: 'Ocorrência', v: quando }, { l: sent ? 'Enviada' : 'Prazo', v: sent ? (k === 'b' ? 'em 02/12/2026' : 'em ' + HOJE) : 'Envie até ' + ate }],
      pills: sent ? [PILL.Enviada] : [urg(dias), PILL['Em aberto']],
      acts: sent ? [] : [B('Marcar como enviada', 'secondary', () => this.open('enviada', {}, { k, n }))] }; };

    const catOpen = CATS.filter(c => !catSent(c[5])).length;

    const SC = {};

    const pending = STEPS.filter(x => !s.steps[x[0]]).sort((a, b) => a[2].localeCompare(b[2])).slice(0, 2).map(x => ({ t: x[1], prazo: 'até ' + x[2], p: PILL[stepSt(x)] }));

    const CARDS = [
      { ...who('Patrícia Nunes'), s: 'Concluída em 10/12/2026', n: doneN, next: pending, late: lateN > 0 },
      { ...who('Otávio Lima'), s: 'Concluída em 01/12/2026', n: 4, next: [{ t: 'Benefícios', prazo: 'até 08/12', p: PILL.Atrasado }], late: true },
      { ...who('Larissa Costa'), s: 'Concluída em 18/11/2026', n: 5, next: [], late: false },
    ].map(c => ({ ...c, pct: (c.n / 5 * 100) + '%', allDone: c.n === 5, go: go('admissao') }));

    const shownCards = s.soAtras ? CARDS.filter(c => c.late) : CARDS;

    const hero = { back: '', acts: [], stats: [], tabs: [], health: false, ...cur.hero };
    if (denied || showOff || s.est === 'err') { hero.acts = []; }
    if (s.est === 'err' && cur.errT) { hero.title = hero.back; hero.sub = ''; hero.health = false; }
    hero.stats = (s.est === 'empty' && cur.zero ? hero.stats.map(x => ({ ...x, v: '0' })) : hero.stats).map(x => ({ ...x, c: x.accent && x.v !== '0' ? '#38B6FF' : '#FFFFFF' }));
    hero.tabs = hero.tabs.map(t => ({ ...t, fg: t.on ? '#FFFFFF' : '#8A8A8F', bar: t.on ? '#38B6FF' : 'transparent' }));

    let sections = cur.sections;
    if (s.est === 'empty') sections = sections.map(x => ({ ...x, blocks: x.emptyBlocks || x.blocks }));
    if (showOff) sections = [sec('', 'DP desligado', '', [notice('info', 'O DP não está ligado nesta conta.', 'Fale com a gente para ligar o módulo.')])];
    sections = sections.map((x, i) => ({ ...x, bt: i ? '1px solid #DEDEDA' : '0' }));

    const tabs = [['inicio', 'Início', 'house'], ['pessoas', 'Pessoas', 'users'], ['ponto', 'Ponto', 'clock'], ['aus', 'Ausências', 'calendar'], ['mais', 'Mais', 'ellipsis']].map(([k, l, icon]) => ({ l, icon, cur: k === tabAct ? 'page' : undefined, fg: k === tabAct ? '#0B0B0C' : '#8A8A8F', dot: k === tabAct ? '#38B6FF' : 'transparent',
      go: () => k === 'mais' ? this.setState({ sheet: true }) : k === 'pessoas' ? this.go('pessoa') : this.t(l + ' fica nas telas já aprovadas.') }));

    const fld = (id, l, kind, x) => { const err = E[id] || ''; const val = F[id] == null ? '' : F[id];
      const base = { id: 'f-' + id, l, opt: false, health: false, max: 0, len: String(val).length, maxLen: 500, val, set: setF(id, x && x.mask), ph: '', im: 'text', hint: '', hintIcon: 'lock', err, bad: !!err, bd: err ? '2px solid #0B0B0C' : '1.5px solid #D6D6D2',
        isText: kind === 'text', isArea: kind === 'area', isSelect: kind === 'select', isRadio: kind === 'radio', isFiles: kind === 'files', opts: [], ...(x || {}) };
      if (base.max) base.maxLen = base.max;
      if (kind === 'radio') base.opts = (x.opts || []).map(o => ({ l: o, on: val === o, ...chipStyle(val === o), go: pick(id, o) }));
      if (kind === 'select') base.opts = (x.opts || []).map(o => typeof o === 'string' ? { v: o, l: o } : o);
      return base; };

    const pessoaOpts = PNAMES.map(n => ({ v: n, l: n + ' · ' + PEOPLE[n][2] + ' · ' + PEOPLE[n][3] }));

    let md_ = null;

    const cancel = B('Cancelar', 'secondary', () => this.close());

const HOJE = '11/12/2026';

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

const md = v => { const d = (v || '').replace(/\D/g, '').slice(0, 8); return d.length > 4 ? d.slice(0, 2) + '/' + d.slice(2, 4) + '/' + d.slice(4) : d.length > 2 ? d.slice(0, 2) + '/' + d.slice(2) : d; };

const pd = s => { const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(s || ''); if (!m) return null; const d = new Date(+m[3], +m[2] - 1, +m[1]); return d.getMonth() === +m[2] - 1 && d.getDate() === +m[1] ? d : null; };

const urg = dias => dias < 0 ? PILL.vencido('Vencido há ' + (-dias) + (dias === -1 ? ' dia' : ' dias')) : dias <= 7 ? PILL.perto('Faltam ' + dias + (dias === 1 ? ' dia' : ' dias')) : PILL.ok('Faltam ' + dias + ' dias');

const note = t => ({ isNote: true, t });

    const cur = SC[s.scr];

    const denied = !!cur.denied && s.est !== 'load';

    const showOff = (off || (s.scr === 'pessoa' && cur.off)) && !denied;

    const tabAct = s.sheet || (isDp && s.scr !== 'lemb') || s.scr === 'admissao' || s.scr === 'notas' || s.scr === 'lemb' ? 'mais' : s.scr === 'pessoa' ? 'pessoas' : 'inicio';

    const setF = (k, mask) => ev => this.setState({ f: { ...F, [k]: mask ? mask(ev.target.value) : ev.target.value }, ferr: { ...E, [k]: '' }, merr: '' });

    const pick = (k, v) => () => this.setState({ f: { ...F, [k]: v }, ferr: { ...E, [k]: '' }, merr: '' });

    const health = { health: true, hint: AJUDA, hintIcon: 'lock' };

    const err = (k, m) => ({ [k]: m });
