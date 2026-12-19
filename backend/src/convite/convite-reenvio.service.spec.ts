import { HttpException, Logger, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { ConviteReenvioService } from './convite-reenvio.service';
import {
  ErroTransporteDesligado,
  type EnvioRequest,
  type TransporteEmail,
} from '../mensageria/transporte';

const AGORA = new Date('2026-12-16T12:00:00.000Z');
const escritorioId = randomUUID();
const adminId = randomUUID();
const usuarioId = randomUUID();
const conviteId = randomUUID();
const USUARIO = { nome: 'Ana Teste', email: 'ana@escritorio.test' };

type Opcoes = {
  usuario?: { nome: string; email: string } | null;
  recentes?: number;
  falhaAuditoria?: boolean;
  enviar?: jest.Mock<Promise<void>, [EnvioRequest]>;
};

function montar(opcoes: Opcoes = {}) {
  const criarConvite = jest.fn().mockResolvedValue({ id: conviteId });
  const acharUsuario = jest
    .fn()
    .mockResolvedValue(opcoes.usuario === undefined ? USUARIO : opcoes.usuario);
  const contarConvites = jest.fn().mockResolvedValue(opcoes.recentes ?? 0);
  const tx = {
    $queryRaw: jest.fn().mockResolvedValue([]),
    auditoria: { create: jest.fn().mockResolvedValue({}) },
    usuario: { findFirst: acharUsuario },
    conviteUsuario: {
      count: contarConvites,
      updateMany: jest.fn().mockResolvedValue({ count: 0 }),
      create: criarConvite,
    },
  };
  const tenant = {
    run: jest.fn((_esc: string, fn: (t: typeof tx) => Promise<unknown>) =>
      fn(tx),
    ),
  };
  const registrar = opcoes.falhaAuditoria
    ? jest.fn().mockRejectedValue(new Error('db'))
    : jest.fn().mockResolvedValue(undefined);
  const enviar = opcoes.enviar ?? jest.fn().mockResolvedValue(undefined);
  const transporte: TransporteEmail = { enviar };
  const servico = new ConviteReenvioService(
    tenant as never,
    { registrar },
    () => AGORA,
    transporte,
  );
  return { servico, criarConvite, enviar, registrar };
}

const primeiro = <T>(m: jest.Mock): T => (m.mock.calls[0] as unknown[])[0] as T;

describe('ConviteReenvioService.reenviar', () => {
  it('emite convite novo, envia e devolve so o estado', async () => {
    const { servico, enviar, registrar } = montar();
    const resposta = await servico.reenviar(escritorioId, adminId, usuarioId);
    expect(resposta).toEqual({ estado: 'ENVIADO' });
    expect(enviar).toHaveBeenCalledTimes(1);
    expect(primeiro<EnvioRequest>(enviar).para).toBe('ana@escritorio.test');
    expect(JSON.stringify(resposta)).not.toMatch(/convite\/|token/);
    expect(registrar).toHaveBeenCalledWith(
      expect.anything(),
      { escritorioId, usuarioId: adminId },
      'ENVIOU_CONVITE',
      'ConviteUsuario',
      conviteId,
    );
  });

  it('grava o convite com criadoEm do relogio', async () => {
    const { servico, criarConvite } = montar();
    await servico.reenviar(escritorioId, adminId, usuarioId);
    expect(
      primeiro<{ data: Record<string, unknown> }>(criarConvite).data,
    ).toMatchObject({
      criadoEm: AGORA,
      usuarioId,
      escritorioId,
    });
  });

  it('usuario ausente (inexistente, ativo ou de outro escritorio): 404', async () => {
    const { servico } = montar({ usuario: null });
    await expect(
      servico.reenviar(escritorioId, adminId, usuarioId),
    ).rejects.toThrow(NotFoundException);
  });

  it('4a tentativa na hora: 429 sem emitir nem enviar', async () => {
    const { servico, enviar, criarConvite } = montar({ recentes: 3 });
    const erro: unknown = await servico
      .reenviar(escritorioId, adminId, usuarioId)
      .catch((e: unknown) => e);
    expect(erro).toBeInstanceOf(HttpException);
    expect((erro as HttpException).getStatus()).toBe(429);
    expect(enviar).not.toHaveBeenCalled();
    expect(criarConvite).not.toHaveBeenCalled();
  });

  it('transporte desligado: devolve DESLIGADO e o convite novo fica gravado', async () => {
    const enviar = jest.fn().mockRejectedValue(new ErroTransporteDesligado());
    const { servico, criarConvite } = montar({ enviar });
    await expect(
      servico.reenviar(escritorioId, adminId, usuarioId),
    ).resolves.toEqual({ estado: 'DESLIGADO' });
    expect(criarConvite).toHaveBeenCalled();
  });

  it('token nunca vai para auditoria, log nem retorno (nem com auditoria falha)', async () => {
    const avisos = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    const { servico, enviar, registrar, criarConvite } = montar({
      falhaAuditoria: true,
    });
    const resposta = await servico.reenviar(escritorioId, adminId, usuarioId);
    const token = /\/convite\/([\w-]+)/.exec(
      primeiro<EnvioRequest>(enviar).texto,
    )?.[1];
    expect(token).toBeTruthy();
    const hash = primeiro<{ data: { hashToken: string } }>(criarConvite).data
      .hashToken;
    expect(hash).not.toBe(token);
    const visivel = JSON.stringify([
      resposta,
      registrar.mock.calls,
      avisos.mock.calls,
    ]);
    expect(visivel).not.toContain(token);
    avisos.mockRestore();
  });

  it('falha da auditoria depois do envio nao muda a resposta nem repete o envio', async () => {
    const { servico, enviar } = montar({ falhaAuditoria: true });
    await servico.reenviar(escritorioId, adminId, usuarioId);
    expect(enviar).toHaveBeenCalledTimes(1);
  });

  it('falha da auditoria depois do envio nao muda a resposta', async () => {
    const { servico } = montar({ falhaAuditoria: true });
    await expect(
      servico.reenviar(escritorioId, adminId, usuarioId),
    ).resolves.toEqual({ estado: 'ENVIADO' });
  });
});
