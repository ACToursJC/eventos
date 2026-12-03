import { Component, EventEmitter, Input, OnInit, Output, HostListener, ChangeDetectorRef, OnChanges, SimpleChanges, ViewChild, ElementRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { SafeUrlPipe } from '../../../pipes/safe-url.pipe'; 
import { FormsModule } from '@angular/forms';
import { EventosService } from '../../../services/eventos.service';
import { forkJoin } from 'rxjs';
import Swal from 'sweetalert2';

interface BloqueOrden {
  label: string;
  items: any[];
  sAfec: number;
  sInaf: number;
  sIgv: number;
  sTotalDc: number;
  sOtros: number;
  sTarifa: number;
  sFeeBase: number;
  sFeeIgv: number;
  sFeeTot: number;
  sServicio: number;
  sTotal: number;
  subtotal: number;
}

@Component({
  selector: 'app-evento-presupuesto',
  standalone: true,
  imports: [CommonModule, FormsModule, SafeUrlPipe],
  templateUrl: './evento-presupuesto.component.html',
  styleUrls: ['./evento-presupuesto.component.css']
})
export class EventoPresupuestoComponent implements OnInit, OnChanges {
  @Input() dataInicial: any[] = [];
  @Input() cabecera: any = null; 
  @Output() onSave = new EventEmitter<any[]>();
  @Output() onClose = new EventEmitter<void>();
  
  @ViewChild('fileInputOrden') fileInputOrden!: ElementRef;

  items: any[] = [];
  tiposMaestros: any[] = []; 
  meses = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
  diasSemana = ['Do', 'Lu', 'Ma', 'Mi', 'Ju', 'Vi', 'Sa'];
  diasCalendario: any[] = [];
  fechaActual = new Date();
  viewDate = new Date(); 
  hoverDate: Date | null = null;

  editandoMetadata: boolean = false;
  tempOrdenCliente: string = '';
  tempObservaciones: string = '';

  documentosAdjuntos: any[] = [];
  cargandoDocumentos: boolean = false;
  subiendoArchivo: boolean = false;

  visorVisible: boolean = false;
  docSeleccionadoUrl: any = null;
  docSeleccionadoNombre: string = '';

  @HostListener('document:click', ['$event'])
  clickout(event: any) {
    if (!event.target.closest('.position-relative') && !event.target.closest('.custom-calendar-popover')) {
      this.items.forEach(i => i.showCalendar = false);
    }
  }

  feesList = [
    { desc: 'ASESORÍA EN TRÁMITES DE DOCUMENTOS', valor: 20.00 },
    { desc: 'ASESORÍA EN TRÁMITES DE DOCUMENTOS + SOPORTE EN FORMULARIOS', valor: 50.00 },
    { desc: 'COMPRA ASIENTOS POR VIA', valor: 5.00 },
    { desc: 'COMPRA MALETAS POR VIA', valor: 5.00 },
    { desc: 'CONFIRMACIÓN MASCOTAS', valor: 30.00 },
    { desc: 'EMBARQUE ANIMALES DOMÉSTICOS', valor: 25.00 },
    { desc: 'EMISIÓN BOLETO INTERNACIONAL', valor: 20.00 },
    { desc: 'EMISIÓN BOLETO KLM, IBERIA, LUFTHANSA, AIR EUROPA', valor: 35.00 },
    { desc: 'EMISIÓN BOLETO NACIONAL', valor: 7.00 },
    { desc: 'EQUIPAJE ESPECIAL', valor: 5.00 },
    { desc: 'INSCRIPCIONES CONGRESOS MÉDICOS', valor: 20.00 },
    { desc: 'REEMISIÓN Y CAMBIO DE BOLETO INTERNACIONAL', valor: 20.00 },
    { desc: 'REEMISIÓN Y CAMBIO DE BOLETO KLM, IBERIA, LUFTHANSA, AIR EUROPA', valor: 35.00 },
    { desc: 'REEMISIÓN Y CAMBIO DE BOLETO NACIONAL', valor: 7.00 },
    { desc: 'RESERVACIÓN CENA', valor: 10.00 },
    { desc: 'RESERVACIÓN DE HOTEL Y/O AUTO INTERNACIONAL', valor: 20.00 },
    { desc: 'RESERVACIÓN DE HOTEL Y/O AUTO NACIONAL', valor: 10.00 },
    { desc: 'RESERVACIÓN DE PAQUETE TURÍSTICO', valor: 10.00 },
    { desc: 'RESERVAS AÉREOS (TRÁMITES VISAS)', valor: 10.00 },
    { desc: 'RESERVAS HOTELES (TRÁMITES VISAS)', valor: 20.00 },
    { desc: 'SERVICIO DIARIO ACOMPAÑAMIENTO EXTERIOR', valor: 100.00 },
    { desc: 'SERVICIO DIARIO ACOMPAÑAMIENTO LOCAL', valor: 50.00 },
    { desc: 'SERVICIOS TERRESTRES Y EN DESTINO (hotel, transfers, etc)', valor: 0.08, esPorcentaje: true },
    { desc: 'TELEMARKETING (POR PASAJERO)', valor: 4.00 },
    { desc: 'TRÁMITE BOLETO CON MILLAS O PREMIO INTERNACIONAL', valor: 30.00 },
    { desc: 'TRÁMITE BOLETO CON MILLAS O PREMIO NACIONAL', valor: 10.00 },
    { desc: 'TRÁMITE DE REEMBOLSO BOLETO INTERNACIONAL', valor: 20.00 },
    { desc: 'TRÁMITE DE REEMBOLSO BOLETO NACIONAL', valor: 10.00 },
    { desc: 'WEB CHECK IN (INTERNACIONAL)', valor: 10.00 },
    { desc: 'WEB CHECK IN (NACIONAL)', valor: 5.00 }
  ];

  itemsPlanos: any[] = [];
  gruposOrden: BloqueOrden[] = [];

  constructor(private eventosService: EventosService, private cdr: ChangeDetectorRef) {}

  ngOnInit() {
    this.cargarTiposServicio();
    this.generarCalendario();
    this.mapearYAgruparDatos();
    this.cargarAdjuntos();
  }

  ngOnChanges(changes: SimpleChanges) {
    if (changes['dataInicial'] || changes['cabecera']) {
      this.mapearYAgruparDatos();
      this.cargarAdjuntos();
    }
  }

  // CARGAR TODOS LOS DOCUMENTOS: LOS DE LA ORDEN + LOS DE LOS ÍTEMS VINCULADOS
  cargarAdjuntos() {
    if (!this.cabecera?.id_presupuesto || this.cabecera?.nu_version !== 99) return;

    this.cargandoDocumentos = true;
    const idPresupuestoOrden = this.cabecera.id_presupuesto;

    // 1. Recopilar id_item_raiz únicos de los ítems de esta orden
    const idsRaicesSet = new Set<number>();
    (this.dataInicial || []).forEach(it => {
      const r = Number(it.id_item_raiz) || Number(it.id_presupuesto_item);
      if (r) idsRaicesSet.add(r);
    });

    // 2. Consulta de documentos de la orden
    const peticionOrden = this.eventosService.getPresupuestoDocuments(idPresupuestoOrden);

    // 3. Consultas de documentos de cada ítem
    const peticionesItems = Array.from(idsRaicesSet).map(idR => this.eventosService.getItemDocuments(idR));

    forkJoin([peticionOrden, ...peticionesItems]).subscribe({
      next: (respuestas: any[]) => {
        const docsOrden = respuestas[0] || [];
        const docsItemsTotales: any[] = [];

        for (let i = 1; i < respuestas.length; i++) {
          const lista = respuestas[i] || [];
          docsItemsTotales.push(...lista);
        }

        // 4. Unificar sin duplicar por nombre de archivo
        const nombresUnicos = new Set<string>();
        const resultadoFinal: any[] = [];

        // Primero los de la orden
        docsOrden.forEach((d: any) => {
          const nom = d.name || d.nombre_archivo;
          if (!nombresUnicos.has(nom)) {
            nombresUnicos.add(nom);
            resultadoFinal.push({
              ...d,
              name: nom,
              origen: 'ORDEN'
            });
          }
        });

        // Luego los heredados de los ítems
        docsItemsTotales.forEach((d: any) => {
          const nom = d.name || d.nombre_archivo;
          if (!nombresUnicos.has(nom)) {
            nombresUnicos.add(nom);
            resultadoFinal.push({
              ...d,
              name: nom,
              origen: 'ÍTEM'
            });
          }
        });

        this.documentosAdjuntos = resultadoFinal;
        this.cargandoDocumentos = false;
        this.cdr.detectChanges();
      },
      error: (err) => {
        console.error("Error cargando documentos de la orden:", err);
        this.cargandoDocumentos = false;
        this.cdr.detectChanges();
      }
    });
  }

  // SUBIR NUEVOS DOCUMENTOS DIRECTAMENTE DESDE ESTE COMPONENTE
  onArchivosSeleccionadosParaOrden(event: any) {
    const files: FileList = event.target.files;
    if (!files || files.length === 0) return;

    const idPresupuestoOrden = this.cabecera.id_presupuesto;
    const idEvento = this.cabecera.id_evento_grupo;

    if (!idPresupuestoOrden || !idEvento) {
      Swal.fire('Error', 'No se encontró la referencia de la orden o el evento', 'error');
      return;
    }

    this.subiendoArchivo = true;
    Swal.fire({ title: 'Subiendo documento...', allowOutsideClick: false, didOpen: () => Swal.showLoading() });

    const peticiones = [];
    for (let i = 0; i < files.length; i++) {
      const formData = new FormData();
      formData.append('documento', files[i]);
      peticiones.push(this.eventosService.uploadOrdenDocumento(formData, idPresupuestoOrden, idEvento));
    }

    forkJoin(peticiones).subscribe({
      next: () => {
        this.subiendoArchivo = false;
        Swal.fire({
          icon: 'success',
          title: 'Documentos adjuntados',
          text: 'Se han vinculado a esta orden de servicio.',
          timer: 1500,
          showConfirmButton: false
        });
        if (this.fileInputOrden) this.fileInputOrden.nativeElement.value = '';
        this.cargarAdjuntos();
      },
      error: (err) => {
        this.subiendoArchivo = false;
        console.error("Error al subir documentos a la orden:", err);
        Swal.fire('Error', 'No se pudieron subir algunos documentos.', 'error');
      }
    });
  }

  // ELIMINAR DOCUMENTO DE LA ORDEN
  eliminarDocumentoOrden(doc: any, event: MouseEvent) {
    event.stopPropagation();

    Swal.fire({
      title: '¿Eliminar documento?',
      text: `Se eliminará "${doc.name}" de esta orden de servicio.`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Sí, eliminar',
      cancelButtonText: 'Cancelar',
      confirmButtonColor: '#d33'
    }).then(res => {
      if (res.isConfirmed) {
        this.eventosService.deleteDocumento(doc.id_doc).subscribe({
          next: () => {
            this.documentosAdjuntos = this.documentosAdjuntos.filter(d => d.id_doc !== doc.id_doc);
            this.cdr.detectChanges();
            Swal.fire({ icon: 'success', title: 'Eliminado', timer: 1000, showConfirmButton: false });
          },
          error: (err) => {
            console.error("Error eliminando documento:", err);
            Swal.fire('Error', 'No se pudo eliminar el documento de la base de datos.', 'error');
          }
        });
      }
    });
  }
  
  cargarTiposServicio() {
    this.eventosService.getTiposServicio('').subscribe({
      next: (data) => { this.tiposMaestros = data; },
      error: (err) => console.error('Error cargando tipos:', err)
    });
  }

  agregarFila() {
    this.items.push({
      selected: false, co_serv: '', de_serv: '', filteredTipos: [], showTipos: false,
      nu_pax: 1, nu_servicios: 1, de_detalle: '', fe_rango: '', fe_inicio: null, fe_fin: null,
      mo_unitario_afec: 0, mo_total_afec: 0, mo_unitario_inafec: 0, mo_total_inafec: 0, 
      mo_igv: 0, mo_total_dc: 0, mo_otros: 0, mo_tarifa_total: 0, mo_fee: 0, mo_igv_fee: 0, 
      mo_tot_fee: 0, mo_servicio: 0, mo_total: 0,
      showCalendar: false, showFees: false, filteredFees: [], selectedFeeObject: null
    });
  }

  getIconoArchivo(nombre: string): string {
    if (!nombre) return 'fa-solid fa-file';
    const ext = nombre.split('.').pop()?.toLowerCase();
    if (ext === 'pdf') return 'fa-solid fa-file-pdf text-danger';
    if (['jpg', 'jpeg', 'png', 'gif', 'webp'].includes(ext!)) return 'fa-solid fa-file-image text-primary';
    if (['xlsx', 'xls', 'csv'].includes(ext!)) return 'fa-solid fa-file-excel text-success';
    if (['docx', 'doc'].includes(ext!)) return 'fa-solid fa-file-word text-primary';
    if (['pptx', 'ppt'].includes(ext!)) return 'fa-solid fa-file-powerpoint text-warning';
    if (['zip', 'rar'].includes(ext!)) return 'fa-solid fa-file-zipper text-secondary';
    return 'fa-solid fa-file-lines text-muted';
  }

  esPdf(nombre: string): boolean {
    return !!nombre && nombre.toLowerCase().endsWith('.pdf');
  }

  esImagen(nombre: string): boolean {
    if (!nombre) return false;
    const ext = nombre.split('.').pop()?.toLowerCase() || '';
    return ['jpg', 'jpeg', 'png', 'gif', 'webp'].includes(ext);
  }

  esExcel(nombre: string): boolean {
    if (!nombre) return false;
    const ext = nombre.split('.').pop()?.toLowerCase() || '';
    return ['xlsx', 'xls', 'csv'].includes(ext);
  }

  esDescargable(nombre: string): boolean {
    return !this.esPdf(nombre) && !this.esImagen(nombre);
  }

  getTipoArchivoLabel(nombre: string): string {
    const ext = nombre?.split('.').pop()?.toLowerCase() || '';
    if (['docx', 'doc'].includes(ext)) return 'DOCUMENTO WORD';
    if (['xlsx', 'xls', 'csv'].includes(ext)) return 'HOJA DE CÁLCULO EXCEL';
    if (['pptx', 'ppt'].includes(ext)) return 'PRESENTACIÓN POWERPOINT';
    return 'ARCHIVO';
  }

  getIconoDescargable(nombre: string): { icono: string, color: string, btnClass: string } {
    const ext = nombre?.split('.').pop()?.toLowerCase() || '';
    if (['docx', 'doc'].includes(ext)) {
      return { icono: 'fa-solid fa-file-word', color: 'text-primary', btnClass: 'btn-primary' };
    }
    if (['xlsx', 'xls', 'csv'].includes(ext)) {
      return { icono: 'fa-solid fa-file-excel', color: 'text-success', btnClass: 'btn-success' };
    }
    if (['pptx', 'ppt'].includes(ext)) {
      return { icono: 'fa-solid fa-file-powerpoint', color: 'text-warning', btnClass: 'btn-warning' };
    }
    return { icono: 'fa-solid fa-file-arrow-down', color: 'text-secondary', btnClass: 'btn-secondary' };
  }

  verDocumento(doc: any) {
    const idEvento = doc.id_evento || this.cabecera.id_evento_grupo;
    this.docSeleccionadoUrl = `https://actoursapps.com.pe:8080/presupuestos/documentos/${idEvento}/${doc.name}`;
    this.docSeleccionadoNombre = doc.name;
    this.visorVisible = true;
    this.cdr.detectChanges();
  }

  descargarArchivo(url: string, nombre: string) {
    const a = document.createElement('a');
    a.href = url;
    a.download = nombre;
    a.target = '_blank';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }

  cerrarVisor() {
    this.visorVisible = false;
    this.docSeleccionadoUrl = null;
  }

  buscarTipo(item: any) {
    if (!item.de_serv || item.de_serv.length < 1) {
      item.filteredTipos = [];
      item.showTipos = false;
      return;
    }
    const bus = item.de_serv.toLowerCase();
    item.filteredTipos = this.tiposMaestros.filter(t => 
      t.de_serv.toLowerCase().includes(bus) || t.co_serv.toLowerCase().includes(bus)
    ).slice(0, 10);
    item.showTipos = item.filteredTipos.length > 0;
  }

  seleccionarTipo(tipo: any, item: any) {
    item.co_serv = tipo.co_serv;
    item.de_serv = tipo.de_serv;
    item.showTipos = false;
  }

  generarCalendario() {
    const year = this.viewDate.getFullYear();
    const month = this.viewDate.getMonth();
    const primerDia = new Date(year, month, 1).getDay();
    const ultimoDia = new Date(year, month + 1, 0).getDate();
    this.diasCalendario = [];
    for (let i = 0; i < primerDia; i++) this.diasCalendario.push(null);
    for (let i = 1; i <= ultimoDia; i++) this.diasCalendario.push(new Date(year, month, i));
  }

  cambiarMes(delta: number) {
    this.viewDate = new Date(this.viewDate.getFullYear(), this.viewDate.getMonth() + delta, 1);
    this.generarCalendario();
  }

  cambiarAnio(delta: number) {
    this.viewDate = new Date(this.viewDate.getFullYear() + delta, this.viewDate.getMonth(), 1);
    this.generarCalendario();
  }

  abrirCalendario(item: any) {
    const estadoActual = item.showCalendar;
    this.items.forEach(i => i.showCalendar = false);
    item.showCalendar = !estadoActual;
    if (item.fe_inicio) this.viewDate = new Date(item.fe_inicio);
    this.generarCalendario();
  }

  seleccionarFecha(fecha: Date, item: any) {
    if (!item.fe_inicio || (item.fe_inicio && item.fe_fin)) {
      item.fe_inicio = fecha;
      item.fe_fin = null;
    } else {
      if (fecha < item.fe_inicio) {
        item.fe_inicio = fecha;
      } else {
        item.fe_fin = fecha;
        item.showCalendar = false;
        this.hoverDate = null;
      }
    }
    this.formatearRango(item);
  }

  formatearRango(item: any) {
    if (!item.fe_inicio) return;
    const f1 = item.fe_inicio;
    const f2 = item.fe_fin;
    const opciones: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'long' };
    if (!f2 || f1.getTime() === f2.getTime()) {
      item.fe_rango = f1.toLocaleDateString('es-ES', opciones);
    } else {
      item.fe_rango = `del ${f1.toLocaleDateString('es-ES', opciones)} al ${f2.toLocaleDateString('es-ES', opciones)}`;
    }
  }

  onHoverDate(fecha: Date | null, item: any) {
    if (item.fe_inicio && !item.fe_fin) this.hoverDate = fecha;
  }

  isInRange(fecha: Date, item: any) {
    if (!fecha) return false;
    const time = fecha.getTime();
    if (item.fe_inicio && item.fe_fin) return time > item.fe_inicio.getTime() && time < item.fe_fin.getTime();
    if (item.fe_inicio && this.hoverDate) {
      const start = item.fe_inicio.getTime();
      const end = this.hoverDate.getTime();
      return time > Math.min(start, end) && time < Math.max(start, end);
    }
    return false;
  }

  isDateSelected(fecha: Date, item: any) {
    if (!fecha) return false;
    return (item.fe_inicio?.getTime() === fecha.getTime()) || (item.fe_fin?.getTime() === fecha.getTime());
  }

  calcular(item: any) {
    const pax = item.nu_pax || 0;
    const serv = item.nu_servicios || 0;
    const unitAfec = item.mo_unitario_afec || 0;
    const unitInafec = item.mo_unitario_inafec || 0;
    const dc = item.mo_total_dc || 0;

    item.mo_total_afec = this.round(unitAfec * pax * serv);
    item.mo_total_inafec = this.round(unitInafec * pax * serv);
    item.mo_igv = this.round(item.mo_total_afec * 0.18);
    
    item.mo_tarifa_total = this.round(item.mo_total_afec + item.mo_total_inafec + item.mo_igv + (item.mo_otros || 0) + dc);

    if (item.selectedFeeObject) {
      const f = item.selectedFeeObject;
      item.mo_fee = f.esPorcentaje ? this.round(item.mo_tarifa_total * f.valor) : this.round(f.valor * pax * serv);
    }

    const feeBase = item.mo_fee || 0;
    item.mo_igv_fee = this.round(feeBase * 0.18);
    item.mo_tot_fee = this.round(feeBase + item.mo_igv_fee);
    
    item.mo_total = this.round(item.mo_tarifa_total + item.mo_tot_fee + (item.mo_servicio || 0));
  }

  sumarColumna(prop: string): number {
    return this.items.reduce((acc: number, item: any) => acc + (parseFloat(item[prop]) || 0), 0);
  }

  abrirSelectorFee(item: any) {
    const estadoActual = item.showFees;
    this.items.forEach(i => i.showFees = false);
    item.showFees = !estadoActual;
    if (item.showFees) {
      const texto = (item.de_serv || '').toLowerCase().trim();
      item.filteredFees = texto === '' ? [...this.feesList] : this.feesList.filter(f => f.desc.toLowerCase().includes(texto));
      if (item.filteredFees.length === 0) item.filteredFees = [...this.feesList];
    }
  }

  seleccionarFee(fee: any, item: any) {
    item.selectedFeeObject = fee;
    item.showFees = false;
    this.calcular(item);
  }

  duplicarItemsInternos() {
    this.items.filter(i => i.selected).forEach(i => {
      const copia = JSON.parse(JSON.stringify(i));
      copia.selected = false;
      if (copia.fe_inicio) copia.fe_inicio = new Date(copia.fe_inicio);
      if (copia.fe_fin) copia.fe_fin = new Date(copia.fe_fin);
      this.items.push(copia);
    });
  }

  eliminarFila(index: number) {
    if (this.items.length > 1) this.items.splice(index, 1);
    else this.items[0] = { nu_pax: 1, nu_servicios: 1, mo_total: 0 };
  }

  imprimirOrden() {
    const printContent = document.querySelector('.orden-pago-container');
    const printWindow = window.open('', '', 'left=50,top=50,width=900,height=800');
    if (printWindow) {
      printWindow.document.write(`<html><head><title>Orden</title><style>body{font-family:sans-serif;padding:20px;}.table-excel{width:100%;border-collapse:collapse;}.table-excel th, .table-excel td{border:1px solid #000;padding:5px;font-size:11px;}.text-end{text-align:right;}.fw-bold{font-weight:bold;}.no-print{display:none;}</style></head><body>${printContent?.innerHTML}</body></html>`);
      printWindow.document.close();
      printWindow.focus();
      setTimeout(() => { printWindow.print(); printWindow.close(); }, 250);
    }
  }

  obtenerDatoMeta(clave: string): string {
    if (!this.cabecera) return '-';
    const nombre: string = this.cabecera.de_nombre_opcion || '';
    const obs: string = this.cabecera.de_observacion || '';
    if (clave === 'ORDEN') return nombre.replace('ORDEN: ', '');
    const partes = obs.split('|');
    const encontrado = partes.find((p: string) => p.toUpperCase().includes(clave.toUpperCase() + ':'));
    return encontrado ? encontrado.split(':')[1].trim() : '-';
  }

  private round(value: number): number {
    return Math.round((value + Number.EPSILON) * 100) / 100;
  }

  procesarYAgrupar() {
    if (!this.items || this.items.length === 0) {
        this.gruposOrden = [];
        return;
    }
    const mapGrupos = new Map<string, any[]>();
    this.items.forEach((it: any) => {
        const key = `${it.de_grupo} > ${it.de_subgrupo}`;
        if (!mapGrupos.has(key)) mapGrupos.set(key, []);
        mapGrupos.get(key)?.push(it);
    });

    this.gruposOrden = Array.from(mapGrupos.keys()).map((key: string) => {
        const list = mapGrupos.get(key) || [];
        return {
            label: key,
            items: list,
            sAfec: this.round(list.reduce((acc, it) => acc + it.mo_total_afec, 0)),
            sInaf: this.round(list.reduce((acc, it) => acc + it.mo_total_inafec, 0)),
            sIgv: this.round(list.reduce((acc, it) => acc + it.mo_igv, 0)),
            sTotalDc: this.round(list.reduce((acc, it) => acc + (it.mo_total_dc || 0), 0)),
            sOtros: this.round(list.reduce((acc, it) => acc + (it.mo_otros || 0), 0)),
            sTarifa: this.round(list.reduce((acc, it) => acc + it.mo_tarifa_total, 0)),
            sFeeBase: this.round(list.reduce((acc, it) => acc + it.mo_fee, 0)),
            sFeeIgv: this.round(list.reduce((acc, it) => acc + it.mo_igv_fee, 0)),
            sFeeTot: this.round(list.reduce((acc, it) => acc + it.mo_tot_fee, 0)),
            sServicio: this.round(list.reduce((acc, it) => acc + (it.mo_servicio || 0), 0)),
            sTotal: this.round(list.reduce((acc, it) => acc + it.mo_total, 0)),
            subtotal: this.round(list.reduce((acc, it) => acc + it.mo_total, 0))
        };
    });
  }

  getGlobal(campo: string): number {
    if (campo === 'AFECTO_TOTAL') {
        return this.round(this.sumarColumna('mo_total_afec') + this.sumarColumna('mo_fee'));
    }
    if (campo === 'IGV_TOTAL') {
        return this.round(this.sumarColumna('mo_igv') + this.sumarColumna('mo_igv_fee'));
    }
    return this.round(this.sumarColumna(campo));
  }

  mapearYAgruparDatos() {
    if (!this.dataInicial || this.dataInicial.length === 0) {
        this.items = []; this.gruposOrden = []; return;
    }
    this.items = this.dataInicial.map((it: any) => {
        let gNombre = it.de_grupo || it.DE_GRUPO;
        const idG = it.id_grupo || it.ID_GRUPO;
        if (!gNombre) gNombre = idG === 22 ? 'GASTOS FINANCIEROS' : (idG ? `CATEGORÍA ${idG}` : 'GASTOS GENERALES');

        let sgNombre = it.de_subgrupo || it.DE_SUBGRUPO;
        const idSG = it.id_subgrupo || it.ID_SUBGRUPO;
        if (!sgNombre) sgNombre = idSG === 28 ? 'INTERNACIONAL' : (idSG ? `SUBGRUPO ${idSG}` : 'GENERAL');

        const itemMapeado = {
            ...it,
            nu_pax: it.nu_personas || it.nu_pax || it.NU_PERSONAS || 0,
            nu_servicios: it.nu_servicios || it.NU_SERVICIOS || 0,
            de_detalle: it.de_proveedor || it.DE_PROVEEDOR || it.de_detalle || '',
            de_serv: it.de_serv || it.DE_SERV || it.nombre_servicio || 'SERVICIO',
            fe_inicio: it.fe_detalle_proveedor ? new Date(it.fe_detalle_proveedor) : (it.FE_DETALLE_PROVEEDOR ? new Date(it.FE_DETALLE_PROVEEDOR) : null),
            fe_fin: it.fe_detallefinal_proveedor ? new Date(it.fe_detallefinal_proveedor) : (it.FE_DETALLEFINAL_PROVEEDOR ? new Date(it.FE_DETALLEFINAL_PROVEEDOR) : null),
            de_grupo: gNombre,
            de_subgrupo: sgNombre,
            mo_unitario_afec: parseFloat(it.mo_unitario_afec || it.MO_UNITARIO_AFEC || 0),
            mo_total_afec: parseFloat(it.mo_total_afec || it.MO_TOTAL_AFEC || 0),
            mo_unitario_inafec: parseFloat(it.mo_unitario_inafec || it.MO_UNITARIO_INAFEC || 0),
            mo_total_inafec: parseFloat(it.mo_total_inafec || it.MO_TOTAL_INAFEC || 0),
            mo_igv: parseFloat(it.mo_igv || it.MO_IGV || 0),
            mo_total_dc: parseFloat(it.mo_total_dc || it.MO_TOTAL_DC || 0),
            mo_otros: parseFloat(it.mo_otros || it.MO_OTROS || 0),
            mo_servicio: parseFloat(it.mo_servicio || it.MO_SERVICIO || 0),
            mo_tarifa_total: parseFloat(it.mo_tarifa_total || it.MO_TARIFA_TOTAL || 0),
            mo_fee: parseFloat(it.mo_fee || it.MO_FEE || 0),
            mo_igv_fee: parseFloat(it.mo_igv_fee || it.MO_IGV_FEE || 0),
            mo_tot_fee: parseFloat(it.mo_tot_fee || it.MO_TOT_FEE || 0),
            mo_total: parseFloat(it.mo_total || it.MO_TOTAL || 0)
        };
        this.formatearRango(itemMapeado);
        return itemMapeado;
    });
    this.procesarYAgrupar();
    this.cdr.detectChanges();
  }
  cancelarEdicion() { this.editandoMetadata = false; }

  activarEdicion() {
    this.tempOrdenCliente = this.cabecera.nu_orden_cl;
    this.tempObservaciones = this.obtenerDatoMeta('OBS');
    this.editandoMetadata = true;
  }

  guardarCambiosMetadata() {
      const idPresu = this.cabecera.id_presupuesto;
      const facturaActual = this.obtenerDatoMeta('FACTURA');
      const fechaActual = this.obtenerDatoMeta('FECHA');
      const nuevaObs = `FACTURA: ${facturaActual} | FECHA: ${fechaActual} | OBS: ${this.tempObservaciones}`;
      
      this.eventosService.updatePresupuestoMetadata(idPresu, nuevaObs, this.tempOrdenCliente).subscribe({
          next: () => { 
              this.cabecera.de_observacion = nuevaObs; 
              this.cabecera.nu_orden_cl = this.tempOrdenCliente; 
              this.editandoMetadata = false; 
              this.cdr.detectChanges(); 
              Swal.fire({ icon: 'success', title: 'Datos Guardados', timer: 1000, showConfirmButton: false });
          },
          error: (err) => Swal.fire('Error', 'No se pudo actualizar la información', 'error')
      });
  }

  grabar() {
      const sync = this.items.map(it => ({ ...it, fe_detalle_proveedor: it.fe_inicio, fe_detallefinal_proveedor: it.fe_fin, de_proveedor: it.de_detalle, nu_personas: it.nu_pax }));
      this.onSave.emit(sync);
  }
  cerrar() { this.onClose.emit(); }
}