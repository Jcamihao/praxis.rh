import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  UnprocessableEntityException,
} from '@nestjs/common';
import bcrypt from 'bcrypt';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { hashDoToken } from '../links/link-candidato.service';
import { LimiteCandidato } from '../publico/limite-candidato';
import { ConviteInvalidoException, ConviteService } from './convite.service';
import { VALIDADE_CONVITE_HORAS } from './grava-convite';

const AGORA = new Date('2026-12-16T12:00:00.000Z');
type Chamada = { data: Record<string, unknown> };
const argumentos = (m: jest.Mock): Chamada[] =>
  (m.mock.calls as unknown[][]).map((c) => c[0] as Chamada);
const SETENTA_E_DUAS_HORAS_MS = VALIDADE_CONVITE_HORAS * 60 * 60 * 1000;
const SENHA = 'cavalo-azul-7-mesa';
const TOKEN = 'token-de-teste-com-mais-de-vinte-caracteres';
const MENSAGEM_UNICA = 'convite invalido ou expirado';

type Estado = { usadoEm: Date | null; revogadoEm: Date | null; expiraEm: Date };

const escritorioId = randomUUID();
const usuarioId = randomUUID();
const conviteId = randomUUID();

const VIGENTE: Estado = {
  usadoEm: null,
  revogadoEm: null,
  expiraEm: new Date(AGORA.getTime() + 1000 * 60 * 60),
};
const USUARIO_PENDENTE = {
  id: usuarioId,
  nome: 'Ana Teste',
  email: 'ana@escritorio.com',
  ativo: false,
  desativadoEm: null,
};

type Cenario = {
  convite?: { id: string; escritorioId: string; usuarioId: string } | null;
  estado?: Estado;
  usuario?:
    | typeof USUARIO_PENDENTE
    | { ativo: boolean; desativadoEm?: Date | null }
    | null;
};

function montar(cenario: Cenario = {}) {
  const convite =
    'convite' in cenario
      ? cenario.convite
      : { id: conviteId, escritorioId, usuarioId };
  const estado = cenario.estado ?? VIGENTE;
  const usuario = 'usuario' in cenario ? cenario.usuario : USUARIO_PENDENTE;
  const tx = {
    conviteUsuario: {
      findFirst: jest.fn().mockResolvedValue(convite),
      updateMany: jest.fn().mockResolvedValue({ count: 0 }),
      create: jest.fn().mockResolvedValue({ id: conviteId }),
      update: jest.fn().mockResolvedValue({}),
    },
    $queryRaw: jest.fn().mockResolvedValue([estado]),
    usuario: {
      findFirst: jest.fn().mockResolvedValue(usuario),
      update: jest.fn().mockResolvedValue({}),
    },
    sessao: { updateMany: jest.fn().mockResolvedValue({ count: 0 }) },
    auditoria: { create: jest.fn().mockResolvedValue({}) },
  };
  const tenant = {
    runConvite: jest.fn(
      (_hash: string, fn: (t: unknown, a: unknown) => Promise<unknown>) =>
        fn(tx, jest.fn().mockResolvedValue(undefined)),
    ),
  };
  const limite = {
    exigirIpLiberado: jest.fn(),
    registrarFalhaDeToken: jest.fn(),
  };
  const service = new ConviteService(
    tenant as never,
    new AuditoriaService(),
    limite as unknown as LimiteCandidato,
    () => AGORA,
  );
  return { service, tx, tenant, limite };
}

describe('ConviteService.emitir', () => {
  it('grava so o hash, com validade de 72 h, revoga os pendentes e audita sem token', async () => {
    const { service, tx } = montar();
    const { token, expiraEm } = await service.emitir(tx as never, {
      escritorioId,
      usuarioId,
    });
    expect(expiraEm.getTime() - AGORA.getTime()).toBe(SETENTA_E_DUAS_HORAS_MS);
    expect(tx.conviteUsuario.updateMany).toHaveBeenCalledWith({
      where: { usuarioId, escritorioId, usadoEm: null, revogadoEm: null },
      data: { revogadoEm: AGORA },
    });
    const criado = argumentos(tx.conviteUsuario.create)[0].data;
    expect(criado.hashToken).toBe(hashDoToken(token));
    expect(JSON.stringify(tx.conviteUsuario.create.mock.calls)).not.toContain(
      token,
    );
    expect(JSON.stringify(tx.auditoria.create.mock.calls)).not.toContain(token);
    expect(argumentos(tx.auditoria.create)[0].data.acao).toBe('EMITIU_CONVITE');
  });

  it('trava a linha do usuario antes de revogar e criar', async () => {
    const { service, tx } = montar();
    const ordem: string[] = [];
    tx.$queryRaw.mockImplementation(() => {
      ordem.push('trava');
      return Promise.resolve([]);
    });
    tx.conviteUsuario.updateMany.mockImplementation(() => {
      ordem.push('revoga');
      return Promise.resolve({ count: 0 });
    });
    await service.emitir(tx as never, { escritorioId, usuarioId });
    expect(ordem).toEqual(['trava', 'revoga']);
    expect(JSON.stringify(tx.$queryRaw.mock.calls)).toContain(
      'FOR NO KEY UPDATE',
    );
  });

  it('recusa usuario que nao esta pendente (ativo)', async () => {
    const { service, tx } = montar({ usuario: null });
    await expect(
      service.emitir(tx as never, { escritorioId, usuarioId }),
    ).rejects.toThrow('convite: usuario nao pendente');
    expect(tx.conviteUsuario.create).not.toHaveBeenCalled();
  });
});

