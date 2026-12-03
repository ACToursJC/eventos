import { Component, Input, Output, EventEmitter, OnInit, AfterViewInit, ViewChild, ElementRef, ChangeDetectorRef, HostListener, NgZone } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import flatpickr from 'flatpickr';
import { Spanish } from 'flatpickr/dist/l10n/es';
import { EventosService } from '../../services/eventos.service';
import Swal from 'sweetalert2';

@Component({
  selector: 'app-costos',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './costos.component.html',
  styleUrls: ['./costos.component.scss']
})
export class CostosComponent implements OnInit, AfterViewInit {
  @Input() item: any; 
  @Input() bloque: any; 
  @Input() tiposMaestros: any[] = [];
  @Input() tipoCambio: number = 3.80;

  @Output() cerrar = new EventEmitter<void>();
  @Output() confirmar = new EventEmitter<any[]>();

  @Input() idEvento!: number;
  documentosItem: any[] = [];
  archivosLocalesCosto: File[] = [];

  // Estados de UI
  tipo: 'hotel' | 'servicio' = 'servicio';
  botonesHabitacion = ['SGL', 'DBL', 'TPL', 'CUA', 'QUI', 'SEX', 'JUN', 'CHD'];
  
  // Variables para autocompletado
  filteredProveedores: any[] = [];
  filteredHoteles: any[] = [];
  showDropdownProv = false;
  showDropdownHotel = false;

  filteredOperadores: any[] = [];
  showDropdownOperador = false;
  operadorEsManual = false; 

  lista100 = Array.from({ length: 101 }, (_, i) => i);
  activePopover: { bIdx: number, rIdx: number, campo: 'OTROS' | 'SERVICIO' } | null = null;
  pctServicioGlobal: number = 0;
  pctIgvCostosGlobal: number = 18;
  pctIgvClienteGlobal: number = 18;

  proveedorEsManual = false;

  resumenTotalCliente: number = 0;
  resumenTotalCostos: number = 0;
  resumenDiferencia: number = 0;

  datosCabecera = {
    proveedor: '',
    hotelNombre: '',
    ho_check_in: '0000',
    ho_check_out: '0000',
    operador: '',
    co_maestro: '',
    co_serv: '',
    co_cia: '01'
  };

  bloquesCostos: any[] = [];

  // Cerrar dropdowns al hacer clic fuera
  @HostListener('document:click', ['$event'])
  clickout(event: any) {
    // Cerrar dropdown de proveedores
    if (!this.el.nativeElement.contains(event.target)) {
      this.showDropdownProv = false;
      this.showDropdownHotel = false;
    }

    // Cerrar Popovers de Otros/Servicios al hacer clic fuera
    const popoverElement = document.querySelector('.fees-dropdown');
    const isTrigger = event.target.closest('.popover-trigger');
    if (this.activePopover && popoverElement && !popoverElement.contains(event.target) && !isTrigger) {
      this.activePopover = null;
    }
  }

  constructor(
    private eventosService: EventosService, 
    private cdr: ChangeDetectorRef, 
    private el: ElementRef,
    private ngZone: NgZone) {}

