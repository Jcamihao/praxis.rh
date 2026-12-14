// Recorte da tela "afastDet" de praxis.rh-DP.dc.html
// Modais incluídos: prorr, encerrar
// Definições auxiliares: HOJE, pd, PILL, urg, B, note, valida, rows, kv, btns, sec, go, ASOS, SC, enc, asoList, hero, sections, fld, dateX, health, err, md_, cancel, errT, VALIDA, AJUDA, md, notice, empty, cur, denied, showOff, tabs, setF, pick

// ---- tela ----
    SC.afastDet = {
      hero: { back: 'Afastamentos', backGo: go('afast'), title: 'Bruno Carvalho', sub: 'Acidente de trabalho · 01/12/2026 a ' + s.afFim, health: true },
      errT: 'Vínculo não encontrado.',
      sections: [
        sec('01', 'Período', enc ? 'Afastamento encerrado.' : 'Encerre quando a pessoa voltar, ou registre a prorrogação.', [
          kv([{ k: 'Pessoa e vínculo', v: 'Dev back-end · Acme Pessoas Ltda' }, { k: 'Espécie', v: 'Acidente de trabalho' }, { k: 'Início', v: '01/12/2026' }, { k: 'Fim', v: s.afFim }, { k: 'Situação', v: '', p: enc ? PILL.Fechado : PILL.Aberto }, { k: 'Ausência ligada', v: '01/12/2026 a 08/12/2026' }, { k: 'Observação', v: 'Retorno combinado com o gestor.' }]),
          enc ? note('Afastamento encerrado. Para mudar o período, registre um novo afastamento.') : btns([B('Registrar prorrogação', 'primary', () => this.open('prorr', { ini: '19/12/2026', fim: '' }), 'calendar-plus'), B('Encerrar afastamento', 'secondary', () => this.open('encerrar', { fim: '' }))])], { health: true }),
        sec('02', 'Prorrogações', 'Uma linha por período registrado.', [{ isTimeline: true, items: [
          { t: '01/12/2026 a 08/12/2026', s: 'Período inicial · registrado em 01/12/2026 por Marina Alves' },
          { t: '09/12/2026 a 18/12/2026', s: 'Prorrogação · registrada em 08/12/2026 por Marina Alves' },
          ...s.prorr.map(p => ({ t: p.ini + ' a ' + p.fim, s: 'Prorrogação · registrada em ' + HOJE + ' por Marina Alves' })),
        ].map((it, i, a) => ({ ...it, dbg: i === a.length - 1 ? '#38B6FF' : '#0B0B0C', line: i === a.length - 1 ? 'transparent' : '#0B0B0C' })) }]),
        sec('03', 'Prazos', 'O próximo prazo deste afastamento.', [
          rows([{ t: 'Concessão acima de 15 dias', s: 'Calculado a partir do dia 16 da ocorrência.', cols: [{ l: 'Data', v: '16/12/2026' }], pills: [urg(5)] }]), valida()]),
        sec('04', 'CAT ligadas', '', [rows([{ t: 'CAT de acidente de trabalho', s: 'Ocorrência em 01/12/2026 09:15', pills: [PILL.Enviada], acts: [B('Ver CAT', 'secondary', go('cat', { catTab: 'enviada' }))] }])]),
      ] };

    const asoList = ASOS.filter(a => (s.asoTipo === 'Todos' || a[1] === s.asoTipo) && (!s.asoWin || (a[4] != null && a[4] <= s.asoWin)));

