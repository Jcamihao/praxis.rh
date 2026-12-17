/** Perfil fiscal da empresa (CONTRATO-R1 §5.6; PUT /empresas/:id/perfil-contabil). Vazio limpa o campo (null). */
export type RegimeTributario = 'SIMPLES' | 'OUTRO';
export type GrauRisco = 1 | 2 | 3;

export type PerfilContabil = {
  regimeTributario: RegimeTributario | null;
  grauRisco: GrauRisco | null;
  fap: string | null;
  convencaoPadraoId: string | null;
};

/** Corpo do PUT: os quatro campos sempre enviados; null limpa o valor. */
export type CorpoPerfilContabil = PerfilContabil;

export type FormularioPerfilFiscal = {
  regimeTributario: string;
  grauRisco: string;
  fap: string;
  convencaoPadraoId: string;
};

export const REGIMES_OPCOES: readonly {
  valor: RegimeTributario;
  rotulo: string;
}[] = [
  { valor: 'SIMPLES', rotulo: 'Simples Nacional' },
  { valor: 'OUTRO', rotulo: 'Outro' },
];

/** Limite real do backend (GRAU_RISCO_MAXIMO = 3). O design mostra grau 4, que o servidor recusa: fora da tela. */
export const GRAUS_RISCO_OPCOES: readonly GrauRisco[] = [1, 2, 3];

const FAP_FORMATO = /^\d{1,2}(\.\d{1,4})?$/;
const FAP_MINIMO = 0.5;
const FAP_MAXIMO = 2;

export const MENSAGEM_FAP =
  'Use um número entre 0,5 e 2,0, com até 4 casas decimais.';

/** Perfil lido do servidor (GET /empresas/:id) para o formulário, sem alterar o valor do FAP. */
export function formularioDoPerfil(
  perfil:
    | {
        regimeTributario: string | null;
        grauRisco: number | null;
        fap: string | null;
        convencaoPadraoId: string | null;
      }
    | null
    | undefined,
): FormularioPerfilFiscal {
  return {
    regimeTributario: perfil?.regimeTributario ?? '',
    grauRisco: perfil?.grauRisco ? String(perfil.grauRisco) : '',
    fap: perfil?.fap ?? '',
    convencaoPadraoId: perfil?.convencaoPadraoId ?? '',
  };
}

/** Confere o FAP só no formato e na faixa. Vazio é válido (limpa). */
export function fapValido(texto: string): boolean {
  const limpo = texto.trim();
  if (limpo === '') return true;
  if (!FAP_FORMATO.test(limpo)) return false;
  const valor = Number(limpo);
  return valor >= FAP_MINIMO && valor <= FAP_MAXIMO;
}

export function validarPerfilFiscal(
  formulario: FormularioPerfilFiscal,
): string | null {
  return fapValido(formulario.fap) ? null : MENSAGEM_FAP;
}

/** Monta o corpo do PUT: vazio vira null; grau é número; FAP sai como texto com ponto. */
export function corpoDoFormulario(
  formulario: FormularioPerfilFiscal,
): CorpoPerfilContabil {
  const fap = formulario.fap.trim();
  const grau = Number(formulario.grauRisco);
  return {
    regimeTributario:
      formulario.regimeTributario === 'SIMPLES' ||
      formulario.regimeTributario === 'OUTRO'
        ? formulario.regimeTributario
        : null,
    grauRisco:
      formulario.grauRisco !== '' &&
      GRAUS_RISCO_OPCOES.includes(grau as GrauRisco)
        ? (grau as GrauRisco)
        : null,
    fap: fap === '' ? null : fap,
    convencaoPadraoId: formulario.convencaoPadraoId || null,
  };
}
