export type EntradaDestinoHoras = {
  extrasMin: number;
  saldoBancoMin: number;
  tetoMin: number | null;
  usaBanco: boolean;
};

export type DestinoHoras = {
  compensadasMin: number;
  aPagarMin: number;
  excedentesMin: number;
};

// Saldo negativo = horas devidas ao escritorio. O saldo usado e o anterior ao mes consolidado:
// as HE do proprio mes nao entram nele, so a divida que existia antes delas.
// Sempre: compensadasMin + aPagarMin + excedentesMin === extrasMin.
export function destinoDasHoras(entrada: EntradaDestinoHoras): DestinoHoras {
  validarEntrada(entrada);
  const compensadasMin = entrada.usaBanco
    ? Math.min(entrada.extrasMin, Math.max(0, -entrada.saldoBancoMin))
    : 0;
  const restanteMin = entrada.extrasMin - compensadasMin;
  const aPagarMin =
    entrada.tetoMin === null
      ? restanteMin
      : Math.min(restanteMin, entrada.tetoMin);
  return {
    compensadasMin,
    aPagarMin,
    excedentesMin: restanteMin - aPagarMin,
  };
}

// Entrada invalida e erro de programacao: falha alto em vez de devolver faixas negativas.
function validarEntrada(entrada: EntradaDestinoHoras): void {
  const { extrasMin, saldoBancoMin, tetoMin } = entrada;
  const extrasValidas = Number.isFinite(extrasMin) && extrasMin >= 0;
  const saldoValido = Number.isFinite(saldoBancoMin);
  const tetoValido =
    tetoMin === null || (Number.isFinite(tetoMin) && tetoMin >= 0);
  if (!extrasValidas || !saldoValido || !tetoValido) {
    throw new RangeError('entrada de destino das horas invalida');
  }
}
