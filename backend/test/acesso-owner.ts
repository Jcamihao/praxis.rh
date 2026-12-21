import { Prisma, PrismaClient } from '@prisma/client';
import { PrismaService } from '../src/prisma/prisma.service';
import { TenantPrismaService } from '../src/prisma/tenant-prisma.service';

// So para teste. O praxis_rh_app nao tem DELETE em Escritorio nem em Usuario; a limpeza
// vai como praxis_rh_owner (dono das tabelas). O dono tambem passa pelo FORCE RLS: a limpeza
// roda com o contexto do escritorio (a policy tenant_isolation cobre DELETE para o dono).
export async function comoOwner<T>(
  fn: (tx: Prisma.TransactionClient) => Promise<T>,
  escritorioId?: string,
): Promise<T> {
  if (!process.env.DATABASE_URL_OWNER) {
    throw new Error(
      'DATABASE_URL_OWNER ausente: este teste usa o papel praxis_rh_owner (ver backend/.env.example)',
    );
  }
  const owner = new PrismaClient({
    datasources: { db: { url: process.env.DATABASE_URL_OWNER } },
  });
  try {
    if (escritorioId === undefined) return await owner.$transaction(fn);
    return await new TenantPrismaService(owner as unknown as PrismaService).run(
      escritorioId,
      fn,
    );
  } finally {
    await owner.$disconnect();
  }
}

