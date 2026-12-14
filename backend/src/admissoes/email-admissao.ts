// Corpo dos e-mails ao candidato (mensageria M2). Texto com convencao minima, pt-BR: o link do
// candidato vive no front em /admissao/<token> (CONTRATO-R1, secao 6). A base vem de
// PRAXIS_RH_URL_APP; lida em tempo de chamada para o e2e poder apontar outro valor.
import { diaCivil } from '../comum/datas';

export const ASSUNTO_LINK = 'Documentos de admissão: Praxis RH';
export const ASSUNTO_LEMBRETE = 'Documentos de admissão pendentes: Praxis RH';

export function urlLinkCandidato(token: string): string {
  const base = (
    process.env.PRAXIS_RH_URL_APP ?? 'http://localhost:4200'
  ).replace(/\/+$/, '');
  return `${base}/admissao/${token}`;
}

function dataBrasil(data: Date): string {
  const [ano, mes, dia] = diaCivil(data).split('-');
  return `${dia}/${mes}/${ano}`;
}

// Convencao do corpo: ver mensageria/corpo-email.ts.
function montarCorpo(p: {
  titulo: string;
  nome: string;
  paragrafo: string;
  token: string;
  expiraEm: Date;
}): string {
  return [
    `# ${p.titulo}`,
    `Olá, ${p.nome}!`,
    p.paragrafo,
    `[botao:Enviar documentos] ${urlLinkCandidato(p.token)}`,
    `> O link vale até ${dataBrasil(p.expiraEm)}. Se você não esperava esta mensagem, pode ignorá-la.`,
  ].join('\n\n');
}

export function corpoLink(p: {
  nome: string;
  cargo: string;
  token: string;
  expiraEm: Date;
}): string {
  return montarCorpo({
    ...p,
    titulo: 'Envie seus documentos de admissão',
    paragrafo: `Você foi convidado(a) para a vaga de ${p.cargo}. Envie os documentos pelo link seguro abaixo, direto do celular ou do computador.`,
  });
}

export function corpoLembrete(p: {
  nome: string;
  cargo: string;
  token: string;
  expiraEm: Date;
  pendentes: number;
}): string {
  return montarCorpo({
    ...p,
    titulo: 'Faltam poucos documentos',
    paragrafo: `Ainda faltam ${p.pendentes} documento(s) para concluir sua admissão na vaga de ${p.cargo}. Leva só alguns minutos pelo link seguro abaixo.`,
  });
}
