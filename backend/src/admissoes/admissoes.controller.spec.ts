import { AdmissoesController } from './admissoes.controller';
import { StreamableFile } from '@nestjs/common';
import { type UsuarioAutenticado } from '../auth/jwt-auth.guard';
import { type ExportacaoService } from '../exportacao/exportacao.service';

const HEADERS = '__headers__';

type Cabecalho = { name: string; value: string };

function cabecalhosDe(nomeDoMetodo: string): Record<string, string> {
  const metodo: unknown = Object.getOwnPropertyDescriptor(
    AdmissoesController.prototype,
    nomeDoMetodo,
  )?.value;
  const lista = Reflect.getMetadata(HEADERS, metodo as object) as Cabecalho[];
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
    );
    const arquivo = await controller.exportar(usuario, ID);
    expect(arquivo).toBeInstanceOf(StreamableFile);
    expect(arquivo.getHeaders()).toMatchObject({
      type: 'text/csv; charset=utf-8',
      disposition: `attachment; filename="admissao-${ID}.csv"`,
    });
    expect(exportacao.exportar).toHaveBeenCalledWith(
      usuario.escritorioId,
      usuario.usuarioId,
      ID,
    );
  });

  it('declara nosniff e no-store', () => {
    const cabecalhos = cabecalhosDe('exportar');
    expect(cabecalhos['X-Content-Type-Options']).toBe('nosniff');
    expect(cabecalhos['Cache-Control']).toBe('no-store');
  });
});
