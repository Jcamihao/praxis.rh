import type { Pagina } from '../../../compartilhado/pagina';
import type { Empresa, NovaEmpresa } from '../dominio/empresa';
import type { ItemModelo } from '../dominio/modelo-documentos';

/** Porta da área de Empresas (CONTRATO-R1 §5.1 a §5.5). */
export abstract class RepositorioEmpresas {
  abstract listar(pagina: number, limite: number): Promise<Pagina<Empresa>>;
  abstract obter(id: string): Promise<Empresa>;
  abstract criar(dados: NovaEmpresa): Promise<Empresa>;
  abstract modelo(id: string): Promise<ItemModelo[]>;
  abstract salvarModelo(id: string, itens: ItemModelo[]): Promise<ItemModelo[]>;
}
