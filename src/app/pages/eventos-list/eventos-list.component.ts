import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { FormsModule } from '@angular/forms'; // Importante para los filtros
import { EventosService } from '../../services/eventos.service';
import { EventoFormComponent } from '../eventos/evento-form/evento-form.component';
import { TooltipDirective } from '../../directives/tooltip';
import Swal from 'sweetalert2';

@Component({
  selector: 'app-eventos-list',
  standalone: true,
  imports: [CommonModule, EventoFormComponent, TooltipDirective, FormsModule],
  templateUrl: './eventos-list.component.html',
  styleUrls: ['./eventos-list.component.css']
})
export class EventosListComponent implements OnInit {
  eventos: any[] = [];
  eventosFiltrados: any[] = []; // Array que se mostrará en la tabla
  isModalOpen = false;
  eventoParaEditar: any = null;
  cargando: boolean = false;

  // Modelos para filtros
  filterNombre: string = '';
  filterFechaInicio: string = '';
  filterFechaFin: string = '';

  constructor(
    private eventosService: EventosService, 
    private router: Router, 
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit() { 
    this.cargarEventos(); 
  }

  cargarEventos() {
    this.cargando = true;
    this.eventosService.getEventos().subscribe({
      next: (data) => {
        this.eventos = data;
        this.aplicarFiltros();
        this.cargando = false;
      },
      error: (err) => console.error('Error:', err)
    });
  }

  aplicarFiltros() {
    this.eventosFiltrados = this.eventos.filter(ev => {
      // FILTRO POR NOMBRE DE EVENTO O NOMBRE DE MAESTRO DE CLIENTE
      const cumpleNombre = ev.de_nombre_evento.toLowerCase().includes(this.filterNombre.toLowerCase()) || 
                           (ev.de_maestro_cl || '').toLowerCase().includes(this.filterNombre.toLowerCase());
      
      let cumpleFecha = true;
      if (ev.fe_evento) {
        const fechaEv = new Date(ev.fe_evento).getTime();
        if (this.filterFechaInicio) {
          cumpleFecha = cumpleFecha && (fechaEv >= new Date(this.filterFechaInicio).getTime());
        }
        if (this.filterFechaFin) {
          cumpleFecha = cumpleFecha && (fechaEv <= new Date(this.filterFechaFin).getTime());
        }
      } else if (this.filterFechaInicio || this.filterFechaFin) {
        cumpleFecha = false; 
      }

      return cumpleNombre && cumpleFecha;
    });
    this.cdr.detectChanges();
  }

  limpiarFiltros() {
    this.filterNombre = '';
    this.filterFechaInicio = '';
    this.filterFechaFin = '';
    this.eventosFiltrados = [...this.eventos];
    this.cdr.detectChanges();
  }

  // Determinar el estado del evento (Basado en co_estado_evento o lógica de consolidado)
  getEstado(ev: any): string {
    // Si co_estado_evento es 'A' significa Activo/En Proceso. Podrías usar 'F' para Finalizado.
    return ev.co_estado_evento === 'A' ? 'EN PROCESO' : 'FINALIZADO';
  }

  // ... (Resto de métodos: abrirModal, editarMaestro, procesarGuardado, eliminar, irADetalle se mantienen igual)
  abrirModal() { this.eventoParaEditar = null; this.isModalOpen = true; }
  editarMaestro(ev: any) { this.eventoParaEditar = ev; this.isModalOpen = true; }
  irADetalle(id: number) { this.router.navigate(['/eventos', id, 'configurar']); }

  procesarGuardado(datos: any) {
    if (this.eventoParaEditar) {
      // MODO EDICIÓN
      this.eventosService.updateEvento(this.eventoParaEditar.id_evento, datos).subscribe({
        next: () => {
          this.isModalOpen = false;
          this.eventoParaEditar = null;
          this.cargarEventos();
          this.cdr.detectChanges();
          Swal.fire({
            title: '¡Éxito!',
            text: 'Evento actualizado correctamente',
            icon: 'success',
            confirmButtonColor: '#0f3d2e'
          });
        },
        error: (err) => {
          Swal.fire('Error', 'No se pudo actualizar el evento: ' + err.message, 'error');
        }
      });
    } else {
      this.eventosService.createEvento(datos).subscribe({
        next: (res) => {
          this.isModalOpen = false;
          this.cdr.detectChanges();
          const id = res.id_evento || res.ID_EVENTO;
          if (id) {
            this.router.navigate(['/eventos', id, 'configurar']);
          } else {
            this.cargarEventos();
          }
        },
        error: (err) => Swal.fire('Error', 'No se pudo guardar el evento', 'error')
      });
    }
  }

  eliminar(id: number) {
    Swal.fire({ 
      title: '¿Está seguro?', text: 'Se borrará el evento y sus presupuestos.', icon: 'warning', 
      showCancelButton: true, confirmButtonColor: '#d33', confirmButtonText: 'Sí, eliminar' 
    }).then(r => {
      if (r.isConfirmed) {
        this.eventosService.deleteEventoCompleto(id).subscribe(() => {
          this.cargarEventos();
          Swal.fire('Eliminado', 'Removido con éxito.', 'success');
        });
      }
    });
  }
}