import { RenderMode, type ServerRoute } from '@angular/ssr';

export const rotasServidor: ServerRoute[] = [
  { path: '', renderMode: RenderMode.Prerender },
  { path: 'contratar', renderMode: RenderMode.Prerender },
];
