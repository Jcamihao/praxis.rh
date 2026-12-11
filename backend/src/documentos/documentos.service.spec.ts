import { ConflictException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { DocumentosService } from './documentos.service';

const ESC = randomUUID();
const ADMISSAO = randomUUID();
const PDF = Buffer.concat([Buffer.from('%PDF-1.4\n'), Buffer.alloc(200, 0x20)]);

// tx falso: o documento existente (com arquivo antigo) e o updateMany que registra o reenvio.
function montar(status: string) {
  const updateMany = jest.fn(() => Promise.resolve({ count: 1 }));
  const tx = {
    documentoEnviado: {
      findFirst: jest.fn(() =>
        Promise.resolve({ id: randomUUID(), status, arquivoId: 'arq-antigo' }),
      ),
      updateMany,
    },
  };
  const armazenamento = {
    gravar: jest.fn(() => Promise.resolve('arq-novo')),
    apagar: jest.fn(() => Promise.resolve()),
    ler: jest.fn(),
  };
  const servico = new DocumentosService(armazenamento);
  return { servico, tx, updateMany };
}

describe('DocumentosService.substituir (reenvio do candidato)', () => {
  it('reenvio zera a validade: a conferencia seguinte define outra', async () => {
    const { servico, tx, updateMany } = montar('ILEGIVEL');
    await servico.substituir(tx as never, ESC, ADMISSAO, 'CPF', PDF);
    expect(updateMany.mock.calls[0]).toBeDefined();
    const args = updateMany.mock.calls[0] as unknown as [
      { data: Record<string, unknown> },
    ];
    expect(args[0].data).toEqual(
      expect.objectContaining({ status: 'ENVIADO', validade: null }),
    );
  });

  it('documento APROVADO nao e substituido (409), e nada e gravado', async () => {
    const { servico, tx, updateMany } = montar('APROVADO');
    await expect(
      servico.substituir(tx as never, ESC, ADMISSAO, 'CPF', PDF),
    ).rejects.toThrow(ConflictException);
    expect(updateMany).not.toHaveBeenCalled();
  });
});

describe('DocumentosService.substituir: zera a validade em qualquer status reenviavel', () => {
  it.each(['ENVIADO', 'PENDENTE', 'ILEGIVEL'])(
    'reenvio de %s grava validade null',
    async (status) => {
      const { servico, tx, updateMany } = montar(status);
      await servico.substituir(tx as never, ESC, ADMISSAO, 'CPF', PDF);
      const args = updateMany.mock.calls[0] as unknown as [
        { data: Record<string, unknown> },
      ];
      expect(args[0].data).toHaveProperty('validade', null);
    },
  );
});
