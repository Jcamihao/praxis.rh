import { Injectable, UnprocessableEntityException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { diaCivil } from '../comum/datas';
import {
  Faixa,
  RedutorIrrf,
  TabelaInss,
  TabelaIrrf,
  TabelasResolvidas,
} from './regras/tabelas';
import { TIPOS_EXIGIDOS_PELA_FOLHA } from './regras/tabelas-carga';
import { Centavos } from './regras/valores';

// Lê as tabelas legais do ano da competência e devolve o objeto de domínio que o motor usa.
// O motor nunca vê banco: quem decide alíquota é a linha semeada pela migration (design, seção 7).
// "Sem tabela" NUNCA pode virar cálculo silencioso: competência em ano sem tabela é erro explícito.
type Tx = Prisma.TransactionClient;

export type Competencia = { ano: number; mes: number };

// Texto para a API (422): sem detalhe interno. O codigo HTTP segue 422, como os demais erros de regra.
export const MENSAGEM_SEM_TABELA_PARA_A_COMPETENCIA =
  'A tabela legal desta competencia ainda nao foi carregada. Fale com o suporte.';
export const TABELA_LEGAL_MALFORMADA = 'tabela legal malformada';

type LinhaTabela = Prisma.TabelaLegalGetPayload<{ include: { faixas: true } }>;

function faixaDaLinha(linha: LinhaTabela['faixas'][number]): Faixa {
  return {
    ate: linha.ateCentavos,
    aliquotaBps: linha.aliquotaBps,
    deducao: linha.deducaoCentavos,
  };
}

function paramNumero(
  parametros: Prisma.JsonValue | null,
  chave: string,
): Centavos {
  if (
    parametros === null ||
    typeof parametros !== 'object' ||
    Array.isArray(parametros)
  ) {
    throw new Error(TABELA_LEGAL_MALFORMADA);
  }
  const valor = (parametros as Record<string, unknown>)[chave];
  if (typeof valor !== 'number' || !Number.isSafeInteger(valor) || valor < 0) {
    throw new Error(TABELA_LEGAL_MALFORMADA);
  }
  return valor;
}

function paramObjeto(
  parametros: Prisma.JsonValue | null,
  chave: string,
): Record<string, unknown> | null {
  if (
    parametros === null ||
    typeof parametros !== 'object' ||
    Array.isArray(parametros)
  ) {
    throw new Error(TABELA_LEGAL_MALFORMADA);
  }
  const valor = (parametros as Record<string, unknown>)[chave];
  if (valor === null || valor === undefined) return null;
  if (typeof valor !== 'object' || Array.isArray(valor)) {
    throw new Error(TABELA_LEGAL_MALFORMADA);
  }
  return valor as Record<string, unknown>;
}

function redutorDe(obj: Record<string, unknown> | null): RedutorIrrf | null {
  if (!obj) return null;
  const numero = (chave: string): number => {
    const v = obj[chave];
    if (typeof v !== 'number' || !Number.isInteger(v) || v < 0) {
      throw new Error(TABELA_LEGAL_MALFORMADA);
    }
    return v;
  };
  return {
    zeraAteRendimento: numero('zeraAteRendimento'),
    limiteCredito: numero('limiteCredito'),
    corteRendimento: numero('corteRendimento'),
    constante: numero('constante'),
    fatorPorMilhao: numero('fatorPorMilhao'),
  };
}

@Injectable()
export class TabelasFolhaService {
  async resolver(tx: Tx, competencia: Competencia): Promise<TabelasResolvidas> {
    const primeiroDia = new Date(
      Date.UTC(competencia.ano, competencia.mes - 1, 1),
    );
    const ultimoDia = new Date(Date.UTC(competencia.ano, competencia.mes, 0));
    const linhas = await tx.tabelaLegal.findMany({
      where: {
        escritorioId: null,
        tipo: { in: [...TIPOS_EXIGIDOS_PELA_FOLHA] },
        de: { lte: ultimoDia },
        OR: [{ ate: null }, { ate: { gte: primeiroDia } }],
      },
      include: { faixas: { orderBy: { ordem: 'asc' } } },
    });

    // Uma linha por tipo, exatamente. Zero = ano sem tabela; duas = vigencias sobrepostas.
    const uma = (tipo: string): LinhaTabela => {
      const encontradas = linhas.filter((l) => l.tipo === tipo);
      if (encontradas.length !== 1) {
        throw new UnprocessableEntityException(
          MENSAGEM_SEM_TABELA_PARA_A_COMPETENCIA,
        );
      }
      return encontradas[0];
    };

    const inssLinha = uma('INSS');
    if (inssLinha.faixas.length === 0) {
      throw new Error(TABELA_LEGAL_MALFORMADA);
    }
    const inss: TabelaInss = {
      de: diaCivil(inssLinha.de),
      ate: inssLinha.ate ? diaCivil(inssLinha.ate) : null,
      teto: paramNumero(inssLinha.parametros, 'teto'),
      faixas: inssLinha.faixas.map(faixaDaLinha),
    };

    const irrfLinha = uma('IRRF_MENSAL');
    if (irrfLinha.faixas.length === 0) {
      throw new Error(TABELA_LEGAL_MALFORMADA);
    }
    const irrf: TabelaIrrf = {
      de: diaCivil(irrfLinha.de),
      ate: irrfLinha.ate ? diaCivil(irrfLinha.ate) : null,
      deducaoPorDependente: paramNumero(
        irrfLinha.parametros,
        'deducaoPorDependente',
      ),
      descontoSimplificado: paramNumero(
        irrfLinha.parametros,
        'descontoSimplificado',
      ),
      redutor: redutorDe(paramObjeto(irrfLinha.parametros, 'redutor')),
      faixas: irrfLinha.faixas.map(faixaDaLinha),
    };

    const minimoLinha = uma('MINIMO');
    const sfLinha = uma('SALARIO_FAMILIA');

    return {
      inss,
      irrf,
      salarioMinimo: paramNumero(minimoLinha.parametros, 'valor'),
      salarioFamilia: {
        teto: paramNumero(sfLinha.parametros, 'teto'),
        valor: paramNumero(sfLinha.parametros, 'valor'),
      },
    };
  }
}
