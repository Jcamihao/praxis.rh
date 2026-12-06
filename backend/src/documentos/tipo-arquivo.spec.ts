import { detectarTipo } from './tipo-arquivo';

const PDF = Buffer.from('%PDF-1.7\n...');
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);

describe('detectarTipo (pelos bytes iniciais)', () => {
  it('reconhece PDF, JPEG e PNG', () => {
    expect(detectarTipo(PDF)).toBe('application/pdf');
    expect(detectarTipo(JPEG)).toBe('image/jpeg');
    expect(detectarTipo(PNG)).toBe('image/png');
  });

  it('PNG e lido como PNG mesmo que o nome seja .pdf (o nome nao entra na conta)', () => {
    expect(detectarTipo(PNG)).toBe('image/png');
  });

  it.each([
    ['0 byte', Buffer.alloc(0)],
    ['texto', Buffer.from('oi, tudo bem')],
    ['executavel MZ', Buffer.from('MZ\x90\x00\x03\x00\x00\x00')],
    ['PNG cortado no meio da assinatura', Buffer.from([0x89, 0x50, 0x4e])],
    ['%PDF sem o hifen', Buffer.from('%PDF')],
  ])('%s devolve null', (_nome, conteudo) => {
    expect(detectarTipo(conteudo)).toBeNull();
  });
});
