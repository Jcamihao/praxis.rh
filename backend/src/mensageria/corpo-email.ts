// Convencao do corpo guardado (texto): blocos separados por linha em branco; "# t" = titulo;
// "[botao:Rotulo] https://url" sozinho = botao; "> t" = nota; o resto = paragrafo (texto antigo ok).
import type { ConteudoEmail } from './layout-email';

const BOTAO = /^\[botao:([^\]]+)\]\s+(\S+)$/;
const TITULO_PADRAO = 'Praxis RH';
const TAMANHO_PREHEADER = 110;

type Corpo = Omit<ConteudoEmail, 'urlBase' | 'preheader' | 'titulo'> & {
  titulo?: string;
};

function aplicarBloco(corpo: Corpo, bloco: string): void {
  if (bloco.startsWith('# ') && corpo.titulo === undefined) {
    corpo.titulo = bloco.slice(2).trim();
    return;
  }
  const botao = BOTAO.exec(bloco);
  if (botao && !corpo.botao) {
    corpo.botao = { rotulo: botao[1].trim(), url: botao[2] };
    return;
  }
  if (bloco.startsWith('> ') && corpo.nota === undefined) {
    corpo.nota = bloco
      .split('\n')
      .map((linha) => linha.replace(/^>\s?/, ''))
      .join('\n');
    return;
  }
  corpo.paragrafos.push(bloco);
}

function preheaderDe(corpo: Corpo, titulo: string): string {
  const base = corpo.paragrafos[1] ?? corpo.paragrafos[0] ?? titulo;
  const linha = base.replace(/\s+/g, ' ');
  return linha.length > TAMANHO_PREHEADER
    ? `${linha.slice(0, TAMANHO_PREHEADER - 1)}…`
    : linha;
}

export function interpretarCorpo(
  texto: string,
  assunto: string,
  urlBase: string,
): ConteudoEmail {
  const corpo: Corpo = { paragrafos: [] };
  texto
    .replace(/\r\n/g, '\n')
    .split(/\n[ \t]*\n/)
    .map((bloco) => bloco.trim())
    .filter(Boolean)
    .forEach((bloco) => aplicarBloco(corpo, bloco));
  const titulo = corpo.titulo ?? (assunto.trim() || TITULO_PADRAO);
  return { ...corpo, titulo, preheader: preheaderDe(corpo, titulo), urlBase };
}
