const ROTULOS: Record<string, string> = {
  FERIAS: 'Férias',
  ATESTADO: 'Atestado',
  LICENCA: 'Licença',
  FALTA: 'Falta',
  OUTRO: 'Outro',
};

/** Texto do tipo de ausência para a tela; tipo desconhecido volta como veio. */
export function rotuloTipoAusencia(tipo: string): string {
  return ROTULOS[tipo] ?? tipo;
}
