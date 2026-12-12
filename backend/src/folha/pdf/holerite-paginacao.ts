import { cabeNoEspaco } from './holerite-espaco';
import { HoleriteInvalidoError } from './holerite-validacao';
import { HoleriteJson } from './holerite-tipos';
import {
  desenharCabecalhoContinuacao,
  desenharCabecalhoPrimeiraPagina,
  desenharTitulosColunas,
} from './holerite-cabecalho';
import { ElementoPagina, PaginaPdf } from './pagina-pdf';

export class Paginacao {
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
    if (!cabeNoEspaco(this.yAtual, elemento.altura))
      throw new HoleriteInvalidoError();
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
