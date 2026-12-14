// Recorte da tela "check" de praxis.rh-DP.dc.html
// Modais incluídos: nenhum
// Definições auxiliares: empty, sec, go, SC, CARDS, shownCards, hero, sections, PILL, notice, late, doneN, lateN, pending, cur, denied, showOff, tabs, health, err

// ---- tela ----
    SC.check = {
      hero: { title: 'Checklists', sub: 'Passos depois da admissão, com prazo e responsável.', stats: [{ v: '3', l: 'admissões com checklist' }, { v: String(CARDS.filter(c => c.late).length), l: 'com passo atrasado', accent: true }] },
      zero: true,
      sections: [sec('01', 'Admissões', 'Os passos pendentes mais próximos de cada pessoa.', [
        { isSwitch: true, l: 'Só atrasados', on: s.soAtras, st: s.soAtras ? 'Ligado' : 'Desligado', track: s.soAtras ? '#0B0B0C' : '#C9C9C5', knob: s.soAtras ? '21px' : '3px', go: () => this.setState({ soAtras: !s.soAtras }) },
        shownCards.length ? { isCards: true, cards: shownCards } : empty('Nenhum passo atrasado.')],
        { emptyBlocks: [empty('Nenhuma admissão com checklist ainda.')] })] };

// ---- auxiliares ----
const empty = (t, a, go) => ({ isEmpty: true, t, a: a || '', go });

const sec = (n, t, d, blocks, extra) => ({ n, t, d: d || '', health: false, blocks, emptyBlocks: null, ...(extra || {}) });

    const go = (k, x) => () => this.go(k, x);

    const SC = {};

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

const PILL = {
  perto: l => P(l, '#F4D56A', 'fill'), vencido: l => P(l, '#F7CDEA', 'sqo'), ok: l => P(l, '#C3D2F0', 'fill'),
  Aberto: P('Aberto', '#F4D56A', 'ring'), Fechado: P('Fechado', '#A9BFEA', 'sq'),
  Apto: P('Apto', '#C3D2F0', 'fill'), Inapto: P('Inapto', '#F7CDEA', 'sqo'),
  'Em aberto': P('Em aberto', '#F4D56A', 'ring'), Enviada: P('Enviada', '#C3D2F0', 'fill'),
  Pendente: P('Pendente', '#F4D56A', 'ring'), Feito: P('Feito', '#C3D2F0', 'fill'), Atrasado: P('Atrasado', '#F7CDEA', 'sqo'),
  Sugerida: P('Sugerida', '#F4D56A', 'ring'), Aceita: P('Aceita', '#C3D2F0', 'fill'), Dispensada: P('Dispensada', '#EDEDEA', 'dash'), Resolvida: P('Resolvida', '#A9BFEA', 'sq'),
};

const notice = (kind, t, d) => ({ isNotice: true, t, d: d || '', ...({
  info: { bg: '#FFFFFF', fg: '#0B0B0C', bd: 'inset 0 0 0 1px #DEDEDA', fw: '500', icon: 'info', role: 'note' },
  err: { bg: '#F7CDEA', fg: '#0B0B0C', bd: 'inset 0 0 0 2px #0B0B0C', fw: '700', icon: 'circle-alert', role: 'alert' },
  dark: { bg: '#0B0B0C', fg: '#FFFFFF', bd: 'none', fw: '700', icon: 'shield-alert', role: 'note' },
}[kind]) });

    const late = d => +d.split('/')[1] * 100 + +d.split('/')[0] < 1211;

    const doneN = STEPS.filter(x => s.steps[x[0]]).length;

    const lateN = STEPS.filter(x => stepSt(x) === 'Atrasado').length;

    const pending = STEPS.filter(x => !s.steps[x[0]]).sort((a, b) => a[2].localeCompare(b[2])).slice(0, 2).map(x => ({ t: x[1], prazo: 'até ' + x[2], p: PILL[stepSt(x)] }));

    const cur = SC[s.scr];

    const denied = !!cur.denied && s.est !== 'load';

    const showOff = (off || (s.scr === 'pessoa' && cur.off)) && !denied;

    const tabs = [['inicio', 'Início', 'house'], ['pessoas', 'Pessoas', 'users'], ['ponto', 'Ponto', 'clock'], ['aus', 'Ausências', 'calendar'], ['mais', 'Mais', 'ellipsis']].map(([k, l, icon]) => ({ l, icon, cur: k === tabAct ? 'page' : undefined, fg: k === tabAct ? '#0B0B0C' : '#8A8A8F', dot: k === tabAct ? '#38B6FF' : 'transparent',
      go: () => k === 'mais' ? this.setState({ sheet: true }) : k === 'pessoas' ? this.go('pessoa') : this.t(l + ' fica nas telas já aprovadas.') }));

    const health = { health: true, hint: AJUDA, hintIcon: 'lock' };

    const err = (k, m) => ({ [k]: m });
