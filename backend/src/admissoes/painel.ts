import { diaCivil } from '../comum/datas';
import { hojeEmSaoPaulo } from '../comum/datas';
import type { AdmissaoPainelDto } from './dto';
import type { DocumentoResumo, StatusAdmissao } from './estado-admissao';

const MS_POR_DIA = 24 * 60 * 60 * 1000;

// Dia AAAA-MM-DD como numero de dias desde a epoca. Compara dias de calendario, nunca instantes.
function numeroDoDia(data: string): number {
  const [ano, mes, dia] = data.split('-').map(Number);
  return Date.UTC(ano, mes - 1, dia) / MS_POR_DIA;
}

// Dias de calendario entre hoje (fuso de Sao Paulo) e o inicio: hoje = 0, passado = negativo.
export function diasAteInicio(dataInicio: string, agora: Date): number {
  return numeroDoDia(dataInicio) - numeroDoDia(hojeEmSaoPaulo(agora));
}

export function contarDocumentos(documentos: DocumentoResumo[]): {
  pendentes: number;
  paraConferir: number;
} {
  return {
    pendentes: documentos.filter(
      (d) =>
        d.obrigatorio && (d.status === 'PENDENTE' || d.status === 'ILEGIVEL'),
    ).length,
    paraConferir: documentos.filter((d) => d.status === 'ENVIADO').length,
  };
}

export type LinhaPainel = {
  id: string;
  cargo: string;
  dataInicio: Date;
  status: StatusAdmissao;
  empresaNome: string;
  pessoaNome: string;
  documentos: DocumentoResumo[];
};

export function montarItemPainel(
  linha: LinhaPainel,
  agora: Date,
): AdmissaoPainelDto {
  const dataInicio = diaCivil(linha.dataInicio);
  return {
    id: linha.id,
    empresaNome: linha.empresaNome,
    pessoaNome: linha.pessoaNome,
    cargo: linha.cargo,
    dataInicio,
    status: linha.status,
    diasAteInicio: diasAteInicio(dataInicio, agora),
    ...contarDocumentos(linha.documentos),
  };
}
