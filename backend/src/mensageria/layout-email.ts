// Layout HTML reutilizavel dos e-mails (puro, sem Nest, sem I/O). Tabelas + CSS inline para
// Gmail/Outlook/Apple Mail. Todo texto dinamico e escapado; so URLs http(s) viram link.
import { EMAIL_CONTATO, SITE_APP, SITE_PRAXIS } from './constantes-email';

export type ConteudoEmail = {
  preheader: string;
  titulo: string;
  saudacao?: string;
  paragrafos: string[];
  botao?: { rotulo: string; url: string };
  nota?: string;
  urlBase: string;
};

export type EmailRenderizado = { html: string; texto: string };

const COR = {
  preto: '#0B0B0C',
  tinta: '#1A1A1C',
  azul: '#38B6FF',
  pagina: '#F4F4F2',
  linha: '#DEDEDA',
  cinza: '#55555A',
};
const FONTE_TITULO =
  "'Red Hat Display','Helvetica Neue',Helvetica,Arial,sans-serif";
const FONTE_TEXTO =
  "'Red Hat Text','Helvetica Neue',Helvetica,Arial,sans-serif";
// Cabecalho com o fundo preto embutido na imagem: sobrevive a inversao de cor do modo escuro.
const CABECALHO_LARGURA = 600;
const CABECALHO_ALTURA = 106;

export function escaparHtml(valor: string): string {
  return valor
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function urlSegura(url: string): string {
  let analisada: URL;
  try {
    analisada = new URL(url);
  } catch {
    throw new Error('url do botao invalida');
  }
  if (analisada.protocol !== 'https:' && analisada.protocol !== 'http:') {
    throw new Error('url do botao deve ser http ou https');
  }
  return analisada.href;
}

function comQuebras(texto: string): string {
  return escaparHtml(texto).replace(/\r?\n/g, '<br>');
}

function htmlParagrafo(texto: string): string {
  return `<p style="margin:0 0 16px;font-family:${FONTE_TEXTO};font-size:16px;line-height:1.6;color:${COR.tinta};">${comQuebras(texto)}</p>`;
}

function htmlBotao(rotulo: string, url: string): string {
  const href = escaparHtml(url);
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:12px 0 24px;"><tr><td align="center" bgcolor="${COR.azul}" style="background-color:${COR.azul};border-radius:999px;"><a href="${href}" target="_blank" style="display:inline-block;padding:16px 32px;font-family:${FONTE_TITULO};font-size:16px;font-weight:800;line-height:1.2;color:${COR.preto};text-decoration:none;border-radius:999px;">${escaparHtml(rotulo)}</a></td></tr></table>`;
}

function htmlNota(texto: string): string {
  return `<p style="margin:0 0 8px;font-family:${FONTE_TEXTO};font-size:14px;line-height:1.5;color:${COR.cinza};">${comQuebras(texto)}</p>`;
}

function htmlAssinatura(): string {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:24px;"><tr><td style="border-top:1px solid ${COR.linha};padding-top:20px;font-family:${FONTE_TEXTO};font-size:14px;line-height:1.6;color:${COR.cinza};"><strong style="font-family:${FONTE_TITULO};font-size:16px;font-weight:900;color:${COR.preto};">Equipe Praxis</strong><br><a href="https://${SITE_PRAXIS}" style="color:${COR.cinza};text-decoration:underline;">${SITE_PRAXIS}</a> &middot; <a href="mailto:${EMAIL_CONTATO}" style="color:${COR.cinza};text-decoration:underline;">${EMAIL_CONTATO}</a></td></tr></table>`;
}

function htmlCorpo(c: ConteudoEmail): string {
  const partes: string[] = [
    `<h1 class="ct" style="margin:0 0 20px;font-family:${FONTE_TITULO};font-size:28px;font-weight:900;line-height:1.15;letter-spacing:-0.02em;color:${COR.preto};">${escaparHtml(c.titulo)}</h1>`,
  ];
  if (c.saudacao) partes.push(htmlParagrafo(c.saudacao));
  partes.push(...c.paragrafos.map(htmlParagrafo));
  if (c.botao) partes.push(htmlBotao(c.botao.rotulo, urlSegura(c.botao.url)));
  if (c.nota) partes.push(htmlNota(c.nota));
  partes.push(htmlAssinatura());
  return partes.join('');
}

function htmlPagina(c: ConteudoEmail): string {
  const logo = escaparHtml(
    `${c.urlBase}/assets/img/email/cabecalho-praxis.png`,
  );
  return `<!DOCTYPE html>
<html lang="pt-BR" xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<title>${escaparHtml(c.titulo)}</title>
<style>@media only screen and (max-width:480px){.px{padding-left:20px!important;padding-right:20px!important;}.ct{font-size:24px!important;}}</style>
</head>
<body style="margin:0;padding:0;background-color:${COR.pagina};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:${COR.pagina};font-size:1px;line-height:1px;">${escaparHtml(c.preheader)}&#8204;&nbsp;&#8204;&nbsp;&#8204;&nbsp;&#8204;&nbsp;&#8204;&nbsp;&#8204;&nbsp;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${COR.pagina}" style="background-color:${COR.pagina};"><tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;">
<tr><td bgcolor="${COR.preto}" style="background-color:${COR.preto};padding:0;border-radius:20px 20px 0 0;"><a href="https://${SITE_PRAXIS}" target="_blank" style="text-decoration:none;"><img src="${logo}" width="${CABECALHO_LARGURA}" height="${CABECALHO_ALTURA}" alt="praxis.rh" style="display:block;border:0;outline:none;width:100%;max-width:${CABECALHO_LARGURA}px;height:auto;border-radius:20px 20px 0 0;color:#FFFFFF;font-family:${FONTE_TITULO};font-size:24px;font-weight:900;"></a></td></tr>
<tr><td height="4" bgcolor="${COR.azul}" style="background-color:${COR.azul};height:4px;line-height:4px;font-size:4px;">&nbsp;</td></tr>
<tr><td class="px" bgcolor="#FFFFFF" style="background-color:#FFFFFF;padding:36px 32px 32px;border-radius:0 0 20px 20px;">${htmlCorpo(c)}</td></tr>
<tr><td class="px" align="center" style="padding:20px 32px 8px;font-family:${FONTE_TEXTO};font-size:12px;line-height:1.5;color:${COR.cinza};">Você recebeu este e-mail porque seu contato foi informado em um processo do Praxis RH.<br>Praxis RH &middot; <a href="https://${SITE_APP}" style="color:${COR.cinza};text-decoration:underline;">${SITE_APP}</a></td></tr>
</table>
</td></tr></table>
</body>
</html>`;
}

function textoPuro(c: ConteudoEmail): string {
  const blocos = [c.titulo];
  if (c.saudacao) blocos.push(c.saudacao);
  blocos.push(...c.paragrafos);
  if (c.botao) blocos.push(`${c.botao.rotulo}: ${urlSegura(c.botao.url)}`);
  if (c.nota) blocos.push(c.nota);
  blocos.push(`Equipe Praxis\n${SITE_PRAXIS} · ${EMAIL_CONTATO}`);
  return `${blocos.join('\n\n')}\n`;
}

export function renderizarEmail(c: ConteudoEmail): EmailRenderizado {
  return { html: htmlPagina(c), texto: textoPuro(c) };
}
