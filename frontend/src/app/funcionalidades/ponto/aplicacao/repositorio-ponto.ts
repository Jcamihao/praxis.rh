import type {
  AjustePonto,
  Batidas,
  BancoEquipe,
  ExclusaoMarcacao,
  FeriadoPonto,
  JornadaPonto,
  MarcacaoGravada,
  MarcacaoPonto,
  MesPonto,
  PendenciaPonto,
  PontoHoje,
} from '../dominio/ponto';

/** Porta do Ponto: o front fala com o backend só por aqui (CONTRATO-PONTO). */
export abstract class RepositorioPonto {
  abstract hoje(): Promise<PontoHoje>;
  abstract pendencias(): Promise<PendenciaPonto[]>;
  abstract lembrar(vinculoId: string, dia: string): Promise<void>;
  abstract bancoEquipe(): Promise<BancoEquipe>;
  abstract gravarMarcacao(
    vinculoId: string,
    dia: string,
    batidas: Batidas & { observacao?: string; ajustada?: boolean },
  ): Promise<MarcacaoGravada>;
  abstract desfazerMarcacao(
    vinculoId: string,
    dia: string,
  ): Promise<ExclusaoMarcacao>;
  abstract mes(vinculoId: string, mes: string): Promise<MesPonto>;
  abstract jornada(vinculoId: string): Promise<JornadaPonto>;
  abstract salvarJornada(
    vinculoId: string,
    jornada: JornadaPonto,
  ): Promise<JornadaPonto>;
  abstract ajustes(vinculoId: string): Promise<AjustePonto[]>;
  abstract criarAjuste(
    vinculoId: string,
    ajuste: { dia: string; minutos: number; motivo: string },
  ): Promise<AjustePonto>;
  abstract apagarAjuste(vinculoId: string, id: string): Promise<void>;
  abstract feriados(ano: number): Promise<FeriadoPonto[]>;
  abstract criarFeriado(feriado: {
    dia: string;
    nome: string;
  }): Promise<FeriadoPonto>;
  abstract apagarFeriado(id: string): Promise<void>;
}
