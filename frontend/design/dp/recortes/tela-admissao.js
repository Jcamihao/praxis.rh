// Recorte da tela "admissao" de praxis.rh-DP.dc.html
// Modais incluídos: nenhum
// Definições auxiliares: note, empty, sec, sigKey, doneN, lateN, stepItems, SC, pgrSeal, hero, sections, PILL, notice, go, STEPS, stepSt, cur, denied, showOff, tabs, health, err

// ---- tela ----
    SC.admissao = {
      hero: { back: 'Admissões', backGo: () => this.t('Admissões fica nas telas já aprovadas.'), title: 'Patrícia Nunes', sub: 'Analista financeiro · Acme Pessoas Ltda · início em 14/12/2026' },
      sections: [
        sec('01', 'Detalhe', 'Telas já aprovadas.', [{ isGhost: true, t: 'Seções existentes do detalhe da admissão', d: 'Candidato, documentos e histórico continuam como estão. Este estudo mostra só onde entra o cartão novo.' }]),
        sec('02', 'Checklist de admissão', 'Criado quando a admissão foi concluída, em 10/12/2026.', [
          { isProgress: true, n: doneN, total: 5, pct: (doneN / 5 * 100) + '%', cap: lateN ? lateN + (lateN === 1 ? ' passo atrasado' : ' passos atrasados') : 'Nenhum atrasado' },
          { isSteps: true, items: stepItems },
          note('Prazos em dias úteis, contando feriados nacionais e os dias não úteis da conta.')],
          { emptyBlocks: [empty('O checklist aparece quando a admissão é concluída.')] }),
      ] };

    const pgrSeal = s.sig === 'corr' ? 'none' : sigKey;

// ---- auxiliares ----
const note = t => ({ isNote: true, t });

const empty = (t, a, go) => ({ isEmpty: true, t, a: a || '', go });

const sec = (n, t, d, blocks, extra) => ({ n, t, d: d || '', health: false, blocks, emptyBlocks: null, ...(extra || {}) });

    const sigKey = s.sig === 'race' ? 'none' : s.sig;

    const doneN = STEPS.filter(x => s.steps[x[0]]).length;

    const lateN = STEPS.filter(x => stepSt(x) === 'Atrasado').length;

    const stepItems = STEPS.map((x, i) => {
      const [k, t, d, resp, role] = x, st = stepSt(x), done = st === 'Feito';
      const canAct = admin || role === 'analista';
      return { t, prazo: 'até ' + d, resp, p: PILL[st], done, bt: i ? '1px solid #EDEDEA' : '0',
        cbg: done ? '#0B0B0C' : '#FFFFFF', cfg: '#FFFFFF', cbd: done ? 'none' : 'inset 0 0 0 1.5px #C9C9C5',
        canAct, reason: canAct ? '' : 'Só administradores marcam este passo.',
        al: done ? 'Desfazer' : 'Marcar como feito', abg: done ? 'transparent' : '#0B0B0C', afg: done ? '#0B0B0C' : '#FFFFFF', abd: done ? 'inset 0 0 0 1px #C9C9C5' : 'none',
        go: () => { this.setState({ steps: { ...s.steps, [k]: !done } }); this.t(done ? 'Passo desfeito.' : 'Passo marcado como feito.'); } };
    });

    const SC = {};

    const pgrSeal = s.sig === 'corr' ? 'none' : sigKey;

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

    const go = (k, x) => () => this.go(k, x);

    const STEPS = [
      ['aso', 'ASO admissional', '10/12', 'Analista', 'analista', 'no dia da conclusão'],
      ['contrato', 'Contrato assinado', '14/12', 'Administrador', 'admin', '+2 dias úteis'],
      ['cbo', 'Cadastro CBO/sindicato', '15/12', 'Analista', 'analista', '+3 dias úteis'],
      ['benef', 'Benefícios', '17/12', 'Administrador', 'admin', '+5 dias úteis'],
      ['gestor', 'Comunicação ao gestor', '10/12', 'Analista', 'analista', 'no dia da conclusão'],
    ];

    const stepSt = ([k, , d]) => s.steps[k] ? 'Feito' : late(d) ? 'Atrasado' : 'Pendente';

    const cur = SC[s.scr];

    const denied = !!cur.denied && s.est !== 'load';

    const showOff = (off || (s.scr === 'pessoa' && cur.off)) && !denied;

    const tabs = [['inicio', 'Início', 'house'], ['pessoas', 'Pessoas', 'users'], ['ponto', 'Ponto', 'clock'], ['aus', 'Ausências', 'calendar'], ['mais', 'Mais', 'ellipsis']].map(([k, l, icon]) => ({ l, icon, cur: k === tabAct ? 'page' : undefined, fg: k === tabAct ? '#0B0B0C' : '#8A8A8F', dot: k === tabAct ? '#38B6FF' : 'transparent',
      go: () => k === 'mais' ? this.setState({ sheet: true }) : k === 'pessoas' ? this.go('pessoa') : this.t(l + ' fica nas telas já aprovadas.') }));

    const health = { health: true, hint: AJUDA, hintIcon: 'lock' };

    const err = (k, m) => ({ [k]: m });
