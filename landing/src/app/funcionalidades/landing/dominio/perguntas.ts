export interface Pergunta {
  readonly pergunta: string;
  readonly resposta: string;
}

export const PERGUNTAS: readonly Pergunta[] = [
  {
    pergunta: 'Preciso instalar algo?',
    resposta: 'Não. O Praxis RH funciona no navegador.',
  },
  {
    pergunta: 'Como contrato?',
    resposta:
      'Comece pelo teste grátis de 14 dias. Se gostar, a gente fecha o contrato.',
  },
  {
    pergunta: 'Posso contratar só o que preciso?',
    resposta: 'Sim. O Essencial é a base, e Folha e DP entram como adicionais.',
  },
];