describe('ConviteService.aceitar: convite invalido vira sempre a mesma mensagem', () => {
  it.each<[string, Cenario]>([
    ['inexistente', { convite: null }],
    ['ja usado', { estado: { ...VIGENTE, usadoEm: AGORA } }],
    ['revogado', { estado: { ...VIGENTE, revogadoEm: AGORA } }],
    ['expirado', { estado: { ...VIGENTE, expiraEm: AGORA } }],
    [
      'expira exatamente agora',
      { estado: { ...VIGENTE, expiraEm: new Date(AGORA.getTime()) } },
    ],
    ['usuario ja ativo', { usuario: { ativo: true, desativadoEm: null } }],
    [
      'usuario desativado',
      { usuario: { ativo: false, desativadoEm: new Date(AGORA) } },
    ],
  ])(
    '%s: 400 com a mensagem unica e conta a falha por IP',
    async (_nome, cenario) => {
      const { service, limite } = montar(cenario);
      const erro = await service
        .aceitar(TOKEN, SENHA, '10.0.0.1')
        .catch((e: unknown) => e);
      expect(erro).toBeInstanceOf(ConviteInvalidoException);
      expect(erro).toBeInstanceOf(BadRequestException);
      expect((erro as Error).message).toBe(MENSAGEM_UNICA);
      expect(limite.registrarFalhaDeToken).toHaveBeenCalledWith('10.0.0.1');
    },
  );

  it('token de formato errado nem chega ao banco e conta a falha', async () => {
    const { service, tenant, limite } = montar();
    await expect(service.aceitar('curto', SENHA, '10.0.0.1')).rejects.toThrow(
      MENSAGEM_UNICA,
    );
    expect(tenant.runConvite).not.toHaveBeenCalled();
    expect(limite.registrarFalhaDeToken).toHaveBeenCalledWith('10.0.0.1');
  });

  it('IP bloqueado pelo limite nao toca o banco', async () => {
    const { service, tenant, limite } = montar();
    limite.exigirIpLiberado.mockImplementation(() => {
      throw new Error('limite');
    });
    await expect(service.aceitar(TOKEN, SENHA, '10.0.0.1')).rejects.toThrow(
      'limite',
    );
    expect(tenant.runConvite).not.toHaveBeenCalled();
  });
});

describe('ConviteService.aceitar: senha e consumo', () => {
  it('senha fraca: 422, convite continua valido e nenhuma falha de token', async () => {
    const { service, tx, limite } = montar();
    await expect(
      service.aceitar(TOKEN, '1234', '10.0.0.1'),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
    expect(tx.conviteUsuario.update).not.toHaveBeenCalled();
    expect(tx.usuario.update).not.toHaveBeenCalled();
    expect(limite.registrarFalhaDeToken).not.toHaveBeenCalled();
  });

  it('senha fora do formato (vazia) recusa antes do banco', async () => {
    const { service, tenant } = montar();
    await expect(service.aceitar(TOKEN, '', '10.0.0.1')).rejects.toThrow(
      'senha invalida',
    );
    expect(tenant.runConvite).not.toHaveBeenCalled();
  });

  it('sucesso: ativa o usuario com hash novo, marca uso, derruba sessoes e audita', async () => {
    const { service, tx, limite } = montar();
    await service.aceitar(TOKEN, SENHA, '10.0.0.1');
    const usuarioAtualizado = argumentos(tx.usuario.update)[0].data;
    expect(usuarioAtualizado.ativo).toBe(true);
    expect(usuarioAtualizado.senhaHash).not.toBe(SENHA);
    expect(
      await bcrypt.compare(SENHA, usuarioAtualizado.senhaHash as string),
    ).toBe(true);
    expect(tx.conviteUsuario.update).toHaveBeenCalledWith({
      where: { id: conviteId },
      data: { usadoEm: AGORA },
    });
    expect(tx.sessao.updateMany).toHaveBeenCalledWith({
      where: { escritorioId, usuarioId, revogadaEm: null },
      data: { revogadaEm: AGORA },
    });
    const auditoria = argumentos(tx.auditoria.create)[0].data;
    expect(auditoria).toMatchObject({
      acao: 'ACEITOU_CONVITE',
      alvo: `Usuario:${usuarioId}`,
    });
    expect(JSON.stringify(auditoria)).not.toContain(SENHA);
    expect(limite.registrarFalhaDeToken).not.toHaveBeenCalled();
  });
});
