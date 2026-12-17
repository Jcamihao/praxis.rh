import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  GerarMestreFolhaUseCase,
  GravarMestreFolhaUseCase,
  ObterMestreFolhaUseCase,
} from '../../aplicacao/mestre-folha.use-cases';
import { ListarConvencoesFolhaUseCase } from '../../aplicacao/convencoes-folha.use-cases';
import type { MestreFolha } from '../../dominio/mestre-folha';
import { TelaFolhaPessoaService } from './tela-folha-pessoa.service';
import { TelaFolhaPessoa } from './tela-folha-pessoa';

const mestre: MestreFolha = {
  id: 'm1',
  vinculoId: 'v1',
  cbo: '848305',
  sindicato: 'Sindipan SP',
  minutosMensais: 13200,
  adicionalHe50Bps: 5000,
  adicionalHe100Bps: 10000,
  adicionalNoturnoBps: 2000,
  horaNoturnaMinutos: 52,
  noturnoDas: '22:00',
  noturnoAte: '05:00',
  limiteHeMensalMinutos: null,
  tetoHeMensalMinutos: 840,
  usaBancoDeHoras: false,
  insalubridadeBps: null,
  periculosidadeBps: null,
  pencao: null,
  dadosBancarios: null,
  vtValorCentavos: null,
  beneficioValorCentavos: null,
  convencaoFolhaId: null,
  salarios: [],
  dependentes: [],
};

describe('TelaFolhaPessoa — Falta preencher (A2)', () => {
  const obter = vi.fn();
  const gravar = vi.fn();
  const gerar = vi.fn();
  const listar = vi.fn();

  beforeEach(() => {
    obter.mockReset();
    gravar.mockReset();
    gerar.mockReset();
    listar.mockReset();
    TestBed.configureTestingModule({
      providers: [
        { provide: ObterMestreFolhaUseCase, useValue: { executar: obter } },
        { provide: GravarMestreFolhaUseCase, useValue: { executar: gravar } },
        { provide: GerarMestreFolhaUseCase, useValue: { executar: gerar } },
        {
          provide: ListarConvencoesFolhaUseCase,
          useValue: { executar: listar },
        },
      ],
    });
  });

  const montar = async () => {
    const fixture = TestBed.createComponent(TelaFolhaPessoa);
    fixture.componentRef.setInput('vinculoId', 'v1');
    fixture.componentRef.setInput('empresaClienteId', 'e1');
    fixture.detectChanges();
    const elemento = fixture.nativeElement as HTMLElement;
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(elemento.textContent).toContain('ainda não tem mestre de folha.');
    });
    return { fixture, elemento };
  };

  it('mostra "Falta preencher" com o que o backend devolve ao gerar', async () => {
    obter.mockResolvedValue(null);
    listar.mockResolvedValue([]);
    gerar.mockResolvedValue({ ...mestre, faltando: ['salario', 'banco'] });
    const { fixture, elemento } = await montar();

    const servico = (
      fixture.componentInstance as unknown as {
        servico: TelaFolhaPessoaService;
      }
    ).servico;
    servico.cboParaGerar.set('848305');
    await servico.gerarMestreDaAdmissao();
    fixture.detectChanges();

    expect(elemento.textContent).toContain('Falta preencher');
    expect(elemento.textContent).toContain(
      'Só o salário é obrigatório para o mestre ficar completo.',
    );
    expect(elemento.textContent).toContain('Salário');
    expect(elemento.textContent).toContain('Obrigatório');
    expect(elemento.textContent).toContain('Dados bancários');
    expect(elemento.textContent).not.toContain('Confira IRRF');
  });

  it('não mostra a lista quando não falta nada', async () => {
    obter.mockResolvedValue(null);
    listar.mockResolvedValue([]);
    gerar.mockResolvedValue({ ...mestre, faltando: [] });
    const { fixture, elemento } = await montar();

    const servico = (
      fixture.componentInstance as unknown as {
        servico: TelaFolhaPessoaService;
      }
    ).servico;
    servico.cboParaGerar.set('848305');
    await servico.gerarMestreDaAdmissao();
    fixture.detectChanges();

    expect(elemento.textContent).not.toContain('Falta preencher');
  });

  it('esconde a lista depois de salvar o mestre', async () => {
    obter.mockResolvedValue(null);
    listar.mockResolvedValue([]);
    gerar.mockResolvedValue({ ...mestre, faltando: ['salario'] });
    gravar.mockResolvedValue(mestre);
    const { fixture, elemento } = await montar();

    const servico = (
      fixture.componentInstance as unknown as {
        servico: TelaFolhaPessoaService;
      }
    ).servico;
    servico.cboParaGerar.set('848305');
    await servico.gerarMestreDaAdmissao();
    fixture.detectChanges();
    expect(elemento.textContent).toContain('Falta preencher');

    await servico.gravar();
    fixture.detectChanges();
    expect(elemento.textContent).not.toContain('Falta preencher');
  });
});
