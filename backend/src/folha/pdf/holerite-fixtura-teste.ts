import { somarEvento } from './somas-holerite';
import { HoleriteJson, VerbaHolerite } from './holerite-tipos';

export function holeriteComVerbas(verbas: VerbaHolerite[]): HoleriteJson {
  const proventos = somarEvento(verbas, 'PROVENTO');
  const deducoes = somarEvento(verbas, 'DEDUCAO');
  return {
    competencia: '2026-05',
    empresa: { nome: 'Praxis Exemplo Ltda', cnpj: '12.345.678/0001-90' },
    empregado: {
      nome: 'Maria da Conceicao',
      cpfMascarado: '***.123.456-**',
      cargo: 'Analista',
      matricula: '000123',
    },
    verbas,
    resumo: { proventos, deducoes, liquido: proventos - deducoes },
    bases: {
      inss: proventos,
      irrf: Math.max(0, proventos - deducoes),
      fgts: proventos,
    },
    mensagem: 'Demonstrativo de pagamento.',
  };
}

export function verbasAlternadas(quantidade: number): VerbaHolerite[] {
  return Array.from({ length: quantidade }, (_, indice): VerbaHolerite => ({
    codigo: String(indice + 1).padStart(4, '0'),
    descricao: `Verba numero ${indice + 1}`,
    evento: indice % 2 === 0 ? 'PROVENTO' : 'DEDUCAO',
    valor: indice % 2 === 0 ? 1000 + indice : 100 + indice,
  }));
}

export function holeriteBase(): HoleriteJson {
  return holeriteComVerbas([
    { codigo: '0001', descricao: 'Salario', evento: 'PROVENTO', valor: 100000 },
    { codigo: '0100', descricao: 'INSS', evento: 'DEDUCAO', valor: 11000 },
  ]);
}
