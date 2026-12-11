import { ParseUUIDPipe, StreamableFile } from '@nestjs/common';
import { AdmissoesController } from './admissoes.controller';
import { AdmissoesService } from './admissoes.service';
import { BuscarAdmissoesDto } from './dto';
import { LimiteBusca } from './limite-busca';
import { type UsuarioAutenticado } from '../auth/jwt-auth.guard';
import { LimiteExcedidoFilter } from '../comum/limite-excedido';
import { type ExportacaoService } from '../exportacao/exportacao.service';

const HEADERS = '__headers__';

type Cabecalho = { name: string; value: string };

function metodoDe(nomeDoMetodo: string): object {
  return Object.getOwnPropertyDescriptor(
    AdmissoesController.prototype,
    nomeDoMetodo,
  )?.value as object;
}

function cabecalhosDe(nomeDoMetodo: string): Record<string, string> {
  const lista = Reflect.getMetadata(
    HEADERS,
    metodoDe(nomeDoMetodo),
  ) as Cabecalho[];
  return Object.fromEntries(lista.map((c) => [c.name, c.value]));
}

describe('AdmissoesController.lerArquivo', () => {
  it('declara nosniff e no-store (defesa propria, alem do helmet global)', () => {
    const cabecalhos = cabecalhosDe('lerArquivo');
    expect(cabecalhos['X-Content-Type-Options']).toBe('nosniff');
    expect(cabecalhos['Cache-Control']).toBe('no-store');
  });
});

describe('AdmissoesController.exportar', () => {
  const ID = '33333333-3333-4333-8333-333333333333';
  const usuario = {
    escritorioId: '44444444-4444-4444-8444-444444444444',
    usuarioId: '55555555-5555-4555-8555-555555555555',
  } as UsuarioAutenticado;

  it('devolve o CSV como anexo text/csv com nome do arquivo', async () => {
    const exportacao = {
      exportar: jest.fn(() =>
        Promise.resolve({ csv: 'a,b\r\n', nomeArquivo: `admissao-${ID}.csv` }),
      ),
    };
    const controller = new AdmissoesController(
      {} as never,
      {} as never,
      exportacao as unknown as ExportacaoService,
      {} as never,
    );
    const arquivo = await controller.exportar(usuario, ID);
    expect(arquivo).toBeInstanceOf(StreamableFile);
    expect(arquivo.getHeaders()).toMatchObject({
      type: 'text/csv; charset=utf-8',
      disposition: `attachment; filename="admissao-${ID}.csv"`,
    });
    expect(exportacao.exportar).toHaveBeenCalledWith(
      { escritorioId: usuario.escritorioId, usuarioId: usuario.usuarioId },
      ID,
    );
  });

  it('declara nosniff e no-store', () => {
    const cabecalhos = cabecalhosDe('exportar');
    expect(cabecalhos['X-Content-Type-Options']).toBe('nosniff');
    expect(cabecalhos['Cache-Control']).toBe('no-store');
  });

  it('responde 200 e aplica o filtro de limite (LimiteExcedidoFilter)', () => {
    expect(Reflect.getMetadata('__httpCode__', metodoDe('exportar'))).toBe(200);
    expect(
      Reflect.getMetadata('__exceptionFilters__', metodoDe('exportar')),
    ).toContain(LimiteExcedidoFilter);
  });

  it('o parametro id passa por ParseUUIDPipe', () => {
    const argumentos = Reflect.getMetadata(
      '__routeArguments__',
      AdmissoesController,
      'exportar',
    ) as Record<string, { index: number; pipes: unknown[] }>;
    const idDaRota = Object.values(argumentos).find((a) => a.index === 1);
    expect(idDaRota?.pipes).toContain(ParseUUIDPipe);
  });
});

describe('AdmissoesController.buscar', () => {
  const usuario = {
    escritorioId: '44444444-4444-4444-8444-444444444444',
    usuarioId: '55555555-5555-4555-8555-555555555555',
  } as UsuarioAutenticado;

  it('conta a busca no limite antes de chamar o service', async () => {
    const chamadas: string[] = [];
    const limite = {
      contar: jest.fn(() => {
        chamadas.push('contar');
      }),
    };
    const service = {
      buscar: jest.fn(() => {
        chamadas.push('buscar');
        return Promise.resolve({ itens: [], total: 0, limitado: false });
      }),
    };
    const controller = new AdmissoesController(
      service as unknown as AdmissoesService,
      {} as never,
      {} as never,
      limite as unknown as LimiteBusca,
    );
    const dto = Object.assign(new BuscarAdmissoesDto(), {
      termo: 'jose',
      limite: 20,
      pagina: 1,
    });
    await controller.buscar(usuario, dto);
    expect(limite.contar).toHaveBeenCalledWith(usuario.usuarioId);
    expect(chamadas).toEqual(['contar', 'buscar']);
    expect(service.buscar).toHaveBeenCalledWith(usuario.escritorioId, dto);
  });

  it('chama o service com o escritorio do token, nunca com um id vindo do corpo', async () => {
    const service = {
      buscar: jest.fn(() =>
        Promise.resolve({ itens: [], total: 0, limitado: false }),
      ),
    };
    const limite = { contar: jest.fn() };
    const controller = new AdmissoesController(
      service as unknown as AdmissoesService,
      {} as never,
      {} as never,
      limite as unknown as LimiteBusca,
    );
    const dto = Object.assign(new BuscarAdmissoesDto(), {
      termo: 'jose',
      limite: 20,
      pagina: 1,
    });
    await controller.buscar(usuario, dto);
    expect(service.buscar).toHaveBeenCalledWith(usuario.escritorioId, dto);
  });

  it('responde 200, declara no-store e aplica o filtro de limite (429 com Retry-After)', () => {
    expect(Reflect.getMetadata('__httpCode__', metodoDe('buscar'))).toBe(200);
    expect(cabecalhosDe('buscar')['Cache-Control']).toBe('no-store');
    expect(
      Reflect.getMetadata('__exceptionFilters__', metodoDe('buscar')),
    ).toContain(LimiteExcedidoFilter);
  });
});

describe('AdmissoesController.indicadores', () => {
  const usuario = {
    escritorioId: '44444444-4444-4444-8444-444444444444',
    usuarioId: '55555555-5555-4555-8555-555555555555',
  } as UsuarioAutenticado;

  it('chama o service com o escritorio do token e devolve o dto dele', async () => {
    const dto = { abertas: 1, comecamEm7Dias: 0, paraConferir: 2 };
    const service = { indicadores: jest.fn(() => Promise.resolve(dto)) };
    const controller = new AdmissoesController(
      service as unknown as AdmissoesService,
      {} as never,
      {} as never,
      {} as never,
    );
    await expect(controller.indicadores(usuario)).resolves.toEqual(dto);
    expect(service.indicadores).toHaveBeenCalledWith(usuario.escritorioId);
  });

  it('declara no-store', () => {
    expect(cabecalhosDe('indicadores')['Cache-Control']).toBe('no-store');
  });
});

describe('AdmissoesController.definirValidade', () => {
  it('papeis ADMIN e ANALISTA (rota nao aberta a qualquer papel)', () => {
    expect(Reflect.getMetadata('papeis', metodoDe('definirValidade'))).toEqual([
      'ADMIN',
      'ANALISTA',
    ]);
  });
});
