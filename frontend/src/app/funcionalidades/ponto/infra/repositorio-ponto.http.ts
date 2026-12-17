import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { RepositorioPonto } from '../aplicacao/repositorio-ponto';
import type {
  AjustePonto,
  Batidas,
  BancoEquipe,
  ExclusaoMarcacao,
  FeriadoPonto,
  JornadaPonto,
  MarcacaoGravada,
  MesPonto,
  PendenciaPonto,
  PontoHoje,
} from '../dominio/ponto';

/** Adaptador HTTP do CONTRATO-PONTO. Sem regra: só monta URL, corpo e query. */
@Injectable()
export class RepositorioPontoHttp extends RepositorioPonto {
  private readonly http = inject(HttpClient);

  hoje(): Promise<PontoHoje> {
    return firstValueFrom(this.http.get<PontoHoje>('/ponto/hoje'));
  }

  async pendencias(): Promise<PendenciaPonto[]> {
    const r = await firstValueFrom(
      this.http.get<{ itens: PendenciaPonto[] }>('/ponto/pendencias'),
    );
    return r.itens;
  }

  lembrar(vinculoId: string, dia: string): Promise<void> {
    return firstValueFrom(
      this.http.post<void>(
        `/ponto/pendencias/${vinculoId}/${dia}/lembrar`,
        null,
      ),
    );
  }

  bancoEquipe(): Promise<BancoEquipe> {
    return firstValueFrom(this.http.get<BancoEquipe>('/ponto/banco-horas'));
  }

  gravarMarcacao(
    vinculoId: string,
    dia: string,
    batidas: Batidas & { observacao?: string; ajustada?: boolean },
  ): Promise<MarcacaoGravada> {
    return firstValueFrom(
      this.http.put<MarcacaoGravada>(`/ponto/${vinculoId}/${dia}`, batidas),
    );
  }

  desfazerMarcacao(
    vinculoId: string,
    dia: string,
  ): Promise<ExclusaoMarcacao> {
    return firstValueFrom(
      this.http.delete<ExclusaoMarcacao>(`/ponto/${vinculoId}/${dia}`),
    );
  }

  mes(vinculoId: string, mes: string): Promise<MesPonto> {
    const params = new HttpParams().set('mes', mes);
    return firstValueFrom(
      this.http.get<MesPonto>(`/ponto/${vinculoId}`, { params }),
    );
  }

  jornada(vinculoId: string): Promise<JornadaPonto> {
    return firstValueFrom(
      this.http.get<JornadaPonto>(`/ponto/${vinculoId}/jornada`),
    );
  }

  salvarJornada(
    vinculoId: string,
    jornada: JornadaPonto,
  ): Promise<JornadaPonto> {
    return firstValueFrom(
      this.http.put<JornadaPonto>(`/ponto/${vinculoId}/jornada`, jornada),
    );
  }

  async ajustes(vinculoId: string): Promise<AjustePonto[]> {
    const r = await firstValueFrom(
      this.http.get<{ itens: AjustePonto[] }>(
        `/ponto/${vinculoId}/banco-horas/ajustes`,
      ),
    );
    return r.itens;
  }

  criarAjuste(
    vinculoId: string,
    ajuste: { dia: string; minutos: number; motivo: string },
  ): Promise<AjustePonto> {
    return firstValueFrom(
      this.http.post<AjustePonto>(
        `/ponto/${vinculoId}/banco-horas/ajustes`,
        ajuste,
      ),
    );
  }

  apagarAjuste(vinculoId: string, id: string): Promise<void> {
    return firstValueFrom(
      this.http.delete<void>(`/ponto/${vinculoId}/banco-horas/ajustes/${id}`),
    );
  }

  async feriados(ano: number): Promise<FeriadoPonto[]> {
    const params = new HttpParams().set('ano', ano);
    const r = await firstValueFrom(
      this.http.get<{ itens: FeriadoPonto[] }>('/ponto/feriados', { params }),
    );
    return r.itens;
  }

  criarFeriado(feriado: { dia: string; nome: string }): Promise<FeriadoPonto> {
    return firstValueFrom(
      this.http.post<FeriadoPonto>('/ponto/feriados', feriado),
    );
  }

  apagarFeriado(id: string): Promise<void> {
    return firstValueFrom(this.http.delete<void>(`/ponto/feriados/${id}`));
  }
}
