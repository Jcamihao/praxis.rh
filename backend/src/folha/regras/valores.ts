// Dinheiro do motor: inteiro em centavos, sempre. Nada de float no domínio — quem multiplica
// por alíquota divide por 10.000 (bps) ou 1.000.000 (fatores fiscais) e ARREDONDA UMA VEZ,
// na verba final. Golden tests dependem dessa regra ser exatamente esta.
export type Centavos = number;

export function inteiroNaFaixa(
  valor: number,
  min: number,
  max: number,
): boolean {
  return Number.isSafeInteger(valor) && valor >= min && valor <= max;
}

// Half-up em valores positivos (o domínio nunca produz negativos aqui; se produzir, é bug e
// os testes de "nenhuma verba negativa fora de dedução" pegam).
export function arredondar(valorEmCentavosComFração: number): Centavos {
  return Math.round(valorEmCentavosComFração);
}

// Valor já inteiro em BigInt (somas e frações arredondadas): precisa caber em centavos seguros.
export function paraCentavos(valor: bigint): Centavos {
  const centavos = Number(valor);
  if (valor < 0n || !Number.isSafeInteger(centavos)) {
    throw new Error('valor em centavos fora da faixa');
  }
  return centavos;
}

// Calcula a fração inteira antes de converter para number para preservar meio centavo.
export function arredondarFracao(
  numerador: bigint,
  denominador: bigint,
): Centavos {
  if (numerador < 0n || denominador <= 0n) {
    throw new Error('fracao monetaria invalida');
  }
  const valor = Number((2n * numerador + denominador) / (2n * denominador));
  if (!Number.isSafeInteger(valor))
    throw new Error('valor em centavos fora da faixa');
  return valor;
}
