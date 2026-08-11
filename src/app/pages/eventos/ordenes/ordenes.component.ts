import { Component, OnInit, ChangeDetectorRef } from '@angular/core'; // 1. Importar ChangeDetectorRef
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { EventosService } from '../../../services/eventos.service';
import { EventoPresupuestoComponent } from '../evento-presupuesto/evento-presupuesto.component';
import Swal from 'sweetalert2';

@Component({
  selector: 'app-evento-ordenes-list',
  standalone: true,
  imports: [CommonModule, EventoPresupuestoComponent],
  templateUrl: './ordenes.component.html',
  styleUrls: ['./ordenes.component.css']
})
export class OrdenesComponent implements OnInit {
  idEvento!: number;
  ordenes: any[] = [];
  cargando = false;
  autoOpenId: number | null = null;
  
  isModalOpen = false;
  ordenSeleccionada: any = null;

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private eventosService: EventosService,
    private cdr: ChangeDetectorRef // 2. Inyectar en el constructor
  ) {}

  ngOnInit() {
    // 1. Capturar el ID del evento de la URL principal (:id)
    this.route.paramMap.subscribe(params => {
      const idStr = params.get('id');
      if (idStr) {
        this.idEvento = Number(idStr);
        this.cargarOrdenes();
      }
    });

    // 2. Capturar el Query Parameter (?autoOpen=XXX)
    this.route.queryParamMap.subscribe(qParams => {
      const autoStr = qParams.get('autoOpen');
      if (autoStr) {
        this.autoOpenId = Number(autoStr);
        // Intentamos verificar si ya cargaron las órdenes para abrir el modal
        this.verificarYAbrirOrden();
      }
    });
  }

  cargarOrdenes() {
    this.cargando = true;
    this.eventosService.getPresupuestosPorEvento(this.idEvento).subscribe({
      next: (res: any[]) => {
        // Filtramos las versiones 99
        this.ordenes = res.filter((p: any) => {
          const version = p.nu_version !== undefined ? p.nu_version : p.NU_VERSION;
          return String(version) === '99';
        });

        this.cargando = false;
        this.cdr.detectChanges();

        // 3. Una vez cargadas las órdenes, verificamos si hay una para abrir automáticamente
        this.verificarYAbrirOrden();
      },
      error: (err) => {
        console.error(err);
        this.cargando = false;
      }
    });
  }

  verificarYAbrirOrden() {
    if (this.autoOpenId && this.ordenes.length > 0) {
      const ordenEncontrada = this.ordenes.find(o => o.id_presupuesto === this.autoOpenId);
      if (ordenEncontrada) {
        this.abrirOrden(ordenEncontrada);
        // Opcional: Limpiar el queryParam de la URL para que no se reabra al recargar
        this.router.navigate([], { queryParams: { autoOpen: null }, queryParamsHandling: 'merge' });
        this.autoOpenId = null; // Limpiamos la variable local
      }
    }
  }

  parsearMeta(orden: any, clave: string): string {
    if (!orden) return '-';
    const nombre = orden.de_nombre_opcion || orden.DE_NOMBRE_OPCION || '';
    const obs = orden.de_observacion || orden.DE_OBSERVACION || '';

    if (clave === 'ORDEN') return nombre.replace('ORDEN: ', '');
    
    const partes = obs.split(' | ');
    const encontrado = partes.find((p: string) => p.toUpperCase().includes(clave.toUpperCase() + ':'));
    
    if (encontrado) {
      return encontrado.substring(encontrado.indexOf(':') + 1).trim();
    }
    return '-';
  }

  calcularTotal(orden: any): number {
    const detalle = orden.detallePresupuesto || orden.DETALLEPRESUPUESTO || [];
    return detalle.reduce((acc: number, it: any) => acc + (parseFloat(it.mo_total || it.MO_TOTAL) || 0), 0);
  }

  abrirOrden(orden: any) {
    this.ordenSeleccionada = orden;
    this.isModalOpen = true;
    this.cdr.detectChanges();
  }

  cerrarModal() {
    this.isModalOpen = false;
    this.ordenSeleccionada = null;
    this.cdr.detectChanges();
  }

  volver() {
    this.router.navigate(['/eventos', this.idEvento, 'configurar']);
  }

  exportarExcel(orden: any) {
    Swal.fire({
      title: 'Excel',
      text: 'Generando archivo de la orden ' + this.parsearMeta(orden, 'ORDEN'),
      icon: 'info',
      timer: 1500,
      showConfirmButton: false
    });
  }

  enviarEmail(orden: any) {
    Swal.fire('Email', 'Preparando envío de la orden...', 'info');
  }
}