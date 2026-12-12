import { competenciaPorExtenso } from './competencia-por-extenso';
import { HoleriteJson } from './holerite-tipos';
import {
  COLUNAS,
  LARGURA_CONTEUDO,
  MARGEM_DIREITA,
  MARGEM_ESQUERDA,
  TAMANHO_TEXTO,
  Y_TITULOS_CONTINUACAO,
  Y_TITULOS_PRIMEIRA_PAGINA,
} from './holerite-constantes';
import { ajustarAoLargura } from './metricas-helvetica';
import { PaginaPdf } from './pagina-pdf';

const TAMANHO_TITULO = 14;
const TAMANHO_DESTAQUE = 10;
const TAMANHO_COMPETENCIA = 10;

export function desenharCabecalhoPrimeiraPagina(
  pagina: PaginaPdf,
  h: HoleriteJson,
): number {
  pagina.texto(MARGEM_ESQUERDA, 800, 'Holerite de pagamento', {
    tamanho: TAMANHO_TITULO,
    negrito: true,
  });
  escreverLinhaCabida(pagina, 780, h.empresa.nome, TAMANHO_DESTAQUE, true);
  escreverLinhaCabida(
    pagina,
    768,
    `CNPJ: ${h.empresa.cnpj}`,
    TAMANHO_TEXTO,
    false,
  );
  escreverLinhaCabida(
    pagina,
    748,
    `Competência: ${competenciaPorExtenso(h.competencia)}`,
    TAMANHO_COMPETENCIA,
    true,
  );
  pagina.linha(MARGEM_ESQUERDA, 736, MARGEM_DIREITA, 736);
  linhasDoEmpregado(h).forEach((texto, indice) => {
    escreverLinhaCabida(pagina, 720 - indice * 14, texto, TAMANHO_TEXTO, false);
  });
  pagina.linha(MARGEM_ESQUERDA, 664, MARGEM_DIREITA, 664);
  return Y_TITULOS_PRIMEIRA_PAGINA;
}

export function desenharCabecalhoContinuacao(
  pagina: PaginaPdf,
  h: HoleriteJson,
): number {
  pagina.texto(MARGEM_ESQUERDA, 800, 'Holerite (continuação)', {
    tamanho: TAMANHO_TITULO,
    negrito: true,
  });
  escreverLinhaCabida(
    pagina,
    780,
    `${h.empresa.nome} - ${competenciaPorExtenso(h.competencia)}`,
    TAMANHO_TEXTO,
    false,
  );
  return Y_TITULOS_CONTINUACAO;
}

export function desenharTitulosColunas(pagina: PaginaPdf, y: number): number {
  const opcoes = { tamanho: TAMANHO_TEXTO, negrito: true };
  pagina.texto(COLUNAS.codigoX, y, 'Código', opcoes);
  pagina.texto(COLUNAS.descricaoX, y, 'Descrição', opcoes);
  pagina.texto(COLUNAS.proventosXDireita, y, 'Proventos', {
    ...opcoes,
    alinhamento: 'direita',
  });
  pagina.texto(COLUNAS.descontosXDireita, y, 'Descontos', {
    ...opcoes,
    alinhamento: 'direita',
  });
  pagina.linha(MARGEM_ESQUERDA, y - 6, MARGEM_DIREITA, y - 6);
  return y - 20;
}

function escreverLinhaCabida(
  pagina: PaginaPdf,
  y: number,
  texto: string,
  tamanho: number,
  negrito: boolean,
): void {
  const cabida = ajustarAoLargura(texto, LARGURA_CONTEUDO, tamanho, negrito);
  pagina.texto(MARGEM_ESQUERDA, y, cabida, { tamanho, negrito });
}

function linhasDoEmpregado(h: HoleriteJson): string[] {
  const linhas = [
    `Empregado: ${h.empregado.nome}`,
    `CPF: ${h.empregado.cpfMascarado}`,
    `Cargo: ${h.empregado.cargo}`,
  ];
  if (h.empregado.matricula !== undefined)
    linhas.push(`Matrícula: ${h.empregado.matricula}`);
  return linhas;
}
