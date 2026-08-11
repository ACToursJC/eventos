import { Routes } from '@angular/router';
import { LayoutComponent } from './components/layout/layout.component';
import { EventosListComponent } from './pages/eventos-list/eventos-list.component';
import { EventosComponent } from './pages/eventos/eventos.component';
import { EventoConsolidadoComponent } from './pages/eventos/evento-consolidado/evento-consolidado.component';
import { EventoGruposComponent } from './pages/eventos/evento-grupos/evento-grupos.component';
import { unsavedChangesGuard } from './components/guards/unsaved-changes.guard';
import { OrdenesComponent } from './pages/eventos/ordenes/ordenes.component';

export const routes: Routes = [
  {
    path: '',
    component: LayoutComponent,
    children: [
      { path: 'eventos-list', component: EventosListComponent },
      { 
        path: 'eventos/:id/configurar', 
        component: EventoGruposComponent,
        canDeactivate: [unsavedChangesGuard]
      },
      { path: 'eventos/:id/configurar', component: EventoGruposComponent },
      { path: 'eventos/:id', component: EventosComponent },
      { path: 'eventos/:id/consolidado', component: EventoConsolidadoComponent },
      { path: '', redirectTo: 'eventos-list', pathMatch: 'full' },
      { path: 'eventos/:id/ordenes', component: OrdenesComponent }
    ]
  },
  { path: '**', redirectTo: 'eventos-list' }
];