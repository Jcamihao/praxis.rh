// Recorte da tela "pgrDet" de praxis.rh-DP.dc.html
// Modais incluídos: pgr
// Definições auxiliares: CLIN, grau, B, notice, kv, btns, sec, go, sigBlock, SC, denied, hero, sections, fld, health, err, md_, cancel, errT, AJUDA, GRAU, SEAL, seal, note, empty, sigKey, cur, showOff, tabs, setF, pick

// ---- tela ----
    SC.pgrDet = {
      denied: !admin, deniedT: 'Só administradores veem o PGR.',
      hero: { back: 'PGR', backGo: go('pgr'), title: 'PGR', sub: 'Padaria Trigo Bom Ltda. · Auxiliar de padeiro', health: true, acts: [B('Editar PGR', 'heroSec', () => this.open('pgr', { e: 'Padaria Trigo Bom Ltda.', c: 'Auxiliar de padeiro', g: '3', ag: 'Calor do forno e ruído das batedeiras.' }, { edit: true }), 'pencil')] },
      errT: 'PGR não encontrado.',
      sections: [
        sec('01', 'Riscos', '', [kv([{ k: 'Empresa', v: 'Padaria Trigo Bom Ltda.' }, { k: 'Cargo', v: 'Auxiliar de padeiro' }, { k: 'Grau de risco', v: '', p: grau(3) }, { k: 'Agentes', v: 'Calor do forno e ruído das batedeiras.' }, { k: 'Atualizado em', v: '20/10/2026 por Marina Alves' }])], { health: true }),
        sec('02', 'Assinatura', 'Estado conferido pelo servidor.', [sigBlock('pgr')]),
      ] };

