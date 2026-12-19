import { UnauthorizedException } from '@nestjs/common';
import bcrypt from 'bcrypt';
import { LimiteTentativasService } from '../limite-tentativas/limite-tentativas.guard';
import { AuthService, CUSTO_BCRYPT } from './auth.service';

function montar() {
  const runLogin = jest.fn().mockResolvedValue(null);
  const run = jest.fn((_e: string, fn: (tx: unknown) => unknown) =>
    fn({ usuario: { findFirst } }),
  );
  const findFirst = jest.fn().mockResolvedValue(null);
  const service = new AuthService(
    { runLogin, run } as never,
    undefined as never,
    undefined as never,
    new LimiteTentativasService(),
    undefined as never,
  );
  return { service, runLogin, findFirst };
}

describe('AuthService', () => {
  it('hash falso tem o MESMO custo do bcrypt real (12), para o e-mail inexistente gastar o mesmo tempo', async () => {
    const { service } = montar();
    await service.onModuleInit();
    const falso = (service as unknown as { hashFalso: string }).hashFalso;
    expect(CUSTO_BCRYPT).toBe(12);
    expect(bcrypt.getRounds(falso)).toBe(CUSTO_BCRYPT);
  });

  it('e-mail mal formado nao chega ao banco e cai na mesma credencial invalida', async () => {
    const { service, runLogin } = montar();
    await service.onModuleInit();
    await expect(service.login('lixo', 'qualquer', '1.1.1.1')).rejects.toEqual(
      new UnauthorizedException({
        statusCode: 401,
        message: 'Credenciais invalidas',
      }),
    );
    expect(runLogin).not.toHaveBeenCalled();
  });

  it('e-mail bem formado consulta o banco ja normalizado (trim e minusculas)', async () => {
    const { service, runLogin } = montar();
    await service.onModuleInit();
    await expect(
      service.login('  ANA@Escritorio.com ', 'qualquer', '1.1.1.1'),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(runLogin).toHaveBeenCalledWith(
      'ana@escritorio.com',
      expect.any(Function),
    );
  });

  it('eu() devolve testeAte em ISO quando o escritorio tem teste, e null quando nao tem', async () => {
    const perfil = (testeAte: Date | null) =>
      ({
        id: 'u1',
        nome: 'Ana',
        email: 'ana@x.test',
        papel: 'ADMIN',
        escritorio: { id: 'e1', nome: 'Escritorio', testeAte },
      }) as const;
    const teste = new Date('2027-01-15T12:00:00.000Z');
    for (const [testeAte, esperado] of [
      [teste, teste.toISOString()],
      [null, null],
    ] as const) {
      const findFirst = jest.fn().mockResolvedValue(perfil(testeAte));
      const run = jest.fn((_e: string, fn: (tx: unknown) => unknown) =>
        fn({ usuario: { findFirst } }),
      );
      const modulos = { ativosDoUsuario: jest.fn().mockResolvedValue([]) };
      const service = new AuthService(
        { run } as never,
        undefined as never,
        undefined as never,
        undefined as never,
        modulos as never,
      );
      const eu = await service.eu({
        usuarioId: 'u1',
        escritorioId: 'e1',
        papel: 'ADMIN',
        sessaoId: 's1',
      });
      expect(eu.testeAte).toBe(esperado);
      expect(eu.escritorio).toEqual({ id: 'e1', nome: 'Escritorio' });
    }
  });

  it('eu() filtra por id E escritorioId do token (alem do RLS)', async () => {
    const { service, findFirst } = montar();
    await expect(
      service.eu({
        usuarioId: 'u1',
        escritorioId: 'e1',
        papel: 'ADMIN',
        sessaoId: 's1',
      }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'u1', escritorioId: 'e1' } }),
    );
  });
});