  ngOnInit() {
    console.log("🚀 [ngOnInit] Iniciando CostosComponent");
    console.log("📦 Item recibido del Padre:", this.item);
    console.log("📂 Bloque recibido del Padre:", this.bloque);

    // 1. Detectar tipo (Hotel o Servicio)
    const categoria = (this.bloque?.de_grupo || '').toUpperCase();
    this.tipo = (categoria.includes('ALOJAMIENTO') || categoria.includes('HOSPEDAJE')) ? 'hotel' : 'servicio';

    // 2. GARANTIZAR ID RAÍZ CONSISTENTE Y NUMÉRICO
    if (!this.item.id_item_raiz) {
        this.item.id_item_raiz = Number(this.item.id_presupuesto_item) || Math.floor(Date.now() / 1000);
    }
    const idRaiz = Number(this.item.id_item_raiz);

    // 3. RECUPERAR INMEDIATAMENTE DOCUMENTOS EN MEMORIA
    this.documentosItem = [];
    this.archivosLocalesCosto = [];

    const docsMemoria = this.item.costo_detalle_propio?.documentos_asociados 
                     || this.item.documentos_guardados 
                     || [];

    if (docsMemoria.length > 0) {
        this.documentosItem = docsMemoria.map((d: any) => ({
            id_doc: d.id_doc,
            name: d.name || d.nombre_archivo,
            id_item_raiz: idRaiz,
            esNuevo: false
        }));
    }

    // 4. CONSULTAR AL BACKEND DOCUMENTOS PERSISTIDOS EN BD
    if (idRaiz) {
        this.cargarDocumentosItem(idRaiz);
    }

    // 5. MODO EDICIÓN (Tiene costo_detalle_propio previamente guardado)
    if (this.item.costo_detalle_propio) {
        console.log("📝 Detectado: MODO EDICIÓN (Cargar metadatos existentes)");
        const meta = this.item.costo_detalle_propio;

        if (meta.tp_costo) {
            this.tipo = meta.tp_costo;
        }

        this.operadorEsManual = false;
        this.proveedorEsManual = false;

        // Recuperamos exactamente lo que se guardó
        this.datosCabecera.proveedor = meta.de_proveedor_input || meta.proveedor || this.item.de_serv || '';
        this.datosCabecera.operador = meta.operador || meta.de_operador || meta.de_hotel_nombre || '';
        this.datosCabecera.co_maestro = meta.co_maestro || '';
        (this.datosCabecera as any).co_serv = meta.co_serv || this.item.co_serv || '';

        // Parámetros numéricos
        this.pctServicioGlobal = meta.pctServicioGlobal !== undefined ? Number(meta.pctServicioGlobal) : (Number(this.item.currentServPct) || 0);
        this.pctIgvCostosGlobal = meta.pctIgvCostosGlobal !== undefined ? Number(meta.pctIgvCostosGlobal) : 18;
        this.pctIgvClienteGlobal = meta.pctIgvClienteGlobal !== undefined ? Number(meta.pctIgvClienteGlobal) : 18;
        this.datosCabecera.ho_check_in = meta.ho_check_in || '0000';
        this.datosCabecera.ho_check_out = meta.ho_check_out || '0000';

        // Reconstrucción de filas
        const filasFuente = (meta.filas || []).map((f: any) => ({
            id: f.id, label: f.label, dc: f.dc || 0, totalDc: f.totalDc || 0,
            uAfec: f.uAfec || 0, tAfec: f.tAfec || 0, uExon: f.uExon || 0, tExon: f.tExon || 0,
            igvCliente: f.igvCliente || 0, igvCostos: f.igvCostos || 0,
            otros: f.otros || 0, otrosPct: f.otrosPct || null, otrosFixed: f.otrosFixed || null,
            servicio: f.servicio || 0, servPct: f.servPct || null, servFixed: f.servFixed || null,
            total: f.total || 0
        }));

        this.bloquesCostos = [{
            label: meta.tp_habitacion || (this.tipo === 'hotel' ? 'HAB' : 'SERVICIO'),
            pax: meta.nu_pax_costo || this.item.nu_personas || 1,
            noches: meta.nu_noches_costo || 1,
            cantidad: meta.nu_cantidad_costo || this.item.nu_servicios || 1,
            ajusteNoche: meta.nu_noches_ajuste || 0,
            moneda: meta.co_moneda_input || 'US',
            tc: meta.mo_tc_aplicado || this.tipoCambio,
            fe_inicio: meta.fe_in ? new Date(meta.fe_in) : (this.item.fe_inicio || null),
            fe_fin: meta.fe_out ? new Date(meta.fe_out) : (this.item.fe_fin || null),
            realEditadoManual: meta.realEditadoManual !== undefined ? meta.realEditadoManual : true,
            filas: filasFuente.length > 0 ? filasFuente : this.generarFilasPorDefectoParaItem()
        }];

        this.cdr.detectChanges();
        setTimeout(() => {
          this.bloquesCostos.forEach((_, i) => this.initPickerParaBloque(i));
        }, 100);

        if (this.datosCabecera.operador && this.datosCabecera.co_maestro) {
            console.log("✅ Operador restaurado:", this.datosCabecera.operador);
        } else if (this.datosCabecera.co_maestro) {
            this.cargarOperador(this.datosCabecera.co_maestro);
        } else if (this.datosCabecera.proveedor) {
            this.buscarOperadorPorNombreHotel(this.datosCabecera.proveedor);
        }

        if (this.tipo === 'hotel' && (this.datosCabecera as any).co_serv) {
            this.cargarHorasHotel((this.datosCabecera as any).co_serv.trim());
        }

        setTimeout(() => this.recalcularTodo(), 300);

    } else {
        // 6. MODO NUEVO (Creado desde el formulario padre o sin costo_detalle_propio aún)
        console.log("✨ Detectado: MODO NUEVO / MANUAL (Cargando datos desde la fila padre)");
        this.operadorEsManual = true;
        this.proveedorEsManual = true;

        this.datosCabecera.proveedor = this.item.de_serv || '';
        (this.datosCabecera as any).co_serv = this.item.co_serv || '';
        this.datosCabecera.operador = this.item.co_maestro || '';
        this.datosCabecera.co_maestro = this.item.co_maestro || '';

        // Porcentajes globales
        this.pctServicioGlobal = Number(this.item.currentServPct) || 0;
        this.pctIgvCostosGlobal = 18;
        this.pctIgvClienteGlobal = 18;

        if (this.datosCabecera.proveedor) {
            this.buscarOperadorPorNombreHotel(this.datosCabecera.proveedor);
        }

        if (this.tipo === 'servicio') {
            // AQUÍ: Agregar bloque SERVICIO precargado con los datos de this.item
            this.agregarBloqueServicioDesdeItem();
        } else if (this.tipo === 'hotel') {
            if (this.item.co_serv) {
                this.cargarHorasHotel(this.item.co_serv.trim());
            }
        }
    }
  }

