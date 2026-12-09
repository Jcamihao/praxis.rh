import { formatarReais } from './formatar-dinheiro';
import {
  ALTURA_LINHA,
  COLUNAS,
  PADDING_LINHA,
  TAMANHO_TEXTO,
} from './holerite-constantes';
import { VerbaHolerite } from './holerite-tipos';
import { ElementoPagina, PaginaPdf } from './pagina-pdf';
import { quebrarLinhas } from './metricas-helvetica';
import { truncarTexto } from './texto-pdf';

export function elementoVerba(verba: VerbaHolerite): ElementoPagina {
  const codigo = quebrarLinhas(
    verba.codigo,
    COLUNAS.codigoLargura,
    TAMANHO_TEXTO,
  );
  const descricao = quebrarLinhas(
    truncarTexto(verba.descricao),
    COLUNAS.descricaoLargura,
    TAMANHO_TEXTO,
  );
  const colunaDoValor =
    verba.evento === 'PROVENTO'
      ? COLUNAS.proventosXDireita
      : COLUNAS.descontosXDireita;
  return {
    altura:
      Math.max(codigo.length, descricao.length) * ALTURA_LINHA + PADDING_LINHA,
    desenhar(pagina: PaginaPdf, y: number): void {
      escreverColuna(pagina, COLUNAS.codigoX, y, codigo);
      escreverColuna(pagina, COLUNAS.descricaoX, y, descricao);
      pagina.texto(colunaDoValor, y, formatarReais(verba.valor), {
        tamanho: TAMANHO_TEXTO,
        alinhamento: 'direita',
      });
    },
  };
}

function escreverColuna(
  pagina: PaginaPdf,
  x: number,
  y: number,
  linhas: string[],
): void {
  linhas.forEach((linha, indice) => {
    pagina.texto(x, y - indice * ALTURA_LINHA, linha, {
      tamanho: TAMANHO_TEXTO,
    });
  });
}
