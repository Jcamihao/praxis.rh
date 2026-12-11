import { reais } from './folha';

export type ParcelaDecimo = 1 | 2;

export type ItemDecimo = {
  vinculoId: string;
  avos: number;
  valor: number;
  pendencias: number[];
  erro: string | null;
};

export type ProgressaoDecimo = {
  empresaClienteId: string;
  ano: number;
  itens: ItemDecimo[];
};

export type ParcelasDecimo = {
  empresaClienteId: string;
  ano: number;
  itens: ReciboParcelaDecimo[];
};

export type ReciboParcelaDecimo = {
  id: string;
  vinculoId: string;
  ano: number;
  parcela: ParcelaDecimo;
  avos: number;
  valorBruto: number;
  valorParcela: number;
  inss: number;
  irrf: number;
  liquido: number;
};

export type SituacaoDecimo = 'pronto' | 'pendente' | 'erro' | 'sem-avos';

export type PessoaDecimo = { nome: string; cargo: string };

export type LinhaDecimo = {
  vinculoId: string;
  nome: string;
  cargo: string;
  avos: number;
  valor: string;
  situacao: SituacaoDecimo;
  mensagem: string | null;
  podeLancar: boolean;
};

export function situacaoDecimo(item: ItemDecimo): SituacaoDecimo {
  if (item.erro) return 'erro';
  if (item.pendencias.length > 0) return 'pendente';
  if (item.avos === 0) return 'sem-avos';
  return 'pronto';
}

function mensagemDecimo(item: ItemDecimo): string | null {
  if (item.erro) return item.erro;
  if (item.pendencias.length > 0) {
    return `Sem dado de variáveis nos meses ${item.pendencias.join(', ')}.`;
  }
  return null;
}

export function linhaDecimo(
  item: ItemDecimo,
  pessoa: PessoaDecimo | undefined,
): LinhaDecimo {
  const situacao = situacaoDecimo(item);
  return {
    vinculoId: item.vinculoId,
    nome: pessoa?.nome ?? 'Pessoa',
    cargo: pessoa?.cargo ?? '',
    avos: item.avos,
    valor: reais(item.valor),
    situacao,
    mensagem: mensagemDecimo(item),
    podeLancar: situacao === 'pronto',
  };
}
