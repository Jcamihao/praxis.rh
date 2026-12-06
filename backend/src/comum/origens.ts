// Origens do front, para a checagem de Origin (CSRF). Lista em PRAXIS_RH_ORIGENS, separada por
// virgula. Cada item e esquema://host[:porta], sem caminho e sem barra no fim. `null` e `*` nunca
// entram: o navegador manda `Origin: null` em contextos opacos e isso nao pode virar permissao.
const ORIGEM_RE = /^https?:\/\/[a-z0-9.-]+(:\d{1,5})?$/;

const itens = (bruto: string | undefined) =>
  (bruto ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s !== '');

// Lida a cada requisicao (sem cache): o teste e o deploy valem sem reiniciar. A validacao de
// formato acontece no boot, em validarEnv.
export function origensPermitidas(
  env: NodeJS.ProcessEnv = process.env,
): string[] {
  return itens(env.PRAXIS_RH_ORIGENS);
}

// Falha fechada: lista vazia ou item fora do formato = o app nao sobe. A mensagem cita so o NOME.
export function validarOrigens(bruto: string | undefined): void {
  const lista = itens(bruto);
  if (lista.length === 0) {
    throw new Error(
      'PRAXIS_RH_ORIGENS obrigatoria: origens do front separadas por virgula (ex.: https://app.exemplo.com)',
    );
  }
  for (const origem of lista) {
    if (origem === 'null' || !ORIGEM_RE.test(origem)) {
      throw new Error(
        'PRAXIS_RH_ORIGENS invalida: use esquema://host[:porta], sem caminho nem barra no fim, sem null',
      );
    }
  }
}
