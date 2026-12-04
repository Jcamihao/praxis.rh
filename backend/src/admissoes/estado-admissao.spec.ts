import {
  calcularStatus,
  ESTADOS_ABERTOS,
  ESTADOS_FINAIS,
  STATUS_ADMISSAO,
  type DocumentoResumo,
  type EntradaEstado,
} from './estado-admissao';

const doc = (
  status: DocumentoResumo['status'],
  obrigatorio = true,
): DocumentoResumo => ({ obrigatorio, status });

const entrada = (parcial: Partial<EntradaEstado> = {}): EntradaEstado => ({
  atual: 'AGUARDANDO_CANDIDATO',
  dadosPreenchidos: true,
  documentos: [],
  ...parcial,
});

describe('calcularStatus', () => {
  it('tudo pendente, mesmo com dados: AGUARDANDO_CANDIDATO', () => {
    expect(
      calcularStatus(
        entrada({ documentos: [doc('PENDENTE'), doc('PENDENTE', false)] }),
      ),
    ).toBe('AGUARDANDO_CANDIDATO');
  });

  it('obrigatorios enviados, mas dados incompletos: AGUARDANDO_CANDIDATO', () => {
    expect(
      calcularStatus(
        entrada({ dadosPreenchidos: false, documentos: [doc('ENVIADO')] }),
      ),
    ).toBe('AGUARDANDO_CANDIDATO');
  });

  it('dados preenchidos e obrigatorios ENVIADO: EM_CONFERENCIA', () => {
    expect(
      calcularStatus(entrada({ documentos: [doc('ENVIADO'), doc('ENVIADO')] })),
    ).toBe('EM_CONFERENCIA');
  });

  it('opcional PENDENTE nao impede EM_CONFERENCIA', () => {
    expect(
      calcularStatus(
        entrada({ documentos: [doc('ENVIADO'), doc('PENDENTE', false)] }),
      ),
    ).toBe('EM_CONFERENCIA');
  });

  it('obrigatorio PENDENTE impede EM_CONFERENCIA', () => {
    expect(
      calcularStatus(
        entrada({ documentos: [doc('ENVIADO'), doc('PENDENTE')] }),
      ),
    ).toBe('AGUARDANDO_CANDIDATO');
  });

  it('obrigatorio ILEGIVEL volta para AGUARDANDO_CANDIDATO', () => {
    expect(
      calcularStatus(
        entrada({
          atual: 'EM_CONFERENCIA',
          documentos: [doc('ILEGIVEL'), doc('ENVIADO')],
        }),
      ),
    ).toBe('AGUARDANDO_CANDIDATO');
  });

  it('opcional ILEGIVEL nao impede EM_CONFERENCIA', () => {
    expect(
      calcularStatus(
        entrada({ documentos: [doc('ENVIADO'), doc('ILEGIVEL', false)] }),
      ),
    ).toBe('EM_CONFERENCIA');
  });

  it('dados preenchidos e todo obrigatorio APROVADO (opcional pendente): COMPLETA', () => {
    expect(
      calcularStatus(
        entrada({
          atual: 'EM_CONFERENCIA',
          documentos: [doc('APROVADO'), doc('PENDENTE', false)],
        }),
      ),
    ).toBe('COMPLETA');
  });

  it('modelo sem nenhum obrigatorio, com dados preenchidos: COMPLETA', () => {
    expect(
      calcularStatus(entrada({ documentos: [doc('PENDENTE', false)] })),
    ).toBe('COMPLETA');
  });

  it('modelo sem nenhum documento, com dados preenchidos: COMPLETA', () => {
    expect(calcularStatus(entrada({ documentos: [] }))).toBe('COMPLETA');
  });

  it('modelo sem nenhum documento e sem dados preenchidos: AGUARDANDO_CANDIDATO', () => {
    expect(
      calcularStatus(entrada({ dadosPreenchidos: false, documentos: [] })),
    ).toBe('AGUARDANDO_CANDIDATO');
  });

  it('todo APROVADO sem dados preenchidos: nao completa', () => {
    expect(
      calcularStatus(
        entrada({ dadosPreenchidos: false, documentos: [doc('APROVADO')] }),
      ),
    ).toBe('AGUARDANDO_CANDIDATO');
  });

  it('COMPLETA continua COMPLETA, mesmo com documento pendente', () => {
    expect(
      calcularStatus(
        entrada({ atual: 'COMPLETA', documentos: [doc('PENDENTE')] }),
      ),
    ).toBe('COMPLETA');
  });

  it('EXPORTADA continua EXPORTADA, mesmo com documento pendente', () => {
    expect(
      calcularStatus(
        entrada({ atual: 'EXPORTADA', documentos: [doc('PENDENTE')] }),
      ),
    ).toBe('EXPORTADA');
  });

  it('EXPORTADA e estado final e existe na lista de status', () => {
    expect(STATUS_ADMISSAO).toContain('EXPORTADA');
    expect(ESTADOS_FINAIS).toContain('EXPORTADA');
  });

  it('CANCELADA continua CANCELADA, mesmo com tudo aprovado', () => {
    expect(
      calcularStatus(
        entrada({ atual: 'CANCELADA', documentos: [doc('APROVADO')] }),
      ),
    ).toBe('CANCELADA');
  });
});

describe('ESTADOS_ABERTOS', () => {
  it('e o complemento exato dos estados finais, sem sobreposicao', () => {
    expect([...ESTADOS_ABERTOS].sort()).toEqual([
      'AGUARDANDO_CANDIDATO',
      'EM_CONFERENCIA',
    ]);
    expect(
      STATUS_ADMISSAO.filter((status) => !ESTADOS_FINAIS.includes(status)),
    ).toEqual([...ESTADOS_ABERTOS]);
    expect(
      ESTADOS_ABERTOS.filter((status) => ESTADOS_FINAIS.includes(status)),
    ).toEqual([]);
  });
});
