import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { hojeSaoPaulo, somarDias } from '../../../ausencias/dominio/ausencias';
import { ListarTodasEmpresasUseCase } from '../../../empresas/aplicacao/listar-todas-empresas.use-case';
import {
  AplicarFeriasColetivasUseCase,
  CancelarFeriasColetivasUseCase,
  ObterFeriasColetivasUseCase,
  RegistrarAvisoColetivaUseCase,
} from '../../aplicacao/ferias-coletivas.use-cases';
import type {
  FeriasColetivaDto,
  PreviaFeriasColetivas,
} from '../../dominio/ferias-coletivas';
import { TelaFeriasColetivasDetalhe } from './tela-ferias-coletivas-detalhe';

const hoje = hojeSaoPaulo(new Date());
const paraBr = (iso: string) =>
  `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

const campanha = (
  campos: Partial<FeriasColetivaDto> = {},
): FeriasColetivaDto => ({
  id: 'c1',
  empresaClienteId: 'e1',
  inicio: '2027-01-04',
  fim: '2027-01-15',
  situacao: 'PLANEJADA',
  avisoMinisterioEm: null,
  avisoSindicatoEm: '2026-12-08',
  avisoLocalEm: null,
  criadoEm: '2026-12-01T10:00:00Z',
  aplicadoEm: null,
  canceladoEm: null,
  ...campos,
});

const previa = (
  campos: Partial<PreviaFeriasColetivas> = {},
): PreviaFeriasColetivas => ({
  ...campanha(),
  prazoAviso: '2026-12-20',
  pendencias: [
    { destinatario: 'MINISTERIO', situacao: 'FALTA', prazo: '2026-12-20' },
    { destinatario: 'SINDICATO', situacao: 'EM_DIA', prazo: '2026-12-20' },
    {
      destinatario: 'LOCAL',
      situacao: 'FALTA',
      prazo: '2026-12-20',
      atrasado: true,
    },
  ],
  contagens: {
    integrais: 10,
    proporcionais: 3,
    inelegiveis: 2,
    comConflito: 1,
  },
  vinculoIdsComConflito: ['v9'],
  ...campos,
});

const aplicada = (): PreviaFeriasColetivas =>
  previa({
    situacao: 'APLICADA',
    aplicadoEm: '2026-12-20T09:00:00Z',
  });

const botaoAusente = (elemento: HTMLElement, nome: string) =>
  ![...elemento.querySelectorAll('button')].some(
    (b) => (b.textContent ?? '').trim() === nome,
  );

describe('TelaFeriasColetivasDetalhe', () => {
  const obter = vi.fn<() => Promise<PreviaFeriasColetivas>>();
  const registrar =
    vi.fn<(id: string, d: string, em: string) => Promise<FeriasColetivaDto>>();
  const aplicar = vi.fn<() => Promise<unknown>>();
  const cancelar = vi.fn<() => Promise<unknown>>();
  const listarEmpresas = vi.fn<() => Promise<unknown[]>>();

  const montar = async () => {
    const fixture = TestBed.createComponent(TelaFeriasColetivasDetalhe);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const elemento = fixture.nativeElement as HTMLElement;
    const botao = (nome: string) =>
      [...elemento.querySelectorAll('button')].find(
        (b) =>
          b.getAttribute('aria-label') === nome ||
          (b.textContent ?? '').trim() === nome,
      );
    const ultimoBotao = (nome: string) => {
      const achados = [...elemento.querySelectorAll('button')].filter(
        (b) => (b.textContent ?? '').trim() === nome,
      );
      return achados[achados.length - 1];
    };
    const clicar = async (nome: string, dos = false) => {
      (dos ? ultimoBotao(nome) : botao(nome))?.click();
      await fixture.whenStable();
      fixture.detectChanges();
    };
    const digitar = (id: string, valor: string) => {
      const campo = elemento.querySelector<HTMLInputElement>(`#${id}`);
      if (!campo) throw new Error(`sem campo ${id}`);
      campo.value = valor;
      campo.dispatchEvent(new Event('input'));
      fixture.detectChanges();
    };
    return { fixture, elemento, botao, clicar, digitar };
  };

  beforeEach(() => {
    obter.mockReset();
    registrar.mockReset();
    aplicar.mockReset();
    cancelar.mockReset();
    listarEmpresas.mockReset();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { paramMap: { get: () => 'c1' } } },
        },
        {
          provide: ObterFeriasColetivasUseCase,
          useValue: { executar: obter },
        },
        {
          provide: RegistrarAvisoColetivaUseCase,
          useValue: { executar: registrar },
        },
        {
          provide: AplicarFeriasColetivasUseCase,
          useValue: { executar: aplicar },
        },
        {
          provide: CancelarFeriasColetivasUseCase,
          useValue: { executar: cancelar },
        },
        {
          provide: ListarTodasEmpresasUseCase,
          useValue: { executar: listarEmpresas },
        },
      ],
    });
    obter.mockResolvedValue(previa());
    listarEmpresas.mockResolvedValue([{ id: 'e1', nome: 'Acme' }]);
  });

  it('mostra empresa, período, situação e o estado dos três avisos', async () => {
    const { elemento } = await montar();
    expect(obter).toHaveBeenCalledWith('c1');
    expect(elemento.textContent).toContain('Acme');
    expect(elemento.textContent).toContain('04/01 – 15/01');
    expect(elemento.textContent).toContain('Planejada');
    expect(elemento.textContent).toContain(
      'Falta registrar · prazo 20/12/2026',
    );
    expect(elemento.textContent).toContain('Em dia · prazo 20/12/2026');
    expect(elemento.textContent).toContain('Registrado em 08/12/2026');
    const atrasado = elemento.querySelector('.situacao.atrasado');
    expect(atrasado?.textContent).toContain('atrasado');
  });

  it('pré-visualização mostra contagens, prazo e o aviso de conflito', async () => {
    const { elemento } = await montar();
    expect(elemento.querySelector('.contagens')?.textContent).toContain('10');
    expect(elemento.textContent).toContain('Prazo para os avisos: 20/12/2026');
    expect(elemento.textContent).toContain(
      'Vínculos com conflito não recebem ausência',
    );
  });

  it('registrar aviso atualiza a tela com a resposta, sem recarregar tudo', async () => {
    registrar.mockResolvedValue(campanha({ avisoMinisterioEm: '2026-12-10' }));
    const { elemento, clicar, digitar } = await montar();
    digitar('aviso-ministerio', '10/12/2026');
    await clicar('Registrar aviso');
    expect(registrar).toHaveBeenCalledWith('c1', 'MINISTERIO', '2026-12-10');
    expect(elemento.textContent).toContain('Registrado em 10/12/2026');
    // a pendência do Ministério virou "Em dia" (registrado antes do prazo)
    expect(elemento.querySelectorAll('.situacao.em-dia').length).toBe(2);
    // nenhuma recarga extra da tela: só o GET inicial
    expect(obter).toHaveBeenCalledTimes(1);
  });

  it('não aceita data de aviso no futuro e não chama a API', async () => {
    const { elemento, clicar, digitar } = await montar();
    digitar('aviso-ministerio', paraBr(somarDias(hoje, 10)));
    await clicar('Registrar aviso');
    expect(elemento.textContent).toContain(
      'A data do aviso não pode ser no futuro.',
    );
    expect(registrar).not.toHaveBeenCalled();
  });

  it('aplicar pede confirmação com empresa e período e mostra o recibo', async () => {
    aplicar.mockResolvedValue({
      id: 'c1',
      situacao: 'APLICADA',
      criadas: 12,
      proporcionais: 3,
      comConflito: 1,
      inelegiveis: 2,
      pendencias: [
        { destinatario: 'LOCAL', situacao: 'FALTA', prazo: '2026-12-20' },
      ],
    });
    const { elemento, clicar } = await montar();
    await clicar('Aplicar férias coletivas');
    expect(elemento.textContent).toContain('Acme · 04/01 – 15/01');
    await clicar('Aplicar agora', true);
    expect(aplicar).toHaveBeenCalledWith('c1');
    expect(elemento.textContent).toContain('Período aplicado.');
    expect(elemento.textContent).toContain('12 ausências criadas');
    expect(elemento.textContent).toContain('1 pendência');
    // recarga silenciosa depois do sucesso
    expect(obter).toHaveBeenCalledTimes(2);
  });

  it('rede falha ao aplicar: não reaplica, recarrega por GET e APLICADA vira sucesso', async () => {
    obter.mockResolvedValueOnce(previa()).mockResolvedValue(aplicada());
    aplicar.mockRejectedValue({
      status: 0,
      mensagem: 'Sem conexão com o servidor.',
    });
    const { elemento, clicar } = await montar();
    await clicar('Aplicar férias coletivas');
    await clicar('Aplicar agora', true);
    expect(aplicar).toHaveBeenCalledTimes(1);
    expect(obter).toHaveBeenCalledTimes(2);
    expect(elemento.textContent).toContain('Período aplicado.');
    expect(elemento.textContent).toContain('aparece como Aplicada');
    // sem botão de aplicar de novo: a leitura decidiu
    expect(botaoAusente(elemento, 'Aplicar férias coletivas')).toBe(true);
    expect(elemento.textContent).toContain('Aplicada em 20/12/2026');
  });

  it('rede falha e o GET mostra que ainda está planejada: avisa e permite novo intento', async () => {
    aplicar.mockRejectedValue({
      status: 0,
      mensagem: 'Sem conexão com o servidor.',
    });
    const { elemento, clicar } = await montar();
    await clicar('Aplicar férias coletivas');
    await clicar('Aplicar agora', true);
    expect(aplicar).toHaveBeenCalledTimes(1);
    expect(obter).toHaveBeenCalledTimes(2);
    expect(elemento.textContent).toContain('A aplicação não aconteceu.');
    expect(elemento.textContent).toContain('Aplicar férias coletivas');
  });

  it('cancelar confirma e mostra as ausências registradas que ficam', async () => {
    cancelar.mockResolvedValue({
      ...campanha({
        situacao: 'CANCELADA',
        canceladoEm: '2026-12-20T10:00:00Z',
      }),
      ausenciasCanceladas: 4,
      ausenciasRegistradas: 2,
    });
    const { elemento, clicar } = await montar();
    await clicar('Cancelar período');
    await clicar('Cancelar período', true);
    expect(cancelar).toHaveBeenCalledWith('c1');
    expect(elemento.textContent).toContain('Campanha cancelada.');
    expect(elemento.textContent).toContain('4 ausências canceladas');
    expect(elemento.textContent).toContain(
      'Saídas de férias que continuam registradas: 2',
    );
  });
});
