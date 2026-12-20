import { describe, expect, it } from 'vitest';
import {
  FORMULARIO_FOLHA_VAZIO,
  formularioDoMestre,
  montarGravacao,
  type MestreFolha,
} from './mestre-folha';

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
  pencao: { tipo: 'FIXO', valorCentavos: 45000 },
  dadosBancarios: { banco: '341 · Itaú', agencia: '0482', conta: '23817-4' },
  vtValorCentavos: 26400,
  beneficioValorCentavos: null,
  convencaoFolhaId: null,
  salarios: [],
  dependentes: [],
};

describe('montarGravacao', () => {
  it('monta o corpo em centavos e basis points a partir do formulário do mestre', () => {
    const r = montarGravacao(formularioDoMestre(mestre));
    expect(r).toMatchObject({
      ok: true,
      valor: {
        cbo: '848305',
        adicionalHe50Bps: 5000,
        pencao: { tipo: 'FIXO', valorCentavos: 45000 },
        vtValorCentavos: 26400,
        beneficioValorCentavos: null,
        convencaoFolhaId: null,
      },
    });
    if (r.ok) expect(r.valor).not.toHaveProperty('salario');
  });

  it('recusa CBO que não tem 6 dígitos', () => {
    const r = montarGravacao({ ...FORMULARIO_FOLHA_VAZIO, cbo: '8483' });
    expect(r).toEqual({ ok: false, erro: 'CBO precisa de 6 dígitos.' });
  });

  it('pensão percentual vira basis points', () => {
    const r = montarGravacao({
      ...formularioDoMestre(mestre),
      pensao: 'PERCENTUAL',
      pensaoValor: '15',
    });
    expect(r.ok && r.valor.pencao).toEqual({
      tipo: 'PERCENTUAL',
      percentualBps: 1500,
    });
  });

  it('sem pensão manda null (limpa) e vazio em VT vira null', () => {
    const r = montarGravacao({
      ...formularioDoMestre(mestre),
      pensao: 'nao',
      vt: '',
    });
    expect(r.ok && r.valor.pencao).toBeNull();
    expect(r.ok && r.valor.vtValorCentavos).toBeNull();
  });

  it('salário só entra quando valor e data vêm juntos', () => {
    const base = formularioDoMestre(mestre);
    expect(montarGravacao({ ...base, salarioValor: '2.150,00' })).toEqual({
      ok: false,
      erro: 'Informe valor e data do salário.',
    });
    const r = montarGravacao({
      ...base,
      salarioValor: '2.150,00',
      salarioData: '01/03/2026',
    });
    expect(r.ok && r.valor.salario).toEqual({
      valorCentavos: 215000,
      desde: '2026-03-01',
    });
  });

  it('dados bancários parciais são recusados', () => {
    const r = montarGravacao({ ...formularioDoMestre(mestre), conta: '' });
    expect(r).toEqual({ ok: false, erro: 'Preencha banco, agência e conta.' });
  });

  it('chave PIX opcional entra junto com os dados bancários', () => {
    const r = montarGravacao({
      ...formularioDoMestre(mestre),
      chavePixTipo: 'EMAIL',
      chavePixValor: ' ana@empresa.com.br ',
    });
    expect(r.ok && r.valor.dadosBancarios).toEqual({
      banco: '341 · Itaú',
      agencia: '0482',
      conta: '23817-4',
      chavePix: { tipo: 'EMAIL', valor: 'ana@empresa.com.br' },
    });
  });

  it('sem chave PIX o corpo não traz o campo', () => {
    const r = montarGravacao(formularioDoMestre(mestre));
    expect(r.ok && r.valor.dadosBancarios).not.toHaveProperty('chavePix');
  });

  it('chave PIX sem banco é recusada', () => {
    const r = montarGravacao({
      ...FORMULARIO_FOLHA_VAZIO,
      cbo: '848305',
      chavePixTipo: 'CPF',
      chavePixValor: '52998224725',
    });
    expect(r).toEqual({ ok: false, erro: 'Preencha banco, agência e conta.' });
  });

  it('chave PIX com tipo sem valor, ou valor sem tipo, é recusada', () => {
    const base = formularioDoMestre(mestre);
    expect(
      montarGravacao({ ...base, chavePixTipo: 'CPF', chavePixValor: '' }),
    ).toEqual({
      ok: false,
      erro: 'Informe a chave.',
    });
    expect(
      montarGravacao({ ...base, chavePixTipo: '', chavePixValor: '123' }),
    ).toEqual({
      ok: false,
      erro: 'Escolha o tipo da chave.',
    });
  });

  it('formularioDoMestre carrega a chave PIX gravada', () => {
    const f = formularioDoMestre({
      ...mestre,
      dadosBancarios: {
        banco: '001',
        agencia: '1234',
        conta: '56789-0',
        chavePix: { tipo: 'TELEFONE', valor: '+5511999998888' },
      },
    });
    expect(f.chavePixTipo).toBe('TELEFONE');
    expect(f.chavePixValor).toBe('+5511999998888');
  });
});
