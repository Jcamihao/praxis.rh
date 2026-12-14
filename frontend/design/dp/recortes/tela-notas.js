// Recorte da tela "notas" de praxis.rh-DP.dc.html
// Modais incluídos: nenhum
// Definições auxiliares: urg, R, valida, sec, tela, chips, SC, L, hero, sections, SCR, VALIDA, PILL, note, notice, empty, go, catSent, win, cur, denied, showOff, tabs, health, err

// ---- tela ----
    SC.notas = {
      hero: { title: 'Notas', sub: 'Componentes novos e textos desta rodada.' },
      sections: [
        sec('01', 'Componentes novos propostos', 'O mínimo. Tudo o mais reaproveita o guia.', [{ isList: true, items: [
          L('Selo de assinatura', '4 estados (Assinado e íntegro, Sem assinatura, Alterado depois de assinar, Selo não conferido) e Corrigido para ASO. Sempre ícone mais texto. Variante da pílula de status, para caber em linhas de lista.'),
          L('Bloco de assinatura', 'Cartão com selo, linha de quem assinou, aviso rosa quando o servidor acusa problema e a ação Assinar ou o motivo. O mesmo bloco serve ao ASO e ao PGR. Leva o modal de conferência.'),
          L('Pílula de urgência de prazo', 'Perto (amarelo, ponto cheio), vencido (rosa, quadrado vazado), ok (azul, ponto cheio). Texto sempre diz os dias. Reaproveita a pílula pastel existente.'),
          L('Barra de progresso e linha de passo', 'Não havia progresso "n de total" nem linha com prazo, responsável, pílula e ação. Usada no cartão do Detalhe da admissão e na tela Checklists.'),
          L('Rótulo "Dado de saúde"', 'Variante da dica sensível (cadeado mais texto) em etiqueta de raio 6. Fica no título da seção ou do campo, nunca em notificação, e-mail, título de aba ou busca.'),
          L('Campo de data e hora', 'dd/mm/aaaa hh:mm com máscara, no estilo do campo de data. Só a CAT usa.'),
          L('Seletor de janela', 'Reaproveita os chips de escolha (30, 15 e 7 dias). Não é peça nova: só o uso.'),
          L('Cartão de checklist', 'Pessoa, progresso e os dois passos pendentes mais próximos. Combina avatar, barra e linha de passo; não cria estilo novo.'),
        ] }]),
        sec('02', 'Onde o DP entra', 'Telas existentes, sem redesenho.', [{ isList: true, items: [
          L('Moldura', 'Grupo "DP" na pílula, depois de Folha, só com o módulo ligado. Menu: Painel de saúde, Afastamentos, ASO, CAT, PGR (só administrador), Checklists, Periodicidade. No celular, o mesmo grupo na folha "Mais".'),
          L('Pessoa detalhe', 'Aba "Saúde e afastamentos" ao lado de Dados, Vínculos, Admissões ligadas e Folha.'),
          L('Início e Lembretes', 'Recebem os 8 tipos de pendência do DP como lembretes (DP7).'),
          L('Detalhe da admissão', 'Cartão "Checklist de admissão" depois das seções existentes (DP5).'),
          L('Papéis', 'Analista não vê PGR no menu; ao abrir por link, vê o estado "Só administradores". Assinar e criar alteração de periodicidade mostram o motivo em vez de botão desabilitado.'),
        ] }]),
        sec('03', 'Erros reais', 'Voltam do servidor; o texto não muda.', [{ isList: true, items: [
          ['Afastamento', 'Afastamento sobreposto. · Fim anterior ao início. · Afastamento aberto: feche para prorrogar. · Prorrogação começa antes do fim atual. · Prorrogação não avança o fim. · Afastamento já encerrado. · Afastamento em andamento. · Vínculo não encontrado. · Observação com conteúdo clínico.'],
          ['Entre módulos', 'Vínculo tem afastamento em andamento. · Período já coberto por afastamento.'],
          ['ASO', 'ASO não encontrado. · ASO corrigido não pode ser assinado. · Arquivo acima de 5 MB. · Arquivo vazio. · Tipo de arquivo não aceito. · Anexo não encontrado.'],
          ['Assinatura', 'Conteúdo mudou desde a leitura. · Conteúdo já assinado. · O conteúdo mudou depois da assinatura. · Não foi possível conferir o selo desta assinatura.'],
          ['CAT', 'CAT já enviada. · CAT não encontrada. · Natureza com conteúdo clínico.'],
          ['Checklist', 'Passo já concluído. · Passo não está concluído. · Passo não encontrado.'],
          ['PGR', 'PGR não encontrado. · Agentes com conteúdo clínico.'],
          ['Periodicidade', 'Override já existente.'],
        ].map(([k, v]) => L(k, v)) }]),
        sec('04', 'Textos a revisar', 'Provisórios; ficam em um só lugar para trocar.', [{ isList: true, items: [
          L('Aviso fixo de prazos', '"Prazos calculados por regras ainda em validação."'),
          L('Conflito com férias', '"Este período cruza as férias de Diego Martins (09/12/2026 a 18/12/2026)." / "Ajuste as férias em Ausências antes de registrar o afastamento."'),
          L('Módulo desligado', '"O DP não está ligado nesta conta." / "Fale com a gente para ligar o módulo."'),
          L('Vazios de lista', '"Nenhum afastamento registrado." · "Nenhum ASO registrado." · "Nenhuma CAT registrada." · "Nenhum PGR cadastrado." · "Nenhuma admissão com checklist ainda." · "Nenhuma pendência do DP." · "Nenhuma alteração por empresa." · "O checklist aparece quando a admissão é concluída."'),
          L('Vazios de filtro', '"Nenhum afastamento neste filtro." · "Nenhum ASO neste filtro." · "Nenhuma CAT em aberto." · "Nenhuma CAT enviada." · "Nenhum passo atrasado."'),
          L('Subtítulos e descrições', 'Todas as linhas cinza sob títulos de tela e de seção.'),
          L('Lembretes (DP7)', 'As frases de "o que" de cada cartão.'),
          L('Sem permissão', '"Só administradores veem o PGR." · "Peça a um administrador da conta se precisar consultar."'),
        ] }]),
        sec('05', 'Textos do pedido', 'Usados como vieram.', [{ isList: true, items: [
          L('Indicadores', '"ASO vencendo em 30 dias" · "ASO vencendo em 7 dias" · "Ativos sem ASO" · "Afastamentos abertos" · "CAT em aberto"'),
          L('Vazios do painel', '"Nenhum ASO vencendo nesta janela." · "Todos os ativos têm ASO." · "Nenhum prazo nos próximos dias."'),
          L('Ajuda nos campos', '"Não escreva diagnóstico, CID nem nome de doença. Descreva só o necessário."'),
          L('Prazos de afastamento', '"Concessão acima de 15 dias" · "Concessão até 15 dias" · "Soma de 60 dias" · "Nova doença dentro do prazo" · "Fim do afastamento"; cálculo: dia 16 da ocorrência, dia 15 do mês seguinte ou primeiro dia do evento.'),
          L('ASO', '"O registro anterior fica guardado e marcado como corrigido." · "Assinado por Nome em dd/mm/aaaa hh:mm" · "Conteúdo íntegro" · "Ainda sem assinatura." · "Ao assinar, você confirma que conferiu este conteúdo. Se ele mudar depois, a assinatura deixa de valer." · "Só administradores assinam."'),
          L('CAT', '"Envie até dd/mm/aaaa" · "Isto só registra que você já enviou a CAT. O praxis.rh não envia a CAT ao governo."'),
          L('PGR', '"Todos os cargos" · "Se este PGR já foi assinado, editar invalida a assinatura. Você poderá assinar de novo."'),
          L('Periodicidade', '"Periódico padrão" · "Periódico exposto" · "vale a partir da data informada, sem mudar ASOs antigos"'),
          L('Checklist', '"ASO admissional" · "Contrato assinado" · "Cadastro CBO/sindicato" · "Benefícios" · "Comunicação ao gestor" · "Marcar como feito" · "Desfazer" · "Só atrasados"'),
          L('Lembretes', '"Documento vencendo" · "Atestados somam mais de 15 dias em 60" · "Prazo de afastamento perto" · "Passo do checklist vencido" · "ASO vencendo" · "ASO de retorno pendente" · "Prazo da CAT perto" · "Ausência dentro de férias" · Sugerida, Aceita, Dispensada, Resolvida'),
        ] }]),
      ] };

