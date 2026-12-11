import type { Pagina } from '../../../src/app/compartilhado/pagina';
import type { Empresa } from '../../../src/app/funcionalidades/empresas/dominio/empresa';
import type { ItemModelo } from '../../../src/app/funcionalidades/empresas/dominio/modelo-documentos';
import { EMPRESAS } from './prototipo';

// Dados da referência "Admissão · Painel" (EMPRESAS0, MODELO_PADRAO), nas formas da API do app.

// As seis empresas do painel de referência, na forma de GET /empresas.
const PAINEL: [id: string, nome: string, cnpj: string, criadoEm: string][] = [
  [
    '1',
    'Padaria Trigo Bom Ltda.',
    '12345678000190',
    '2025-03-14T12:00:00.000Z',
  ],
  ['2', 'Clínica Vida Plena', '23456789000101', '2025-05-02T12:00:00.000Z'],
  ['3', 'Ótica Visão Clara', '34567890000112', '2025-08-21T12:00:00.000Z'],
  ['4', 'Construtora Base Forte', '45678901000123', '2025-11-09T12:00:00.000Z'],
  ['5', 'Mercado Bom Preço', '56789012000134', '2026-02-17T12:00:00.000Z'],
  [
    '6',
    'Studio Pilates Equilíbrio',
    '67890123000145',
    '2026-07-30T12:00:00.000Z',
  ],
];

export const EMPRESAS_PAINEL: Pagina<Empresa> = {
  itens: PAINEL.map(([id, nome, cnpj, criadoEm]) => ({
    id,
    nome,
    cnpj,
    criadoEm,
  })),
  total: PAINEL.length,
};

// Empresa da tela Modelo: a mesma da referência (modEmp = 1). O id e o nome vêm do
// fixture EMPRESAS já existente (prototipo.ts); o CNPJ é o da referência Painel.
const origem = EMPRESAS.itens[0];
export const EMPRESA_PAINEL: Empresa = {
  id: origem.id,
  nome: origem.nome,
  cnpj: '12345678000190',
  criadoEm: '2025-03-14T12:00:00.000Z',
};

// Os 7 itens padrão da referência (MODELO_PADRAO), nos códigos do contrato.
export const MODELO_PAINEL: ItemModelo[] = [
  { tipo: 'RG_CNH', obrigatorio: true },
  { tipo: 'CPF', obrigatorio: true },
  { tipo: 'COMPROVANTE_RESIDENCIA', obrigatorio: true },
  { tipo: 'FOTO_3X4', obrigatorio: false },
  { tipo: 'CTPS', obrigatorio: true },
  { tipo: 'TITULO_ELEITOR', obrigatorio: false },
  { tipo: 'CERTIDAO', obrigatorio: true },
];