// ---- modal: prorr ----
    } else if (s.modal === 'prorr') {
      md_ = { title: 'Registrar prorrogação', intro: 'O fim atual é ' + s.afFim + '. A prorrogação começa depois dele.', fields: [fld('ini', 'Novo início', 'text', dateX), fld('fim', 'Novo fim', 'text', dateX)],
        btns: [cancel, B('Registrar prorrogação', 'primary', () => { const a = pd(F.ini), b = pd(F.fim), atual = pd(s.afFim); const e = {};
          if (!a) e.ini = 'Data inválida. Use dd/mm/aaaa.'; if (!b) e.fim = 'Data inválida. Use dd/mm/aaaa.';
          if (Object.keys(e).length) return this.setState({ ferr: e });
          if (b < a) return this.setState({ ferr: err('fim', 'Fim anterior ao início.') });
          if (a <= atual) return this.setState({ merr: 'Prorrogação começa antes do fim atual.', merrD: '' });
          if (b <= atual) return this.setState({ merr: 'Prorrogação não avança o fim.', merrD: '' });
          this.setState({ modal: null, prorr: [...s.prorr, { ini: F.ini, fim: F.fim }], afFim: F.fim }); this.t('Prorrogação registrada.'); })] };

// ---- modal: encerrar ----
    } else if (s.modal === 'encerrar') {
      md_ = { title: 'Encerrar afastamento', intro: 'Informe o último dia do afastamento.', fields: [fld('fim', 'Data de fim', 'text', dateX)],
        btns: [cancel, B('Encerrar afastamento', 'dark', () => { const b = pd(F.fim); if (!b) return this.setState({ ferr: err('fim', 'Data inválida. Use dd/mm/aaaa.') }); if (b < new Date(2026, 11, 1)) return this.setState({ ferr: err('fim', 'Fim anterior ao início.') });
          this.setState({ modal: null, afEnc: true, afFim: F.fim }); this.t('Afastamento encerrado.'); })] };

// ---- auxiliares ----
const HOJE = '11/12/2026';

const pd = s => { const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(s || ''); if (!m) return null; const d = new Date(+m[3], +m[2] - 1, +m[1]); return d.getMonth() === +m[2] - 1 && d.getDate() === +m[1] ? d : null; };

const PILL = {
  perto: l => P(l, '#F4D56A', 'fill'), vencido: l => P(l, '#F7CDEA', 'sqo'), ok: l => P(l, '#C3D2F0', 'fill'),
  Aberto: P('Aberto', '#F4D56A', 'ring'), Fechado: P('Fechado', '#A9BFEA', 'sq'),
  Apto: P('Apto', '#C3D2F0', 'fill'), Inapto: P('Inapto', '#F7CDEA', 'sqo'),
  'Em aberto': P('Em aberto', '#F4D56A', 'ring'), Enviada: P('Enviada', '#C3D2F0', 'fill'),
  Pendente: P('Pendente', '#F4D56A', 'ring'), Feito: P('Feito', '#C3D2F0', 'fill'), Atrasado: P('Atrasado', '#F7CDEA', 'sqo'),
  Sugerida: P('Sugerida', '#F4D56A', 'ring'), Aceita: P('Aceita', '#C3D2F0', 'fill'), Dispensada: P('Dispensada', '#EDEDEA', 'dash'), Resolvida: P('Resolvida', '#A9BFEA', 'sq'),
};

const urg = dias => dias < 0 ? PILL.vencido('Vencido há ' + (-dias) + (dias === -1 ? ' dia' : ' dias')) : dias <= 7 ? PILL.perto('Faltam ' + dias + (dias === 1 ? ' dia' : ' dias')) : PILL.ok('Faltam ' + dias + ' dias');

const B = (l, kind, go, icon) => ({ btn: true, l, go, icon: icon || '', ...({
  primary: { bg: '#38B6FF', fg: '#0B0B0C', bd: 'none', fw: '700' },
  secondary: { bg: 'transparent', fg: '#0B0B0C', bd: 'inset 0 0 0 1px #C9C9C5', fw: '500' },
  dark: { bg: '#0B0B0C', fg: '#FFFFFF', bd: 'none', fw: '700' },
  heroSec: { bg: 'transparent', fg: '#FFFFFF', bd: 'inset 0 0 0 1px #55555A', fw: '500' },
}[kind]) });

const note = t => ({ isNote: true, t });

const valida = () => note(VALIDA);

const rows = list => {

const kv = items => ({ isKv: true, items: items.map((it, i) => ({ p: null, ...it, bt: i ? '1px solid #EDEDEA' : '0' })) });

const btns = list => ({ isBtns: true, btns: list });

const sec = (n, t, d, blocks, extra) => ({ n, t, d: d || '', health: false, blocks, emptyBlocks: null, ...(extra || {}) });

    const go = (k, x) => () => this.go(k, x);

    const ASOS = [
      ['Felipe Souza', 'Periódico', '16/12/2025', '16/12/2026', 5, 'Apto', 'sig', true],
      ['Henrique Alves', 'Periódico', '23/12/2025', '23/12/2026', 12, 'Apto', 'none'],
      ['Bruno Carvalho', 'Periódico', '31/12/2025', '31/12/2026', 20, 'Apto', 'ok'],
      ['Marcos Teixeira', 'Periódico', '08/07/2026', '08/01/2027', 28, 'Apto', 'none'],
      ['Camila Duarte', 'Admissional', '02/03/2026', '02/03/2027', 81, 'Apto', 'alt'],
      ['Isabela Rocha', 'Mudança de risco', '15/08/2026', '15/08/2027', 247, 'Inapto', 'none'],
      ['Diego Martins', 'Retorno ao trabalho', '06/10/2026', '06/10/2027', 299, 'Apto', 'inv'],
      ['Camila Duarte', 'Admissional', '01/03/2026', '', null, 'Apto', 'corr'],
      ...s.novos.map(n => [n.p, n.tipo, n.data, '', null, n.res, 'none']),
    ];

    const SC = {};

    const enc = s.afEnc;

    const asoList = ASOS.filter(a => (s.asoTipo === 'Todos' || a[1] === s.asoTipo) && (!s.asoWin || (a[4] != null && a[4] <= s.asoWin)));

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

    const dateX = { mask: md, ph: 'dd/mm/aaaa', im: 'numeric', maxLen: 10 };

    const health = { health: true, hint: AJUDA, hintIcon: 'lock' };

    const err = (k, m) => ({ [k]: m });

    let md_ = null;

    const cancel = B('Cancelar', 'secondary', () => this.close());

    const errT = { t: cur.errT || 'Não foi possível carregar esta página.', d: cur.errT ? 'Confira o link ou volte para a lista.' : 'A conexão falhou ou o servidor não respondeu.' };

const VALIDA = 'Prazos calculados por regras ainda em validação.';

const AJUDA = 'Não escreva diagnóstico, CID nem nome de doença. Descreva só o necessário.';

const md = v => { const d = (v || '').replace(/\D/g, '').slice(0, 8); return d.length > 4 ? d.slice(0, 2) + '/' + d.slice(2, 4) + '/' + d.slice(4) : d.length > 2 ? d.slice(0, 2) + '/' + d.slice(2) : d; };

const notice = (kind, t, d) => ({ isNotice: true, t, d: d || '', ...({
  info: { bg: '#FFFFFF', fg: '#0B0B0C', bd: 'inset 0 0 0 1px #DEDEDA', fw: '500', icon: 'info', role: 'note' },
  err: { bg: '#F7CDEA', fg: '#0B0B0C', bd: 'inset 0 0 0 2px #0B0B0C', fw: '700', icon: 'circle-alert', role: 'alert' },
  dark: { bg: '#0B0B0C', fg: '#FFFFFF', bd: 'none', fw: '700', icon: 'shield-alert', role: 'note' },
}[kind]) });

const empty = (t, a, go) => ({ isEmpty: true, t, a: a || '', go });

    const cur = SC[s.scr];

    const denied = !!cur.denied && s.est !== 'load';

    const showOff = (off || (s.scr === 'pessoa' && cur.off)) && !denied;

    const tabs = [['inicio', 'Início', 'house'], ['pessoas', 'Pessoas', 'users'], ['ponto', 'Ponto', 'clock'], ['aus', 'Ausências', 'calendar'], ['mais', 'Mais', 'ellipsis']].map(([k, l, icon]) => ({ l, icon, cur: k === tabAct ? 'page' : undefined, fg: k === tabAct ? '#0B0B0C' : '#8A8A8F', dot: k === tabAct ? '#38B6FF' : 'transparent',
      go: () => k === 'mais' ? this.setState({ sheet: true }) : k === 'pessoas' ? this.go('pessoa') : this.t(l + ' fica nas telas já aprovadas.') }));

    const setF = (k, mask) => ev => this.setState({ f: { ...F, [k]: mask ? mask(ev.target.value) : ev.target.value }, ferr: { ...E, [k]: '' }, merr: '' });

    const pick = (k, v) => () => this.setState({ f: { ...F, [k]: v }, ferr: { ...E, [k]: '' }, merr: '' });