  // MÉTODO AUXILIAR: Crea el bloque de Servicio copiando fielmente los valores del item padre
  private agregarBloqueServicioDesdeItem() {
    const uAfec = Number(this.item.mo_unitario_afec) || 0;
    const uInaf = Number(this.item.mo_unitario_inafec) || 0;
    const otros = Number(this.item.mo_otros) || 0;
    const otrosPct = this.item.fg_otros_pct === 'S' ? Number(this.item.nu_otros_pct) : null;
    const pax = Number(this.item.nu_personas) || 1;
    const cantidad = Number(this.item.nu_servicios) || 1;
    const servPct = Number(this.item.currentServPct) || 0;

    const filas = [
      { id: 'PROV', label: 'Proveedor', dc: 0, totalDc: 0, uAfec: uAfec, tAfec: 0, uExon: uInaf, tExon: 0, igvCliente: 0, igvCostos: 0, otros: otros, otrosPct: otrosPct, otrosFixed: otrosPct ? null : otros, servicio: 0, servPct: servPct, servFixed: null, total: 0 },
      { id: 'CONV', label: 'US (Conv)', dc: 0, totalDc: 0, uAfec: uAfec, tAfec: 0, uExon: uInaf, tExon: 0, igvCliente: 0, igvCostos: 0, otros: otros, otrosPct: otrosPct, otrosFixed: otrosPct ? null : otros, servicio: 0, servPct: servPct, servFixed: null, total: 0 },
      { id: 'REAL', label: 'US (Final)', dc: 0, totalDc: 0, uAfec: uAfec, tAfec: 0, uExon: uInaf, tExon: 0, igvCliente: 0, igvCostos: 0, otros: otros, otrosPct: otrosPct, otrosFixed: otrosPct ? null : otros, servicio: 0, servPct: servPct, servFixed: null, total: 0 }
    ];

    const nuevoBloque = {
      label: 'SERVICIO',
      pax: pax,
      noches: 1,
      cantidad: cantidad,
      ajusteNoche: 0,
      moneda: 'US',
      tc: this.tipoCambio,
      fe_inicio: this.item.fe_inicio || this.item.fe_detalle_proveedor || null,
      fe_fin: this.item.fe_fin || this.item.fe_detallefinal_proveedor || null,
      realEditadoManual: true,
      filas: filas
    };

    this.bloquesCostos = [nuevoBloque];
    this.cdr.detectChanges();
    this.initPickerParaBloque(0);
    this.recalcular(0);
  }

  private generarFilasPorDefectoParaItem() {
    const uAfec = Number(this.item.mo_unitario_afec) || 0;
    const uInaf = Number(this.item.mo_unitario_inafec) || 0;
    return [
      { id: 'PROV', label: 'Proveedor', dc: 0, totalDc: 0, uAfec: uAfec, tAfec: 0, uExon: uInaf, tExon: 0, igvCliente: 0, igvCostos: 0, otros: 0, otrosPct: null, otrosFixed: null, servicio: 0, servPct: null, servFixed: null, total: 0 },
      { id: 'CONV', label: 'US (Conv)', dc: 0, totalDc: 0, uAfec: uAfec, tAfec: 0, uExon: uInaf, tExon: 0, igvCliente: 0, igvCostos: 0, otros: 0, otrosPct: null, otrosFixed: null, servicio: 0, servPct: null, servFixed: null, total: 0 },
      { id: 'REAL', label: 'US (Final)', dc: 0, totalDc: 0, uAfec: uAfec, tAfec: 0, uExon: uInaf, tExon: 0, igvCliente: 0, igvCostos: 0, otros: 0, otrosPct: null, otrosFixed: null, servicio: 0, servPct: null, servFixed: null, total: 0 }
    ];
  }

  private buscarOperadorPorNombreHotel(nombreHotel: string) {
    const bus = (nombreHotel || '').trim().toLowerCase();
    if (bus.length < 3) return;

    this.eventosService.getTiposServicio(bus).subscribe({
        next: (res: any[]) => {
            if (!res || res.length === 0) return;

            // Buscamos coincidencia exacta primero, o la más cercana que tenga co_maestro
            const hotelMatch = res.find(t => t.de_serv?.trim().toLowerCase() === bus && t.co_maestro)
                            || res.find(t => t.co_maestro);

            if (hotelMatch && hotelMatch.co_maestro) {
                console.log(`🏨 Hotel encontrado: ${hotelMatch.de_serv} -> Maestro: ${hotelMatch.co_maestro}`);
                this.datosCabecera.co_maestro = hotelMatch.co_maestro;
                (this.datosCabecera as any).co_serv = hotelMatch.co_serv;
                this.cargarOperador(hotelMatch.co_maestro);
            }
        },
        error: (err) => console.error("Error al buscar hotel:", err)
    });
  }

  private cargarHorasHotel(co_serv: string) {
    console.log("📡 [CostosComponent] Solicitando horas al Backend para co_serv:", co_serv);
    
    this.eventosService.getDatosHotelSho(co_serv).subscribe({
      next: (res: any) => {
        console.log("✅ [CostosComponent] Respuesta recibida del Backend:", res);
        if (res && (res.ho_check_in || res.ho_check_out)) {
          this.datosCabecera.ho_check_in = res.ho_check_in || '0000';
          this.datosCabecera.ho_check_out = res.ho_check_out || '0000';
          this.cdr.detectChanges();
        } else {
          console.warn("⚠️ [CostosComponent] El backend respondió pero no trajo horas (null/empty)");
        }
      },
      error: (err) => {
        console.error("❌ [CostosComponent] Error en la petición hotel-sho:", err);
      }
    });
  }

