import type {
  CatDto,
  EstadoCatFiltro,
  ListaCats,
  NovaCat,
} from '../dominio/cat';

/** Porta das CATs do DP (rotas /dp/cats). */
export abstract class RepositorioCats {
  abstract listar(estado?: EstadoCatFiltro): Promise<ListaCats>;
  abstract registrar(nova: NovaCat): Promise<CatDto>;
  abstract enviar(id: string): Promise<CatDto>;
}
