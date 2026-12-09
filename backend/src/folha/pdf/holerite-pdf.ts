import { escreverPdf } from './pdf-escritor';
import { validarHolerite } from './holerite-validacao';
import { HoleriteJson } from './holerite-tipos';
import {
  MARGEM_DIREITA,
  TAMANHO_MENSAGEM,
  Y_RODAPE,
} from './holerite-constantes';
import { Paginacao } from './holerite-paginacao';
import { elementoVerba } from './holerite-verbas';
import { elementoResumo } from './holerite-resumo';
import { PaginaPdf } from './pagina-pdf';

export function pdfHolerite(holerite: HoleriteJson): Buffer {
  validarHolerite(holerite);
  const paginas = montarPaginas(holerite);
  return escreverPdf(
    paginas.map((pagina, indice) => {
      pagina.texto(
        MARGEM_DIREITA,
        Y_RODAPE,
        `página ${indice + 1} de ${paginas.length}`,
        {
          tamanho: TAMANHO_MENSAGEM,
          alinhamento: 'direita',
        },
      );
      return pagina.conteudo();
    }),
  );
}

function montarPaginas(h: HoleriteJson): PaginaPdf[] {
  const paginacao = new Paginacao(h);
  h.verbas.forEach((verba) => paginacao.encaixar(elementoVerba(verba)));
  paginacao.encaixar(elementoResumo(h));
  return paginacao.paginas;
}
