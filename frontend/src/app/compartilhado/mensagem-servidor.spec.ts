import { describe, expect, it } from 'vitest';
import { traduzirMensagemServidor } from './mensagem-servidor';

describe('traduzirMensagemServidor', () => {
  it.each([
    ['cbo invalido', 'cbo', 'CBO inválido. Confira os 6 números.'],
    [
      'tetoHeMensalMinutos invalido',
      'tetoHeMensalMinutos',
      'Teto inválido. Use de 0:00 a 744:00.',
    ],
    [
      'usaBancoDeHoras invalido',
      'usaBancoDeHoras',
      'Confira se o banco de horas está ligado ou desligado.',
    ],
    ['pis invalido', 'pis', 'PIS inválido. Confira os números.'],
  ])('mensagem "%s" aponta o campo %s', (texto, campo, frase) => {
    expect(traduzirMensagemServidor(texto)).toEqual({ campo, frase });
  });

  it('compara sem diferenciar maiúsculas', () => {
    expect(traduzirMensagemServidor('CBO INVALIDO')?.campo).toBe('cbo');
  });

  it('mensagem em PIS com acento vira a frase do campo pis', () => {
    expect(
      traduzirMensagemServidor('PIS inválido. Confira os números.'),
    ).toEqual({
      campo: 'pis',
      frase: 'PIS inválido. Confira os números.',
    });
  });

  it.each([
    ['mestre ja existe', 'Esta pessoa já tem mestre de folha.'],
    ['documento nao aprovado', 'O documento ainda não foi aprovado.'],
    [
      'lembrete veio de uma sugestao: conclua em vez de apagar',
      'Esse lembrete veio de uma sugestão. Conclua em vez de apagar.',
    ],
    [
      'vinculo em estabilidade de maternidade',
      'Este vínculo está em estabilidade.',
    ],
    ['vinculo nao encontrado', 'Vínculo não encontrado.'],
    ['tipo do aviso invalido', 'Confira os dados do aviso prévio.'],
    ['fim do aviso invalido', 'Confira os dados do aviso prévio.'],
  ])('mensagem "%s" não aponta campo', (texto, frase) => {
    expect(traduzirMensagemServidor(texto)).toEqual({ campo: null, frase });
  });

  it('mensagens de reflexo e consolidação não são traduzidas', () => {
    expect(
      traduzirMensagemServidor('mes fechado: ajuste por estorno'),
    ).toBeNull();
    expect(
      traduzirMensagemServidor('estimativa so vale para pedido pendente'),
    ).toBeNull();
    expect(
      traduzirMensagemServidor('ajuste tardio de 2026-10: acertar por estorno'),
    ).toBeNull();
  });

  it('mensagem desconhecida e chave de prototipo devolvem null', () => {
    expect(traduzirMensagemServidor('erro qualquer')).toBeNull();
    expect(traduzirMensagemServidor('constructor')).toBeNull();
  });
});
