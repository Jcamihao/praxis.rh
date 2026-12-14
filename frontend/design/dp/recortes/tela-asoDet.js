// Recorte da tela "asoDet" de praxis.rh-DP.dc.html
// Modais incluídos: anexo
// Definições auxiliares: PILL, vence, B, valida, empty, kv, btns, sec, go, sigBlock, SC, asoDetActs, hero, sections, health, md_, cancel, errT, VALIDA, AJUDA, SEAL, seal, R, note, notice, sigKey, cur, denied, showOff, tabs, err

// ---- tela ----
    SC.asoDet = {
      hero: { back: 'ASO', backGo: go('aso'), title: 'Felipe Souza', sub: 'ASO periódico · realizado em 16/12/2025', acts: asoDetActs },
      errT: 'ASO não encontrado.',
      sections: [
        sec('01', 'Resultado', '', [kv([{ k: 'Tipo', v: 'Periódico' }, { k: 'Realizado em', v: '16/12/2025' }, { k: 'Validade', v: '16/12/2026', p: vence(5) }, { k: 'Resultado', v: '', p: PILL.Apto }, { k: 'Emissor', v: 'Dra. Paula Menezes · CRM-SP 123456' }, { k: 'Observação', v: 'Sem restrição para a função.' }]), valida()], { health: true }),
        sec('02', 'Anexo', 'PDF ou imagem, até 5 MB.', [
          ...(s.anexo ? [{ isFile: true, name: 'aso-periodico-felipe.pdf', meta: 'PDF · 412 KB · anexado em 17/12/2025', dl: () => this.t('Anexo baixado.') }] : [empty('Nenhum anexo.')]),
          btns([B(s.anexo ? 'Trocar anexo' : 'Anexar arquivo', 'secondary', () => this.open('anexo', { file: '' }), 'paperclip')])]),
        sec('03', 'Assinatura', 'Estado conferido pelo servidor.', [sigBlock('aso')]),
      ] };