  private cargarOperador(codigo: string) {
    if (!codigo) {
        this.operadorEsManual = true;
        this.datosCabecera.operador = '';
        return;
    }

    const codNormalizado = codigo.toString().trim();
    console.log("📡 [Costos] Consultando getMaestroDatos para código:", codNormalizado);

    this.eventosService.getMaestroDatos(codNormalizado).subscribe({
      next: (res: any) => {
        if (res && res.de_maestro) {
          this.datosCabecera.operador = res.de_maestro;
          this.datosCabecera.co_maestro = codNormalizado;
          this.operadorEsManual = false;
          console.log("✅ [Costos] Operador cargado exitosamente:", res.de_maestro);
        } else {
          console.warn("⚠️ [Costos] No se encontró descripción para maestro:", codNormalizado);
          this.datosCabecera.operador = '';
          this.operadorEsManual = true;
        }
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.operadorEsManual = true;
        this.datosCabecera.operador = '';
        console.error("❌ Error en petición getMaestroDatos:", err);
      }
    });
  }

  buscarOperadorManual(termino: string) {
    if (!termino || termino.trim().length < 3) {
      this.filteredOperadores = [];
      this.showDropdownOperador = false;
      return;
    }

    const bus = termino.toLowerCase().trim();
    // Reutilizamos el servicio que ya tienes
    this.eventosService.getTiposServicio(bus).subscribe({
      next: (res: any[]) => {
        // Filtramos para asegurar que solo traiga registros con co_maestro de 6 dígitos
        this.filteredOperadores = res.filter(t => t.co_maestro && t.co_maestro.trim().length === 6);
        this.showDropdownOperador = this.filteredOperadores.length > 0;
        this.cdr.detectChanges();
      }
    });
  }

  seleccionarOperador(t: any) {
    this.datosCabecera.operador = t.de_serv;
    this.datosCabecera.co_maestro = t.co_maestro;
    this.showDropdownOperador = false;
    this.operadorEsManual = false; // Una vez seleccionado, lo volvemos a proteger (opcional)
    this.cdr.detectChanges();
  }

  inicializarBloquePorDefecto() {
    if (this.tipo === 'servicio') this.agregarBloque('SERVICIO');
  }

  ngAfterViewInit() {
    if (this.bloquesCostos && this.bloquesCostos.length > 0) {
      this.bloquesCostos.forEach((_, i) => this.initPickerParaBloque(i));
    }
  }

  // --- MÉTODOS DE BÚSQUEDA (AUTOCOMPLETADO) ---
  buscarServicio(termino: string, campo: 'PROV' | 'HOTEL') {
    if (!termino || termino.trim().length < 2) {
      if (campo === 'PROV') { this.filteredProveedores = []; this.showDropdownProv = false; }
      else { this.filteredHoteles = []; this.showDropdownHotel = false; }
      return;
    }

    const bus = termino.toLowerCase().trim();
    const resultados = this.tiposMaestros.filter(t => t.de_serv.toLowerCase().includes(bus)).slice(0, 10);

    if (campo === 'PROV') {
      this.filteredProveedores = resultados;
      this.showDropdownProv = resultados.length > 0;
    } else {
      this.filteredHoteles = resultados;
      this.showDropdownHotel = resultados.length > 0;
    }
  }

  buscarServicioManual(termino: string) {
    if (!termino || termino.trim().length < 3) {
        this.filteredProveedores = [];
        this.showDropdownProv = false;
        return;
    }
    const bus = termino.toLowerCase().trim();
    this.eventosService.getTiposServicio(bus).subscribe({
        next: (res: any[]) => {
            this.filteredProveedores = res.slice(0, 15);
            this.showDropdownProv = this.filteredProveedores.length > 0;
            this.cdr.detectChanges();
        }
    });
  }

  seleccionarServicio(t: any) {
    console.log("🏨 Hotel seleccionado del catálogo:", t);

    // 1. Guardamos los datos del Hotel
    this.datosCabecera.proveedor = t.de_serv;
    (this.datosCabecera as any).co_serv = t.co_serv; 

    // 2. Extraemos el co_maestro propio de este hotel
    this.datosCabecera.co_maestro = t.co_maestro || '';

    // 3. Limpiamos el operador anterior para que no muestre datos viejos mientras carga
    this.datosCabecera.operador = 'Cargando...';
    this.showDropdownProv = false;
    this.proveedorEsManual = false;

    // 4. Si el hotel tiene co_maestro (ej: NESSUS para Casa Andina), cargamos su nombre
    if (this.datosCabecera.co_maestro) {
        console.log("👤 Buscando Operador con código maestro del hotel:", this.datosCabecera.co_maestro);
        this.cargarOperador(this.datosCabecera.co_maestro);
    } else {
        console.warn("⚠️ Este hotel no tiene un co_maestro asociado en la BD.");
        this.datosCabecera.operador = '';
        this.operadorEsManual = true;
    }

    // 5. Horas de check-in / check-out
    if (this.tipo === 'hotel' && (this.datosCabecera as any).co_serv) {
        this.cargarHorasHotel((this.datosCabecera as any).co_serv);
    }

    this.cdr.detectChanges();
  }

  toggleAjusteNoche(idxB: number) {
    const b = this.bloquesCostos[idxB];
    b.ajusteNoche = (b.ajusteNoche === 1) ? 0 : 1;
    this.recalcular(idxB);
  }