// ---- modal: pgr ----
    } else if (s.modal === 'pgr') {
      const edit = !!s.mctx.edit;
      md_ = { title: edit ? 'Editar PGR' : 'Novo PGR', notices: edit ? [notice('info', 'Se este PGR já foi assinado, editar invalida a assinatura. Você poderá assinar de novo.')] : [],
        fields: [fld('e', 'Empresa-cliente', 'select', { opts: ['Acme Pessoas Ltda', 'Padaria Trigo Bom Ltda.'] }), fld('c', 'Cargo', 'select', { opt: true, opts: ['Todos os cargos', 'Auxiliar de padeiro', 'Confeiteiro', 'Atendente', 'Estoquista'] }),
          fld('g', 'Grau de risco', 'radio', { opts: ['1', '2', '3', '4'], health: true }), fld('ag', 'Agentes', 'area', { max: 300, ...health })],
        btns: [cancel, B('Salvar PGR', 'primary', () => { if (!(F.ag || '').trim()) return this.setState({ ferr: err('ag', 'Informe os agentes.') }); if (CLIN.test(F.ag)) return this.setState({ ferr: err('ag', 'Agentes com conteúdo clínico.') });
          this.setState({ modal: null, sig: edit && (s.sig === 'ok' || s.sig === 'inv') ? 'alt' : s.sig }); this.t('PGR salvo.'); })] };
      md_.fields[2].opts = md_.fields[2].opts.map(o => ({ ...o, l: 'Grau ' + o.l }));

// ---- auxiliares ----
const CLIN = /\b(cid|diagn[oó]stic|doen[cç]a|depress|ansiedade|c[aâ]ncer|covid|gripe|fratura|h[eé]rnia|lombalgia)/i;

const grau = n => P('Grau ' + n, GRAU[n], 'fill');

const B = (l, kind, go, icon) => ({ btn: true, l, go, icon: icon || '', ...({
  primary: { bg: '#38B6FF', fg: '#0B0B0C', bd: 'none', fw: '700' },
  secondary: { bg: 'transparent', fg: '#0B0B0C', bd: 'inset 0 0 0 1px #C9C9C5', fw: '500' },
  dark: { bg: '#0B0B0C', fg: '#FFFFFF', bd: 'none', fw: '700' },
  heroSec: { bg: 'transparent', fg: '#FFFFFF', bd: 'inset 0 0 0 1px #55555A', fw: '500' },
}[kind]) });

const notice = (kind, t, d) => ({ isNotice: true, t, d: d || '', ...({
  info: { bg: '#FFFFFF', fg: '#0B0B0C', bd: 'inset 0 0 0 1px #DEDEDA', fw: '500', icon: 'info', role: 'note' },
  err: { bg: '#F7CDEA', fg: '#0B0B0C', bd: 'inset 0 0 0 2px #0B0B0C', fw: '700', icon: 'circle-alert', role: 'alert' },
  dark: { bg: '#0B0B0C', fg: '#FFFFFF', bd: 'none', fw: '700', icon: 'shield-alert', role: 'note' },
}[kind]) });

const kv = items => ({ isKv: true, items: items.map((it, i) => ({ p: null, ...it, bt: i ? '1px solid #EDEDEA' : '0' })) });

const btns = list => ({ isBtns: true, btns: list });

const sec = (n, t, d, blocks, extra) => ({ n, t, d: d || '', health: false, blocks, emptyBlocks: null, ...(extra || {}) });

    const go = (k, x) => () => this.go(k, x);

    const sigBlock = (kind) => {
      const k = kind === 'pgr' && s.sig === 'corr' ? 'none' : sigKey;
      const signL = kind === 'pgr' && k === 'alt' ? 'Assinar de novo' : 'Assinar';
      const base = { isSig: true, seal: SEAL[k], line: '', warn: '', warnD: '', canSign: false, reason: '', signL, sign: () => this.open('assinar', {}, { kind }) };
      if (k === 'ok') return { ...base, line: 'Assinado por Marina Alves em ' + (kind === 'pgr' ? '21/10/2026 09:30' : '17/12/2025 10:42'), seal: { ...SEAL.ok, l: 'Conteúdo íntegro' } };
      if (k === 'alt') { const b = { ...base, line: 'Assinado por Marina Alves em ' + (kind === 'pgr' ? '21/10/2026 09:30' : '17/12/2025 10:42'), warn: 'O conteúdo mudou depois da assinatura.', warnD: kind === 'pgr' ? 'A assinatura deixou de valer. Você pode assinar de novo.' : 'A assinatura deixou de valer.' };
        return kind === 'pgr' ? (admin ? { ...b, canSign: true } : { ...b, reason: 'Só administradores assinam.' }) : b; }
      if (k === 'inv') return { ...base, line: 'Assinado por Marina Alves em 17/12/2025 10:42', warn: 'Não foi possível conferir o selo desta assinatura.' };
      if (k === 'corr') return { ...base, line: 'Este registro foi corrigido e ficou guardado.', reason: 'ASO corrigido não pode ser assinado.' };
      return admin ? { ...base, line: 'Ainda sem assinatura.', canSign: true } : { ...base, line: 'Ainda sem assinatura.', reason: 'Só administradores assinam.' };
    };

    const SC = {};

    const denied = !!cur.denied && s.est !== 'load';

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

    const health = { health: true, hint: AJUDA, hintIcon: 'lock' };

    const err = (k, m) => ({ [k]: m });

    let md_ = null;

    const cancel = B('Cancelar', 'secondary', () => this.close());

    const errT = { t: cur.errT || 'Não foi possível carregar esta página.', d: cur.errT ? 'Confira o link ou volte para a lista.' : 'A conexão falhou ou o servidor não respondeu.' };

const AJUDA = 'Não escreva diagnóstico, CID nem nome de doença. Descreva só o necessário.';

const GRAU = { 1: '#EDEDEA', 2: '#C3D2F0', 3: '#F4D56A', 4: '#F7CDEA' };

const SEAL = {
  ok: { icon: 'badge-check', l: 'Assinado', bg: '#C3D2F0', bd: 'none' },
  none: { icon: 'pen-line', l: 'Sem assinatura', bg: '#FFFFFF', bd: 'inset 0 0 0 1px #C9C9C5' },
  alt: { icon: 'file-warning', l: 'Alterado depois de assinar', bg: '#F7CDEA', bd: 'none' },
  inv: { icon: 'shield-alert', l: 'Selo não conferido', bg: '#F7CDEA', bd: 'none' },
  corr: { icon: 'history', l: 'Corrigido', bg: '#EDEDEA', bd: 'none' },
};

const seal = k => ({ ...SEAL[k], dot: false });

const note = t => ({ isNote: true, t });

const empty = (t, a, go) => ({ isEmpty: true, t, a: a || '', go });

    const sigKey = s.sig === 'race' ? 'none' : s.sig;

    const cur = SC[s.scr];

    const showOff = (off || (s.scr === 'pessoa' && cur.off)) && !denied;

    const tabs = [['inicio', 'Início', 'house'], ['pessoas', 'Pessoas', 'users'], ['ponto', 'Ponto', 'clock'], ['aus', 'Ausências', 'calendar'], ['mais', 'Mais', 'ellipsis']].map(([k, l, icon]) => ({ l, icon, cur: k === tabAct ? 'page' : undefined, fg: k === tabAct ? '#0B0B0C' : '#8A8A8F', dot: k === tabAct ? '#38B6FF' : 'transparent',
      go: () => k === 'mais' ? this.setState({ sheet: true }) : k === 'pessoas' ? this.go('pessoa') : this.t(l + ' fica nas telas já aprovadas.') }));

    const setF = (k, mask) => ev => this.setState({ f: { ...F, [k]: mask ? mask(ev.target.value) : ev.target.value }, ferr: { ...E, [k]: '' }, merr: '' });

    const pick = (k, v) => () => this.setState({ f: { ...F, [k]: v }, ferr: { ...E, [k]: '' }, merr: '' });
