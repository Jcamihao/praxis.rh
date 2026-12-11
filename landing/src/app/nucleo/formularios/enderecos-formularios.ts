import { InjectionToken } from '@angular/core';
import { environment } from '../../../environments/environment';
import type { EnderecosFormularios } from './tipo-formulario';

export const ENDERECOS_FORMULARIOS = new InjectionToken<EnderecosFormularios>(
  'ENDERECOS_FORMULARIOS',
  { providedIn: 'root', factory: () => environment.enderecosFormularios },
);
