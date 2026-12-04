import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AdmissaoPainel } from '../dominio/admissao-painel';
import { ListarAdmissoesUseCase } from './listar-admissoes.use-case';
import { MontarMensagemLink } from './montar-mensagem-link';
import { RepositorioAdmissoes } from './repositorio-admissoes';

const item: AdmissaoPainel = {
  id: 'a1',
  empresaNome: 'Acme Ltda',
  pessoaNome: 'Maria Teste',
  cargo: 'Auxiliar',
  dataInicio: '2026-12-15',
  status: 'AGUARDANDO_CANDIDATO',
  diasAteInicio: 12,
  pendentes: 1,
  paraConferir: 0,
};

describe('ListarAdmissoesUseCase', () => {
  const listar = vi.fn();
  const buscar = vi.fn();

  beforeEach(() => {
    listar.mockReset();
    buscar.mockReset();
    TestBed.configureTestingModule({
      providers: [
        { provide: RepositorioAdmissoes, useValue: { listar, buscar } },
      ],
    });
  });

  it('sem termo chama listar e limita como não limitado', async () => {
    listar.mockResolvedValue({ itens: [item], total: 1 });

    const resultado = await TestBed.inject(ListarAdmissoesUseCase).executar(
      { pagina: 1, limite: 20 },
      '   ',
    );

    expect(listar).toHaveBeenCalledWith({ pagina: 1, limite: 20 });
    expect(buscar).not.toHaveBeenCalled();
    expect(resultado).toEqual({ itens: [item], total: 1, limitado: false });
  });

  it('com termo chama buscar com o termo aparado', async () => {
    buscar.mockResolvedValue({ itens: [item], total: 1, limitado: true });

    const resultado = await TestBed.inject(ListarAdmissoesUseCase).executar(
      { status: 'EM_CONFERENCIA', pagina: 2, limite: 20 },
      '  josé  ',
    );

    expect(buscar).toHaveBeenCalledWith({
      status: 'EM_CONFERENCIA',
      pagina: 2,
      limite: 20,
      termo: 'josé',
    });
    expect(resultado.limitado).toBe(true);
  });
});

describe('MontarMensagemLink', () => {
  it('monta o endereço /app/admissao/<token> com a validade em Brasília', () => {
    const mensagem = TestBed.runInInjectionContext(() =>
      new MontarMensagemLink().montar(
        'http://localhost:4200',
        'TOKEN123',
        '2026-12-08T15:00:00.000Z',
      ),
    );

    expect(mensagem).toContain('http://localhost:4200/app/admissao/TOKEN123');
    expect(mensagem).toContain('08/12/2026');
    expect(mensagem).toContain('12:00');
  });

  it('não leva dado do candidato além do link e da validade', () => {
    const mensagem = TestBed.runInInjectionContext(() =>
      new MontarMensagemLink().montar(
        'http://x',
        'T',
        '2026-12-08T15:00:00.000Z',
      ),
    );

    expect(mensagem).not.toMatch(/Maria|CPF|cpf/);
    const linhas = mensagem.split('\n');
    expect(linhas).toHaveLength(4);
    expect(linhas[1]).toBe('http://x/app/admissao/T');
  });

  it('tolera origem com barra final', () => {
    const mensagem = TestBed.runInInjectionContext(() =>
      new MontarMensagemLink().montar(
        'https://praxis.com.br/',
        'T',
        '2026-12-08T15:00:00.000Z',
      ),
    );

    expect(mensagem).toContain('https://praxis.com.br/app/admissao/T');
  });
});
