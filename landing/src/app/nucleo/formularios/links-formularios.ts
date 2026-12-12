export type LinksFormularios = Readonly<{
  demonstracao: string;
  aviso: string;
}>;

const MARCADOR_PLACEHOLDER = 'SEU_ID';
const PADROES_GOOGLE_FORMS: readonly RegExp[] = [
  /^https:\/\/forms\.gle\/[\w-]+$/,
  /^https:\/\/docs\.google\.com\/forms\/\S+$/,
];

export function linkGoogleFormsValido(link: string): boolean {
  return (
    !link.includes(MARCADOR_PLACEHOLDER) &&
    PADROES_GOOGLE_FORMS.some((padrao) => padrao.test(link))
  );
}

/** Em produção, link inválido ou placeholder interrompe a criação (e o build). */
export function validarLinksFormularios(
  links: LinksFormularios,
  emProducao: boolean,
): LinksFormularios {
  if (!emProducao) return links;
  for (const [nome, link] of Object.entries(links)) {
    if (!linkGoogleFormsValido(link)) {
      throw new Error(
        `Link do Google Forms inválido ou ainda placeholder (${nome}): preencha src/environments/environment.ts`,
      );
    }
  }
  return links;
}
