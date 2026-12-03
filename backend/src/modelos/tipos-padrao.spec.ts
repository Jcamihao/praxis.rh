// Tipos padrao de documento (contrato 2.3): 7 itens, nesta ordem, so FOTO_3X4 e TITULO_ELEITOR opcionais.
import { TIPOS_PADRAO } from './tipos-padrao';

describe('TIPOS_PADRAO', () => {
  it('tem os 7 tipos na ordem do contrato, com obrigatorio certo', () => {
    expect([...TIPOS_PADRAO]).toEqual([
      { tipo: 'RG_CNH', obrigatorio: true },
      { tipo: 'CPF', obrigatorio: true },
      { tipo: 'COMPROVANTE_RESIDENCIA', obrigatorio: true },
      { tipo: 'FOTO_3X4', obrigatorio: false },
      { tipo: 'CTPS', obrigatorio: true },
      { tipo: 'TITULO_ELEITOR', obrigatorio: false },
      { tipo: 'CERTIDAO', obrigatorio: true },
    ]);
  });
});