  // --- GESTIÓN DE BLOQUES ---
  agregarBloque(etiqueta: string) {
    const cantidadInicial = (etiqueta === 'SGL') ? (this.item.nu_personas || 0) : 0;
    const nuevoBloque = {
      label: etiqueta,
      pax: cantidadInicial || 1,
      noches: 1, 
      cantidad: 1,
      ajusteNoche: 0,
      moneda: 'US',
      tc: this.tipoCambio,
      fe_inicio: this.item.fe_inicio || this.item.fe_detalle_proveedor || null,
      fe_fin: this.item.fe_fin || this.item.fe_detallefinal_proveedor || null,
      realEditadoManual: false,
      filas: [
        { id: 'PROV', label: 'Proveedor', uAfec: 0, tAfec: 0, uInaf: 0, tInaf: 0, igv: 0, otros: 0, tarifa: 0, base: 0, total: 0 },
        { id: 'CONV', label: 'US (Conv)', uAfec: 0, tAfec: 0, uInaf: 0, tInaf: 0, igv: 0, otros: 0, tarifa: 0, base: 0, total: 0 },
        { id: 'REAL', label: 'US (Final)', uAfec: 0, tAfec: 0, uInaf: 0, tInaf: 0, igv: 0, otros: 0, tarifa: 0, base: 0, total: 0 }
      ]
    };
    this.bloquesCostos.push(nuevoBloque);
    const nuevoIdx = this.bloquesCostos.length - 1;
    this.cdr.detectChanges();
    this.initPickerParaBloque(nuevoIdx);
    this.recalcular(nuevoIdx);
  }

  eliminarBloque(index: number) {
    this.bloquesCostos.splice(index, 1);
  }

  cambiarTipo(t: 'hotel' | 'servicio') {
    this.tipo = t;
    this.bloquesCostos = [];
    this.inicializarBloquePorDefecto();
    this.cdr.detectChanges();
  }

  // --- CÁLCULOS Y CALENDARIOS ---
  calcularDiferenciaDias(d1: Date, d2: Date): number {
    if (!d1 || !d2) return 1;
    // Normalizar a UTC para evitar desfases de horario
    const utc1 = Date.UTC(d1.getFullYear(), d1.getMonth(), d1.getDate());
    const utc2 = Date.UTC(d2.getFullYear(), d2.getMonth(), d2.getDate());
    const diffMs = Math.abs(utc2 - utc1);
    const dias = Math.round(diffMs / (1000 * 60 * 60 * 24));
    return dias > 0 ? dias : 1;
  }
  
  initPickerParaBloque(index: number) {
    const intentarInicializar = (intentosRestantes = 8) => {
      const el = document.getElementById('picker-' + index) as HTMLInputElement;
      if (!el) {
        if (intentosRestantes > 0) {
          setTimeout(() => intentarInicializar(intentosRestantes - 1), 80);
        }
        return;
      }

      const b = this.bloquesCostos[index];
      if (!b) return;

      const parsearAFecha = (val: any): Date | null => {
        if (!val) return null;
        if (val instanceof Date) return isNaN(val.getTime()) ? null : val;
        const str = val.toString().trim();
        const match = str.match(/^(\d{4})-(\d{2})-(\d{2})/);
        if (match) {
          return new Date(parseInt(match[1], 10), parseInt(match[2], 10) - 1, parseInt(match[3], 10));
        }
        const d = new Date(str);
        return isNaN(d.getTime()) ? null : d;
      };

      const fIni = parsearAFecha(b.fe_inicio);
      const fFin = parsearAFecha(b.fe_fin);

      if (fIni && fFin) {
        const dias = this.calcularDiferenciaDias(fIni, fFin);
        if (this.tipo === 'hotel') {
          b.noches = dias;
        } else {
          b.cantidad = dias + 1;
        }
      }

      if ((el as any)._flatpickr) {
        (el as any)._flatpickr.destroy();
      }

      // FUNCIÓN DE APLICACIÓN INMEDIATA DENTRO DE NGZONE
      const procesarCambioFechas = (dates: Date[], instance?: any) => {
        if (dates && dates.length === 2) {
          // Ejecutamos DENTRO de ngZone para que Angular actualice el HTML en tiempo real
          this.ngZone.run(() => {
            b.fe_inicio = dates[0];
            b.fe_fin = dates[1];

            const dias = this.calcularDiferenciaDias(dates[0], dates[1]);

            if (this.tipo === 'hotel') {
              b.noches = dias;
            } else {
              b.cantidad = dias + 1;
            }

            // Recalcular montos inmediatamente
            this.recalcular(index, 'PROV');
            this.actualizarResumenGlobal();
            this.cdr.detectChanges(); // Forzar renderizado en pantalla sin esperar clic afuera
          });

          // Cerrar automáticamente el calendario al elegir el segundo día
          if (instance && instance.isOpen) {
            setTimeout(() => instance.close(), 120);
          }
        }
      };

      flatpickr(el, {
        mode: 'range',
        locale: Spanish,
        dateFormat: 'Y-m-d',
        clickOpens: true,
        allowInput: false,
        static: true,
        defaultDate: (fIni && fFin) ? [fIni, fFin] : (fIni ? [fIni] : []),
        onReady: (selectedDates, dateStr, instance) => {
          if (fIni && fFin) {
            instance.setDate([fIni, fFin], false);
          } else if (fIni) {
            instance.setDate([fIni], false);
          }
          if (instance.calendarContainer) {
            instance.calendarContainer.style.zIndex = '1000005';
          }
        },
        onOpen: (selectedDates, dateStr, instance) => {
          if (instance.calendarContainer) {
            instance.calendarContainer.style.zIndex = '1000005';
          }
        },
        // Al hacer clic en el segundo día, se ejecuta de inmediato sin esperar a salir
        onChange: (dates, dateStr, instance) => procesarCambioFechas(dates, instance),
        onClose: (dates, dateStr, instance) => procesarCambioFechas(dates, instance)
      });
    };

    setTimeout(() => intentarInicializar(), 100);
  }

