// Texto do e-mail de convite para o RH de empresas (corpo no formato de corpo-email.ts). Funcao pura.
export const ASSUNTO_CONVITE = 'Seu acesso ao Praxis RH';

const limparLinha = (texto: string): string =>
  texto.replace(/\s+/g, ' ').trim();

export function montarEmailConvite(dados: { nome: string; link: string }): {
  assunto: string;
  corpo: string;
} {
  const corpo = [
    `# ${ASSUNTO_CONVITE}`,
    `Olá, ${limparLinha(dados.nome)}!`,
    'Sua conta no Praxis RH está pronta. Defina sua senha para entrar.',
    `[botao:Definir minha senha] ${dados.link}`,
    '> O link vale por 72 horas e só pode ser usado uma vez. Se você não esperava este e-mail, ignore-o.',
  ].join('\n\n');
  return { assunto: ASSUNTO_CONVITE, corpo };
}