// ---- auxiliares ----
const urg = dias => dias < 0 ? PILL.vencido('Vencido há ' + (-dias) + (dias === -1 ? ' dia' : ' dias')) : dias <= 7 ? PILL.perto('Faltam ' + dias + (dias === 1 ? ' dia' : ' dias')) : PILL.ok('Faltam ' + dias + ' dias');

const R = reason => ({ btn: false, reason });

const valida = () => note(VALIDA);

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

    const chips = (label, opts, cur, set) => ({ isChips: true, label, chips: opts.map(([v, l]) => ({ l, on: cur === v, ...chipStyle(cur === v), go: () => this.setState(set(v)) })) });

    const SC = {};

    const L = (k, v) => ({ k, v });

    const hero = { back: '', acts: [], stats: [], tabs: [], health: false, ...cur.hero };
    if (denied || showOff || s.est === 'err') { hero.acts = []; }
    if (s.est === 'err' && cur.errT) { hero.title = hero.back; hero.sub = ''; hero.health = false; }
    hero.stats = (s.est === 'empty' && cur.zero ? hero.stats.map(x => ({ ...x, v: '0' })) : hero.stats).map(x => ({ ...x, c: x.accent && x.v !== '0' ? '#38B6FF' : '#FFFFFF' }));
    hero.tabs = hero.tabs.map(t => ({ ...t, fg: t.on ? '#FFFFFF' : '#8A8A8F', bar: t.on ? '#38B6FF' : 'transparent' }));

    let sections = cur.sections;
    if (s.est === 'empty') sections = sections.map(x => ({ ...x, blocks: x.emptyBlocks || x.blocks }));
    if (showOff) sections = [sec('', 'DP desligado', '', [notice('info', 'O DP não está ligado nesta conta.', 'Fale com a gente para ligar o módulo.')])];
    sections = sections.map((x, i) => ({ ...x, bt: i ? '1px solid #DEDEDA' : '0' }));

