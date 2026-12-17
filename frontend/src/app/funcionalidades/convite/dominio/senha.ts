export const TAMANHO_SENHA_MINIMO = 10;

export type ErrosDefinirSenha = { senha?: string; confirmacao?: string };

/** Só o mínimo e a confirmação; a política completa é do servidor e a mensagem dele aparece na tela. */
export function validarDefinicaoSenha(
  senha: string,
  confirmacao: string,
): ErrosDefinirSenha {
  const erros: ErrosDefinirSenha = {};
  if (senha.length < TAMANHO_SENHA_MINIMO) {
    erros.senha = `Use pelo menos ${TAMANHO_SENHA_MINIMO} caracteres.`;
  }
  if (confirmacao !== senha) erros.confirmacao = 'As senhas não são iguais.';
  return erros;
}

export function temErroSenha(erros: ErrosDefinirSenha): boolean {
  return Object.keys(erros).length > 0;
}
