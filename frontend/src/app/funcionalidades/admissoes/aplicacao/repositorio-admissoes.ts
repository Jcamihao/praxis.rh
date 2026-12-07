import type { Pagina } from '../../../compartilhado/pagina';
import type {
  AdmissaoCriada,
  AdmissaoPainel,
  NovaAdmissao,
} from '../dominio/admissao-painel';
import type { AdmissaoDetalhe } from '../dominio/admissao-detalhe';
import type { StatusAdmissao } from '../dominio/status-admissao';
import type { IndicadoresAdmissao } from '../dominio/indicadores-admissao';

export type FiltroLista = {
  status?: StatusAdmissao;
  filtro?: 'abertas' | 'em7' | 'conferir' | 'atrasadas';
  pagina: number;
  limite: number;
};

export type BuscaAdmissoes = FiltroLista & { termo: string };

export type LinkGerado = { token: string; linkExpiraEm: string };

export type ArquivoExportado = { conteudo: Blob; nomeArquivo: string };

export abstract class RepositorioAdmissoes {
  abstract listar(filtro: FiltroLista): Promise<Pagina<AdmissaoPainel>>;
  abstract indicadores(): Promise<IndicadoresAdmissao>;
  abstract buscar(
    filtro: BuscaAdmissoes,
  ): Promise<Pagina<AdmissaoPainel> & { limitado: boolean }>;
  abstract criar(dados: NovaAdmissao): Promise<AdmissaoCriada>;
  abstract detalhe(id: string): Promise<AdmissaoDetalhe>;
  abstract aprovarDocumento(
    id: string,
    documentoId: string,
  ): Promise<AdmissaoDetalhe>;
  abstract marcarDocumentoIlegivel(
    id: string,
    documentoId: string,
  ): Promise<AdmissaoDetalhe>;
  abstract baixarDocumento(id: string, documentoId: string): Promise<Blob>;
  abstract gerarNovoLink(id: string): Promise<LinkGerado>;
  abstract cancelar(id: string): Promise<AdmissaoDetalhe>;
  abstract exportar(id: string): Promise<ArquivoExportado>;
}
