import { randomUUID } from 'node:crypto';
import { ACOES, AuditoriaService, RECURSOS } from './auditoria.service';

const ator = { escritorioId: randomUUID(), usuarioId: randomUUID() };

function montar() {
  const create = jest.fn<Promise<object>, [object]>(() => Promise.resolve({}));
  const tx = { auditoria: { create } };
  return { create, tx: tx as never, service: new AuditoriaService() };
}

describe('listas de auditoria', () => {
  it('ACOES e RECURSOS têm exatamente as listas fechadas de recursos auditaveis', () => {
    expect([...ACOES]).toEqual([
      'LOGIN',
      'SAIU',
      'SAIU_DE_TODOS',
      'REFRESH_REUSADO',
      'CRIOU',
      'ALTEROU',
      'GEROU_LINK',
      'REVOGOU_LINK',
      'SALVOU_DADOS',
      'ENVIOU_DOCUMENTO',
      'APROVOU',
      'MARCOU_ILEGIVEL',
      'LEU_DOCUMENTO',
      'CANCELOU',
      'EXPOROU',
      'CONCLUIU',
      'REABRIU',
      'EXCLUIU',
      'LEU',
      'REGISTROU',
      'EXCECAO',
      'ASSINOU',
      'EMITIU_CONVITE',
      'ACEITOU_CONVITE',
      'ENVIOU_CONVITE',
      'DESATIVOU_USUARIO',
      'ALTEROU_PAPEL',
      'ALTEROU_MODULOS_USUARIO',
      'REATIVOU_USUARIO',
      'PROPOS_DESCONTO_FOLHA',
      'APROVOU_DESCONTO_FOLHA',
      'CANCELOU_DESCONTO_FOLHA',
    ]);
    expect([...RECURSOS]).toEqual([
      'Escritorio',
      'Usuario',
      'Sessao',
      'ModuloEscritorio',
      'EmpresaCliente',
      'ModeloDocumentos',
      'Pessoa',
      'Admissao',
      'LinkCandidato',
      'Lembrete',
      'Vinculo',
      'Ausencia',
      'FeriasColetivas',
      'JornadaVinculo',
      'MarcacaoPonto',
      'AjusteBancoHoras',
      'DiaNaoUtil',
      'LembretePonto',
      'PendenciaRegra',
      'ConfigLembreteAdmissao',
      'MestreFolha',
      'CompetenciaFolha',
      'ConsolidacaoVinculo',
      'ConvencaoFolha',
      'MensagemEmail',
      'FolhaLinha',
      'AdiantamentoFolha',
      'EventoDecimoTerceiro',
      'RescisaoCalculo',
      'Afastamento',
      'AfastamentoProrrogacao',
      'Checklist',
      'ChecklistPasso',
      'Aso',
      'Cat',
      'PgrResumo',
      'PeriodicidadeOverride',
      'AvisoPrevio',
      'FolhaCandidato',
      'ConfigPontoExcecao',
      'ObrigacaoCalendario',
      'IndicadorMes',
      'ConviteUsuario',
      'DesligamentoProcesso',
      'DescontoFolha',
      'Assinatura',
      'Fatura',
    ]);
  });
});

describe('AuditoriaService.registrar', () => {
  it('monta a linha com escritorio e usuario do ator, acao e alvo, e mais nada', async () => {
    const { create, tx, service } = montar();
    await service.registrar(tx, ator, 'LOGIN', 'Usuario', ator.usuarioId);
    expect(create).toHaveBeenCalledWith({
      data: {
        escritorioId: ator.escritorioId,
        usuarioId: ator.usuarioId,
        acao: 'LOGIN',
        alvo: `Usuario:${ator.usuarioId}`,
      },
    });
  });

  it('sem recursoId, alvo é só o recurso', async () => {
    const { create, tx, service } = montar();
    await service.registrar(tx, ator, 'SAIU_DE_TODOS', 'Sessao');
    expect(create).toHaveBeenCalledWith({
      data: {
        escritorioId: ator.escritorioId,
        usuarioId: ator.usuarioId,
        acao: 'SAIU_DE_TODOS',
        alvo: 'Sessao',
      },
    });
  });

  it('usuarioId null (ator de sistema ou candidato) grava null', async () => {
    const { create, tx, service } = montar();
    await service.registrar(
      tx,
      { escritorioId: ator.escritorioId, usuarioId: null },
      'REFRESH_REUSADO',
      'Sessao',
    );
    expect(create).toHaveBeenCalledWith({
      data: {
        escritorioId: ator.escritorioId,
        usuarioId: null,
        acao: 'REFRESH_REUSADO',
        alvo: 'Sessao',
      },
    });
  });

  it('ação ou recurso fora da lista lança', async () => {
    const { create, tx, service } = montar();
    await expect(
      service.registrar(tx, ator, 'APAGOU' as never, 'Usuario'),
    ).rejects.toThrow('auditoria: acao ou recurso invalido');
    await expect(
      service.registrar(tx, ator, 'LOGIN', 'Inexistente' as never),
    ).rejects.toThrow('auditoria: acao ou recurso invalido');
    expect(create).not.toHaveBeenCalled();
  });

  it('erro do banco sobe (falha fechada: a transação da ação desfaz)', async () => {
    const { create, tx, service } = montar();
    create.mockRejectedValueOnce(new Error('banco caiu'));
    await expect(
      service.registrar(tx, ator, 'CRIOU', 'Escritorio', ator.escritorioId),
    ).rejects.toThrow('banco caiu');
  });
});