const SCR = [['painel','DP1 Painel'],['afast','DP2 Afastamentos'],['afastDet','DP2 Detalhe'],['aso','DP3 ASO'],['asoDet','DP3 Detalhe'],['cat','DP4 CAT'],['check','DP5 Checklists'],['admissao','DP5 Admissão'],['pgr','DP6 PGR'],['pgrDet','DP6 Detalhe'],['lemb','DP7 Lembretes'],['per','DP8 Periodicidade'],['pessoa','Pessoa · Saúde'],['notas','Notas']];

const VALIDA = 'Prazos calculados por regras ainda em validação.';

const PILL = {
  perto: l => P(l, '#F4D56A', 'fill'), vencido: l => P(l, '#F7CDEA', 'sqo'), ok: l => P(l, '#C3D2F0', 'fill'),
  Aberto: P('Aberto', '#F4D56A', 'ring'), Fechado: P('Fechado', '#A9BFEA', 'sq'),
  Apto: P('Apto', '#C3D2F0', 'fill'), Inapto: P('Inapto', '#F7CDEA', 'sqo'),
  'Em aberto': P('Em aberto', '#F4D56A', 'ring'), Enviada: P('Enviada', '#C3D2F0', 'fill'),
  Pendente: P('Pendente', '#F4D56A', 'ring'), Feito: P('Feito', '#C3D2F0', 'fill'), Atrasado: P('Atrasado', '#F7CDEA', 'sqo'),
  Sugerida: P('Sugerida', '#F4D56A', 'ring'), Aceita: P('Aceita', '#C3D2F0', 'fill'), Dispensada: P('Dispensada', '#EDEDEA', 'dash'), Resolvida: P('Resolvida', '#A9BFEA', 'sq'),
};

const note = t => ({ isNote: true, t });

const notice = (kind, t, d) => ({ isNotice: true, t, d: d || '', ...({
  info: { bg: '#FFFFFF', fg: '#0B0B0C', bd: 'inset 0 0 0 1px #DEDEDA', fw: '500', icon: 'info', role: 'note' },
  err: { bg: '#F7CDEA', fg: '#0B0B0C', bd: 'inset 0 0 0 2px #0B0B0C', fw: '700', icon: 'circle-alert', role: 'alert' },
  dark: { bg: '#0B0B0C', fg: '#FFFFFF', bd: 'none', fw: '700', icon: 'shield-alert', role: 'note' },
}[kind]) });

const empty = (t, a, go) => ({ isEmpty: true, t, a: a || '', go });

    const go = (k, x) => () => this.go(k, x);

    const catSent = k => k === 'b' || !!s.catSent[k];

    const win = s.win;

    const cur = SC[s.scr];

    const denied = !!cur.denied && s.est !== 'load';

    const showOff = (off || (s.scr === 'pessoa' && cur.off)) && !denied;

    const tabs = [['inicio', 'Início', 'house'], ['pessoas', 'Pessoas', 'users'], ['ponto', 'Ponto', 'clock'], ['aus', 'Ausências', 'calendar'], ['mais', 'Mais', 'ellipsis']].map(([k, l, icon]) => ({ l, icon, cur: k === tabAct ? 'page' : undefined, fg: k === tabAct ? '#0B0B0C' : '#8A8A8F', dot: k === tabAct ? '#38B6FF' : 'transparent',
      go: () => k === 'mais' ? this.setState({ sheet: true }) : k === 'pessoas' ? this.go('pessoa') : this.t(l + ' fica nas telas já aprovadas.') }));

    const health = { health: true, hint: AJUDA, hintIcon: 'lock' };

    const err = (k, m) => ({ [k]: m });