  abrirCalendarioBloque(index: number) {
    const el = document.getElementById('picker-' + index) as any;
    if (el && el._flatpickr) {
      el._flatpickr.open();
    } else {
      this.initPickerParaBloque(index);
      setTimeout(() => {
        const elReintentado = document.getElementById('picker-' + index) as any;
        if (elReintentado && elReintentado._flatpickr) {
          elReintentado._flatpickr.open();
        }
      }, 120);
    }
  }

  actualizarResumenGlobal() {
    this.resumenTotalCliente = this.bloquesCostos.reduce((sum, b) => sum + (Number(b.filas[2]?.total) || 0), 0);
    this.resumenTotalCostos = this.bloquesCostos.reduce((sum, b) => sum + (Number(b.filas[0]?.total) || 0), 0);
    this.resumenDiferencia = this.resumenTotalCliente - this.resumenTotalCostos;
    this.cdr.detectChanges();
  }

  recalcularTodo(source: string = 'PROV') {
    this.bloquesCostos.forEach((_: any, i: number) => {
        this.recalcular(i, source);
    });
    this.actualizarResumenGlobal();
  }

  crearFila(label: string) {
    return { 
        label, 
        dc: 0,
        totalDc: 0,
        uAfec: 0, tAfec: 0, 
        uExon: 0, tExon: 0, 
        igvCliente: 0, igvCostos: 0, 
        otros: 0, servicio: 0, total: 0,
        otrosFixed: null, otrosPct: null,
        servFixed: null, servPct: null
    };
  }

  recalcular(idxB: number, source: string = 'PROV') {
    const b = this.bloquesCostos[idxB];
    if (!b) return;

    const tc = Number(b.tc) || 1;
    const f0 = b.filas[0];
    const f1 = b.filas[1];
    const f2 = b.filas[2];
    const nochesFinales = (Number(b.noches) || 0) + (Number(b.ajusteNoche) || 0);

    // Propagación (Fila 0 -> Fila 1 y 2)
    if (source === 'PROV' || source === 'TC') {
      if (b.moneda === 'NS') {
        f1.uAfec = this.round(Number(f0.uAfec) / tc);
        f1.uExon = this.round(Number(f0.uExon) / tc);
        f1.dc = f0.dc;
      }
      if (!b.realEditadoManual) {
        const origen = (b.moneda === 'NS') ? f1 : f0;
        f2.uAfec = origen.uAfec;
        f2.uExon = origen.uExon;
        f2.dc = origen.dc;
        b.filas.forEach((f: any) => {
          f.otrosPct = f0.otrosPct;
          f.otrosFixed = f0.otrosFixed;
          f.servPct = f0.servPct;
          f.servFixed = f0.servFixed;
        });
      }
    }

    // Factor multiplicador
    const multiplier = this.tipo === 'hotel' 
        ? (Number(b.pax) * (nochesFinales || 1)) 
        : (Number(b.pax) * (Number(b.cantidad) || 1));

    // CÁLCULO DE CADA FILA (Aquí forzamos que cada campo sea número)
    b.filas.forEach((f: any, rIdx: number) => {
      if (rIdx === 1 && b.moneda === 'US') return;

      f.totalDc = Number(f.dc) || 0;
      f.tAfec = this.round((Number(f.uAfec) || 0) * multiplier);
      f.tExon = this.round((Number(f.uExon) || 0) * multiplier);

      f.igvCostos = this.round(f.tAfec * (Number(this.pctIgvCostosGlobal) / 100));
      f.igvCliente = this.round(f.tAfec * (Number(this.pctIgvClienteGlobal) / 100));

      // Otros
      if (f.otrosPct != null && f.otrosPct !== '') {
        f.otros = this.round(f.tAfec * (Number(f.otrosPct) / 100));
      } else {
        f.otros = Number(f.otrosFixed) || 0;
      }

      // Servicio
      if (f.servPct != null && f.servPct !== '') {
        f.servicio = this.round(f.tAfec * (Number(f.servPct) / 100));
      } else {
        f.servicio = Number(f.servFixed) || 0;
      }

      // SUMA FINAL DE LA FILA (Forzamos Number en cada término para evitar errores)
      f.total = this.round(
        Number(f.tAfec) + 
        Number(f.tExon) + 
        Number(f.igvCliente) + 
        Number(f.otros) + 
        Number(f.servicio) + 
        Number(f.totalDc)
      );
    });

    this.actualizarResumenGlobal();
  }

  togglePopover(bIdx: number, rIdx: number, campo: 'OTROS' | 'SERVICIO') {
    if (this.activePopover?.bIdx === bIdx && this.activePopover?.rIdx === rIdx && this.activePopover?.campo === campo) {
        this.activePopover = null;
    } else {
        this.activePopover = { bIdx, rIdx, campo };
    }
  }

