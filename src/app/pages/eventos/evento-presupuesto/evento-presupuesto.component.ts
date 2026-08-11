import { Component, EventEmitter, Input, OnInit, Output, HostListener, ChangeDetectorRef, OnChanges, SimpleChanges } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { EventosService } from '../../../services/eventos.service';

interface BloqueOrden {
  label: string;
  items: any[];
  sAfec: number;
  sInaf: number;
  sIgv: number;
  sTarifa: number;
  sFeeBase: number;
  sFeeIgv: number;
  sFeeTot: number;
  sOtros: number;
  sServicio: number;
  sTotal: number;
  subtotal: number;
}

@Component({
  selector: 'app-evento-presupuesto',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './evento-presupuesto.component.html',
  styleUrls: ['./evento-presupuesto.component.css']
})
export class EventoPresupuestoComponent implements OnInit, OnChanges {
  @Input() dataInicial: any[] = [];
  @Input() cabecera: any = null; 
  @Output() onSave = new EventEmitter<any[]>();
  @Output() onClose = new EventEmitter<void>();
  
  items: any[] = [];
  tiposMaestros: any[] = []; 
  meses = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
  diasSemana = ['Do', 'Lu', 'Ma', 'Mi', 'Ju', 'Vi', 'Sa'];
  diasCalendario: any[] = [];
  fechaActual = new Date();
  viewDate = new Date(); 
  hoverDate: Date | null = null; 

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
    this.inicializarComponente();
    this.procesarYAgrupar();
    if (this.dataInicial && this.dataInicial.length > 0) {
      this.items = this.dataInicial.map(it => {
        const itemMapeado = {
          ...it,
          selected: false,
          id_item_raiz: it.id_item_raiz, 
          nu_pax: it.nu_personas || it.nu_pax, 
          de_detalle: it.de_proveedor || it.de_detalle,
          de_serv: it.de_serv || it.nombre_servicio || it.co_serv,
          fe_inicio: it.fe_detalle_proveedor ? new Date(it.fe_detalle_proveedor) : null,
          fe_fin: it.fe_detallefinal_proveedor ? new Date(it.fe_detallefinal_proveedor) : null,
          // Vincular el objeto de Fee si existe por valor o porcentaje
          selectedFeeObject: it.mo_fee > 0 ? this.feesList.find(f => (f.esPorcentaje && it.mo_fee === this.round(it.mo_tarifa_total * 0.08)) || f.valor === this.round(it.mo_fee / (it.nu_personas || 1) / (it.nu_servicios || 1))) : null
        };
        this.formatearRango(itemMapeado);
        return itemMapeado;
      });
    } else {
      this.agregarFila();
    }
  }

  ngOnChanges(changes: SimpleChanges) {
    if (changes['dataInicial'] || changes['cabecera']) {
      this.cargarDatos();
      this.procesarYAgrupar();
    }
  }

  cargarDatos() {
    if (this.dataInicial && this.dataInicial.length > 0) {
      this.items = this.dataInicial.map(it => {
        const itemMapeado = {
          ...it,
          selected: false,
          id_item_raiz: it.id_item_raiz, 
          nu_pax: it.nu_personas || it.nu_pax, 
          de_detalle: it.de_proveedor || it.de_detalle,
          de_serv: it.de_serv || it.nombre_servicio || it.co_serv,
          fe_inicio: it.fe_detalle_proveedor ? new Date(it.fe_detalle_proveedor) : null,
          fe_fin: it.fe_detallefinal_proveedor ? new Date(it.fe_detallefinal_proveedor) : null
        };
        this.formatearRango(itemMapeado);
        return itemMapeado;
      });
    } else {
      this.items = []; // Limpiar si no hay datos
    }
    this.cdr.detectChanges();
  }
  
  cargarTiposServicio() {
    this.eventosService.getTiposServicio().subscribe({
      next: (data) => { this.tiposMaestros = data; },
      error: (err) => console.error('Error cargando tipos:', err)
    });
  }

  agregarFila() {
    this.items.push({
      selected: false, co_serv: '', de_serv: '', filteredTipos: [], showTipos: false,
      nu_pax: 1, nu_servicios: 1, de_detalle: '', fe_rango: '', fe_inicio: null, fe_fin: null,
      mo_unitario_afec: 0, mo_total_afec: 0, mo_unitario_inafec: 0, mo_total_inafec: 0, 
      mo_igv: 0, mo_tarifa_total: 0, mo_fee: 0, mo_igv_fee: 0, mo_tot_fee: 0, mo_total: 0,
      showCalendar: false, showFees: false, filteredFees: [], selectedFeeObject: null
    });
  }

  // --- LÓGICA TIPO SERVICIO ---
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
    item.fg_serv_hotel = tipo.fg_serv_hotel;
    item.showTipos = false;
  }

  // --- LÓGICA CALENDARIO ---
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

  // --- LÓGICA DE CÁLCULO ---
  calcular(item: any) {
    const pax = item.nu_pax || 0;
    const serv = item.nu_servicios || 0;
    const unitAfec = item.mo_unitario_afec || 0;
    const unitInafec = item.mo_unitario_inafec || 0;

    item.mo_total_afec = this.round(unitAfec * pax * serv);
    item.mo_total_inafec = this.round(unitInafec * pax * serv);
    item.mo_igv = this.round(item.mo_total_afec * 0.18);
    item.mo_tarifa_total = this.round(item.mo_total_afec + item.mo_total_inafec + item.mo_igv);

    if (item.selectedFeeObject) {
      const f = item.selectedFeeObject;
      if (f.esPorcentaje) {
        item.mo_fee = this.round(item.mo_tarifa_total * f.valor);
      } else {
        item.mo_fee = this.round(f.valor * pax * serv);
      }
    }

    const feeBase = item.mo_fee || 0;
    item.mo_igv_fee = this.round(feeBase * 0.18);
    item.mo_tot_fee = this.round(feeBase + item.mo_igv_fee);
    item.mo_total = this.round(item.mo_tarifa_total + item.mo_tot_fee);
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
      if (texto === '') {
        item.filteredFees = [...this.feesList];
      } else {
        const palabras = texto.split(' ').filter((p: string) => p.length > 2).map((p: string) => {
          let root = p;
          if (root.endsWith('s') && root.length > 4) root = root.slice(0, -1);
          return root;
        });
        item.filteredFees = this.feesList.filter(f => {
          const d = f.desc.toLowerCase();
          return d.includes(texto) || palabras.some((p: string) => d.includes(p));
        });
        if (item.filteredFees.length === 0) item.filteredFees = [...this.feesList];
      }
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
      copia.showCalendar = false;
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
    const windowUrl = 'About:blank';
    const uniqueName = new Date().getTime();
    const windowName = 'Print' + uniqueName;
    
    const printWindow = window.open(windowUrl, windowName, 'left=50,top=50,width=900,height=800');
    
    if (printWindow) {
      printWindow.document.write(`
        <html>
          <head>
            <title>Orden de Pago</title>
            <style>
              body { font-family: 'Segoe UI', sans-serif; padding: 40px; }
              .table-excel { width: 100%; border-collapse: collapse; margin-top: 20px; }
              .table-excel th, .table-excel td { border: 1px solid #000; padding: 8px; font-size: 12px; }
              .header { text-align: center; border-bottom: 2px solid #000; padding-bottom: 10px; }
            .text-end { text-align: right; }
            .fw-bold { font-weight: bold; }
            .bg-dark { background: #000; color: #fff; }
          </style>
        </head>
        <body>
          <div class="header">
            <h2>ORDEN DE PAGO - AC TOURS</h2>
          </div>
          ${printContent?.innerHTML}
        </body>
      </html>
    `);
      printWindow.document.close();
      printWindow.focus();
      setTimeout(() => {
        printWindow.print();
        printWindow.close();
      }, 250);
    }
  }

  obtenerDatoMeta(clave: string): string {
    if (!this.cabecera) return '-';
    const nombre: string = this.cabecera.de_nombre_opcion || '';
    const obs: string = this.cabecera.de_observacion || '';

    if (clave === 'ORDEN') return nombre.replace('ORDEN: ', '');

    const partes = obs.split('|');
    const encontrado = partes.find((p: string) => p.toUpperCase().includes(clave.toUpperCase() + ':'));
    
    if (encontrado) {
        const valor = encontrado.split(':')[1];
        return valor ? valor.trim() : '-';
    }
    return '-';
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

    // 1. Agrupar items por la clave combinada de Grupo y Subgrupo
    this.items.forEach((it: any) => {
        const key = `${it.de_grupo} > ${it.de_subgrupo}`;
        if (!mapGrupos.has(key)) {
            mapGrupos.set(key, []);
        }
        mapGrupos.get(key)?.push(it);
    });

    // 2. Mapear el Map a la estructura BloqueOrden para el HTML
    this.gruposOrden = Array.from(mapGrupos.keys()).map((key: string) => {
        const itemsDelBloque = mapGrupos.get(key) || [];
        const totalDelBloque = this.round(itemsDelBloque.reduce((acc: number, it: any) => acc + it.mo_total, 0));
        
        return {
            label: key,
            items: itemsDelBloque,
            subtotal: totalDelBloque,
            sAfec: this.round(itemsDelBloque.reduce((acc: number, it: any) => acc + it.mo_total_afec, 0)),
            sInaf: this.round(itemsDelBloque.reduce((acc: number, it: any) => acc + it.mo_total_inafec, 0)),
            sIgv: this.round(itemsDelBloque.reduce((acc: number, it: any) => acc + it.mo_igv, 0)),
            sTarifa: this.round(itemsDelBloque.reduce((acc: number, it: any) => acc + it.mo_tarifa_total, 0)),
            sFeeBase: this.round(itemsDelBloque.reduce((acc: number, it: any) => acc + it.mo_fee, 0)),
            sFeeIgv: this.round(itemsDelBloque.reduce((acc: number, it: any) => acc + it.mo_igv_fee, 0)),
            sFeeTot: this.round(itemsDelBloque.reduce((acc: number, it: any) => acc + it.mo_tot_fee, 0)),
            sOtros: this.round(itemsDelBloque.reduce((acc: number, it: any) => acc + it.mo_otros, 0)),
            sServicio: this.round(itemsDelBloque.reduce((acc: number, it: any) => acc + it.mo_servicio, 0)),
            sTotal: totalDelBloque
        };
    });
  }

  // CÁLCULOS GLOBALES PARA EL CUADRO RESUMEN
  getGlobal(campo: string): number {
    if (campo === 'AFECTO_TOTAL') {
        const afec = this.items.reduce((acc: number, it: any) => acc + (parseFloat(it.mo_total_afec) || 0), 0);
        const fee = this.items.reduce((acc: number, it: any) => acc + (parseFloat(it.mo_fee) || 0), 0);
        return this.round(afec + fee);
    }
    if (campo === 'IGV_TOTAL') {
        const igvS = this.items.reduce((acc: number, it: any) => acc + (parseFloat(it.mo_igv) || 0), 0);
        const igvF = this.items.reduce((acc, it) => acc + (parseFloat(it.mo_igv_fee) || 0), 0);
        return this.round(igvS + igvF);
    }
    return this.round(this.items.reduce((acc: number, it: any) => acc + (parseFloat(it[campo]) || 0), 0));
  }

  inicializarComponente() {
    if (this.dataInicial && this.dataInicial.length > 0) {
        this.items = this.dataInicial.map((it: any) => {
            const itemMapeado = {
                ...it, // Mantenemos TODAS las propiedades originales para no romper funciones de edición
                selected: false,
                id_item_raiz: it.id_item_raiz,
                nu_pax: it.nu_personas || it.nu_pax || 0,
                de_detalle: it.de_proveedor || it.de_detalle || '',
                de_serv: it.de_serv || it.nombre_servicio || it.co_serv || 'SERVICIO',
                fe_inicio: it.fe_detalle_proveedor ? new Date(it.fe_detalle_proveedor) : null,
                fe_fin: it.fe_detallefinal_proveedor ? new Date(it.fe_detallefinal_proveedor) : null,
                
                // CATEGORIZACIÓN: Priorizamos nombre de grupo, luego ID de grupo, luego fallback
                de_grupo: it.de_grupo || it.DE_GRUPO || (it.id_grupo ? `CATEGORÍA ${it.id_grupo}` : 'GASTOS'),
                de_subgrupo: it.de_subgrupo || it.DE_SUBGRUPO || (it.id_subgrupo ? `SUBGRUPO ${it.id_subgrupo}` : 'GENERAL'),
                id_grupo: it.id_grupo,
                id_subgrupo: it.id_subgrupo,

                // Conversión numérica para evitar errores en reducers y totales
                mo_unitario_afec: parseFloat(it.mo_unitario_afec) || 0,
                mo_total_afec: parseFloat(it.mo_total_afec) || 0,
                mo_unitario_inafec: parseFloat(it.mo_unitario_inafec) || 0,
                mo_total_inafec: parseFloat(it.mo_total_inafec) || 0,
                mo_igv: parseFloat(it.mo_igv) || 0,
                mo_tarifa_total: parseFloat(it.mo_tarifa_total) || 0,
                mo_fee: parseFloat(it.mo_fee) || 0,
                mo_igv_fee: parseFloat(it.mo_igv_fee) || 0,
                mo_tot_fee: parseFloat(it.mo_tot_fee) || 0,
                mo_otros: parseFloat(it.mo_otros) || 0,
                mo_servicio: parseFloat(it.mo_servicio) || 0,
                mo_total: parseFloat(it.mo_total) || 0,

                // RESTAURACIÓN FUNCIONALIDAD FEE (Vincular objeto original de la lista)
                selectedFeeObject: it.mo_fee > 0 ? this.feesList.find((f: any) => 
                    (f.esPorcentaje && this.round(it.mo_fee) === this.round(it.mo_tarifa_total * 0.08)) || 
                    f.valor === this.round(it.mo_fee / (it.nu_personas || 1) / (it.nu_servicios || 1))
                ) : null
            };
            this.formatearRango(itemMapeado);
            return itemMapeado;
        });
        this.procesarYAgrupar();
    } else {
        this.items = [];
        this.gruposOrden = [];
        this.agregarFila();
    }
    this.cdr.detectChanges();
  }

  grabar() { this.onSave.emit(this.items); }
  cerrar() { this.onClose.emit(); }
}