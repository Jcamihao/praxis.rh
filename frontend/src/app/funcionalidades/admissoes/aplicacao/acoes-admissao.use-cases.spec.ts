import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  AdmissaoDetalhe,
  DocumentoAdmissao,
} from '../dominio/admissao-detalhe';
import { AprovarDocumentoUseCase } from './aprovar-documento.use-case';
import { BaixarDocumentoUseCase } from './baixar-documento.use-case';
import { CancelarAdmissaoUseCase } from './cancelar-admissao.use-case';
import { ExportarAdmissaoUseCase } from './exportar-admissao.use-case';
import { GerarNovoLinkUseCase } from './gerar-novo-link.use-case';
import { MarcarIlegivelUseCase } from './marcar-ilegivel.use-case';
import { ObterAdmissaoUseCase } from './obter-admissao.use-case';
import { RepositorioAdmissoes } from './repositorio-admissoes';

const documento: DocumentoAdmissao = {
  id: 'd1',
  tipo: 'RG_CNH',
  obrigatorio: true,
  status: 'ENVIADO',
  mime: 'image/png',
  tamanho: 1024,
  enviadoEm: '2026-12-02T10:00:00.000Z',
};
const detalhe = { id: 'a1' } as AdmissaoDetalhe;

describe('casos de uso das ações da admissão', () => {
  const repositorio = {
    detalhe: vi.fn(),
    aprovarDocumento: vi.fn(),
    marcarDocumentoIlegivel: vi.fn(),
    baixarDocumento: vi.fn(),
    gerarNovoLink: vi.fn(),
    cancelar: vi.fn(),
    exportar: vi.fn(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    TestBed.configureTestingModule({
      providers: [{ provide: RepositorioAdmissoes, useValue: repositorio }],
    });
  });

  it('obter, aprovar, marcar ilegível, novo link e cancelar delegam ao repositório com os ids certos', async () => {
    repositorio.detalhe.mockResolvedValue(detalhe);
    repositorio.aprovarDocumento.mockResolvedValue(detalhe);
    repositorio.marcarDocumentoIlegivel.mockResolvedValue(detalhe);
    repositorio.gerarNovoLink.mockResolvedValue({
      token: 't',
      linkExpiraEm: 'x',
    });
    repositorio.cancelar.mockResolvedValue(detalhe);

    await TestBed.inject(ObterAdmissaoUseCase).executar('a1');
    await TestBed.inject(AprovarDocumentoUseCase).executar('a1', 'd1');
    await TestBed.inject(MarcarIlegivelUseCase).executar('a1', 'd1');
    await TestBed.inject(GerarNovoLinkUseCase).executar('a1');
    await TestBed.inject(CancelarAdmissaoUseCase).executar('a1');

    expect(repositorio.detalhe).toHaveBeenCalledWith('a1');
    expect(repositorio.aprovarDocumento).toHaveBeenCalledWith('a1', 'd1');
    expect(repositorio.marcarDocumentoIlegivel).toHaveBeenCalledWith(
      'a1',
      'd1',
    );
    expect(repositorio.gerarNovoLink).toHaveBeenCalledWith('a1');
    expect(repositorio.cancelar).toHaveBeenCalledWith('a1');
  });

  it('baixar documento devolve o conteúdo com o nome pelo tipo e mime', async () => {
    const conteudo = new Blob(['x']);
    repositorio.baixarDocumento.mockResolvedValue(conteudo);

    const arquivo = await TestBed.inject(BaixarDocumentoUseCase).executar(
      'a1',
      documento,
    );

    expect(repositorio.baixarDocumento).toHaveBeenCalledWith('a1', 'd1');
    expect(arquivo).toEqual({ conteudo, nomeArquivo: 'rg_cnh.png' });
  });

  it('exportar devolve o CSV e o nome que o repositório trouxe', async () => {
    const arquivo = {
      conteudo: new Blob(['csv']),
      nomeArquivo: 'admissao-a1.csv',
    };
    repositorio.exportar.mockResolvedValue(arquivo);

    await expect(
      TestBed.inject(ExportarAdmissaoUseCase).executar('a1'),
    ).resolves.toBe(arquivo);
    expect(repositorio.exportar).toHaveBeenCalledWith('a1');
  });
});
