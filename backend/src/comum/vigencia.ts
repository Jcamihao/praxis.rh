// Vigencia de um valor: o valor de uma data sai do historico de alteracoes. Funcao pura e generica
// (nao sabe de cargo, folha nem banco), para reuso na jornada da empresa e no salario.

export type AlteracaoVigente<V> = {
  vigenteDesde: string;
  valorAnterior: V;
  valorNovo: V;
  // Ordem de gravacao atribuida pelo banco (identidade). Desempata a mesma vigenteDesde.
  sequencia: number;
};

// Valor na data (AAAA-MM-DD). Alteracao com vigencia depois da data ainda nao valia: vale o valor
// anterior da mais antiga delas. Sem alteracao futura, vale o valor atual.
export function valorNaData<V>(
  atualHoje: V,
  alteracoes: readonly AlteracaoVigente<V>[],
  data: string,
): V {
  const futuras = alteracoes.filter((a) => a.vigenteDesde > data);
  if (futuras.length === 0) return atualHoje;
  const [maisAntiga] = [...futuras].sort(compararVigencia);
  return maisAntiga.valorAnterior;
}

// Mesma vigenciaDesde: a sequencia menor (gravada antes) vem antes.
function compararVigencia<V>(
  a: AlteracaoVigente<V>,
  b: AlteracaoVigente<V>,
): number {
  if (a.vigenteDesde !== b.vigenteDesde) {
    return a.vigenteDesde < b.vigenteDesde ? -1 : 1;
  }
  return a.sequencia - b.sequencia;
}