// Limpeza das suites: Auditoria antes de Usuario e Escritorio (FK RESTRICT). A trilha e
// somente-acrescentar: a limpeza de teste e o UNICO desvio, pela flag app.limpeza_de_teste na
// mesma transacao (ver migration da auditoria). Cada escritorio sob o proprio contexto.
export async function apagarEscritorios(ids: string[]): Promise<void> {
  for (const id of ids) {
    await comoOwner(async (tx) => {
      await tx.$queryRaw`SELECT set_config('app.limpeza_de_teste', '1', true)`;
      await tx.auditoria.deleteMany({ where: { escritorioId: id } });
      await tx.mensagemEmail.deleteMany({ where: { escritorioId: id } });
      await tx.$queryRaw`SELECT set_config('app.limpeza_de_teste', '', true)`;
      // Admissao, documento e link (R1, Task 4): link -> documento -> admissao, antes de Arquivo
      // (documento aponta para arquivo), de Usuario (criadoPor) e de Pessoa e Empresa (FK RESTRICT).
      // Lembrete: referencia Usuario e Admissao (FK RESTRICT), antes de ambos.
      // Vinculo: referencia Pessoa, EmpresaCliente, Admissao e Usuario (FK RESTRICT), antes de todos.
      // Ausencia referencia Vinculo e Usuario (FK RESTRICT): apaga antes de ambos.
      // Ponto: filhos de Vinculo e Usuario (FK RESTRICT). Apagam antes de Vinculo, Usuario e Escritorio.
      // Lembretes de admissao: historico referencia Admissao (FK RESTRICT); config referencia so Escritorio.
      await tx.lembreteAdmissaoEnviado.deleteMany({
        where: { escritorioId: id },
      });
      await tx.configLembreteAdmissao.deleteMany({
        where: { escritorioId: id },
      });
      await tx.lembretePonto.deleteMany({ where: { escritorioId: id } });
      await tx.ajusteBancoHoras.deleteMany({ where: { escritorioId: id } });
      await tx.ajusteTardio.deleteMany({ where: { escritorioId: id } });
      await tx.marcacaoPonto.deleteMany({ where: { escritorioId: id } });
      await tx.jornadaVinculo.deleteMany({ where: { escritorioId: id } });
      await tx.assinaturaDocumento.deleteMany({ where: { escritorioId: id } });
      await tx.diaNaoUtil.deleteMany({ where: { escritorioId: id } });
      await tx.ausencia.deleteMany({ where: { escritorioId: id } });
      // Ferias coletivas: referenciadas por Ausencia (FK RESTRICT) e por Escritorio, EmpresaCliente e Usuario.
      await tx.feriasColetivas.deleteMany({ where: { escritorioId: id } });
      // Folha: mestre referencia Vinculo e Usuario (FK RESTRICT); filhos do mestre antes dele.
      await tx.dependenteFolha.deleteMany({ where: { escritorioId: id } });
      await tx.salarioVigencia.deleteMany({ where: { escritorioId: id } });
      await tx.mestreFolha.deleteMany({ where: { escritorioId: id } });
      await tx.consolidacaoVinculo.deleteMany({ where: { escritorioId: id } });
      await tx.folhaVerba.deleteMany({ where: { escritorioId: id } });
      await tx.folhaLinha.deleteMany({ where: { escritorioId: id } });
      await tx.adiantamentoFolha.deleteMany({ where: { escritorioId: id } });
      await tx.descontoFolha.deleteMany({ where: { escritorioId: id } });
      // Decimo e rescisao (task 13): FK RESTRICT em Vinculo e Usuario; apagam antes dos dois.
      await tx.eventoDecimoTerceiro.deleteMany({ where: { escritorioId: id } });
      await tx.rescisaoCalculo.deleteMany({ where: { escritorioId: id } });
      await tx.competenciaFolha.deleteMany({ where: { escritorioId: id } });
      // Convencao: referenciada por MestreFolha e por Arquivo/Empresa (FK RESTRICT).
      // Empresa aponta para convencao padrao (FK RESTRICT): zera antes de apagar as convencoes.
      await tx.empresaCliente.updateMany({
        where: { escritorioId: id },
        data: { convencaoPadraoId: null },
      });
      await tx.convencaoFolha.deleteMany({ where: { escritorioId: id } });
      // Afastamento (DP fase 1): referencia Vinculo, EmpresaCliente, Usuario e Ausencia (FK RESTRICT);
      // prorrogacao referencia o afastamento. Apagam antes de todos eles.
      await tx.afastamentoProrrogacao.deleteMany({
        where: { escritorioId: id },
      });
      await tx.afastamento.deleteMany({ where: { escritorioId: id } });
      // Aso (fase 2): referencia o proprio Aso (corrigindo) e Arquivo; apaga antes dos dois.
      await tx.aso.deleteMany({ where: { escritorioId: id } });
      await tx.periodicidadeOverride.deleteMany({
        where: { escritorioId: id },
      });
      await tx.pgrResumo.deleteMany({ where: { escritorioId: id } });
      // Cat (fase 2): referencia Vinculo, Empresa, Usuario e Afastamento; apaga antes deles.
      await tx.cat.deleteMany({ where: { escritorioId: id } });
      // Checklist (DP fase 1): passos antes do checklist (FK RESTRICT); o checklist referencia
      // Admissao e EmpresaCliente (RESTRICT), que dao sequencia. Parametro antes da empresa.
      await tx.checklistPasso.deleteMany({ where: { escritorioId: id } });
      await tx.checklist.deleteMany({ where: { escritorioId: id } });
      await tx.checklistParametro.deleteMany({ where: { escritorioId: id } });
      // PendenciaRegra (item 18): referencia Lembrete, Vinculo, Pessoa, EmpresaCliente e Usuario (FK RESTRICT): apaga antes deles.
      await tx.pendenciaRegra.deleteMany({ where: { escritorioId: id } });
      // DesligamentoExcecao (item 9): referencia Vinculo e Usuario (FK RESTRICT): apaga antes deles.
      await tx.desligamentoExcecao.deleteMany({ where: { escritorioId: id } });
      // VinculoAlteracao (item 14): historico do vinculo, apagado antes dele (FK RESTRICT).
      // DesligamentoProcesso (DP fase 4): referencia Vinculo e Usuario (FK RESTRICT): apaga antes deles.
      await tx.desligamentoProcesso.deleteMany({ where: { escritorioId: id } });
      await tx.avisoPrevio.deleteMany({ where: { escritorioId: id } });
      await tx.vinculoAlteracao.deleteMany({ where: { escritorioId: id } });
      await tx.vinculo.deleteMany({ where: { escritorioId: id } });
      await tx.lembrete.deleteMany({ where: { escritorioId: id } });
      await tx.linkCandidato.deleteMany({ where: { escritorioId: id } });
      await tx.documentoEnviado.deleteMany({ where: { escritorioId: id } });
      await tx.admissao.deleteMany({ where: { escritorioId: id } });
      // Arquivo nao tem trigger: a policy tenant_isolation (FOR ALL) ja cobre o DELETE do dono.
      await tx.arquivo.deleteMany({ where: { escritorioId: id } });
      // Sessao referencia Usuario (FK composta RESTRICT): apaga antes. Sem trigger; so o dono apaga.
      await tx.sessao.deleteMany({ where: { escritorioId: id } });
      // Config do registro por excecao referencia Usuario (RESTRICT): apaga antes do usuario.
      await tx.configPontoExcecao.deleteMany({ where: { escritorioId: id } });
      // Calendario de obrigacoes referencia Usuario e Empresa (RESTRICT): apaga antes dos dois.
      await tx.obrigacaoCalendario.deleteMany({ where: { escritorioId: id } });
      // IndicadorMes (DP fase 3, bloco G): referencia Empresa, Usuario e Escritorio (RESTRICT): apaga antes deles.
      await tx.indicadorMes.deleteMany({ where: { escritorioId: id } });
      // Convite de usuario: FK RESTRICT em Usuario e Escritorio; apaga antes dos dois.
      await tx.conviteUsuario.deleteMany({ where: { escritorioId: id } });
      // Modulos do usuario (fatia 3b): FK RESTRICT em Usuario; apaga antes dele.
      await tx.usuarioModulo.deleteMany({ where: { escritorioId: id } });
      await tx.usuario.deleteMany({ where: { escritorioId: id } });
      // Modulos: sem trigger; so o dono apaga (limpeza de teste), antes do escritorio (FK RESTRICT).
      await tx.moduloEscritorio.deleteMany({ where: { escritorioId: id } });
      // Empresa e modelo: itens -> modelo -> empresa (FKs RESTRICT), antes do escritorio.
      await tx.itemModelo.deleteMany({ where: { escritorioId: id } });
      await tx.modeloDocumentos.deleteMany({ where: { escritorioId: id } });
      await tx.empresaCliente.deleteMany({ where: { escritorioId: id } });
      // Pessoa: sem trigger; so o dono apaga (limpeza de teste), antes do escritorio (FK RESTRICT).
      // FolhaCandidato referencia Pessoa (FK RESTRICT): apaga antes dela.
      await tx.folhaCandidato.deleteMany({ where: { escritorioId: id } });
      await tx.pessoa.deleteMany({ where: { escritorioId: id } });
      await tx.escritorio.deleteMany({ where: { id } });
    }, id);
  }
}
