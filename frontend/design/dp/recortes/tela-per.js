// Recorte da tela "per" de praxis.rh-DP.dc.html
// Modais incluídos: ovr
// Definições auxiliares: pd, B, R, valida, notice, empty, rows, btns, sec, SC, pTabs, hero, sections, fld, dateX, err, md_, cancel, VALIDA, md, note, go, cur, denied, showOff, tabs, setF, pick, health

// ---- tela ----
    SC.per = {
      hero: { title: 'Periodicidade', sub: 'Validade do ASO periódico, por regra e por empresa.' },
      sections: [
        sec('01', 'Regras da conta', 'Valem para todas as empresas, salvo alteração abaixo.', [{ isTable: true, label: 'Regras da conta', cols: 'minmax(0,2fr) minmax(0,1fr)', head: [{ l: 'Regra' }, { l: 'Validade' }], rows: [['Periódico padrão', '12 meses'], ['Periódico exposto', '6 meses']].map(r => ({ cells: [{ v: r[0], fw: '700' }, { v: r[1], fw: '500' }] })) }, valida()]),
        sec('02', 'Alterações por empresa', 'Qual regra vale para cada empresa.', [
          notice('info', 'Uma alteração não se apaga nem se edita.', 'Ela vale a partir da data informada, sem mudar ASOs antigos.'),
          s.ovr.length ? rows(s.ovr.map(o => ({ t: o.e, s: o.r, cols: [{ l: 'Vigente desde', v: o.d }] }))) : empty('Nenhuma alteração por empresa.'),
          btns([admin ? B('Nova alteração', 'primary', () => this.open('ovr', { e: 'Padaria Trigo Bom Ltda.', r: 'Periódico exposto', d: '' }), 'plus') : R('Só administradores alteram.')])],
          { emptyBlocks: [notice('info', 'Uma alteração não se apaga nem se edita.', 'Ela vale a partir da data informada, sem mudar ASOs antigos.'), empty('Nenhuma alteração por empresa.'), btns([admin ? B('Nova alteração', 'primary', () => this.open('ovr', { e: 'Padaria Trigo Bom Ltda.', r: 'Periódico exposto', d: '' }), 'plus') : R('Só administradores alteram.')])] }),
      ] };

    const pTabs = [['Dados'], ['Vínculos'], ['Admissões ligadas'], ...(s.folhaOn ? [['Folha']] : []), ...(s.dpOn ? [['Saúde e afastamentos', true]] : [])];

// ---- modal: ovr ----
    } else if (s.modal === 'ovr') {
      md_ = { title: 'Nova alteração', notices: [notice('info', 'Uma alteração não se apaga nem se edita.', 'Ela vale a partir da data informada, sem mudar ASOs antigos.')],
        fields: [fld('e', 'Empresa', 'select', { opts: ['Acme Pessoas Ltda', 'Padaria Trigo Bom Ltda.'] }), fld('r', 'Regra', 'radio', { opts: ['Periódico padrão', 'Periódico exposto'] }), fld('d', 'Vale a partir de', 'text', dateX)],
        btns: [cancel, B('Registrar alteração', 'primary', () => { if (!pd(F.d)) return this.setState({ ferr: err('d', 'Data inválida. Use dd/mm/aaaa.') });
          if (s.ovr.some(o => o.e === F.e && o.r === F.r)) return this.setState({ merr: 'Override já existente.', merrD: 'Esta empresa já usa esta regra.' });
          this.setState({ modal: null, ovr: [...s.ovr, { e: F.e, r: F.r, d: F.d }] }); this.t('Alteração registrada.'); })] };
    }
    if (md_) md_ = { intro: '', notices: [], summary: null, fields: [], ...md_, err: s.merr, errD: s.merrD };

// ---- auxiliares ----
const pd = s => { const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(s || ''); if (!m) return null; const d = new Date(+m[3], +m[2] - 1, +m[1]); return d.getMonth() === +m[2] - 1 && d.getDate() === +m[1] ? d : null; };

const B = (l, kind, go, icon) => ({ btn: true, l, go, icon: icon || '', ...({
  primary: { bg: '#38B6FF', fg: '#0B0B0C', bd: 'none', fw: '700' },
  secondary: { bg: 'transparent', fg: '#0B0B0C', bd: 'inset 0 0 0 1px #C9C9C5', fw: '500' },
  dark: { bg: '#0B0B0C', fg: '#FFFFFF', bd: 'none', fw: '700' },
  heroSec: { bg: 'transparent', fg: '#FFFFFF', bd: 'inset 0 0 0 1px #55555A', fw: '500' },
}[kind]) });

const R = reason => ({ btn: false, reason });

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

    const SC = {};

    const pTabs = [['Dados'], ['Vínculos'], ['Admissões ligadas'], ...(s.folhaOn ? [['Folha']] : []), ...(s.dpOn ? [['Saúde e afastamentos', true]] : [])];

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

    const err = (k, m) => ({ [k]: m });

    let md_ = null;

    const cancel = B('Cancelar', 'secondary', () => this.close());

const VALIDA = 'Prazos calculados por regras ainda em validação.';

const md = v => { const d = (v || '').replace(/\D/g, '').slice(0, 8); return d.length > 4 ? d.slice(0, 2) + '/' + d.slice(2, 4) + '/' + d.slice(4) : d.length > 2 ? d.slice(0, 2) + '/' + d.slice(2) : d; };

const note = t => ({ isNote: true, t });

    const go = (k, x) => () => this.go(k, x);

    const cur = SC[s.scr];

    const denied = !!cur.denied && s.est !== 'load';

    const showOff = (off || (s.scr === 'pessoa' && cur.off)) && !denied;

    const tabs = [['inicio', 'Início', 'house'], ['pessoas', 'Pessoas', 'users'], ['ponto', 'Ponto', 'clock'], ['aus', 'Ausências', 'calendar'], ['mais', 'Mais', 'ellipsis']].map(([k, l, icon]) => ({ l, icon, cur: k === tabAct ? 'page' : undefined, fg: k === tabAct ? '#0B0B0C' : '#8A8A8F', dot: k === tabAct ? '#38B6FF' : 'transparent',
      go: () => k === 'mais' ? this.setState({ sheet: true }) : k === 'pessoas' ? this.go('pessoa') : this.t(l + ' fica nas telas já aprovadas.') }));

    const setF = (k, mask) => ev => this.setState({ f: { ...F, [k]: mask ? mask(ev.target.value) : ev.target.value }, ferr: { ...E, [k]: '' }, merr: '' });

    const pick = (k, v) => () => this.setState({ f: { ...F, [k]: v }, ferr: { ...E, [k]: '' }, merr: '' });

    const health = { health: true, hint: AJUDA, hintIcon: 'lock' };
