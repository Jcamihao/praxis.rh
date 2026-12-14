// Recorte da tela "lemb" de praxis.rh-DP.dc.html
// Modais incluídos: nenhum
// Definições auxiliares: empty, sec, tela, remCards, SC, hero, sections, who, SCR, PILL, notice, go, catSent, win, REMS, novoAso, cur, denied, showOff, tabs, health, err

// ---- tela ----
    SC.lemb = {
      hero: { title: 'Lembretes', sub: 'Pendências do DP, junto dos lembretes que você já tem.' },
      sections: [sec('01', 'Do DP', 'Cada cartão leva à tela onde a pendência se resolve.', [{ isReminders: true, cards: remCards }], { emptyBlocks: [empty('Nenhuma pendência do DP.')] })] };

// ---- auxiliares ----
const empty = (t, a, go) => ({ isEmpty: true, t, a: a || '', go });

const sec = (n, t, d, blocks, extra) => ({ n, t, d: d || '', health: false, blocks, emptyBlocks: null, ...(extra || {}) });

    const tela = q && q.get('tela');
    return {
      scr: SCR.some(x => x[0] === tela) ? tela : 'painel', perfil: q && q.get('perfil') === 'analista' ? 'analista' : 'admin',
      dev: 'desk', est: 'ok', sig: 'none', dpOn: true, folhaOn: true,
      modal: null, mctx: {}, f: {}, ferr: {}, merr: '', merrD: '', raced: false,
      toast: '', navOpen: null, sheet: false,
      win: 30, aTab: 'todos', aPes: 'Todas', asoTipo: 'Todos', asoWin: 0, catTab: 'aberto', soAtras: false,
      steps: { aso: false, contrato: false, cbo: false, benef: false, gestor: true },
      rem: ['Resolvida', 'Sugerida', 'Sugerida', 'Sugerida', 'Sugerida', 'Aceita', 'Sugerida', 'Dispensada'],
      catSent: {}, afFim: '18/12/2026', afEnc: false, prorr: [], anexo: true, novos: [], ovr: [{ e: 'Padaria Trigo Bom Ltda.', r: 'Periódico exposto', d: '01/09/2026' }],
    };
  })();

    const remCards = REMS.map(([kind, icon, w, what, when, openL, dest], i) => { const st = s.rem[i];
      const setSt = v => () => { const r = s.rem.slice(); r[i] = v; this.setState({ rem: r }); this.t(v === 'Aceita' ? 'Lembrete aceito.' : 'Lembrete dispensado.'); };
      return { kind, icon, who: w, what, when, p: PILL[st], op: '1', hasActs: st !== 'Resolvida', openL,
        open: dest === 'novoAso' ? () => this.open('aso', { p: w, tipo: 'Retorno ao trabalho', data: '', res: 'Apto', em: '', obs: '' }) : dest === 'toastAus' ? () => this.t('Ausências fica nas telas já aprovadas.') : go(dest),
        canAccept: st === 'Sugerida' || st === 'Dispensada', canDismiss: st === 'Sugerida' || st === 'Aceita', accept: setSt('Aceita'), dismiss: setSt('Dispensada') }; });

    const SC = {};

    const hero = { back: '', acts: [], stats: [], tabs: [], health: false, ...cur.hero };
    if (denied || showOff || s.est === 'err') { hero.acts = []; }
    if (s.est === 'err' && cur.errT) { hero.title = hero.back; hero.sub = ''; hero.health = false; }
    hero.stats = (s.est === 'empty' && cur.zero ? hero.stats.map(x => ({ ...x, v: '0' })) : hero.stats).map(x => ({ ...x, c: x.accent && x.v !== '0' ? '#38B6FF' : '#FFFFFF' }));
    hero.tabs = hero.tabs.map(t => ({ ...t, fg: t.on ? '#FFFFFF' : '#8A8A8F', bar: t.on ? '#38B6FF' : 'transparent' }));

    let sections = cur.sections;
    if (s.est === 'empty') sections = sections.map(x => ({ ...x, blocks: x.emptyBlocks || x.blocks }));
    if (showOff) sections = [sec('', 'DP desligado', '', [notice('info', 'O DP não está ligado nesta conta.', 'Fale com a gente para ligar o módulo.')])];
    sections = sections.map((x, i) => ({ ...x, bt: i ? '1px solid #DEDEDA' : '0' }));

