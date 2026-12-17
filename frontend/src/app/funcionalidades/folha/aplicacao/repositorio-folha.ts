import type { Holerite } from '../dominio/holerite';
import type { ResumoConsolidacao } from '../dominio/consolidacao';
import type {
  Competencia,
  NovoAdiantamento,
  LinhasDaCompetencia,
  ResultadoCalculo,
} from '../dominio/folha';

/** Porta da Folha: o front fala com o backend só por aqui (CONTRATO-FOLHA §6 a §10-H). */
export abstract class RepositorioFolha {
  abstract listarCompetencias(
    empresaClienteId: string,
    ano: number,
  ): Promise<Competencia[]>;
  abstract abrirCompetencia(
    empresaClienteId: string,
    ano: number,
    mes: number,
  ): Promise<Competencia>;
  abstract consolidar(competenciaId: string): Promise<ResumoConsolidacao>;
  abstract calcular(competenciaId: string): Promise<ResultadoCalculo>;
  abstract fechar(competenciaId: string): Promise<unknown>;
  abstract linhas(competenciaId: string): Promise<LinhasDaCompetencia>;
  abstract holerite(linhaId: string): Promise<Holerite>;
  abstract holeritePdf(linhaId: string): Promise<Blob>;
  abstract reabrir(competenciaId: string, motivo: string): Promise<unknown>;
  abstract lancarAdiantamento(
    competenciaId: string,
    adiantamento: NovoAdiantamento,
  ): Promise<unknown>;
}