  limpiarExcluyente(fila: any, campo: 'OTROS' | 'SERVICIO') {
      if (campo === 'OTROS') {
          fila.otrosFixed = null;
          fila.otrosPct = null;
          fila.otros = 0;
      } else {
          fila.servFixed = null;
          fila.servPct = null;
          fila.servicio = 0;
      }
      this.recalcularTodo();
  }

  private round(value: any): number {
    const num = parseFloat(value);
    if (isNaN(num)) return 0;
    return Math.round((num + Number.EPSILON) * 100) / 100;
  }

  sincronizarFila(orig: any, dest: any) {
    const { id, label, ...data } = orig;
    Object.assign(dest, data);
  }

  mapearDBCostoABloque(db: any) {
    return {
      label: db.tp_habitacion,
      pax: db.nu_pax_costo,
      noches: db.nu_noches_costo,
      cantidad: db.nu_cantidad_costo,
      moneda: db.co_moneda_input,
      tc: db.mo_tc_aplicado,
      fe_inicio: db.fe_in,
      fe_fin: db.fe_out,
      realEditadoManual: true,
      filas: [
        { id: 'PROV', label: 'Proveedor', uAfec: db.p_u_afecto, tAfec: 0, uInaf: db.p_u_inafec, tInaf: 0, igv: 0, otros: db.p_otros, tarifa: 0, base: db.p_base, total: db.p_total },
        { id: 'CONV', label: 'US (Conv)', uAfec: db.c_u_afecto, tAfec: 0, uInaf: db.c_u_inafec, tInaf: 0, igv: 0, otros: db.c_otros, tarifa: 0, base: db.c_base, total: db.c_total },
        { id: 'REAL', label: 'US (Final)', uAfec: db.r_u_afecto, tAfec: 0, uInaf: db.r_u_inafec, tInaf: 0, igv: 0, otros: db.r_otros, tarifa: 0, base: db.r_base, total: db.r_total }
      ]
    };
  }

  submit() {
    if (this.bloquesCostos.length === 0) {
        Swal.fire('Atención', 'Debe agregar al menos un desglose.', 'warning');
        return;
    }

    const formatearFechaStr = (f: any): string | null => {
        if (!f) return null;
        if (typeof f === 'string' && /^\d{4}-\d{2}-\d{2}/.test(f)) return f.substring(0, 10);
        const d = new Date(f);
        if (isNaN(d.getTime())) return null;
        const year = d.getFullYear();
        const month = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        return `${year}-${month}-${day}`;
    };

    // Separamos los archivos nuevos pendientes de subir de los que ya existen en BD
    const archivosNuevos = (this.archivosLocalesCosto || []).slice();
    const documentosExistentes = (this.documentosItem || []).filter(d => !d.esNuevo);

    const filasParaPadre = this.bloquesCostos.map((b: any) => {
        const filaReal = b.filas[2]; // Fila Final US
        const nochesTotales = (Number(b.noches) || 0) + (Number(b.ajusteNoche) || 0);

        const fechaInicioValida = b.fe_inicio || this.item.fe_inicio || this.item.fe_detalle_proveedor;
        const fechaFinValida = b.fe_fin || b.fe_inicio || this.item.fe_fin || this.item.fe_detallefinal_proveedor;

        const fInicioStr = formatearFechaStr(fechaInicioValida);
        const fFinStr = formatearFechaStr(fechaFinValida);

        return {
            uAfec: filaReal.uAfec,
            uInaf: filaReal.uExon,
            tAfec: filaReal.tAfec,
            tInaf: filaReal.tExon,
            igv: filaReal.igvCliente,
            otros: filaReal.otros,
            servicio: filaReal.servicio,
            total: filaReal.total,

            nuevo_proveedor: this.datosCabecera.proveedor,
            nuevo_detalle: this.tipo === 'hotel' 
                ? `${this.datosCabecera.proveedor} (${b.label} x${nochesTotales}n)` 
                : this.datosCabecera.proveedor,

            nu_pax: b.pax,
            nu_servicios: this.tipo === 'hotel' ? nochesTotales : b.cantidad,

            fe_inicio: fechaInicioValida ? new Date(fechaInicioValida) : null,
            fe_fin: fechaFinValida ? new Date(fechaFinValida) : null,
            fe_detalle_proveedor: fInicioStr,
            fe_detallefinal_proveedor: fFinStr,

            // CÓDIGOS VERDADEROS DEL HOTEL Y SU OPERADOR
            co_serv: (this.datosCabecera as any).co_serv || '',
            co_maestro: this.datosCabecera.co_maestro || '',
            operador: this.datosCabecera.operador,

            co_moneda_original: b.moneda,
            mo_tc: b.tc,

            // ARCHIVOS ADJUNTOS ASOCIADOS A ESTE ÍTEM:
            archivos_pendientes_subir: archivosNuevos,
            documentos_guardados: documentosExistentes,

            // METADATA EXACTA PARA PERSISTENCIA Y REAPERTURA
            costo_detalle_propio: {
                co_cia: '01',
                co_serv: (this.datosCabecera as any).co_serv || '',
                co_maestro: this.datosCabecera.co_maestro || '',
                operador: this.datosCabecera.operador,
                de_operador: this.datosCabecera.operador,
                de_hotel_nombre: this.datosCabecera.proveedor,
                de_proveedor_input: this.datosCabecera.proveedor,
                proveedor: this.datosCabecera.proveedor,
                tp_costo: this.tipo,
                tp_habitacion: b.label,
                nu_pax_costo: b.pax,
                nu_noches_costo: b.noches,
                nu_cantidad_costo: b.cantidad,
                nu_noches_ajuste: b.ajusteNoche,
                fe_in: fInicioStr,
                fe_out: fFinStr,
                ho_check_in: this.datosCabecera.ho_check_in,
                ho_check_out: this.datosCabecera.ho_check_out,
                co_moneda_input: b.moneda,
                mo_tc_aplicado: b.tc,
                pctIgvCostosGlobal: this.pctIgvCostosGlobal,
                pctIgvClienteGlobal: this.pctIgvClienteGlobal,
                pctServicioGlobal: this.pctServicioGlobal,
                filas: JSON.parse(JSON.stringify(b.filas)),
                // Persistimos también la lista de documentos en el meta
                documentos_asociados: documentosExistentes.map(d => ({
                    id_doc: d.id_doc,
                    name: d.name || d.nombre_archivo
                }))
            }
        };
    });

    console.log("📤 [CostosComponent] Enviando al padre con operador y documentos:", filasParaPadre);
    this.confirmar.emit(filasParaPadre);
    this.cerrar.emit();
  }

