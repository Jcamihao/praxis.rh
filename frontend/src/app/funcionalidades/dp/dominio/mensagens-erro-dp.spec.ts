import { describe, expect, it } from 'vitest';
import { traduzirMensagemDp } from './mensagens-erro-dp';

describe('traduzirMensagemDp', () => {
  it.each([
    ['afastamento sobreposto', 'Afastamento sobreposto.'],
    ['fim anterior ao inicio', 'Fim anterior ao início.'],
    [
      'vinculo tem ferias agendada ou em gozo',
      'Este período cruza as férias da pessoa.',
    ],
    [
      'afastamento aberto: feche para prorrogar',
      'Afastamento aberto: feche para prorrogar.',
    ],
    [
      'prorrogacao comeca antes do fim atual',
      'Prorrogação começa antes do fim atual.',
    ],
    ['prorrogacao nao avanca o fim', 'Prorrogação não avança o fim.'],
    ['afastamento ja encerrado', 'Afastamento já encerrado.'],
    ['afastamento em andamento', 'Afastamento em andamento.'],
    [
      'vinculo tem afastamento em andamento',
      'Vínculo tem afastamento em andamento.',
    ],
    [
      'periodo ja coberto por afastamento',
      'Período já coberto por afastamento.',
    ],
    [
      'aso corrigido nao pode ser assinado',
      'ASO corrigido não pode ser assinado.',
    ],
    ['arquivo acima de 5 MB', 'Arquivo acima de 5 MB.'],
    ['conteudo mudou desde a leitura', 'Conteúdo mudou desde a leitura.'],
    ['conteudo ja assinado', 'Conteúdo já assinado.'],
    ['cat ja enviada', 'CAT já enviada.'],
    ['passo nao esta concluido', 'Passo não está concluído.'],
    ['agentes com conteudo clinico', 'Agentes com conteúdo clínico.'],
    ['override ja existente', 'Override já existente.'],
  ])('traduz "%s"', (mensagem, texto) => {
    expect(traduzirMensagemDp(mensagem)).toBe(texto);
  });

  it('mensagem desconhecida não tem tradução (quem chama usa o padrão)', () => {
    expect(traduzirMensagemDp('algo novo do servidor')).toBeUndefined();
  });

  it('não ecoa o valor digitado: a tradução é o texto fixo', () => {
    expect(traduzirMensagemDp('fim invalido')).toBeUndefined();
  });
});
