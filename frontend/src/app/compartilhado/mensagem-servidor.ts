export interface MensagemServidorTraduzida {
  /** Nome do campo do formulário a que a mensagem se refere, ou null (vai para o aviso). */
  campo: string | null;
  frase: string;
}

/** Chaves em minúsculas; a comparação ignora maiúsculas e espaços nas pontas. */
const MAPA = new Map<string, MensagemServidorTraduzida>([
  [
    'cbo invalido',
    { campo: 'cbo', frase: 'CBO inválido. Confira os 6 números.' },
  ],
  [
    'tetohemensalminutos invalido',
    {
      campo: 'tetoHeMensalMinutos',
      frase: 'Teto inválido. Use de 0:00 a 744:00.',
    },
  ],
  [
    'usabancodehoras invalido',
    {
      campo: 'usaBancoDeHoras',
      frase: 'Confira se o banco de horas está ligado ou desligado.',
    },
  ],
  [
    'mestre ja existe',
    { campo: null, frase: 'Esta pessoa já tem mestre de folha.' },
  ],
  [
    'documento nao aprovado',
    { campo: null, frase: 'O documento ainda não foi aprovado.' },
  ],
  [
    'validade invalida',
    { campo: null, frase: 'Data inválida. Use dd/mm/aaaa.' },
  ],
  [
    'validade anterior ao envio',
    {
      campo: null,
      frase: 'A validade não pode ser anterior ao dia do envio.',
    },
  ],
  [
    'validade alem de 20 anos',
    { campo: null, frase: 'A validade pode ir no máximo a 20 anos à frente.' },
  ],
  [
    'documento sem arquivo',
    { campo: null, frase: 'O documento ainda não tem arquivo.' },
  ],
  [
    'admissao cancelada',
    { campo: null, frase: 'Esta admissão foi cancelada.' },
  ],
  [
    'lembrete veio de uma sugestao: conclua em vez de apagar',
    {
      campo: null,
      frase: 'Esse lembrete veio de uma sugestão. Conclua em vez de apagar.',
    },
  ],
  [
    'pis invalido',
    { campo: 'pis', frase: 'PIS inválido. Confira os números.' },
  ],
  [
    'vinculo em estabilidade de maternidade',
    { campo: null, frase: 'Este vínculo está em estabilidade.' },
  ],
  ['vinculo nao encontrado', { campo: null, frase: 'Vínculo não encontrado.' }],
  [
    'tipo do aviso invalido',
    { campo: null, frase: 'Confira os dados do aviso prévio.' },
  ],
  [
    'inicio do aviso invalido',
    { campo: null, frase: 'Confira os dados do aviso prévio.' },
  ],
  [
    'fim do aviso invalido',
    { campo: null, frase: 'Confira os dados do aviso prévio.' },
  ],
  [
    'reducao do aviso invalida',
    { campo: null, frase: 'Confira os dados do aviso prévio.' },
  ],
]);

/**
 * Traduz mensagem técnica do servidor para a frase da tela. Devolve null quando a mensagem não está no mapa:
 * as de reflexo e de consolidação o design mostra como o servidor mandou, então não são traduzidas.
 */
export function traduzirMensagemServidor(
  texto: string,
): MensagemServidorTraduzida | null {
  const minusculo = texto.trim().toLowerCase();
  const chave = minusculo.startsWith('pis inválido')
    ? 'pis invalido'
    : minusculo;
  const entrada = MAPA.get(chave);
  return entrada ? { ...entrada } : null;
}
