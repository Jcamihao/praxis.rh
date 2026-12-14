// Quem pode marcar ou desmarcar um passo do checklist. Passo de papel ADMIN: so ADMIN. Passo de
// papel ANALISTA: ANALISTA e ADMIN. Vale igual para concluir e reabrir: o estado do passo nao entra.
export type PapelChecklist = 'ADMIN' | 'ANALISTA';

export function podeMarcarPasso(
  papelUsuario: PapelChecklist,
  papelPasso: PapelChecklist,
): boolean {
  return papelPasso === 'ANALISTA' || papelUsuario === 'ADMIN';
}
