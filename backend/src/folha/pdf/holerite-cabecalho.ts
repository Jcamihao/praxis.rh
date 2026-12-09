import { competenciaPorExtenso } from './competencia-por-extenso';
import { HoleriteJson } from './holerite-tipos';
import {
  COLUNAS,
  MARGEM_DIREITA,
  MARGEM_ESQUERDA,
  TAMANHO_TEXTO,
  Y_TITULOS_CONTINUACAO,
  Y_TITULOS_PRIMEIRA_PAGINA,
} from './holerite-constantes';
import { PaginaPdf } from './pagina-pdf';

export function desenharCabecalhoPrimeiraPagina(
  pagina: PaginaPdf,
  h: HoleriteJson,
): number {
  pagina.texto(MARGEM_ESQUERDA, 800, 'Holerite de pagamento', {
    tamanho: 14,
    negrito: true,
  });
  pagina.texto(MARGEM_ESQUERDA, 780, h.empresa.nome, {
    tamanho: 10,
    negrito: true,
  });
  pagina.texto(MARGEM_ESQUERDA, 768, `CNPJ: ${h.empresa.cnpj}`, {
    tamanho: TAMANHO_TEXTO,
  });
  pagina.texto(
    MARGEM_ESQUERDA,
    748,
    `Competência: ${competenciaPorExtenso(h.competencia)}`,
    { tamanho: 10, negrito: true },
  );
  pagina.linha(MARGEM_ESQUERDA, 736, MARGEM_DIREITA, 736);
  linhasDoEmpregado(h).forEach((texto, indice) => {
    pagina.texto(MARGEM_ESQUERDA, 720 - indice * 14, texto, {
      tamanho: TAMANHO_TEXTO,
    });
  });
  pagina.linha(MARGEM_ESQUERDA, 664, MARGEM_DIREITA, 664);
  return Y_TITULOS_PRIMEIRA_PAGINA;
}

export function desenharCabecalhoContinuacao(
  pagina: PaginaPdf,
  h: HoleriteJson,
): number {
  pagina.texto(MARGEM_ESQUERDA, 800, 'Holerite (continuação)', {
    tamanho: 14,
    negrito: true,
  });
  pagina.texto(
    MARGEM_ESQUERDA,
    780,
    `${h.empresa.nome} - ${competenciaPorExtenso(h.competencia)}`,
    { tamanho: TAMANHO_TEXTO },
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
