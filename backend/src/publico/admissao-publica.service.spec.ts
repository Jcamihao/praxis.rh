import {
  AdmissaoPublicaService,
  situacaoPublica,
} from './admissao-publica.service';
import { LinkInvalidoException } from './link-invalido.exception';

// Sem banco: o que o service devolve ao candidato e o que ele recusa antes de tocar o banco.
describe('situacaoPublica', () => {
  it('APROVADO e ENVIADO viram ENVIADO; PENDENTE vira FALTA; ILEGIVEL fica', () => {
    expect(situacaoPublica('APROVADO')).toBe('ENVIADO');
    expect(situacaoPublica('ENVIADO')).toBe('ENVIADO');
    expect(situacaoPublica('PENDENTE')).toBe('FALTA');
    expect(situacaoPublica('ILEGIVEL')).toBe('ILEGIVEL');
  });
});

describe('AdmissaoPublicaService: token recusado antes do banco', () => {
  function montar() {
    const runLink = jest.fn();
    const tenant = { runLink };
    const service = new AdmissaoPublicaService(
      tenant as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {
        exigirIpLiberado: jest.fn(),
        registrarFalhaDeToken: jest.fn(),
      } as never,
      {} as never,
    );
    return { service, runLink };
  }

  it.each([
    undefined,
    '',
    'a'.repeat(42),
    'a'.repeat(44),
    'a'.repeat(10 * 1024),
    'a'.repeat(42) + '!',
  ])('token %j: link invalido sem abrir transacao', async (token) => {
    const { service, runLink } = montar();
    await expect(service.ler(token, '10.0.0.1')).rejects.toBeInstanceOf(
      LinkInvalidoException,
    );
    expect(runLink).not.toHaveBeenCalled();
  });
});
