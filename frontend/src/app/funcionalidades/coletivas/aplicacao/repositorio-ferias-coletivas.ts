import type {
  CancelamentoFeriasColetivas,
  DestinatarioAviso,
  FeriasColetivaDto,
  NovaColetiva,
  PreviaFeriasColetivas,
  ReciboAplicacao,
} from '../dominio/ferias-coletivas';

/** Porta de Férias coletivas: o front fala com o backend só por aqui (CONTRATO-FERIAS-COLETIVAS). */
export abstract class RepositorioFeriasColetivas {
  abstract listar(
    empresaClienteId: string,
    ano: string,
  ): Promise<FeriasColetivaDto[]>;
  abstract obter(id: string): Promise<PreviaFeriasColetivas>;
  abstract criar(nova: NovaColetiva): Promise<FeriasColetivaDto>;
  abstract registrarAviso(
    id: string,
    destinatario: DestinatarioAviso,
    em: string,
  ): Promise<FeriasColetivaDto>;
  abstract aplicar(id: string): Promise<ReciboAplicacao>;
  abstract cancelar(id: string): Promise<CancelamentoFeriasColetivas>;
}
