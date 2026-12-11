// Guarda LGPD do DP (spec, secao 6): nenhum conteudo clinico entra em campo livre.
// Vocabulario fechado e case-insensitive; "médico"/"atestado" isolados sao vocabulario
// operacional do dominio e NAO barram (registrado no teste). A barreira de campos esta nos
// DTOs (o sistema nao tem coluna para CID/laudo); aqui e o texto livre que passa por cima.
const TERMOS_CLINICOS: readonly RegExp[] = [
  /\bcid\b/i,
  /\bdiagnostico\b/i,
  /\bdiagn[óo]stico\b/i,
  /\blaudo\b/i,
  /nexo\s+causal/i,
];

export function contemConteudoClinico(texto: string): boolean {
  return TERMOS_CLINICOS.some((termo) => termo.test(texto));
}
