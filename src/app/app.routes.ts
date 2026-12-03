import { Routes } from '@angular/router';
import { LayoutComponent } from './components/layout/layout.component';
import { EventosListComponent } from './pages/eventos-list/eventos-list.component';
import { EventosComponent } from './pages/eventos/eventos.component';
import { EventoConsolidadoComponent } from './pages/eventos/evento-consolidado/evento-consolidado.component';
import { EventoGruposComponent } from './pages/eventos/evento-grupos/evento-grupos.component';
import { unsavedChangesGuard } from './components/guards/unsaved-changes.guard';
import { OrdenesComponent } from './pages/eventos/ordenes/ordenes.component';
import { SideLoginComponent } from './pages/authentication/side-login/side-login.component';

// 1. IMPORTAR EL GUARD DESDE EL ARCHIVO QUE CREAMOS
import { authGuard } from './guards/auth.guard'; 

export const routes: Routes = [
  { path: '', redirectTo: 'login', pathMatch: 'full' },
  
  { 
    path: 'login', 
    component: SideLoginComponent 
  },

  {
    path: '',
    component: LayoutComponent,
    canActivate: [authGuard],
    children: [
      { 
        path: 'eventos-list', 
        component: EventosListComponent 
      },
      { 
        path: 'eventos/:id/configurar', 
        component: EventoGruposComponent, 
        canDeactivate: [unsavedChangesGuard] 
      },
      { 
        path: 'eventos/:id', 
        component: EventosComponent 
      },
      { 
        path: 'eventos/:id/consolidado', 
        component: EventoConsolidadoComponent 
      },
      { 
        path: 'eventos/:id/ordenes', 
        component: OrdenesComponent 
      },
    ]
  },

  { path: '**', redirectTo: 'login' }
];