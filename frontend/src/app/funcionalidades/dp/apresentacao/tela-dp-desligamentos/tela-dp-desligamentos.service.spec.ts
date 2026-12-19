import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ListarTodasEmpresasUseCase } from '../../../empresas/aplicacao/listar-todas-empresas.use-case';
import { ListarDesligamentosUseCase } from '../../aplicacao/desligamentos.use-cases';
import type {
  PainelDesligamentos,
  ProcessoDesligamento,
} from '../../dominio/desligamento';
import { TelaDpDesligamentosService } from './tela-dp-desligamentos.service';

const processo = (
  vinculoId: string,
  extra: Partial<ProcessoDesligamento> = {},
): ProcessoDesligamento => ({
  vinculoId,
  cargo: 'Cargo ' + vinculoId,
  dataFato: '2027-01-05',
  estado: 'ABERTO',
  motivo: null,
  pagoEm: null,
  prazoPagamento: '2027-01-15',
  vencido: false,
  semMotivo: true,
  ...extra,
});

const painel = (itens: ProcessoDesligamento[]): PainelDesligamentos => ({
  itens,
  truncado: false,
});

function adiada<T>() {
  let resolver!: (valor: T) => void;
  const promessa = new Promise<T>((res) => {
    resolver = res;
  });
  return { promessa, resolver };
}

const esperar = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('TelaDpDesligamentosService', () => {
  const empresas = vi.fn();
  const listar = vi.fn();

  function servico(): TelaDpDesligamentosService {
    TestBed.configureTestingModule({
      providers: [
        TelaDpDesligamentosService,
        {
          provide: ListarTodasEmpresasUseCase,
          useValue: { executar: empresas },
        },
        { provide: ListarDesligamentosUseCase, useValue: { executar: listar } },
      ],
    });
    return TestBed.inject(TelaDpDesligamentosService);
  }

  beforeEach(() => {
    empresas.mockReset();
    listar.mockReset();
    empresas.mockResolvedValue([{ id: 'e1', nome: 'Empresa 1' }]);
  });

  it('carrega as linhas da primeira empresa com a situação de cada uma', async () => {
    listar.mockResolvedValue(
      painel([
        processo('v1', { estado: 'CONCLUIDO', motivo: 'JUSTA_CAUSA' }),
        processo('v2', { vencido: true }),
        processo('v3'),
      ]),
    );
    const s = servico();
    await s.iniciar();

    expect(listar).toHaveBeenCalledWith('e1');
    expect(s.linhas().map((l) => l.pilula.rotulo)).toEqual([
      'Concluído',
      'Pagamento vencido',
      'Em andamento',
    ]);
    expect(s.linhas()[0]?.motivoRotulo).toBe('Justa causa');
    expect(s.linhas()[1]?.motivoRotulo).toBe('Sem motivo');
  });

  it('sem empresa cadastrada mostra o estado vazio e não lista', async () => {
    empresas.mockResolvedValue([]);
    const s = servico();
    await s.iniciar();

    expect(s.semEmpresas()).toBe(true);
    expect(listar).not.toHaveBeenCalled();
  });

  it('falha ao carregar vira erro da tela', async () => {
    listar.mockRejectedValue({ status: 500, mensagem: 'falha' });
    const s = servico();
    await s.iniciar();

    expect(s.erro()).toBe('Não foi possível carregar os desligamentos.');
    expect(s.carregando()).toBe(false);
  });

  it('leitura atrasada de empresa anterior não escreve na tela', async () => {
    empresas.mockResolvedValue([
      { id: 'e1', nome: 'Empresa 1' },
      { id: 'e2', nome: 'Empresa 2' },
    ]);
    const antiga = adiada<PainelDesligamentos>();
    listar
      .mockReturnValueOnce(antiga.promessa)
      .mockResolvedValueOnce(painel([processo('nova')]));
    const s = servico();
    const iniciando = s.iniciar();
    await esperar();
    s.escolherEmpresa('e2');
    await esperar();
    antiga.resolver(painel([processo('antiga')]));
    await iniciando;
    await esperar();

    expect(s.linhas().map((l) => l.vinculoId)).toEqual(['nova']);
  });
});
