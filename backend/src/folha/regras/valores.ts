// Dinheiro do motor: inteiro em centavos, sempre. Nada de float no domínio — quem multiplica
// por alíquota divide por 10.000 (bps) ou 1.000.000 (fatores fiscais) e ARREDONDA UMA VEZ,
// na verba final. Golden tests dependem dessa regra ser exatamente esta.
export type Centavos = number;

// Half-up em valores positivos (o domínio nunca produz negativos aqui; se produzir, é bug e
// os testes de "nenhuma verba negativa fora de dedução" pegam).
export function arredondar(valorEmCentavosComFração: number): Centavos {
  return Math.round(valorEmCentavosComFração);
}