  // HOTELL
  mostrarHora(valor: string): string {
    if (!valor || valor === '0000') return '';
    const num = valor.replace(/\D/g, '');
    if (num.length <= 2) return num;
    return num.slice(0, 2) + ':' + num.slice(2, 4);
  }

  onTimeInput(event: any, campo: 'ho_check_in' | 'ho_check_out') {
    const input = event.target;
    let raw = input.value.replace(/\D/g, ''); 
    if (raw.length > 4) raw = raw.substring(0, 4);
    this.datosCabecera[campo] = raw;
    input.value = this.mostrarHora(raw);
  }

  get totalCliente(): number {
    return this.bloquesCostos.reduce((sum, b) => sum + (b.filas[2]?.total || 0), 0);
  }

  get totalCostos(): number {
    return this.bloquesCostos.reduce((sum, b) => sum + (b.filas[0]?.total || 0), 0);
  }

  get diferencia(): number {
    return this.totalCliente - this.totalCostos;
  }

  cargarDocumentosItem(idRaiz: number) {
    if (!idRaiz) return;
    this.eventosService.getItemDocuments(idRaiz).subscribe({
      next: (docs: any[]) => {
        if (docs && docs.length > 0) {
          const nombresEnLista = new Set(this.documentosItem.map(d => d.name || d.nombre_archivo));
          docs.forEach(d => {
            const nom = d.name || d.nombre_archivo;
            if (!nombresEnLista.has(nom)) {
              this.documentosItem.push({
                id_doc: d.id_doc,
                name: nom,
                id_item_raiz: d.id_item_raiz,
                esNuevo: false
              });
              nombresEnLista.add(nom);
            } else {
              const local = this.documentosItem.find(item => (item.name || item.nombre_archivo) === nom);
              if (local) {
                local.id_doc = d.id_doc;
                local.esNuevo = false;
              }
            }
          });
          this.cdr.detectChanges();
        }
      },
      error: (err) => console.error("Error al cargar documentos del item:", err)
    });
  }

  onArchivosSeleccionadosCosto(event: any) {
    const files = event.target.files;
    if (files && files.length > 0) {
      for (let i = 0; i < files.length; i++) {
        const f = files[i];
        if (!this.documentosItem.some(d => (d.name || d.nombre_archivo) === f.name)) {
          this.archivosLocalesCosto.push(f);
          this.documentosItem.push({
            name: f.name,
            file: f,
            esNuevo: true
          });
        }
      }
      event.target.value = '';
      this.cdr.detectChanges();
    }
  }

  quitarArchivoCosto(doc: any, index: number) {
    if (doc.esNuevo) {
      this.archivosLocalesCosto = this.archivosLocalesCosto.filter(f => f.name !== doc.name);
      this.documentosItem.splice(index, 1);
    } else if (doc.id_doc) {
      Swal.fire({
        title: '¿Eliminar documento?',
        text: doc.name || doc.nombre_archivo,
        icon: 'warning',
        showCancelButton: true,
        confirmButtonText: 'Sí, eliminar',
        confirmButtonColor: '#d33'
      }).then(res => {
        if (res.isConfirmed) {
          this.eventosService.deleteDocumento(doc.id_doc).subscribe(() => {
            this.documentosItem.splice(index, 1);
            this.cdr.detectChanges();
          });
        }
      });
    }
  }

  getIconoArchivo(nombre: string): string {
    if (!nombre) return 'fa-solid fa-file';
    const ext = nombre.split('.').pop()?.toLowerCase();
    if (ext === 'pdf') return 'fa-solid fa-file-pdf text-danger';
    if (['jpg', 'jpeg', 'png'].includes(ext!)) return 'fa-solid fa-file-image text-primary';
    if (['xlsx', 'xls', 'csv'].includes(ext!)) return 'fa-solid fa-file-excel text-success';
    if (['docx', 'doc'].includes(ext!)) return 'fa-solid fa-file-word text-primary';
    return 'fa-solid fa-file-lines text-muted';
  }
}