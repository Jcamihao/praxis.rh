import { Injectable } from '@nestjs/common';
import { ModulosService } from '../../../modulos/modulos.service';
import {
  type DocumentoVencendo,
  DocumentosVencendoService,
} from '../../../pessoas/documentos-vencendo.service';
import { TenantPrismaService } from '../../../prisma/tenant-prisma.service';
import { tituloDaPendencia } from '../regras-pendencia';
import type {
  CandidatoPendencia,
  ColetaPendencia,
  FontePendencia,
} from '../tipos';

export const PENDENCIA_DOCUMENTO_DIAS = 30;

// Origem DOCUMENTO_VENCENDO (item 13): documento aprovado com validade dentro da janela.
// Sem o modulo PESSOAS ligado nao ha sugestao. A chave inclui a validade: renovar = chave nova.
@Injectable()
export class FonteDocumentosVencendo implements FontePendencia {
  readonly origem = 'DOCUMENTO_VENCENDO' as const;
  readonly modulo = 'PESSOAS' as const;

  constructor(
    private readonly tenant: TenantPrismaService,
    private readonly modulos: ModulosService,
    private readonly documentos: DocumentosVencendoService,
  ) {}

  async coletar(escritorioId: string): Promise<ColetaPendencia> {
    const ligado = await this.tenant.run(escritorioId, (tx) =>
      this.modulos.estaAtivo(tx, escritorioId, 'PESSOAS'),
    );
    if (!ligado) return { candidatos: [], completa: true };
    const lista = await this.documentos.listar(
      escritorioId,
      PENDENCIA_DOCUMENTO_DIAS,
    );
    return {
      candidatos: lista.itens.map(paraCandidato),
      completa: !lista.truncado,
    };
  }
}

export function paraCandidato(item: DocumentoVencendo): CandidatoPendencia {
  return {
    chave: `DOC:${item.documentoId}:${item.validade}`,
    empresaClienteId: item.empresaClienteId,
    pessoaId: item.pessoaId,
    vinculoId: item.vinculoId,
    titulo: tituloDocumento(item),
    venceEm: item.validade,
  };
}

// Sem nome de pessoa o trecho "de ..." some, sem espaco duplo.
export function tituloDocumento(item: DocumentoVencendo): string {
  const verbo = item.situacao === 'VENCIDO' ? 'venceu' : 'vence';
  const nome = item.pessoaNome.trim();
  const partes = [
    'Documento',
    item.tipo,
    nome === '' ? '' : `de ${nome}`,
    verbo,
    'em',
    formatarData(item.validade),
  ];
  return tituloDaPendencia(partes.filter((p) => p !== '').join(' '));
}

// AAAA-MM-DD para DD/MM/AAAA, sem passar por Date (sem efeito de fuso).
function formatarData(dia: string): string {
  const [ano, mes, diaDoMes] = dia.split('-');
  return `${diaDoMes}/${mes}/${ano}`;
}
