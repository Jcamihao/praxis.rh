// Corpo dos e-mails ao candidato (mensageria M2). Texto puro, pt-BR, sem HTML: o link do
// candidato vive no front em /app/admissao/<token> (CONTRATO-R1, secao 6). A base vem de
// PRAXIS_RH_URL_APP; lida em tempo de chamada para o e2e poder apontar outro valor.
import { diaCivil } from '../comum/datas';

export const ASSUNTO_LINK = 'Documentos de admissao — Praxis.rh';
export const ASSUNTO_LEMBRETE = 'Documentos de admissao pendentes — Praxis.rh';

export function urlLinkCandidato(token: string): string {
  const base = (
    process.env.PRAXIS_RH_URL_APP ?? 'http://localhost:4200'
  ).replace(/\/+$/, '');
  return `${base}/app/admissao/${token}`;
}

function dataBrasil(data: Date): string {
  const [ano, mes, dia] = diaCivil(data).split('-');
  return `${dia}/${mes}/${ano}`;
}

export function corpoLink(p: {
  nome: string;
  cargo: string;
  token: string;
  expiraEm: Date;
}): string {
  return [
    `Olá, ${p.nome}!`,
    '',
    `Você foi convidado(a) a enviar os documentos de admissão para a vaga de ${p.cargo}.`,
    'Use o link abaixo (vale até ' + dataBrasil(p.expiraEm) + '):',
    '',
    urlLinkCandidato(p.token),
    '',
    'Praxis.rh',
  ].join('\n');
}

export function corpoLembrete(p: {
  nome: string;
  cargo: string;
  token: string;
  expiraEm: Date;
  pendentes: number;
}): string {
  return [
    `Olá, ${p.nome}!`,
    '',
    `Ainda faltam ${p.pendentes} documento(s) para concluir sua admissão na vaga de ${p.cargo}.`,
    'Envie pelo link (vale até ' + dataBrasil(p.expiraEm) + '):',
    '',
    urlLinkCandidato(p.token),
    '',
    'Praxis.rh',
  ].join('\n');
}