// ---- modal: anexo ----
    } else if (s.modal === 'anexo') {
      const FILES = [['aso-periodico-felipe.pdf', '412 KB', ''], ['scan-aso.pdf', '7,8 MB', 'Arquivo acima de 5 MB.'], ['aso.pdf', '0 KB', 'Arquivo vazio.'], ['aso.docx', '96 KB', 'Tipo de arquivo não aceito.']];
      md_ = { title: 'Anexar arquivo', intro: 'PDF ou imagem, até 5 MB. O novo anexo substitui o atual.',
        fields: [{ ...fld('file', 'Arquivo', 'files'), opts: FILES.map(([n, size, er]) => ({ l: n, size, ...chipStyle(false), bg: F.file === n ? '#F4F4F2' : '#FFFFFF', bd: F.file === n ? 'inset 0 0 0 2px #0B0B0C' : 'inset 0 0 0 1px #C9C9C5', go: () => this.setState({ f: { file: n }, merr: er, merrD: '' }) })) }],
        btns: [cancel, B('Salvar anexo', 'primary', () => { if (!F.file) return this.setState({ merr: 'Escolha um arquivo.' }); if (s.merr) return; this.setState({ modal: null, anexo: true }); this.t('Anexo salvo.'); })] };

// ---- auxiliares ----
const PILL = {
  perto: l => P(l, '#F4D56A', 'fill'), vencido: l => P(l, '#F7CDEA', 'sqo'), ok: l => P(l, '#C3D2F0', 'fill'),
  Aberto: P('Aberto', '#F4D56A', 'ring'), Fechado: P('Fechado', '#A9BFEA', 'sq'),
  Apto: P('Apto', '#C3D2F0', 'fill'), Inapto: P('Inapto', '#F7CDEA', 'sqo'),
  'Em aberto': P('Em aberto', '#F4D56A', 'ring'), Enviada: P('Enviada', '#C3D2F0', 'fill'),
  Pendente: P('Pendente', '#F4D56A', 'ring'), Feito: P('Feito', '#C3D2F0', 'fill'), Atrasado: P('Atrasado', '#F7CDEA', 'sqo'),
  Sugerida: P('Sugerida', '#F4D56A', 'ring'), Aceita: P('Aceita', '#C3D2F0', 'fill'), Dispensada: P('Dispensada', '#EDEDEA', 'dash'), Resolvida: P('Resolvida', '#A9BFEA', 'sq'),
};

const vence = dias => dias < 0 ? PILL.vencido('Vencido') : dias <= 7 ? PILL.perto('Vence em ' + dias + (dias === 1 ? ' dia' : ' dias')) : PILL.ok('Vence em ' + dias + ' dias');

const B = (l, kind, go, icon) => ({ btn: true, l, go, icon: icon || '', ...({
  primary: { bg: '#38B6FF', fg: '#0B0B0C', bd: 'none', fw: '700' },
  secondary: { bg: 'transparent', fg: '#0B0B0C', bd: 'inset 0 0 0 1px #C9C9C5', fw: '500' },
  dark: { bg: '#0B0B0C', fg: '#FFFFFF', bd: 'none', fw: '700' },
  heroSec: { bg: 'transparent', fg: '#FFFFFF', bd: 'inset 0 0 0 1px #55555A', fw: '500' },
}[kind]) });

const valida = () => note(VALIDA);

const empty = (t, a, go) => ({ isEmpty: true, t, a: a || '', go });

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

    const asoDetActs = s.sig === 'corr' ? [R('Este registro já foi corrigido.')] : [B('Corrigir ASO', 'heroSec', () => this.open('aso', { p: 'Felipe Souza', tipo: 'Periódico', data: '16/12/2025', res: 'Apto', em: 'Dra. Paula Menezes · CRM-SP 123456', obs: 'Sem restrição para a função.' }, { corr: true }), 'history')];

    const hero = { back: '', acts: [], stats: [], tabs: [], health: false, ...cur.hero };
    if (denied || showOff || s.est === 'err') { hero.acts = []; }
    if (s.est === 'err' && cur.errT) { hero.title = hero.back; hero.sub = ''; hero.health = false; }
    hero.stats = (s.est === 'empty' && cur.zero ? hero.stats.map(x => ({ ...x, v: '0' })) : hero.stats).map(x => ({ ...x, c: x.accent && x.v !== '0' ? '#38B6FF' : '#FFFFFF' }));
    hero.tabs = hero.tabs.map(t => ({ ...t, fg: t.on ? '#FFFFFF' : '#8A8A8F', bar: t.on ? '#38B6FF' : 'transparent' }));

    let sections = cur.sections;
    if (s.est === 'empty') sections = sections.map(x => ({ ...x, blocks: x.emptyBlocks || x.blocks }));
    if (showOff) sections = [sec('', 'DP desligado', '', [notice('info', 'O DP não está ligado nesta conta.', 'Fale com a gente para ligar o módulo.')])];
    sections = sections.map((x, i) => ({ ...x, bt: i ? '1px solid #DEDEDA' : '0' }));

    const health = { health: true, hint: AJUDA, hintIcon: 'lock' };

    let md_ = null;

    const cancel = B('Cancelar', 'secondary', () => this.close());

    const errT = { t: cur.errT || 'Não foi possível carregar esta página.', d: cur.errT ? 'Confira o link ou volte para a lista.' : 'A conexão falhou ou o servidor não respondeu.' };

const VALIDA = 'Prazos calculados por regras ainda em validação.';

const AJUDA = 'Não escreva diagnóstico, CID nem nome de doença. Descreva só o necessário.';

const SEAL = {
  ok: { icon: 'badge-check', l: 'Assinado', bg: '#C3D2F0', bd: 'none' },
  none: { icon: 'pen-line', l: 'Sem assinatura', bg: '#FFFFFF', bd: 'inset 0 0 0 1px #C9C9C5' },
  alt: { icon: 'file-warning', l: 'Alterado depois de assinar', bg: '#F7CDEA', bd: 'none' },
  inv: { icon: 'shield-alert', l: 'Selo não conferido', bg: '#F7CDEA', bd: 'none' },
  corr: { icon: 'history', l: 'Corrigido', bg: '#EDEDEA', bd: 'none' },
};

const seal = k => ({ ...SEAL[k], dot: false });

const R = reason => ({ btn: false, reason });

const note = t => ({ isNote: true, t });

const notice = (kind, t, d) => ({ isNotice: true, t, d: d || '', ...({
  info: { bg: '#FFFFFF', fg: '#0B0B0C', bd: 'inset 0 0 0 1px #DEDEDA', fw: '500', icon: 'info', role: 'note' },
  err: { bg: '#F7CDEA', fg: '#0B0B0C', bd: 'inset 0 0 0 2px #0B0B0C', fw: '700', icon: 'circle-alert', role: 'alert' },
  dark: { bg: '#0B0B0C', fg: '#FFFFFF', bd: 'none', fw: '700', icon: 'shield-alert', role: 'note' },
}[kind]) });

    const sigKey = s.sig === 'race' ? 'none' : s.sig;

    const cur = SC[s.scr];

    const denied = !!cur.denied && s.est !== 'load';

    const showOff = (off || (s.scr === 'pessoa' && cur.off)) && !denied;

    const tabs = [['inicio', 'Início', 'house'], ['pessoas', 'Pessoas', 'users'], ['ponto', 'Ponto', 'clock'], ['aus', 'Ausências', 'calendar'], ['mais', 'Mais', 'ellipsis']].map(([k, l, icon]) => ({ l, icon, cur: k === tabAct ? 'page' : undefined, fg: k === tabAct ? '#0B0B0C' : '#8A8A8F', dot: k === tabAct ? '#38B6FF' : 'transparent',
      go: () => k === 'mais' ? this.setState({ sheet: true }) : k === 'pessoas' ? this.go('pessoa') : this.t(l + ' fica nas telas já aprovadas.') }));

    const err = (k, m) => ({ [k]: m });
