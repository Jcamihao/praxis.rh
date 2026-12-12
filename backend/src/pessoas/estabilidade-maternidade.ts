import { somarMeses } from '../ferias/regras';
import { SITUACOES_QUE_OCUPAM } from '../ferias/regras';

// Estabilidade de maternidade (item 9 dos conectores, decisao D2 a validar com contador ou juridico).
// A janela e CALCULADA a partir das licencas registradas: [inicio da licenca, fim da licenca + 5 meses].
// Sem estado gravado para dessincronizar: licenca cancelada ou removida = janela some.
export const MESES_ESTABILIDADE = 5;
export const MOTIVO_JUSTA_CAUSA_MIN = 10;
export const MOTIVO_JUSTA_CAUSA_MAX = 500;

const TIPO_LICENCA = 'LICENCA';
const ESPECIE_MATERNIDADE = 'MATERNIDADE';

export type LicencaParaEstabilidade = {
  tipo: string;
  especie: string | null;
  situacao: string;
  inicio: string;
  fim: string;
};

// inicio e fim = datas da licenca (AAAA-MM-DD); estabilidadeAte = ultimo dia da janela.
export type JanelaEstabilidade = {
  inicio: string;
  fim: string;
  estabilidadeAte: string;
};

// Conta a licenca registrada ou prevista de maternidade. Pedido pendente (PEDIDA), recusado
// e cancelado nao contam.
function licencaMaternidadeQueConta(licenca: LicencaParaEstabilidade): boolean {
  return (
    licenca.tipo === TIPO_LICENCA &&
    licenca.especie === ESPECIE_MATERNIDADE &&
    (SITUACOES_QUE_OCUPAM as string[]).includes(licenca.situacao)
  );
}

export function janelaDaLicenca(licenca: {
  inicio: string;
  fim: string;
}): JanelaEstabilidade {
  return {
    inicio: licenca.inicio,
    fim: licenca.fim,
    estabilidadeAte: somarMeses(licenca.fim, MESES_ESTABILIDADE),
  };
}

export function janelasDoVinculo(
  licencas: LicencaParaEstabilidade[],
): JanelaEstabilidade[] {
  return licencas
    .filter(licencaMaternidadeQueConta)
    .map((licenca) => janelaDaLicenca(licenca));
}

// Inclusive nas duas pontas: do inicio da licenca ate o ultimo dia da estabilidade.
export function dataNaJanela(
  data: string,
  janela: JanelaEstabilidade,
): boolean {
  return janela.inicio <= data && data <= janela.estabilidadeAte;
}

// Fim da estabilidade que cobre a data (o mais tarde, se houver mais de uma); null se nenhuma cobre.
export function estabilidadeAteDaData(
  data: string,
  janelas: JanelaEstabilidade[],
): string | null {
  const cobrem = janelas
    .filter((janela) => dataNaJanela(data, janela))
    .map((janela) => janela.estabilidadeAte);
  if (cobrem.length === 0) return null;
  return cobrem.reduce((maior, ate) => (ate > maior ? ate : maior));
}

// Motivo da justa causa: texto aparado com 10 a 500 caracteres (contagem por ponto de codigo).
export function motivoJustaCausaValido(valor: unknown): string | null {
  if (typeof valor !== 'string') return null;
  const limpo = valor.trim();
  const tamanho = Array.from(limpo).length;
  if (tamanho < MOTIVO_JUSTA_CAUSA_MIN || tamanho > MOTIVO_JUSTA_CAUSA_MAX) {
    return null;
  }
  return limpo;
}
