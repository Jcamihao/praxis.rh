import { ChangeDetectionStrategy, Component } from '@angular/core';

@Component({
  selector: 'prax-pagina-landing',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './pagina-landing.html',
  styleUrl: './pagina-landing.scss',
})
export class PaginaLanding {}
