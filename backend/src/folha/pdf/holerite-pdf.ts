import { escreverPdf } from './pdf-escritor';
import { validarHolerite } from './holerite-validacao';
import { HoleriteJson } from './holerite-tipos';
import {
  MARGEM_DIREITA,
  TAMANHO_MENSAGEM,
  Y_RODAPE,
} from './holerite-constantes';
import { cabeNoEspaco } from './holerite-espaco';
import {
  desenharCabecalhoContinuacao,
  desenharCabecalhoPrimeiraPagina,
  desenharTitulosColunas,
} from './holerite-cabecalho';
import { elementoVerba } from './holerite-verbas';
import { elementoResumo } from './holerite-resumo';
import { ElementoPagina, PaginaPdf } from './pagina-pdf';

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

class Paginacao {
  private readonly listaPaginas: PaginaPdf[] = [];
  private paginaAtual: PaginaPdf;
  private yAtual: number;

  constructor(private readonly h: HoleriteJson) {
    this.paginaAtual = this.novaPaginaVazia();
    this.yAtual = desenharTitulosColunas(
      this.paginaAtual,
      desenharCabecalhoPrimeiraPagina(this.paginaAtual, h),
    );
  }

  get paginas(): PaginaPdf[] {
    return this.listaPaginas;
  }

  encaixar(elemento: ElementoPagina): void {
    if (!cabeNoEspaco(this.yAtual, elemento.altura)) this.novaPagina();
    elemento.desenhar(this.paginaAtual, this.yAtual);
    this.yAtual -= elemento.altura;
  }

  private novaPagina(): void {
    this.paginaAtual = this.novaPaginaVazia();
    this.yAtual = desenharTitulosColunas(
      this.paginaAtual,
      desenharCabecalhoContinuacao(this.paginaAtual, this.h),
    );
  }

  private novaPaginaVazia(): PaginaPdf {
    const pagina = new PaginaPdf();
    this.listaPaginas.push(pagina);
    return pagina;
  }
}
