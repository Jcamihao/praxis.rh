const LIMITE_ROLAGEM_PX = 8;
const MARGEM_SECAO_ATIVA = '-40% 0px -55% 0px';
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

export function observarSecaoAtiva(
  documento: Document,
  ids: readonly string[],
  aoMudar: (id: string) => void,
): Desinscrever {
  const janela = documento.defaultView;
  if (!janela || !('IntersectionObserver' in janela)) {
    return () => undefined;
  }
  const observador = new janela.IntersectionObserver(
    (entradas) => {
      for (const entrada of entradas) {
        if (entrada.isIntersecting) {
          aoMudar(entrada.target.id);
        }
      }
    },
    { rootMargin: MARGEM_SECAO_ATIVA },
  );
  for (const id of ids) {
    const secao = documento.getElementById(id);
    if (secao) {
      observador.observe(secao);
    }
  }
  return () => observador.disconnect();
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
