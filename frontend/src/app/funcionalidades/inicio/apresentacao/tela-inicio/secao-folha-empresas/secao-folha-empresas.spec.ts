import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';
import type { EmpresaFolhaInicio, FolhaInicio } from '../../../dominio/inicio';
import { SecaoFolhaEmpresas } from './secao-folha-empresas';

const empresa = (
  nome: string,
  estado: EmpresaFolhaInicio['estado'],
  atrasada: boolean,
): EmpresaFolhaInicio => ({
  empresaClienteId: nome,
  nome,
  ano: 2026,
  mes: 11,
  estado,
  prazo: '2026-12-07',
  atrasada,
});

const folhaDoDesign: FolhaInicio = {
  empresas: [
    empresa('Acme Pessoas Ltda', 'FECHADA', false),
    empresa('Bistrô Sabor Caseiro Ltda.', 'CALCULADA', true),
    empresa('Padaria Trigo Bom Ltda.', 'CONSOLIDADA', true),
    empresa('Studio Forma Arquitetura Ltda.', 'SEM_COMPETENCIA', false),
    empresa('Transportes Rápido Sul Ltda.', 'ABERTA', true),
  ],
  truncado: false,
};

describe('SecaoFolhaEmpresas', () => {
  const montar = (folha: FolhaInicio) => {
    const fixture = TestBed.createComponent(SecaoFolhaEmpresas);
    fixture.componentRef.setInput('numero', '04');
    fixture.componentRef.setInput('folha', folha);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  };

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
  });

  it('mostra o título, o subtítulo e a regra em validação do design', () => {
    const elemento = montar(folhaDoDesign);
    expect(elemento.textContent).toContain('Folha por empresa');
    expect(elemento.textContent).toContain(
      'Competência do mês anterior. Prazo: 5º dia útil.',
    );
    expect(elemento.textContent).toContain(
      'Regra em validação: o 5º dia útil ainda está sendo conferido com o contador.',
    );
  });

  it('uma linha por empresa, com competência por extenso e estado com rótulo', () => {
    const elemento = montar(folhaDoDesign);
    const linhas = elemento.querySelectorAll('.linha');
    expect(linhas).toHaveLength(5);
    expect(linhas[0].textContent).toContain('Acme Pessoas Ltda');
    expect(linhas[0].textContent).toContain('Novembro/2026');
    expect(linhas[0].textContent).toContain('Fechada');
    expect(linhas[1].textContent).toContain('Calculada');
    expect(linhas[4].textContent).toContain('Aberta');
  });

  it('atrasada mostra o prazo original em dd/mm e o botão Abrir', () => {
    const elemento = montar(folhaDoDesign);
    const linhas = elemento.querySelectorAll('.linha');
    expect(linhas[1].textContent).toContain('Atrasada · prazo era 07/12');
    expect(linhas[0].textContent).not.toContain('Atrasada');
    expect(linhas[0].querySelector('.acao')?.textContent?.trim()).toBe('Abrir');
  });

  it('empresa sem competência mostra o texto próprio, a pílula Sem competência e o botão Criar', () => {
    const elemento = montar(folhaDoDesign);
    const linha = elemento.querySelectorAll('.linha')[3];
    expect(linha.textContent).toContain('Nenhuma competência criada');
    expect(linha.textContent).toContain('Sem competência');
    expect(linha.textContent).not.toContain('Atrasada');
    expect(linha.querySelector('.acao')?.textContent?.trim()).toBe('Criar');
  });

  it('forma do ponto acompanha o estado: Fechada é quadrado', () => {
    const elemento = montar(folhaDoDesign);
    const pilula = elemento
      .querySelectorAll('.linha')[0]
      .querySelector('prax-pilula-dp');
    expect(pilula?.classList).toContain('forma-quadrado');
    expect(pilula?.classList).toContain('tom-periwinkle');
  });

  it('lista cortada mostra a nota de 50 primeiras empresas', () => {
    const cinquenta = Array.from({ length: 50 }, (_, i) =>
      empresa(`Empresa ${i + 1}`, 'ABERTA', false),
    );
    const elemento = montar({ empresas: cinquenta, truncado: true });
    expect(elemento.querySelectorAll('.linha')).toHaveLength(50);
    expect(elemento.textContent).toContain(
      'Mostrando as 50 primeiras empresas.',
    );
  });

  it('lista completa não mostra a nota de corte', () => {
    const elemento = montar(folhaDoDesign);
    expect(elemento.textContent).not.toContain('primeiras empresas');
  });

  it('sem empresas mostra o vazio e não mostra a regra em validação', () => {
    const elemento = montar({ empresas: [], truncado: false });
    expect(elemento.textContent).toContain('Nenhuma empresa ativa.');
    expect(elemento.querySelector('.linha')).toBeNull();
    expect(elemento.textContent).not.toContain('Regra em validação');
  });

  it('Criar e Abrir levam ao /folha com a empresa da linha na consulta', () => {
    const elemento = montar(folhaDoDesign);
    const acoes = [...elemento.querySelectorAll<HTMLAnchorElement>('a.acao')];
    const abrir = acoes.find((a) => a.textContent?.trim() === 'Abrir')!;
    const criar = acoes.find((a) => a.textContent?.trim() === 'Criar')!;
    expect(abrir.getAttribute('href')).toContain(
      'empresaClienteId=Acme%20Pessoas%20Ltda',
    );
    expect(criar.getAttribute('href')).toContain(
      'empresaClienteId=Studio%20Forma%20Arquitetura%20Ltda.',
    );
  });
});
