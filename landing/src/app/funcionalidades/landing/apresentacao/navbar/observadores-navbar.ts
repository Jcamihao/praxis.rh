import { secaoAtivaPorTopo, type TopoDeSecao } from './secao-ativa';

const LIMITE_ROLAGEM_PX = 8;
const FRACAO_LINHA_SECAO_ATIVA = 0.35;
const TOLERANCIA_FIM_PX = 2;
const LARGURA_MENU_DESKTOP = '(min-width: 1040px)';

export type Desinscrever = () => void;

export function observarRolagem(
  janela: Window,
  aoMudar: (rolou: boolean) => void,
): Desinscrever {
  const avaliar = () => aoMudar(janela.scrollY > LIMITE_ROLAGEM_PX);
  avaliar();
  janela.addEventListener('scroll', avaliar, { passive: true });
  return () => janela.removeEventListener('scroll', avaliar);
}

function lerTopos(documento: Document, ids: readonly string[]): TopoDeSecao[] {
  const topos: TopoDeSecao[] = [];
  for (const id of ids) {
    const secao = documento.getElementById(id);
    if (secao) {
      topos.push({ id, topo: secao.getBoundingClientRect().top });
    }
  }
  return topos;
}

function lerLinhaDeReferencia(documento: Document, janela: Window): number {
  const alturaNavbar = documento.getElementById('topo-nav')?.offsetHeight ?? 0;
  const areaUtil = janela.innerHeight - alturaNavbar;
  return alturaNavbar + areaUtil * FRACAO_LINHA_SECAO_ATIVA;
}

function estaNoFimDaPagina(documento: Document, janela: Window): boolean {
  const raiz = documento.documentElement;
  return (
    janela.scrollY + janela.innerHeight >= raiz.scrollHeight - TOLERANCIA_FIM_PX
  );
}

export function observarSecaoAtiva(
  documento: Document,
  ids: readonly string[],
  aoMudar: (id: string | null) => void,
): Desinscrever {
  const janela = documento.defaultView;
  if (!janela) {
    return () => undefined;
  }
  let quadro: number | null = null;
  const avaliar = () => {
    quadro = null;
    aoMudar(
      secaoAtivaPorTopo(
        lerTopos(documento, ids),
        lerLinhaDeReferencia(documento, janela),
        estaNoFimDaPagina(documento, janela),
      ),
    );
  };
  const agendar = () => {
    quadro ??= janela.requestAnimationFrame(avaliar);
  };
  avaliar();
  janela.addEventListener('scroll', agendar, { passive: true });
  janela.addEventListener('resize', agendar);
  return () => {
    janela.removeEventListener('scroll', agendar);
    janela.removeEventListener('resize', agendar);
    if (quadro !== null) {
      janela.cancelAnimationFrame(quadro);
    }
  };
}

export function observarRedimensionamento(
  janela: Window,
  aoRedimensionar: () => void,
): Desinscrever {
  janela.addEventListener('resize', aoRedimensionar);
  return () => janela.removeEventListener('resize', aoRedimensionar);
}

export function observarLarguraDesktop(
  janela: Window,
  aoEntrar: () => void,
): Desinscrever {
  const consulta = janela.matchMedia(LARGURA_MENU_DESKTOP);
  const aoMudar = (evento: MediaQueryListEvent) => {
    if (evento.matches) {
      aoEntrar();
    }
  };
  consulta.addEventListener('change', aoMudar);
  return () => consulta.removeEventListener('change', aoMudar);
}

export function observarTeclaEsc(
  documento: Document,
  aoPressionar: () => void,
): Desinscrever {
  const aoTeclar = (evento: KeyboardEvent) => {
    if (evento.key === 'Escape') {
      aoPressionar();
    }
  };
  documento.addEventListener('keydown', aoTeclar);
  return () => documento.removeEventListener('keydown', aoTeclar);
}
