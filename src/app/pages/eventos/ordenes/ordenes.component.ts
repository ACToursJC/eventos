import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { SafeUrlPipe } from '../../../pipes/safe-url.pipe';
import { ActivatedRoute, Router } from '@angular/router';
import { EventosService } from '../../../services/eventos.service';
import { EventoPresupuestoComponent } from '../evento-presupuesto/evento-presupuesto.component';
import { forkJoin, of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import Swal from 'sweetalert2';

@Component({
  selector: 'app-evento-ordenes-list',
  standalone: true,
  imports: [CommonModule, EventoPresupuestoComponent, SafeUrlPipe],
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

  visorVisible = false;
  docSeleccionadoUrl: any = null;
  docSeleccionadoNombre: string = '';

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private eventosService: EventosService,
    private cdr: ChangeDetectorRef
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
        this.verificarYAbrirOrden();
      }
    });
  }

  getGranTotal(): number {
    return this.ordenes.reduce((acc, orden) => acc + this.calcularTotal(orden), 0);
  }

  cargarOrdenes() {
    this.cargando = true;
    this.eventosService.getPresupuestosPorEvento(this.idEvento).subscribe({
      next: (res: any[]) => {
        // Filtrar únicamente versiones de orden (versión 99)
        this.ordenes = (res || []).filter((p: any) => {
          const version = p.nu_version !== undefined ? p.nu_version : p.NU_VERSION;
          return String(version) === '99';
        });

        if (this.ordenes.length === 0) {
          this.cargando = false;
          this.cdr.detectChanges();
          return;
        }

        // Cargar en paralelo los documentos de todas las órdenes encontradas
        const peticionesDocs$ = this.ordenes.map(orden => 
          this.eventosService.getPresupuestoDocuments(orden.id_presupuesto).pipe(
            catchError(err => {
              console.warn(`No se pudieron cargar documentos para la orden ${orden.id_presupuesto}:`, err);
              return of([]);
            })
          )
        );

        forkJoin(peticionesDocs$).subscribe({
          next: (resultadosDocs: any[][]) => {
            resultadosDocs.forEach((docs, index) => {
              this.ordenes[index].mis_documentos = docs || [];
            });

            this.cargando = false;
            this.cdr.detectChanges();
            this.verificarYAbrirOrden();
          },
          error: (err) => {
            console.error('Error al resolver documentos de órdenes:', err);
            this.cargando = false;
            this.cdr.detectChanges();
          }
        });
      },
      error: (err) => {
        console.error('Error al cargar presupuestos:', err);
        this.cargando = false;
        this.cdr.detectChanges();
      }
    });
  }

  // Refresca puntualmente los documentos de una orden específica
  cargarDocumentosDeOrden(orden: any) {
    if (!orden || !orden.id_presupuesto) return;
    this.eventosService.getPresupuestoDocuments(orden.id_presupuesto).subscribe({
      next: (docs: any[]) => {
        orden.mis_documentos = docs || [];
        this.cdr.detectChanges();
      },
      error: (err) => console.error('Error al refrescar documentos de la orden:', err)
    });
  }

  verDocumento(doc: any, orden: any) {
    const idEv = this.idEvento || orden.id_evento_grupo;
    this.docSeleccionadoUrl = `https://actoursapps.com.pe:8080/presupuestos/documentos/${idEv}/${doc.name}`;
    this.docSeleccionadoNombre = doc.name;
    this.visorVisible = true;
    this.cdr.detectChanges();
  }

  cerrarVisor() {
    this.visorVisible = false;
    this.docSeleccionadoUrl = null;
    this.docSeleccionadoNombre = '';
    this.cdr.detectChanges();
  }

  getIconoArchivo(nombre: string): string {
    if (!nombre) return 'fa-solid fa-file';
    const ext = nombre.split('.').pop()?.toLowerCase();
    if (ext === 'pdf') return 'fa-solid fa-file-pdf text-danger';
    if (['jpg', 'jpeg', 'png', 'webp'].includes(ext || '')) return 'fa-solid fa-file-image text-primary';
    if (['xls', 'xlsx'].includes(ext || '')) return 'fa-solid fa-file-excel text-success';
    return 'fa-solid fa-file text-secondary';
  }

  verificarYAbrirOrden() {
    if (this.autoOpenId && this.ordenes.length > 0) {
      const ordenEncontrada = this.ordenes.find(o => o.id_presupuesto === this.autoOpenId);
      if (ordenEncontrada) {
        this.abrirOrden(ordenEncontrada);
        this.router.navigate([], { queryParams: { autoOpen: null }, queryParamsHandling: 'merge' });
        this.autoOpenId = null;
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
    // Si se agregaron documentos dentro del modal de detalle, refrescamos esa orden en la lista
    if (this.ordenSeleccionada) {
      this.cargarDocumentosDeOrden(this.ordenSeleccionada);
    }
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

  onFileSelected(event: any, orden: any) {
    const file: File = event.target.files[0];
    if (file) {
      this.subirArchivo(file, orden);
    }
    event.target.value = ''; // Permite volver a seleccionar el mismo archivo si es necesario
  }

  subirArchivo(file: File, orden: any) {
    const idEv = this.idEvento || orden.id_evento_grupo;

    if (!idEv) {
      Swal.fire('Error', 'No se pudo determinar el ID del evento.', 'error');
      return;
    }

    const formData = new FormData();
    formData.append('documento', file);

    Swal.fire({
      title: 'Subiendo archivo...',
      didOpen: () => { Swal.showLoading(); }
    });

    this.eventosService.uploadOrdenDocumento(formData, orden.id_presupuesto, idEv).subscribe({
      next: (res) => {
        orden.de_archivo_pago = res.filename;
        // Refrescar inmediatamente la lista de documentos de la orden
        this.cargarDocumentosDeOrden(orden);
        Swal.fire('¡Éxito!', 'Documento adjuntado a la orden', 'success');
      },
      error: (err) => {
        console.error(err);
        Swal.fire('Error', 'No se pudo subir el archivo', 'error');
      }
    });
  }

  verAdjunto(filename: string) {
    const url = `https://actoursapps.com.pe:3000/documentos/${this.idEvento}/${filename}`;
    window.open(url, '_blank');
  }
}