const who = n => { const p = PEOPLE[n]; return { t: n, ini: p[0], av: p[1], s: p[2] + ' · ' + p[3] }; };

const SCR = [['painel','DP1 Painel'],['afast','DP2 Afastamentos'],['afastDet','DP2 Detalhe'],['aso','DP3 ASO'],['asoDet','DP3 Detalhe'],['cat','DP4 CAT'],['check','DP5 Checklists'],['admissao','DP5 Admissão'],['pgr','DP6 PGR'],['pgrDet','DP6 Detalhe'],['lemb','DP7 Lembretes'],['per','DP8 Periodicidade'],['pessoa','Pessoa · Saúde'],['notas','Notas']];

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

    const catSent = k => k === 'b' || !!s.catSent[k];

    const win = s.win;

    const REMS = [
      ['Documento vencendo', 'file-clock', 'Henrique Alves', 'A CNH cadastrada na pasta vence em breve.', 'Até 18/12/2026', 'Ver pessoa', 'pessoa'],
      ['Atestados somam mais de 15 dias em 60', 'calendar-range', 'Isabela Rocha', 'As ausências com atestado somam 17 dias nos últimos 60.', 'Desde 12/10/2026', 'Ver afastamentos', 'afast'],
      ['Prazo de afastamento perto', 'timer', 'Bruno Carvalho', 'Prazo de concessão acima de 15 dias.', 'Até 16/12/2026', 'Ver afastamento', 'afastDet'],
      ['Passo do checklist vencido', 'list-checks', 'Patrícia Nunes', 'O passo ASO admissional passou do prazo.', 'Era até 10/12/2026', 'Ver checklist', 'admissao'],
      ['ASO vencendo', 'file-check', 'Felipe Souza', 'O ASO periódico vence em 5 dias.', 'Até 16/12/2026', 'Ver ASO', 'asoDet'],
      ['ASO de retorno pendente', 'file-plus', 'Camila Duarte', 'Voltou ao trabalho e ainda não tem ASO de retorno.', 'Desde 06/11/2026', 'Registrar ASO', 'novoAso'],
      ['Prazo da CAT perto', 'file-warning', 'Felipe Souza', 'A CAT ainda não foi marcada como enviada.', 'Até 14/12/2026', 'Ver CAT', 'cat'],
      ['Ausência dentro de férias', 'calendar-x', 'Diego Martins', 'Há uma ausência registrada dentro das férias de 09/12 a 18/12.', '15/12/2026', 'Ver ausências', 'toastAus'],
    ];

    const novoAso = () => this.open('aso', { p: 'Otávio Lima', tipo: 'Admissional', data: '', res: 'Apto', em: '', obs: '' });

    const cur = SC[s.scr];

    const denied = !!cur.denied && s.est !== 'load';

    const showOff = (off || (s.scr === 'pessoa' && cur.off)) && !denied;

    const tabs = [['inicio', 'Início', 'house'], ['pessoas', 'Pessoas', 'users'], ['ponto', 'Ponto', 'clock'], ['aus', 'Ausências', 'calendar'], ['mais', 'Mais', 'ellipsis']].map(([k, l, icon]) => ({ l, icon, cur: k === tabAct ? 'page' : undefined, fg: k === tabAct ? '#0B0B0C' : '#8A8A8F', dot: k === tabAct ? '#38B6FF' : 'transparent',
      go: () => k === 'mais' ? this.setState({ sheet: true }) : k === 'pessoas' ? this.go('pessoa') : this.t(l + ' fica nas telas já aprovadas.') }));

    const health = { health: true, hint: AJUDA, hintIcon: 'lock' };

    const err = (k, m) => ({ [k]: m });
