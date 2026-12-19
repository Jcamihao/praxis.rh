/**
 * Marca de leitura: só a leitura mais recente pode escrever na tela.
 * Trocar empresa ou mês inicia leitura nova; a resposta da anterior, mesmo que chegue depois, é descartada.
 */
export class LeituraSequencial {
  private ultima = 0;

  iniciar(): number {
    this.ultima += 1;
    return this.ultima;
  }

  vigente(marca: number): boolean {
    return marca > 0 && marca === this.ultima;
  }
}
