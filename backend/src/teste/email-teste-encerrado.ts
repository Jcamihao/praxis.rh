import { EMAIL_CONTATO } from '../mensageria/constantes-email';

export const ASSUNTO_TESTE_ENCERRADO = 'Seu teste grátis do praxis.rh terminou';

const limparLinha = (texto: string): string =>
  texto.replace(/\s+/g, ' ').trim();

// Link da pesquisa vem do ambiente e so vale se for https (qualquer outra coisa e ignorada).
export function urlPesquisaDoEnv(env: NodeJS.ProcessEnv): string | undefined {
  const url = env.PRAXIS_RH_URL_PESQUISA_TESTE?.trim();
  return url && /^https:\/\/\S+$/.test(url) ? url : undefined;
}

// Texto do aviso ao ADMIN com o teste encerrado (corpo no formato de corpo-email.ts). Funcao pura.
export function montarEmailTesteEncerrado(dados: {
  nome: string;
  urlPesquisa?: string;
  emailContato?: string;
}): { assunto: string; corpo: string } {
  const contato = dados.emailContato ?? EMAIL_CONTATO;
  const linhas = [
    `# ${ASSUNTO_TESTE_ENCERRADO}`,
    `Olá, ${limparLinha(dados.nome)}!`,
    'O seu teste grátis do plano Essencial terminou e o acesso ao praxis.rh está bloqueado.',
    'Os dados da sua empresa ficam guardados por 30 dias.',
    `Para continuar, responda este e-mail ou escreva para ${contato}.`,
  ];
  if (dados.urlPesquisa) {
    linhas.push(
      `Se puder, responda uma pesquisa rápida (leva poucos minutos): ${dados.urlPesquisa}`,
    );
  }
  return { assunto: ASSUNTO_TESTE_ENCERRADO, corpo: linhas.join('\n\n') };
}
