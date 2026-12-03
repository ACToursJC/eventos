import { Component, OnInit, ChangeDetectorRef, HostListener } from '@angular/core';
import { forkJoin } from 'rxjs';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { AuthService } from '../../../services/auth.service';
import { CostosComponent } from '../../costos/costos.component';

import { 
  DragDropModule, 
  CdkDragDrop, 
  moveItemInArray, 
  transferArrayItem 
} from '@angular/cdk/drag-drop';
import { EventosService } from '../../../services/eventos.service';
import { EventoPresupuestoComponent } from '../evento-presupuesto/evento-presupuesto.component';
import * as ExcelJS from 'exceljs';
import { saveAs } from 'file-saver';
import Swal from 'sweetalert2';

interface VariableEvento {
  id_param?: number;
  codigo_param: string;
  valor_param: number;
  nombre_mostrar?: string;
}

@Component({
  selector: 'app-evento-grupos',
  standalone: true,
  imports: [
    CommonModule, 
    FormsModule, 
    EventoPresupuestoComponent,
    DragDropModule,
    CostosComponent
  ],
  templateUrl: './evento-grupos.component.html',
  styleUrls: ['./evento-grupos.component.css']
})
export class EventoGruposComponent implements OnInit {
  @HostListener('document:click', ['$event'])
    handleGlobalClick(event: MouseEvent) {
      const target = event.target as HTMLElement;

      // 1. CERRAR MENÚ EXCEL (Logic anterior)
      if (!target.closest('.btn-group')) {
        this.showExcelMenu = false;
      }

      // 2. CERRAR CATEGORÍA, SUB-GRUPO Y PROVEEDOR
      // Si el clic NO fue dentro de un contenedor de dropdown, cerramos todo
      if (!target.closest('.dropdown-container')) {
        this.showGroups = false;
        this.showSubs = false;
        this.showProveedorDropdown = false;
      } else {
        // Si clicas en uno, cerramos los otros para que no se encimen
        const container = target.closest('.dropdown-container');
        const labelText = container?.querySelector('label')?.innerText.toUpperCase() || '';
        
        if (labelText.includes('CATEGORÍA')) { 
          this.showSubs = false; 
          this.showProveedorDropdown = false; 
        } else if (labelText.includes('SUB-GRUPO')) { 
          this.showGroups = false; 
          this.showProveedorDropdown = false; 
        } else if (labelText.includes('PROVEEDOR')) { 
          this.showGroups = false; 
          this.showSubs = false; 
        }
      }

      // 3. CERRAR DROPDOWNS DENTRO DE LAS TABLAS (Fees, Tipos, Calendario...)
      if (!target.closest('.position-relative') && !target.closest('.calc-icon')) {
        this.poolGrupos.forEach((bloque: any) => {
          bloque.items.forEach((i: any) => {
            i.showTipos = false; 
            i.showFees = false; 
            i.showCalendar = false;
            i.showOtros = false;
            i.showServicios = false;
          });
        });
      }

      // 4. FORZAR LA DETECCIÓN DE CAMBIOS
      // Es vital para que Angular refresque el *ngIf inmediatamente
      this.cdr.detectChanges();
    }
  
  idEvento!: number;
  evento: any = null;
  cargando: boolean = false;
  idPresupuestoEdicion: number | null = null;
  nombreOpcionInput: string = 'Nueva Opción';
  opcionesPresupuesto: any[] = [];
  idPresupuestoActivo: number | null = null;
  isModalOrdenOpen = false;
  isModalResumenOpen = false;
  resumenOpcionActual = {
    titulo: '',
    totalInafecta: 0,
    totalAfecta: 0,
    totalIgv: 0,
    totalGeneral: 0
  };

  selectedProveedorObj: any = null;
  documentosDeItemsSeleccionados: any[] = [];
  cargandoDocumentosOrden: boolean = false;

  formOrden = { 
    orden_pago: '', 
    fecha: '', 
    factura: '', 
    orden_cliente: '',
    observaciones: '',
    archivos: [] as File[],
    nombreArchivo: ''
  };
  lista100: number[] = Array.from({length: 101}, (_, i) => i);
  proveedorInput: string = '';
  variablesLista: any[] = [];
  presupuestoActivoCompleto: any = null;

  showExcelMenu: boolean = false;
  todosLosPresupuestosRaw: any[] = []; 

    showModalCostos = false;
    itemParaCostos: any = null;
    bloqueParaCostos: any = null;

  feeAutomaticoEnabled: boolean = true;

    selectedFile: File | null = null;
    eventDocuments: any[] = [];
    showDocsTooltip = false;

  isEditorDetalleOpen = false;
  tempDetalleTexto = '';
  itemEnEdicionDetalle: any = null;

  gruposJerarquia: any[] = [];
  grupoSeleccionadoNombre: string = '';

  isEditorTipoOpen = false;
  tempTipoTexto = '';
  itemEnEdicionTipo: any = null;
  poolPonentes: any[] = [];

  variablesGlobales: {[key: string]: number} = { '@TC': 3.80 };
  showModalVariables = false;

  showProveedorDropdown = false;
  filteredProveedoresSuperior: any[] = [];

  calcVisible = false;
  calcExpression = '';
  calcResult = 0;
  calcActiveItem: any = null;
  calcField: string = '';
  calcPos = { x: 0, y: 0 };

  listaGrupos: any[] = [];
  listaSubGrupos: any[] = [];
  filteredGrupos: any[] = [];
  filteredSubs: any[] = [];
  tiposMaestros: any[] = [];
  hayOrdenesGeneradas: boolean = false;

  warningOrden: string = '';
  warningFactura: string = '';

  grupoInput: string = '';
  subGrupoInput: string = '';
  idGrupoSeleccionado: number | null = null;
  idSubGrupoSeleccionado: number | null = null;
  showGroups: boolean = false;
  showSubs: boolean = false;

  isModalEmailOpen = false;
  emailDestinatario = '';

  poolGrupos: any[] = []; 

  meses = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
  diasSemana = ['Do', 'Lu', 'Ma', 'Mi', 'Ju', 'Vi', 'Sa'];
  diasCalendario: (Date | null)[] = [];
  viewDate = new Date();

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

  constructor(private authService: AuthService, private route: ActivatedRoute, private router: Router, private eventosService: EventosService, private cdr: ChangeDetectorRef) { }

  ngOnInit() {
    this.route.paramMap.subscribe(params => {
      this.idEvento = Number(params.get('id'));
      this.cargarOpcionesYMaestros();
      this.cargarTipoCambioDB();
    });
    this.generarCalendario();
  }

  cargarTipoCambioDB() {
    this.eventosService.getParametrosEvento(this.idEvento).subscribe(params => {
        this.variablesLista = params.map(p => ({ 
            ...p, 
            codigo_original: p.codigo_param.toUpperCase() 
        }));
        this.actualizarDiccionarioCalculadora();
        if (!this.variablesGlobales['@TC']) {
            this.variablesGlobales['@TC'] = 3.80;
            if (!this.variablesLista.find(v => v.codigo_param.toUpperCase() === '@TC')) {
                this.variablesLista.push({ codigo_param: '@TC', valor_param: 3.80, codigo_original: '@TC' });
            }
        }
        this.cdr.detectChanges();
    });
  }

  actualizarDiccionarioCalculadora() {
    this.variablesGlobales = {};
    this.variablesLista.forEach(p => {
        if (p.codigo_param) {
            this.variablesGlobales[p.codigo_param.toUpperCase()] = p.valor_param;
        }
    });
  }

  agregarNuevaVariableLocal() {
    this.variablesLista.push({
      codigo_param: '@',
      valor_param: 0,
      esNuevo: true
    });
  }

  agregarNuevaVariableFila() {
    this.variablesLista.push({
        codigo_param: '@',
        valor_param: 0,
        id_evento: this.idEvento
    });
  }

  guardarVariable(v: any) {
    if (!v.codigo_param || !v.codigo_param.startsWith('@')) {
        Swal.fire('Error', 'El código debe empezar con @ (ejemplo: @FACTOR)', 'error');
        return;
    }
    this.eventosService.guardarParametroEvento(this.idEvento, v.codigo_param, v.valor_param)
        .subscribe({
            next: (res) => {
                // Actualizamos el diccionario local para que la calculadora lo reconozca
                this.variablesGlobales[v.codigo_param] = v.valor_param;
                v.esNuevo = false; // Ya no es nuevo, ya está en BD
                
                this.mostrarToast(`Variable ${v.codigo_param} guardada en BD`, 'info');
                this.recalcularTodoElPresupuesto();
            },
            error: (err) => {
                Swal.fire('Error', 'No se pudo guardar en la base de datos', 'error');
            }
        });
  }

  guardarVariableIndividual(v: any) {
    if (!v.codigo_param.startsWith('@') || v.codigo_param.length < 2) {
        Swal.fire('Atención', 'El identificador debe empezar con @ (Ej: @FACTOR)', 'warning');
        return;
    }

    const codNuevo = v.codigo_param.toUpperCase();

    this.eventosService.guardarParametroEvento(this.idEvento, codNuevo, v.valor_param, v.id_param)
        .subscribe({
            next: (res) => {
                if (v.codigo_original && v.codigo_original !== codNuevo) {
                    delete this.variablesGlobales[v.codigo_original];
                }
                this.mostrarToast(`Variable ${codNuevo} guardada`, 'info');
                this.cargarTipoCambioDB(); 
                this.recalcularTodoElPresupuesto();
            },
            error: (err) => Swal.fire('Error', 'No se pudo persistir la variable', 'error')
        });
  }

    cargarOpcionesYMaestros() {
        this.cargarCatalogoGlobal();
        this.cargarTodo(); 
    }

  async seleccionarPestana(op: any) {
    if (this.idPresupuestoActivo === op.id_presupuesto) return;

    const hayCambios = this.poolGrupos.some((bloque: any) => !bloque.isSaved);
    if (hayCambios) {
        const result = await Swal.fire({
            title: 'Cambios sin guardar',
            text: 'Se perderán las modificaciones realizadas en la opción actual.',
            icon: 'warning',
            showCancelButton: true,
            confirmButtonText: 'Cambiar de todas formas',
            cancelButtonText: 'Cancelar'
        });

        if (!result.isConfirmed) return;
    }

    this.ejecutarCargaPestana(op);
  }

  private ejecutarCargaPestana(op: any) {
      this.idPresupuestoActivo = op.id_presupuesto;
      this.nombreOpcionInput = op.de_nombre_opcion;
      this.actualizarGrupoActivo();
      this.isModalOrdenOpen = false;
      this.cargando = true;
      
      this.poolGrupos = []; 
      this.poolPonentes = [];

      this.cargarPonentes(op.id_presupuesto);
      this.eventosService.getPresupuestosPorEvento(this.idEvento).subscribe(res => {
          this.procesarItemsParaPool(op.detallePresupuesto || [], res);
          this.cargando = false;
          this.cdr.detectChanges();
      });
  }

    seleccionarPorcentaje(event: any, item: any, bloque?: any) {
        const val = event.target.value;
        const pct = (val !== undefined && val !== null && val !== "") ? Number(val.split(':').pop().trim()) : null;

        if (pct === null) {
            item.currentFeePct = null;
            item.selectedFeeObject = null;
            item.mo_fee = 0;
        } else {
            item.currentFeePct = pct;
            item.selectedFeeObject = {
                desc: `FEE ${pct}%`,
                valor: pct / 100,
                esPorcentaje: true
            };
            const rawFee = item.mo_tarifa_total * (pct / 100);
            item.mo_fee = this.round(rawFee);
        }

        const bloqueActual = bloque || this.poolGrupos.find(g => g.items.includes(item));
        this.calcular(item, bloqueActual, 'otro');
        if (bloqueActual) this.marcarCambio(bloqueActual);

        setTimeout(() => {
            item.showFees = false;
            this.cdr.detectChanges();
        }, 300);
    }

    opcionTieneOrdenesGeneradas(): boolean {
        return this.poolGrupos.some(bloque => 
            bloque.items.some((it: any) => it.tieneOrdenes)
        );
    }

    async toggleAprobacion() {
        if (!this.idPresupuestoActivo) return;

        const esAprobadoActual = this.esLaAprobada();

        if (!esAprobadoActual) {
            // Lógica de APROBAR (Lo que ya tenías)
            this.aprobarOpcionActual();
        } else {
            // Lógica de REVERTIR (NUEVA)
            const result = await Swal.fire({
                title: '¿Regresar a estado Cotización?',
                text: "Esto permitirá editar montos y agregar filas. Solo puedes hacerlo si no hay órdenes de pago.",
                icon: 'warning',
                showCancelButton: true,
                confirmButtonText: 'Sí, Editar',
                cancelButtonText: 'Mantener Aprobado'
            });

            if (result.isConfirmed) {
                this.eventosService.revertirAprobacion(this.idPresupuestoActivo).subscribe({
                    next: () => {
                        this.cargarTodo(); // Recarga para que las pestañas vuelvan a azul y se habiliten botones
                        Swal.fire('Modo Edición', 'Ahora puedes modificar esta cotización.', 'success');
                    },
                    error: (err) => Swal.fire('Error', err.error.error || 'No se pudo revertir', 'error')
                });
            }
        }
    }

  /*async nuevaOpcionEnBlanco() {
    const autoNombre = `OPCIÓN ${this.opcionesPresupuesto.length + 1}`;
    this.eventosService.inicializarPresupuesto(this.idEvento, autoNombre).subscribe((res: any) => {
        this.opcionesPresupuesto.push(res);
        this.seleccionarPestana(res);
        Swal.fire({ title: 'Nueva Opción', text: autoNombre + ' creada', icon: 'success', timer: 1000, showConfirmButton: false });
    });
  }*/

    async nuevaOpcionEnBlanco() {
        const numerosDeCotizacion = this.opcionesPresupuesto
            .map(o => {
                const nombre = o.de_nombre_opcion || '';
                // Buscamos el número después de la palabra COTIZACIÓN
                const match = nombre.match(/COTIZACIÓN\s+(\d+)/i);
                return match ? parseInt(match[1], 10) : 0;
            })
            .filter(n => n > 0);
        
        const maxCotActual = numerosDeCotizacion.length > 0 ? Math.max(...numerosDeCotizacion) : 0;
        const proximoNumeroCot = maxCotActual + 1;
        
        // Nuevo nombre por defecto
        const nombreDefault = `COTIZACIÓN ${proximoNumeroCot} - OPCIÓN A`;
        
        this.eventosService.inicializarPresupuesto(this.idEvento, nombreDefault).subscribe({
            next: (res: any) => {
                this.opcionesPresupuesto.push(res);
                this.agruparOpcionesPorGrupo();
                this.seleccionarPestana(res);
                Swal.fire('Nueva Cotización', `Se ha creado la "${nombreDefault}" correctamente.`, 'success');
            },
            error: (err) => {
                Swal.fire('Error', 'No se pudo crear la nueva cotización.', 'error');
            }
        });
    }

    getNroPresupuestoMostrar(): string {
        const opActual = this.opcionesPresupuesto.find(o => o.id_presupuesto === this.idPresupuestoActivo);
        if (!opActual) return '00000000';
        
        // Si ya está aprobada y tiene número oficial, mostramos ese
        if (opActual && opActual.co_estado === 'A' && opActual.nu_presupuesto_oficial) {
            return this.formatearOchoDigitos(opActual.nu_presupuesto_oficial);
        }
        
        // Si es borrador, mostramos el ID interno como referencia temporal o solo ceros
        return 'S/N';
    }

  async editarNombreOpcion(op: any) {
    const { value: nombre } = await Swal.fire({
      title: 'Editar Nombre',
      input: 'text',
      inputValue: op.de_nombre_opcion,
      showCancelButton: true
    });
    if (nombre && nombre !== op.de_nombre_opcion) {
      op.de_nombre_opcion = nombre;
      this.nombreOpcionInput = nombre;
      this.generarOpcionCompleta();
    }
  }

  async duplicarOpcionActual() {
    if (!this.idPresupuestoActivo) return;
    const { value: nuevoNombre } = await Swal.fire({
        title: 'Duplicar Opción',
        input: 'text',
        inputValue: this.nombreOpcionInput + ' (C)',
        showCancelButton: true
    });
    if (nuevoNombre) {
        Swal.fire({ title: 'Duplicando...', didOpen: () => Swal.showLoading() });
        this.eventosService.duplicarOpcion({ 
            id_presupuesto_origen: this.idPresupuestoActivo,
            nuevo_nombre: nuevoNombre 
        }).subscribe((res: any) => {
            this.idPresupuestoActivo = res.id_presupuesto;
            this.cargarTodo();
            Swal.fire('¡Copiado!', 'Nueva opción creada.', 'success');
        });
    }
  }

  eliminarVariable(v: any, index: number) {
    if (v.codigo_param.toUpperCase() === '@TC') {
        Swal.fire('Error', 'El Tipo de Cambio no se puede eliminar', 'error');
        return;
    }
    this.showModalVariables = false;
    Swal.fire({
        title: '¿Eliminar variable?',
        text: `Se borrará "${v.codigo_param}" de la base de datos y de los cálculos actuales.`,
        icon: 'warning',
        showCancelButton: true,
        confirmButtonColor: '#d33',
        confirmButtonText: 'Sí, eliminar'
    }).then((result) => {
        if (result.isConfirmed) {
            if (v.id_param) {
                this.eventosService.eliminarParametroEvento(this.idEvento, v.codigo_param).subscribe({
                    next: () => {
                        this.finalizarEliminacionLocal(v, index);
                    }
                });
            } else {
                this.variablesLista.splice(index, 1);
                this.showModalVariables = true;
            }
        } else {
            this.showModalVariables = true;
        }
    });
  }

  private finalizarEliminacionLocal(v: any, index: number) {
    delete this.variablesGlobales[v.codigo_param.toUpperCase()];
    this.variablesLista.splice(index, 1);
    this.recalcularTodoElPresupuesto();
    this.mostrarToast('Variable eliminada', 'info');
    this.showModalVariables = true;
    this.cdr.detectChanges();
  }

  // Función principal de exportación
  async exportarExcel(tipo: 'OPCION' | 'GRUPO' | 'ORDENES' | 'CONSOLIDADO') {
    this.showExcelMenu = false; 
    if (!this.idPresupuestoActivo && tipo === 'OPCION') return;

    Swal.fire({ title: 'Generando archivo...', allowOutsideClick: false, didOpen: () => Swal.showLoading() });

    let dataParaExcel: any = { titulo: '', detallePresupuesto: [], esConsolidado: false };
    let nombreArchivo = '';

    // 1. RECOPILACIÓN TOTAL DE IDS PAGADOS (Exploramos todas las órdenes v99 de todos los grupos)
    const idsPagadosGlobalmente: number[] = [];
    this.todosLosPresupuestosRaw
        .filter((presu: any) => presu.nu_version === 99)
        .forEach((orden: any) => {
            if (orden.detallePresupuesto) {
                orden.detallePresupuesto.forEach((it: any) => {
                    if (it.id_item_raiz) idsPagadosGlobalmente.push(Number(it.id_item_raiz));
                });
            }
        });

    // 2. OBTENCIÓN DE TODOS LOS ITEMS APROBADOS DE TODOS LOS GRUPOS
    const todosLosItemsAprobados = this.obtenerTodoLoAprobadoConsolidado();

    switch (tipo) {
        case 'OPCION': {
            // Imprimir la opción que tengo abierta actualmente (sea borrador u aprobada)
            const opActual = this.opcionesPresupuesto.find((o: any) => o.id_presupuesto === this.idPresupuestoActivo);
            if (!opActual) break;
            dataParaExcel.titulo = `PRESUPUESTO N°: ${this.formatearOchoDigitos(opActual.id_presupuesto)} - ${opActual.de_nombre_opcion}`;
            dataParaExcel.titulo = `REPORTE DE OPCIÓN: ${opActual.de_nombre_opcion}`;
            dataParaExcel.detallePresupuesto = (opActual.detallePresupuesto || []).map((it: any) => ({
                ...it,
                flagOrden: idsPagadosGlobalmente.includes(Number(it.id_presupuesto_item)) ? 'SI' : 'NO'
            }));
            nombreArchivo = `OPCION_${opActual.de_nombre_opcion}.xlsx`;
            break;
        }

        case 'GRUPO': {
            // Imprimir la opción APROBADA del grupo donde estoy parado
            const grupoObj = this.gruposJerarquia.find((g: any) => g.nombre === this.grupoSeleccionadoNombre);
            const opAprobadaGrupo = grupoObj?.opciones.find((o: any) => o.co_estado === 'A');
            
            if (!opAprobadaGrupo) {
                Swal.fire('Atención', 'Este grupo no tiene una opción aprobada.', 'warning');
                return;
            }
            
            dataParaExcel.titulo = `APROBADO DEL GRUPO: ${this.grupoSeleccionadoNombre}`;
            dataParaExcel.detallePresupuesto = (opAprobadaGrupo.detallePresupuesto || []).map((it: any) => ({
                ...it,
                flagOrden: idsPagadosGlobalmente.includes(Number(it.id_presupuesto_item)) ? 'SI' : 'NO'
            }));
            nombreArchivo = `APROBADO_GRUPO_${this.grupoSeleccionadoNombre}.xlsx`;
            break;
        }

        case 'ORDENES': {
          dataParaExcel.titulo = `REPORTE GLOBAL DE ÍTEMS CON ÓRDENES DE PAGO`;
          const todosLosItemsPagados: any[] = [];
          this.todosLosPresupuestosRaw
              .filter((presu: any) => presu.nu_version === 99)
              .forEach((orden: any) => {
                  if (orden.detallePresupuesto) {
                      orden.detallePresupuesto.forEach((it: any) => {
                          todosLosItemsPagados.push({
                              ...it,
                              origen_opcion: orden.de_nombre_opcion, 
                              flagOrden: 'SI'
                          });
                      });
                  }
              });
          dataParaExcel.detallePresupuesto = todosLosItemsPagados;
          dataParaExcel.esConsolidado = true;
          nombreArchivo = `REPORTE_GLOBAL_ORDENES.xlsx`;
          break;
        }

        case 'CONSOLIDADO': {
            // OPCIÓN 4: TODOS los registros aprobados de TODOS los grupos (pagados o no)
            dataParaExcel.titulo = `CONSOLIDADO TOTAL DEL EVENTO (OPCIONES APROBADAS)`;
            
            dataParaExcel.detallePresupuesto = todosLosItemsAprobados.map((it: any) => ({
                ...it,
                flagOrden: idsPagadosGlobalmente.includes(Number(it.id_presupuesto_item)) ? 'SI' : 'NO'
            }));
            
            dataParaExcel.esConsolidado = true;
            nombreArchivo = `CONSOLIDADO_TOTAL_EVENTO.xlsx`;
            break;
        }
    }

    // Validación de seguridad
    if (!dataParaExcel.detallePresupuesto || dataParaExcel.detallePresupuesto.length === 0) {
        Swal.fire('Sin datos', 'No se encontraron registros para generar este reporte.', 'info');
        return;
    }

    try {
        //const workbook = await this.generarExcelFormatoEstandar(dataParaExcel);
        const workbook = await this.crearLibroExcelOficial(dataParaExcel, false);
        const buffer = await workbook.xlsx.writeBuffer();
        saveAs(new Blob([buffer]), nombreArchivo.replace(/ /g, '_'));
        Swal.close();
    } catch (error) {
        console.error(error);
        Swal.fire('Error', 'Error al procesar el archivo Excel.', 'error');
    }
  }

  async generarExcelEstructurado() {
    const itemsConsolidados = this.obtenerTodoLoAprobadoConsolidado();
    
    if (itemsConsolidados.length === 0) {
        Swal.fire('Atención', 'No hay ninguna opción aprobada para consolidar.', 'warning');
        return;
    }

    Swal.fire({ title: 'Generando Consolidado...', allowOutsideClick: false, didOpen: () => Swal.showLoading() });
    
    // Creamos un objeto "virtual" que representa el consolidado total
    const dataVirtual = { 
        de_nombre_evento: this.evento.de_nombre_evento,
        detallePresupuesto: itemsConsolidados 
    };

    const workbook = await this.crearLibroExcelOficial(dataVirtual);
    const buffer = await workbook.xlsx.writeBuffer();
    saveAs(new Blob([buffer]), `CONSOLIDADO_APROBADO_${this.evento.de_nombre_evento}.xlsx`);
    Swal.close();
  }

  getResumenInafecta(p: any): number { return p.detallePresupuesto?.reduce((acc: number, it: any) => acc + (parseFloat(it.mo_total_inafec) || 0), 0) || 0; }
  getResumenAfecta(p: any): number { 
      const afec = p.detallePresupuesto?.reduce((acc: number, it: any) => acc + (parseFloat(it.mo_total_afec) || 0), 0) || 0;
      const fee = p.detallePresupuesto?.reduce((acc: number, it: any) => acc + (parseFloat(it.mo_fee) || 0), 0) || 0;
      return afec + fee;
  }
    getResumenIGV(p: any): number {
        return this.round(
            p.detallePresupuesto?.reduce(
                (acc: number, it: any) => acc + (parseFloat(it.mo_igv) || 0) + (parseFloat(it.mo_igv_fee) || 0),
                0
            ) || 0
        );
    }
  getResumenTotal(p: any): number { return this.round(this.getResumenInafecta(p) + this.getResumenAfecta(p) + this.getResumenIGV(p)); }

  eliminarOpcionActual() {
    if (!this.idPresupuestoActivo) return;
    Swal.fire({ title: '¿Eliminar Opción?', text: 'Se borrará toda esta pestaña.', icon: 'warning', showCancelButton: true }).then(r => {
        if (r.isConfirmed) {
            this.eventosService.deletePresupuesto(this.idPresupuestoActivo!).subscribe(() => {
                this.idPresupuestoActivo = null;
                this.cargarTodo();
            });
        }
    });
  }

    buscarProveedorSuperior() {
        const bus = (this.proveedorInput || '').trim();

        // REGLA: Solo busca si hay 3 o más caracteres
        if (bus.length < 3) {
            this.filteredProveedoresSuperior = [];
            this.showProveedorDropdown = false;
            return;
        }

        // Llamada al servidor bajo demanda
        this.eventosService.getTiposServicio(bus).subscribe({
            next: (res) => {
                this.filteredProveedoresSuperior = res;
                this.showProveedorDropdown = res.length > 0;
                this.cdr.detectChanges(); // Forzamos refresco para ver la lista
            },
            error: (err) => console.error("❌ Error buscando proveedores:", err)
        });
    }

    buscarProveedorFila(it: any) {
        const query = (it.de_serv || '').trim();
        if (query.length < 3) {
            it.filteredProveedores = [];
            it.showProveedorDropdown = false;
            return;
        }
        this.eventosService.getTiposServicio(query).subscribe({
            next: (res: any[]) => {
                it.filteredProveedores = res || [];
                it.showProveedorDropdown = it.filteredProveedores.length > 0;
                this.cdr.detectChanges();
            },
            error: (err) => {
                console.error("❌ Error buscando proveedor en fila:", err);
                it.filteredProveedores = [];
                it.showProveedorDropdown = false;
            }
        });
    }

    seleccionarProveedorSuperior(t: any) {
        this.proveedorInput = t.de_serv;
        this.selectedProveedorObj = t;
        this.showProveedorDropdown = false;
        console.log("🏨 Hotel seleccionado en el padre:", t);
    }

    seleccionarProveedorFila(t: any, it: any, bloque: any) {
        it.de_serv = t.de_serv;

        if (t.id_serv) it.id_serv = t.id_serv;
        if (t.id_proveedor) it.id_proveedor = t.id_proveedor;

        it.showProveedorDropdown = false;
        this.marcarCambio(bloque);
    }

    async editarNombreCotizacion(grupo: any) {
        const { value: nuevoNombre } = await Swal.fire({
            title: 'Editar Nombre de Cotización',
            input: 'text',
            inputValue: grupo.nombre,
            showCancelButton: true,
            confirmButtonText: 'Actualizar',
            cancelButtonText: 'Cancelar'
        });

        if (nuevoNombre && nuevoNombre !== grupo.nombre) {
            Swal.fire({ title: 'Actualizando Cotización...', didOpen: () => Swal.showLoading() });

            // Iteramos por todas las opciones de este grupo para renombrar su prefijo
            const peticiones = grupo.opciones.map((op: any) => {
            // Extraemos la parte de la "Opcion" (ej: "OPCIÓN A" o "PRESUPUESTO 1")
            const parteDerecha = op.de_nombre_opcion.includes(' - ') 
                ? op.de_nombre_opcion.split(' - ')[1] 
                : op.de_nombre_opcion;
            
            const nuevoNombreCompleto = `${nuevoNombre.toUpperCase()} - ${parteDerecha}`;

            // Llamamos al servicio para actualizar el nombre en BD
            // Enviamos el objeto con el nombre cambiado y sus items actuales
            return this.eventosService.guardarPresupuestoCompleto({
                id_evento: this.idEvento,
                id_presupuesto: op.id_presupuesto,
                de_nombre_opcion: nuevoNombreCompleto,
                items: op.detallePresupuesto || [] 
            });
            });

            // Ejecutamos todas las actualizaciones
            forkJoin(peticiones).subscribe({
            next: () => {
                this.grupoSeleccionadoNombre = nuevoNombre.toUpperCase();
                this.cargarTodo(); // Recargamos para refrescar la jerarquía
                Swal.fire('¡Éxito!', 'Nombre de cotización actualizado.', 'success');
            },
            error: () => {
                Swal.fire('Error', 'No se pudieron actualizar algunas versiones.', 'error');
            }
            });
        }
        }

  /*async crearYAgregar() {
    if (!this.grupoInput.trim()) {
        Swal.fire('Atención', 'Seleccione un grupo primero', 'warning');
        return;
    }
    if (!this.idPresupuestoActivo) {
        const autoNombre = `OPCIÓN ${this.opcionesPresupuesto.length + 1}`;
        try {
            const res: any = await this.eventosService.inicializarPresupuesto(this.idEvento, autoNombre).toPromise();
            this.opcionesPresupuesto.push(res);
            this.idPresupuestoActivo = res.id_presupuesto;
            this.nombreOpcionInput = res.de_nombre_opcion;
            this.poolGrupos = []; // Limpiamos por seguridad
            this.ejecutarAgregarFilaAlBloque();
        } catch (err) {
            Swal.fire('Error', 'No se pudo inicializar la opción', 'error');
        }
    } else {
        this.ejecutarAgregarFilaAlBloque();
    }
  }*/

    async crearYAgregar() {
        if (!this.grupoInput.trim()) {
            Swal.fire('Atención', 'Seleccione una categoría', 'warning');
            return;
        }
        
        // Si no hay presupuesto activo o la pestaña está vacía, aseguramos el ID
        if (!this.idPresupuestoActivo) {
            await this.nuevaOpcionEnBlanco();
        }
        
        this.ejecutarAgregarFilaAlBloque();
    }

    ejecutarAgregarFilaAlBloque() {
        const dg = this.grupoInput.toUpperCase();
        const dsg = this.subGrupoInput.toUpperCase() || 'GENERAL';
        const provNombre = this.proveedorInput.toUpperCase();
        
        // Obtenemos el código del objeto que guardamos en el paso anterior
        const provCodigo = this.selectedProveedorObj ? this.selectedProveedorObj.co_serv : '';

        let bloque = this.poolGrupos.find((p: any) => p.de_grupo === dg && p.de_subgrupo === dsg);
        if (!bloque) {
            bloque = { 
                de_grupo: dg, 
                de_subgrupo: dsg,
                de_proveedor_bloque: provNombre,
                id_grupo: this.idGrupoSeleccionado, 
                id_subgrupo: this.idSubGrupoSeleccionado, 
                items: [] 
            };
            this.poolGrupos.unshift(bloque);
        }
        
        // Pasamos el nombre y el código a la función que crea la fila
        this.agregarFila(bloque, provNombre, provCodigo);
        
        // Limpiamos los inputs
        this.proveedorInput = '';
        this.selectedProveedorObj = null; 
    }

    guardarBloque(bloque: any) {
        this.generarOpcionCompleta();
    }

    recolectarTodosLosItems() {
        const itemsParaEnviar: any[] = [];
        this.poolGrupos.forEach((bloque, bloqueIdx) => {
        bloque.items.forEach((it: any, itemIdx: number) => {
            const paxReal = this.esLaAprobada() ? it.nu_pax_total : it.nu_personas;

            const fIniStr = this.formatearYMD(it.fe_inicio) || this.formatearYMD(it.fe_detalle_proveedor);
            const fFinStr = it.fe_inicio
            ? (this.formatearYMD(it.fe_fin) || fIniStr)
            : (this.formatearYMD(it.fe_detallefinal_proveedor) || fIniStr);

            itemsParaEnviar.push({
            ...it,
            nu_orden: (bloqueIdx + 1) * 1000 + (itemIdx + 1),
            de_formula_afec: it.de_formula_afec || null,
            de_formula_inafec: it.de_formula_inafec || null,
            mo_otros: Number(it.mo_otros) || 0,
            nu_otros_pct: Number(it.nu_otros_pct) || 0,
            fg_otros_pct: it.fg_otros_pct || 'N',
            de_formula_otros: it.de_formula_otros || null,

            nu_personas: Number(paxReal) || 0,
            nu_personas_original: Number(it.nu_pax_original) || 0,
            nu_servicios: Number(it.nu_servicios) || 0,
            de_proveedor: it.de_proveedor || '',
            de_serv: it.de_serv || '',
            co_serv: it.co_serv || '',
            co_maestro: it.co_maestro || it.costo_detalle_propio?.co_maestro || '',
            costo_detalle_propio: it.costo_detalle_propio || null,

            fe_detalle_proveedor: fIniStr,
            fe_detallefinal_proveedor: fFinStr,

            id_grupo: bloque.id_grupo,
            id_subgrupo: bloque.id_subgrupo,
            de_grupo: bloque.de_grupo,
            de_subgrupo: bloque.de_subgrupo,

            id_item_raiz: Number(it.id_item_raiz) || Number(it.id_presupuesto_item),
            tp_movimiento: it.tp_movimiento || 'O',
            mo_unitario_afec: Number(it.mo_unitario_afec) || 0,
            mo_total_afec: Number(it.mo_total_afec) || 0,
            mo_unitario_inafec: Number(it.mo_unitario_inafec) || 0,
            mo_total_inafec: Number(it.mo_total_inafec) || 0,
            mo_igv: Number(it.mo_igv) || 0,
            mo_tarifa_total: Number(it.mo_tarifa_total) || 0,
            mo_fee: Number(it.mo_fee) || 0,
            mo_igv_fee: Number(it.mo_igv_fee) || 0,
            mo_tot_fee: Number(it.mo_tot_fee) || 0,
            mo_servicio: Number(it.mo_servicio) || 0,
            nu_pct_servicio: Number(it.currentServPct) || 0,
            mo_total: Number(it.mo_total) || 0,
            nu_presupuesto_asignado: it.nu_presupuesto_asignado || null
            });
        });
        });
        return itemsParaEnviar;
    }

    cargarTodo() {
        this.cargando = true;
        console.log("--- INICIANDO CARGA DE DATOS ---");
        
        this.eventosService.getEventoById(this.idEvento).subscribe({
            next: (eventoData) => {
                this.evento = eventoData;
                console.log("Evento cargado:", this.evento);

                this.eventosService.getPresupuestosPorEvento(this.idEvento).subscribe({
                    next: (res: any[]) => {
                        console.log("Presupuestos recibidos del servidor (Total):", res.length);
                        
                        // 1. Guardamos la respuesta completa para el reporte de órdenes de Excel
                        this.todosLosPresupuestosRaw = res; 

                        // 2. Filtrar las opciones para las PESTAÑAS (excluyendo órdenes de pago versión 99)
                        this.opcionesPresupuesto = res.filter((p: any) => p.nu_version !== 99);
                        
                        // 3. Verificar si existen órdenes generadas
                        this.hayOrdenesGeneradas = res.some((p: any) => p.nu_version === 99);

                        console.log("Opciones de presupuesto filtradas (Tabuladores):", this.opcionesPresupuesto);
                        
                        // 4. Agrupar las pestañas de cotización (Nivel 1 y 2)
                        this.agruparOpcionesPorGrupo();

                        if (res.length > 0) {
                            // 5. BUSQUEDA CRÍTICA: Buscamos en el array ORIGINAL (res) que sí tiene la orden 38
                            let activa = res.find(o => o.id_presupuesto === this.idPresupuestoActivo);
                            
                            if (!activa) {
                                activa = this.opcionesPresupuesto[0];
                                console.log("No se encontró presupuesto activo previo. Seleccionando por defecto:", activa?.de_nombre_opcion);
                            }

                            if (activa) {
                                this.idPresupuestoActivo = activa.id_presupuesto;
                                this.nombreOpcionInput = activa.de_nombre_opcion;
                                
                                // ASIGNACIÓN CLAVE: Guardamos el objeto completo para enviarlo al componente hijo
                                this.presupuestoActivoCompleto = activa;

                                console.log(`Cargando items para Presupuesto ID: ${this.idPresupuestoActivo} (${activa.de_nombre_opcion})`);
                                console.log("Items crudos que viajan al detalle:", activa.detallePresupuesto);

                                if (!activa.detallePresupuesto || activa.detallePresupuesto.length === 0) {
                                    console.warn("⚠️ ALERTA: El presupuesto seleccionado no tiene items (detallePresupuesto está vacío).");
                                }

                                // 6. Cargar datos adicionales de la fila seleccionada
                                this.cargarPonentes(this.idPresupuestoActivo!);
                                this.procesarItemsParaPool(activa.detallePresupuesto || [], res);
                            }
                        } else {
                            console.warn("No hay presupuestos disponibles para este evento.");
                            this.idPresupuestoActivo = null;
                            this.poolGrupos = [];
                            this.presupuestoActivoCompleto = null;
                        }
                        
                        this.cargando = false;
                        this.cdr.detectChanges();
                    },
                    error: (err) => {
                        console.error('Error al cargar presupuestos:', err);
                        this.cargando = false;
                        Swal.fire('Error', 'No se pudieron cargar los presupuestos', 'error');
                    }
                });
            },
            error: (err) => {
                console.error('Error al obtener el evento específico:', err);
                this.cargando = false;
                Swal.fire('Error', 'No se pudo obtener la información del evento', 'error');
            }
        });
    }

    extraerDeObs(obs: string, clave: string): string {
        if (!obs) return '-';
        const partes = obs.split('|');
        const encontrado = partes.find(p => p.toUpperCase().includes(clave.toUpperCase() + ':'));
        if (encontrado) {
        const valor = encontrado.split(':')[1];
        return valor ? valor.trim() : '-';
        }
        return '-';
    }

    procesarItemsParaPool(itemsRaw: any[], todoElResumen: any[]) {
        const gruposMap = new Map();
        // Filtramos los presupuestos que son órdenes de pago (nu_version 99)
        const ordenesEmitidas = (todoElResumen || []).filter(op => op.nu_version === 99);
        const esAprobada = this.esLaAprobada();

        // Ordenar primero los ítems según nu_orden compuesto (bloque * 1000 + fila)
        // Si un registro antiguo no tiene nu_orden, se ordena al final por id_presupuesto_item
        const getOrdenSeguro = (item: any): number => {
            const n = Number(item?.nu_orden);
            return Number.isFinite(n) && n > 0 ? n : Number.MAX_SAFE_INTEGER;
        };

        const itemsOrdenados = [...(itemsRaw || [])].sort((a: any, b: any) => {
            const ordenA = getOrdenSeguro(a);
            const ordenB = getOrdenSeguro(b);
            if (ordenA !== ordenB) return ordenA - ordenB;
            return (Number(a?.id_presupuesto_item) || 0) - (Number(b?.id_presupuesto_item) || 0);
        });

        itemsOrdenados.forEach((it: any) => {
            const key = `${it.de_grupo || 'SIN GRUPO'}-${it.de_subgrupo || 'GENERAL'}`;
            if (!gruposMap.has(key)) {
                gruposMap.set(key, {
                    de_grupo: it.de_grupo || 'SIN GRUPO',
                    de_subgrupo: it.de_subgrupo || 'GENERAL',
                    id_grupo: it.id_grupo,
                    id_subgrupo: it.id_subgrupo,
                    isSaved: true,
                    checkboxMaestro: false,
                    items: []
                });
            }

            const miIdRaiz = it.id_item_raiz || it.id_presupuesto_item;

            // IDENTIFICAR TODAS LAS ÓRDENES VINCULADAS A ESTE ÍTEM RAÍZ (Para el Tooltip)
            const misOrdenes = ordenesEmitidas.filter(orden =>
                orden.detallePresupuesto && orden.detallePresupuesto.some((d: any) => d.id_item_raiz === miIdRaiz)
            ).map(o => ({
                id_presupuesto: o.id_presupuesto,
                nro_orden: o.de_nombre_opcion.replace('ORDEN: ', ''),
                factura: this.extraerDeObs(o.de_observacion, 'FACTURA'),
                fecha: this.extraerDeObs(o.de_observacion, 'FECHA')
            }));

            // SUMA DE PAX YA PAGADOS EN LAS ÓRDENES (HISTORIAL REAL)
            let paxYaPagados = 0;
            ordenesEmitidas.forEach(orden => {
                const itemsEnOC = (orden.detallePresupuesto || []).filter((d: any) =>
                    d.id_item_raiz === miIdRaiz && d.tp_movimiento !== 'P'
                );
                itemsEnOC.forEach((ioc: any) => paxYaPagados += (Number(ioc.nu_personas) || 0));
            });

            // --- LÓGICA DE CONTROL DE LÍMITES (CORRECCIÓN DEL ERROR 26 VS 1) ---

            // 1. Establecer el tope original (Pasaj.)
            const originalFijo = Number(it.nu_personas_original) || Number(it.nu_personas) || 0;

            // 2. Validar el historial pagado (Totl.)
            // No permitimos que visualmente la suma de órdenes exceda el contrato original
            const historialValidado = Math.min(paxYaPagados, originalFijo);

            // 3. Calcular el saldo pendiente (Agr.)
            // Si ya está aprobada, el saldo es la resta. Si no, es el total proyectado.
            const saldoPendiente = esAprobada ? Math.max(0, originalFijo - historialValidado) : originalFijo;

            // --- FIN DE CORRECCIÓN ---

            // Lógica de recuperación de Fee (Se mantiene igual)
            const moFeeDB = parseFloat(it.mo_fee) || 0;
            const tarifaDB = parseFloat(it.mo_tarifa_total) || 0;
            const servDB = parseFloat(it.nu_servicios) || 1;
            const paxDB = Number(it.nu_personas) || 1;

            let detectedFee = this.feesList.find(f =>
                f.esPorcentaje
                    ? (this.round(tarifaDB * f.valor) === this.round(moFeeDB))
                    : (f.valor === this.round(moFeeDB / paxDB / servDB))
            );

            if (!detectedFee && tarifaDB > 0 && moFeeDB > 0) {
                const pctCalculado = this.round((moFeeDB / tarifaDB) * 100);
                if (pctCalculado >= 1 && pctCalculado <= 100) {
                    detectedFee = { desc: `FEE ${pctCalculado}% (RECUPERADO)`, valor: pctCalculado / 100, esPorcentaje: true };
                }
            }

            let valorPctParaSelect = null;
            if (detectedFee && detectedFee.esPorcentaje) {
                valorPctParaSelect = Math.round(detectedFee.valor * 100);
            }

            const igvEnBD = this.round(parseFloat(it.mo_igv) || 0);
            const afectoEnBD = parseFloat(it.mo_total_afec) || 0;
            const igvCalculadoEsperado = this.round(afectoEnBD * 0.18);
            const esManual = Math.abs(igvEnBD - igvCalculadoEsperado) > 0.001;

            // Parseo seguro en hora local (evita desfase de -1 día por UTC)
            const fIniLocal = this.parsearFechaLocal(it.fe_detalle_proveedor);
            const fFinLocal = this.parsearFechaLocal(it.fe_detallefinal_proveedor);

            // Mapeo final del ítem al pool del componente
            gruposMap.get(key).items.push({
                ...it,
                nu_orden: Number(it.nu_orden) || 0,
                selected: false,
                nu_pax_original: originalFijo,    // Pasaj.
                nu_pax_total: historialValidado,  // Totl. (Validado contra tope)
                nu_pax_agregar: saldoPendiente,   // Agr. (Validado contra tope)

                pax_minimo_historico: historialValidado,
                pax_ultimo_valor: originalFijo,
                selectedFeeObject: detectedFee || null,
                currentFeePct: valorPctParaSelect,
                currentServPct: Number(it.nu_pct_servicio) || 0,
                nu_pct_servicio: Number(it.nu_pct_servicio) || 0,
                co_serv: it.co_serv,

                // ESTADOS DE CONTROL DE ÓRDENES
                tieneOrdenes: esAprobada && misOrdenes.length > 0,
                ordenesAsociadas: misOrdenes,
                showOrdenesTooltip: false,

                showTooltip: false,
                isNew: !it.id_presupuesto_item,
                fe_inicio: fIniLocal,
                fe_fin: fFinLocal,
                fe_detalle_proveedor: this.formatearYMD(fIniLocal),
                fe_detallefinal_proveedor: this.formatearYMD(fFinLocal || fIniLocal),
                fe_rango: this.generarTextoRango(fIniLocal, fFinLocal),
                isIgvManual: esManual
            });
        });

        this.poolGrupos = Array.from(gruposMap.values());
        this.cdr.detectChanges();
    }

    verOrdenEspecifica(idOrden: number) {
        this.router.navigate(['/eventos', this.idEvento, 'ordenes'], { queryParams: { autoOpen: idOrden } });
    }

    recuperarItemsDeOpcionGuardada() {
        this.cargando = true;
        this.eventosService.getPresupuestosPorEvento(this.idEvento).subscribe(presus => {
        const miOpcion = presus.find(p => p.id_presupuesto === this.idPresupuestoEdicion);
        if (miOpcion) {
            this.procesarItemsParaPool(miOpcion.detallePresupuesto || [], presus);
        }
        this.cargando = false;
        this.cdr.detectChanges();
        });
    }

    cargarCatalogoGlobal() {
        this.eventosService.getGruposGlobales().subscribe((res: any[]) => {
        this.listaGrupos = res; this.filteredGrupos = res;
        this.cdr.detectChanges();
        });
    }

    recuperarItemsDelEvento() {
        this.cargando = true;
        this.eventosService.getPresupuestosPorEvento(this.idEvento).subscribe(presus => {
            this.eventosService.getItemsPool(this.idEvento).subscribe((itemsRaw: any[]) => {
                this.procesarItemsParaPool(itemsRaw, presus);
                this.cargando = false;
                this.cdr.detectChanges();
            });
        });
    }

    onGrupoChange() {
        if (!this.grupoInput) { this.idGrupoSeleccionado = null; this.subGrupoInput = ''; this.listaSubGrupos = []; this.showGroups = false; return; }
        this.showGroups = true;
        this.filteredGrupos = this.listaGrupos.filter((g: any) => g.de_grupo.toLowerCase().includes(this.grupoInput.toLowerCase()));
        const exacto = this.listaGrupos.find((g: any) => g.de_grupo.toUpperCase() === this.grupoInput.toUpperCase());
        if (exacto) this.seleccionarGrupo(exacto);
    }

    seleccionarGrupo(g: any) {
        this.grupoInput = g.de_grupo; this.idGrupoSeleccionado = g.id_grupo; this.showGroups = false;
        this.subGrupoInput = ''; this.idSubGrupoSeleccionado = null;
        this.eventosService.getSubGrupos(g.id_grupo).subscribe((res: any[]) => { this.listaSubGrupos = res; this.filteredSubs = res; this.cdr.detectChanges(); });
    }

    onSubChange() {
        this.showSubs = true;
        this.filteredSubs = this.listaSubGrupos.filter((s: any) => s.de_subgrupo.toLowerCase().includes(this.subGrupoInput.toLowerCase()));
        const exacto = this.listaSubGrupos.find((s: any) => s.de_subgrupo.toUpperCase() === this.subGrupoInput.toUpperCase());
        if (exacto) this.idSubGrupoSeleccionado = exacto.id_subgrupo;
    }

    seleccionarSub(s: any) { this.subGrupoInput = s.de_subgrupo; this.idSubGrupoSeleccionado = s.id_subgrupo; this.showSubs = false; }

    guardarNuevoGrupo() {
        this.eventosService.crearGrupo({ de_grupo: this.grupoInput.toUpperCase() }).subscribe((res: any) => {
        this.cargarCatalogoGlobal(); this.idGrupoSeleccionado = res.id_grupo;
        Swal.fire({ title: 'Éxito', text: 'Categoría Registrada', icon: 'success', timer: 800, showConfirmButton: false });
        });
    }

    guardarNuevoSubGrupo() {
        this.eventosService.crearSubGrupo({ id_grupo: this.idGrupoSeleccionado, de_subgrupo: this.subGrupoInput.toUpperCase() }).subscribe((res: any) => {
        this.idSubGrupoSeleccionado = res.id_subgrupo;
        this.eventosService.getSubGrupos(this.idGrupoSeleccionado!).subscribe((r: any[]) => { this.listaSubGrupos = r; this.filteredSubs = r; });
        Swal.fire({ title: 'Éxito', text: 'Sub-grupo Registrado', icon: 'success', timer: 800, showConfirmButton: false });
        });
    }

    agregarFila(bloque: any, nombreServicioDefault: string = '', codigoServicioDefault: string = '') {
        // 1. FUNCIÓN INTERNA PARA PARSEAR FECHAS DE FORMA SEGURA
        const parsearFechaSeguro = (fechaStr: any): Date | null => {
        if (!fechaStr) return null;
        
        // Si ya es un objeto Date, lo devolvemos
        if (fechaStr instanceof Date) return fechaStr;

        // Si es un string, intentamos extraer año, mes y día
        // Esto maneja formatos "YYYY-MM-DD" y "YYYY-MM-DDTHH:mm:ss..."
        const match = fechaStr.toString().match(/^(\d{4})-(\d{2})-(\d{2})/);
        if (match) {
            const year = parseInt(match[1], 10);
            const month = parseInt(match[2], 10) - 1; // Meses en JS son 0-11
            const day = parseInt(match[3], 10);
            return new Date(year, month, day);
        }

        // Intento final por si viene en otro formato
        const d = new Date(fechaStr);
        return isNaN(d.getTime()) ? null : d;
        };

        // 2. OBTENER FECHAS DEL EVENTO
        const fechaInicio = parsearFechaSeguro(this.evento?.fe_evento);
        const fechaFin = parsearFechaSeguro(this.evento?.fe_evento_fin);

        const nuevoItem: any = {
        selected: false,
        de_serv: nombreServicioDefault,
        co_serv: codigoServicioDefault,
        co_maestro: this.selectedProveedorObj ? this.selectedProveedorObj.co_maestro : '',
        nu_personas: this.evento?.nu_pax || 1,
        nu_servicios: 1,
        de_proveedor: '',
        fe_inicio: fechaInicio,
        fe_fin: fechaFin,
        fe_rango: '', // Se calcula abajo
        mo_unitario_afec: 0,
        mo_total_afec: 0,
        mo_unitario_inafec: 0,
        mo_total_inafec: 0,
        mo_igv: 0,
        isIgvManual: false,
        mo_tarifa_total: 0,
        selectedFeeObject: null,
        currentFeePct: null,
        mo_fee: 0,
        mo_igv_fee: 0,
        mo_tot_fee: 0,
        currentServPct: null,
        mo_servicio: 0,
        mo_total: 0,
        bloqueado: false,
        showTipos: false,
        filteredTipos: [],
        showFees: false,
        filteredFees: [],
        showCalendar: false,
        showServicios: false,
        isNew: true
        };

        // 3. ACTUALIZAR EL TEXTO DEL RANGO
        // Usamos el método que ya tienes en el componente para generar el texto
        if (nuevoItem.fe_inicio) {
        this.formatearRango(nuevoItem);
        }

        // 4. LÓGICA DE FEE AUTOMÁTICO (SI NO ES BOLETOS)
        const nombreGrupo = (this.grupoInput || '').toUpperCase().trim();
        if (nombreGrupo !== 'BOLETOS') {
        const feePorDefecto = this.feesList.find(f => 
            f.desc === 'SERVICIOS TERRESTRES Y EN DESTINO (hotel, transfers, etc)'
        );
        if (feePorDefecto) {
            nuevoItem.selectedFeeObject = feePorDefecto;
            nuevoItem.currentFeePct = 8;
        }
        }

        bloque.items.push(nuevoItem);
        this.calcular(nuevoItem, bloque, 'otro');
        bloque.isSaved = false;
    }

    seleccionarPctServicio(event: any, item: any, bloque?: any) {
        const val = event.target.value;
        const pct = val ? Number(val.split(':').pop().trim()) : null;
        item.currentServPct = pct;
        const bloqueActual = bloque || this.poolGrupos.find(g => g.items.includes(item));
        this.calcular(item, bloqueActual, 'otro');
        if (bloqueActual) this.marcarCambio(bloqueActual);
        setTimeout(() => { item.showServicios = false; this.cdr.detectChanges(); }, 300);
    }

    onFeeSwitchChange() {
        this.poolGrupos.forEach((bloque: any) => {
            bloque.items.forEach((item: any) => {
                this.calcular(item, bloque, 'otro');
            });
            bloque.isSaved = false;
        });
        this.cdr.detectChanges();
    }

    onCambioBase(item: any, bloque?: any, source: 'base' | 'agregar' | 'total' = 'base') {
        item.isIgvManual = false;
        item._editandoIgv = false;
        item._igvTexto = undefined;

        const bloqueActual = bloque || this.poolGrupos.find(g => g.items.includes(item));
        this.calcular(item, bloqueActual, source);
        if (bloqueActual) {
            this.marcarCambio(bloqueActual);
        }
    }

    calcular(item: any, bloque?: any, source: 'total' | 'agregar' | 'base' | 'igv_manual' | 'otro' = 'otro') {
        if (this.esModoLectura() && !this.esLaAprobada()) return;

        const bloqueActual = bloque || this.poolGrupos.find(g => g.items.includes(item));
        let factorPax: number = 0;

        // --- BLOQUE 1: LÓGICA DE NEGOCIO Y CONTROL DE PASAJEROS ---
        if (this.esLaAprobada() && item.tp_movimiento !== 'P') {
            const historialPagado = parseFloat(item.pax_minimo_historico) || 0;
            const originalContrato = parseFloat(item.nu_pax_original) || 0;

            if (source === 'agregar') {
                item.nu_pax_total = historialPagado + (parseFloat(item.nu_pax_agregar) || 0);
                if (item.nu_pax_total >= originalContrato && bloqueActual?.items) {
                    const idR = item.id_item_raiz || item.id_presupuesto_item;
                    const pIdx = bloqueActual.items.findIndex((i: any) => i.id_item_raiz === idR && i.tp_movimiento === 'P');
                    if (pIdx !== -1) bloqueActual.items.splice(pIdx, 1);
                }
                item.pax_ultimo_valor = item.nu_pax_total;
            } else if (source === 'total') {
                if (item.nu_pax_total > originalContrato) {
                    this.mostrarToast(`Aumento manual no permitido.`, 'warning');
                    item.nu_pax_total = originalContrato;
                }
                const idRaiz = item.id_item_raiz || item.id_presupuesto_item;
                const penalidadExistente = bloqueActual?.items?.find((i: any) => i.id_item_raiz === idRaiz && i.tp_movimiento === 'P');

                if (item.nu_pax_total < (item.pax_ultimo_valor || 0)) {
                    const delta = (item.pax_ultimo_valor || 0) - item.nu_pax_total;
                    if (!penalidadExistente && bloqueActual) {
                        this.crearFilaPenalidad(item, bloqueActual, delta);
                    } else if (penalidadExistente) {
                        penalidadExistente.nu_personas = (parseFloat(penalidadExistente.nu_personas) || 0) + delta;
                        penalidadExistente.nu_pax_total = (parseFloat(penalidadExistente.nu_pax_total) || 0) + delta;
                    }
                } else if (item.nu_pax_total === originalContrato && penalidadExistente && bloqueActual?.items) {
                    bloqueActual.items.splice(bloqueActual.items.indexOf(penalidadExistente), 1);
                }
                item.nu_pax_agregar = Math.max(0, item.nu_pax_total - historialPagado);
                item.pax_ultimo_valor = item.nu_pax_total;
            } else {
                const paxDisponible = historialPagado + (parseFloat(item.nu_pax_agregar) || 0);
                if (paxDisponible > 0) {
                    item.nu_pax_total = paxDisponible;
                } else if (!item.nu_pax_total && item.nu_personas) {
                    item.nu_pax_total = parseFloat(item.nu_personas) || 0;
                }
            }

            item.nu_pax_total = Math.floor(parseFloat(item.nu_pax_total) || 0);
            factorPax = item.nu_pax_total;

        } else if (item.tp_movimiento === 'P') {
            factorPax = parseFloat(item.nu_pax_total) || 0;
        } else {
            factorPax = parseFloat(item.nu_personas) || 0;
        }

        // --- BLOQUE 2: CÁLCULOS FINANCIEROS ---
        let rawTotalAfec = 0;
        let rawTotalInaf = 0;
        let rawIgv = 0;
        let rawOtros = 0;
        let rawServicio = 0;

        const esCambioBase = source === 'base' || source === 'agregar' || source === 'total';
        if (esCambioBase) {
            item.isIgvManual = false;
        }

        // Si el usuario edita cantidades o unitarios directamente en la tabla,
        // siempre recalculamos desde unitarios y el IGV real (18%).
        const recalcularDesdeUnitarios = !item.tieneCostosDetallados || esCambioBase;

        if (recalcularDesdeUnitarios) {
            const serv = parseFloat(item.nu_servicios) || 0;
            const uAfec = parseFloat(item.mo_unitario_afec) || 0;
            const uInaf = parseFloat(item.mo_unitario_inafec) || 0;

            rawTotalAfec = uAfec * factorPax * serv;
            rawTotalInaf = uInaf * factorPax * serv;

            if (!item.isIgvManual) {
                rawIgv = rawTotalAfec * 0.18;
            } else {
                rawIgv = parseFloat(item.mo_igv) || 0;
            }

            if (item.fg_otros_pct === 'S') {
                const pct = parseFloat(item.nu_otros_pct) || 0;
                rawOtros = (rawTotalAfec * pct) / 100;
            } else {
                rawOtros = parseFloat(item.mo_otros) || 0;
            }

            if (!item.tieneCostosDetallados) {
                const factorServicio = (parseFloat(item.currentServPct) || 0) / 100;
                rawServicio = rawTotalAfec * factorServicio;
            } else {
                rawServicio = parseFloat(item.mo_servicio) || 0;
            }
        } else {
            // Ítems con Costos Detallados cuando no se cambian las cantidades/unitarios base
            // (aplicados desde el modal de Costos, ajuste manual de IGV, o cambio de Fee)
            rawTotalAfec = parseFloat(item.mo_total_afec) || 0;
            rawTotalInaf = parseFloat(item.mo_total_inafec) || 0;
            rawIgv = parseFloat(item.mo_igv) || 0;
            rawOtros = parseFloat(item.mo_otros) || 0;
            rawServicio = parseFloat(item.mo_servicio) || 0;
        }

        // Redondeamos los componentes base primero para que Tarifa y Totales
        // sumen exactamente las cifras mostradas/modificadas (ej. IGV 763.20).
        const totalAfec = this.round(rawTotalAfec);
        const totalInaf = this.round(rawTotalInaf);
        const igv = this.round(rawIgv);
        const otros = this.round(rawOtros);
        const servicio = this.round(rawServicio);

        const tarifaTotal = this.round(totalAfec + totalInaf + igv + otros);

        // --- BLOQUE 3: LÓGICA DE FEE ---
        let rawFee = 0;
        if (!this.feeAutomaticoEnabled) {
            rawFee = 0;
        } else {
            const nombreGrupo = (bloqueActual?.de_grupo || '').toUpperCase().trim();
            if (!item.selectedFeeObject && nombreGrupo !== 'BOLETOS') {
                const feePorDefecto = this.feesList.find(f => f.desc === 'SERVICIOS TERRESTRES Y EN DESTINO (hotel, transfers, etc)');
                if (feePorDefecto) {
                    item.selectedFeeObject = feePorDefecto;
                    item.currentFeePct = 8;
                }
            }

            if (item.selectedFeeObject) {
                const f = item.selectedFeeObject;
                const valorFactor = parseFloat(f.valor) || 0;
                rawFee = f.esPorcentaje
                    ? tarifaTotal * valorFactor
                    : valorFactor * factorPax * (parseFloat(item.nu_servicios) || 1);
            }
        }

        const fee = this.round(rawFee);
        const igvFee = this.round(fee * 0.18);
        const totFee = this.round(fee + igvFee);

        // --- BLOQUE 4: TOTAL FINAL Y ASIGNACIÓN AL MODELO ---
        const totalFinal = item.tp_movimiento !== 'P'
            ? this.round(tarifaTotal + totFee + servicio)
            : this.round(parseFloat(item.mo_total) || 0);

        item.mo_total_afec = totalAfec;
        item.mo_total_inafec = totalInaf;
        item.mo_igv = igv;
        item.mo_otros = otros;
        item.mo_servicio = servicio;
        item.mo_tarifa_total = tarifaTotal;
        item.mo_fee = fee;
        item.mo_igv_fee = igvFee;
        item.mo_tot_fee = totFee;
        item.mo_total = totalFinal;

        this.cdr.detectChanges();
    }

    onOtrosInputChange(item: any) {
        let val = String(item.input_otros_aux || '');
        if (val.includes('%')) {
            item.fg_otros_pct = 'S';
            item.nu_otros_pct = parseFloat(val.replace('%', '')) || 0;
            item.mo_otros = 0;
        } else {
            item.fg_otros_pct = 'N';
            item.mo_otros = parseFloat(val) || 0;
            item.nu_otros_pct = 0;
        }
        this.onCambioBase(item);
    }

  sumarOriginalPool(): number {
    let totalOriginal = 0;
    this.poolGrupos.forEach(g => {
      g.items.forEach((it: any) => {
        if (it.tp_movimiento === 'P') return; 
        const paxOriginal = parseFloat(it.nu_pax_original) || 0;
        const serv = parseFloat(it.nu_servicios) || 0;
        const uAfec = parseFloat(it.mo_unitario_afec) || 0;
        const uInaf = parseFloat(it.mo_unitario_inafec) || 0;

        const totAfec = uAfec * paxOriginal * serv;
        const totInaf = uInaf * paxOriginal * serv;
        const igv = totAfec * 0.18;
        const tarifaTot = totAfec + totInaf + igv;

        let fee = 0;
        if (it.selectedFeeObject) {
          const f = it.selectedFeeObject;
          fee = f.esPorcentaje ? (tarifaTot * f.valor) : (f.valor * paxOriginal * serv);
        } else {
          const paxActual = parseFloat(it.nu_personas) || parseFloat(it.nu_pax_total) || 1;
          const feeUnitarioBase = (parseFloat(it.mo_fee) || 0) / paxActual;
          fee = feeUnitarioBase * paxOriginal;
        }
        const totFee = fee * 1.18;
        totalOriginal += (tarifaTot + totFee);
      });
    });
    return this.round(totalOriginal);
  }

  getDiferenciaPool(): number {
      return this.round(this.sumarTodoElPool() - this.sumarOriginalPool());
  }

  filtrarTeclasNumericas(event: KeyboardEvent): boolean | void {
    const teclasProhibidas = ['+', '-', '.', ',', 'e', 'E'];
    if (teclasProhibidas.includes(event.key)) {
      event.preventDefault();
      return false;
    }
  }

  generarFilaPenalidad(itemOrig: any, bloque: any) {
    const diferencia = itemOrig.pax_minimo_historico - itemOrig.nu_pax_total;
    const penalidad = {
        ...JSON.parse(JSON.stringify(itemOrig)),
        de_serv: 'PENALIDAD POR ANULACIÓN: ' + itemOrig.de_serv,
        nu_pax_original: 0,
        nu_pax_total: diferencia,
        nu_pax_agregar: diferencia,
        tp_movimiento: 'P',
        id_presupuesto_item: null,
        nu_presupuesto_asignado: null,
        selected: true,
        mo_unitario_afec: 0, mo_total: 0
    };
    bloque.items.push(penalidad);
  }

  crearFilaPenalidad(itemOrig: any, bloque: any, cantidadDiferencia: number) {
    const penalidad = {
        de_serv: 'PENALIDAD: ' + itemOrig.de_serv,
        nu_pax_original: 0,
        nu_pax_total: cantidadDiferencia,
        nu_pax_agregar: 0,
        nu_personas: cantidadDiferencia,
        nu_servicios: 1,
        de_proveedor: 'Cargo por disminución de pasajeros',
        mo_unitario_afec: 0,
        mo_total_afec: 0,
        mo_unitario_inafec: 0,
        mo_total_inafec: 0,
        mo_igv: 0,
        mo_tarifa_total: 0,
        mo_fee: 0,
        mo_igv_fee: 0,
        mo_tot_fee: 0,
        mo_total: 0,
        tp_movimiento: 'P', 
        id_item_raiz: Number(itemOrig.id_item_raiz) || Number(itemOrig.id_presupuesto_item),

        isNew: true,
        selected: true
    };
    const index = bloque.items.indexOf(itemOrig);
    bloque.items.splice(index + 1, 0, penalidad);
    Swal.fire('Disminución detectada', `Se creó una penalidad por ${cantidadDiferencia} pax.`, 'info');
  }

    public round = (v: any): number => {
        if (v === null || v === undefined || isNaN(v)) return 0;
        const num = parseFloat(v);
        if (isNaN(num)) return 0;
        return Number(num.toFixed(2));
    };

  buscarTipo(item: any) {
    if (item.bloqueado) return;
    const bus = (item.de_serv || '').toLowerCase().trim();
    if (!bus) {
        item.filteredFees = [...this.feesList];
    } else {
        item.filteredFees = this.feesList.filter((f: any) =>
            f.desc.toLowerCase().includes(bus)
        );
        if (item.filteredFees.length === 0) {
            item.filteredFees = [...this.feesList];
        }
    }
    this.calcular(item);
    if (bus) {
        item.filteredTipos = this.tiposMaestros.filter((t: any) => 
            t.de_serv.toLowerCase().includes(bus)
        ).slice(0, 10);
        item.showTipos = item.filteredTipos.length > 0;
    } else {
        item.showTipos = false;
    }
  }

  seleccionarTipo(t: any, item: any) {
    item.de_serv = t.de_serv;
    item.co_serv = t.co_serv;
    item.showTipos = false;
    this.calcular(item);
  }
  
  abrirSelectorFee(item: any) {
    if (this.esModoLectura() && !this.esLaAprobada()) return;
    this.poolGrupos.forEach(bg => bg.items.forEach((i: any) => { if(i !== item) i.showFees = false; }));
    item.showFees = !item.showFees;
    if (item.showFees) {
        const bus = (item.de_serv || '').toLowerCase().trim();
        item.filteredFees = bus 
            ? this.feesList.filter(f => f.desc.toLowerCase().includes(bus))
            : [...this.feesList];
        if (item.filteredFees.length === 0) item.filteredFees = [...this.feesList];
    }
  }

    seleccionarFee(f: any, item: any, bloque?: any) {
        item.selectedFeeObject = f;
        item.currentFeePct = f.esPorcentaje ? Math.round(f.valor * 100) : null;
        if (f.esPorcentaje) {
            item.mo_fee = this.round(item.mo_tarifa_total * f.valor);
        } else {
            item.mo_fee = this.round(f.valor);
        }

        item.showFees = false;
        const bloqueActual = bloque || this.poolGrupos.find(g => g.items.includes(item));
        this.calcular(item, bloqueActual, 'otro');
        if (bloqueActual) this.marcarCambio(bloqueActual);
    }

  validarSeleccion(item: any, bloque: any) {
    if (!bloque.isSaved && item.selected) {
      setTimeout(() => { item.selected = false; }, 10);
      Swal.fire({ title: 'Grupo no guardado', text: 'Haga clic en GUARDAR GRUPO antes de seleccionar ítems.', icon: 'warning' });
    }
  }

  toggleAll(bloque: any) {
    if (!this.esLaAprobada()) return;

    if (!bloque.isSaved && bloque.checkboxMaestro) {
        setTimeout(() => { bloque.checkboxMaestro = false; }, 10);
        Swal.fire('Atención', 'Guarde el bloque antes de seleccionar.', 'warning');
        return;
    }

    bloque.items.forEach((it: any) => { 
        if (!it.bloqueado && (it.nu_pax_agregar > 0 || it.tp_movimiento === 'P')) {
            it.selected = bloque.checkboxMaestro; 
        } else {
            it.selected = false;
        }
    });
  }

  sumarColumnaBloque(bloque: any, prop: string): number {
    const sumaPrecisa = bloque.items.reduce((acc: number, it: any) => acc + (parseFloat(it[prop]) || 0), 0);
    return this.round(sumaPrecisa);
  }

  sumarColumnaSeleccionada(prop: string): number {
    let total = 0;
    this.poolGrupos.forEach((g: any) => { g.items.filter((i: any) => i.selected).forEach((i: any) => total += (parseFloat(i[prop]) || 0)); });
    return this.round(total);
  }

  getSelectedCount(): number {
    let count = 0;
    this.poolGrupos.forEach(g => {
        count += g.items.filter((i: any) => i.selected).length;
    });
    count += this.poolPonentes.filter(p => p.selected).length;
    return count;
  }

  generarCalendario() {
    const year = this.viewDate.getFullYear();
    const month = this.viewDate.getMonth();
    const primerDiaSemana = new Date(year, month, 1).getDay();
    const ultimoDiaMes = new Date(year, month + 1, 0).getDate();
    const dias: (Date | null)[] = [];
    for (let i = 0; i < primerDiaSemana; i++) {
      dias.push(null);
    }
    for (let i = 1; i <= ultimoDiaMes; i++) {
      dias.push(new Date(year, month, i));
    }
    this.diasCalendario = dias;
    this.cdr.detectChanges();
  }

  async cambiarGrupoTab(nombreGrupo: string) {
    if (this.grupoSeleccionadoNombre === nombreGrupo) return;

    // VERIFICACIÓN DE CAMBIOS PENDIENTES
    const hayCambios = this.poolGrupos.some((bloque: any) => !bloque.isSaved);
    if (hayCambios) {
        const result = await Swal.fire({
            title: '¿Cambiar de Grupo?',
            text: 'Tienes cambios sin guardar en este grupo. Si cambias de pestaña, los avances no guardados se perderán.',
            icon: 'warning',
            showCancelButton: true,
            confirmButtonColor: '#d33',
            cancelButtonColor: '#3085d6',
            confirmButtonText: 'Sí, salir sin guardar',
            cancelButtonText: 'Continuar editando'
        });

        if (!result.isConfirmed) return;
    }

    this.grupoSeleccionadoNombre = nombreGrupo;
    const grupoObj = this.gruposJerarquia.find((g: any) => g.nombre === nombreGrupo);
    if (grupoObj && grupoObj.opciones && grupoObj.opciones.length > 0) {
        const aprobada = grupoObj.opciones.find((o: any) => o.co_estado === 'A');
        const destino = aprobada || grupoObj.opciones[0];
        
        // Llamamos a seleccionarPestana forzando que ignore el check interno 
        // porque ya lo hicimos aquí arriba
        this.ejecutarCargaPestana(destino);
    }
  }

  cambiarMes(delta: number) {
    this.viewDate = new Date(this.viewDate.getFullYear(), this.viewDate.getMonth() + delta, 1);
    this.generarCalendario();
  }

  seleccionarFecha(fecha: Date, item: any) {
    if (item.bloqueado || item.tieneOrdenes || this.esModoLectura()) return;

    if (!item.fe_inicio || (item.fe_inicio && item.fe_fin)) {
      item.fe_inicio = fecha;
      item.fe_fin = null;
    } else {
      if (fecha < item.fe_inicio) {
        item.fe_inicio = fecha;
      } else {
        item.fe_fin = fecha;
        item.showCalendar = false;
      }
    }

    // Mantener sincronizados los campos que se envían al backend
    item.fe_detalle_proveedor = this.formatearYMD(item.fe_inicio);
    item.fe_detallefinal_proveedor = this.formatearYMD(item.fe_fin || item.fe_inicio);

    this.formatearRango(item);

    // Marcar el bloque como pendiente de guardar
    const bloque = this.poolGrupos.find((b: any) => b.items.includes(item));
    if (bloque) {
      this.marcarCambio(bloque);
    } else {
      this.cdr.detectChanges();
    }
  }

  formatearRango(item: any) {
    if (!item.fe_inicio) {
      item.fe_rango = '';
      return;
    }
    item.fe_rango = this.generarTextoRango(item.fe_inicio, item.fe_fin);
  }

  

  formatearOchoDigitos(valor: string | number): string {
    return valor.toString().padStart(8, '0');
  }

  generarTextoRango(inicio: any, fin: any): string {
    const f1 = this.parsearFechaLocal(inicio);
    if (!f1) return '';
    const f2 = this.parsearFechaLocal(fin);
    const opt: any = { day: 'numeric', month: 'long' };

    const mismoDia =
      !f2 ||
      (f1.getFullYear() === f2.getFullYear() &&
        f1.getMonth() === f2.getMonth() &&
        f1.getDate() === f2.getDate());

    return mismoDia
      ? f1.toLocaleDateString('es-ES', opt)
      : `del ${f1.toLocaleDateString('es-ES', opt)} al ${f2.toLocaleDateString('es-ES', opt)}`;
  }

  generarPresupuesto() {
    const seleccionados: any[] = [];
    this.poolGrupos.forEach((g: any) => {
        const marked = g.items.filter((i: any) => i.selected).map((it: any) => ({
            ...it,
            id_presupuesto_item: it.id_presupuesto_item, 
            nu_personas: it.nu_pax, 
            nu_servicios: it.nu_servicios,
            de_proveedor: it.de_proveedor,
            fe_detalle_proveedor: it.fe_inicio,
            fe_detallefinal_proveedor: it.fe_fin,
            mo_unitario_afec: it.mo_unitario_afec,
            mo_total_afec: it.mo_total_afec,
            mo_unitario_inafec: it.mo_unitario_inafec,
            mo_total_inafec: it.mo_total_inafec,
            mo_igv: it.mo_igv,
            mo_tarifa_total: it.mo_tarifa_total,
            mo_fee: it.mo_fee,
            mo_igv_fee: it.mo_igv_fee,
            mo_tot_fee: it.mo_tot_fee,
            mo_total: it.mo_total,
            id_item_raiz: Number(it.id_item_raiz) || Number(it.id_presupuesto_item),
            tp_movimiento: 'O'
        }));
        seleccionados.push(...marked);
    });
    Swal.fire({
      title: '¿Confirmar Presupuesto?',
      text: `Se vincularán ${seleccionados.length} ítems al presupuesto oficial.`,
      icon: 'question',
      showCancelButton: true,
      confirmButtonText: 'Sí, Generar',
      confirmButtonColor: '#28a745'
    }).then(result => {
      if (result.isConfirmed) {
        this.eventosService.guardarPresupuestoCompleto({ 
            id_evento: this.idEvento, 
            items: seleccionados,
            de_nombre_opcion: 'Presupuesto desde Pool' 
        }).subscribe(() => {
            Swal.fire('¡Éxito!', 'Presupuesto generado correctamente.', 'success');
            this.router.navigate(['/eventos', this.idEvento]);
        });
      }
    });
  }

  eliminarGrupoCompleto(bloque: any) {
    Swal.fire({ title: '¿Eliminar?', text: 'Se borrará el bloque.', icon: 'warning', showCancelButton: true }).then(r => {
        if (r.isConfirmed && bloque.id_grupo) {
            this.eventosService.eliminarBloquePool(this.idEvento, bloque.id_grupo, bloque.id_subgrupo).subscribe(() => {
                this.poolGrupos = this.poolGrupos.filter(b => b !== bloque);
                this.cdr.detectChanges();
            });
        } else if (r.isConfirmed) {
            this.poolGrupos = this.poolGrupos.filter(b => b !== bloque);
        }
    });
  }

  sumarTodoElPool(): number {
    let totalItems = 0;
    let totalPonentes = 0;
    this.poolGrupos.forEach(g => {
        g.items.forEach((i: any) => {
            totalItems += (parseFloat(i.mo_total) || 0);
        });
    });
    this.poolPonentes.forEach(p => {
        totalPonentes += (parseFloat(p.mo_total) || 0);
    });
    return this.round(totalItems + totalPonentes);
  }

  marcarCambio(bloque: any) {
    if (bloque.isSaved) {
      bloque.isSaved = false;
      this.cdr.detectChanges();
    }
  }

  async guardarTodoPromesa(): Promise<void> {
    if (!this.idPresupuestoActivo) return Promise.resolve();
    const todosLosItems = this.recolectarTodosLosItems();
    return new Promise((resolve, reject) => {
      this.eventosService.guardarPresupuestoCompleto({
        id_evento: this.idEvento,
        id_presupuesto: this.idPresupuestoActivo,
        items: todosLosItems,
        de_nombre_opcion: this.nombreOpcionInput
      }).subscribe({
        next: () => {
          this.poolGrupos.forEach(b => b.isSaved = true);
          resolve();
        },
        error: (err) => reject(err)
      });
    });
  }

    async generarOpcionCompleta(): Promise<boolean> {
        // 1. Verificación básica
        if (!this.idPresupuestoActivo) return true;

        // 2. Extraer datos necesarios (Items y Usuario logueado)
        const todosLosItems = this.recolectarTodosLosItems();
        const usuarioActual = this.authService.usuario; // Obtenemos el usuario del AuthService

        return new Promise((resolve) => {
            // 3. Preparar el payload con los datos de auditoría
            const payload = {
                id_evento: this.idEvento,
                id_presupuesto: this.idPresupuestoActivo,
                items: todosLosItems,
                de_nombre_opcion: this.nombreOpcionInput,
                parametros: this.variablesGlobales,
                // Agregamos los 4 campos de identificación del usuario
                co_cia_u: usuarioActual.co_cia,
                co_tip_u: usuarioActual.co_tip_maestro,
                co_maestro_u: usuarioActual.co_maestro,
                co_solic_u: usuarioActual.co_solicitante
            };

            // 4. Llamada al servicio para guardar cabecera, items y parámetros
            this.eventosService.guardarPresupuestoCompleto(payload).subscribe({
                next: () => {
                    // 5. Si la primera parte tiene éxito, guardamos los PONENTES
                    this.eventosService.guardarPonentes(this.idPresupuestoActivo!, this.poolPonentes).subscribe({
                        next: () => {
                            // Marcamos los bloques locales como guardados (quitar badge "Pendiente")
                            this.poolGrupos.forEach(bloque => bloque.isSaved = true);
                            
                            // Refrescamos toda la vista para asegurar sincronía con BD
                            this.cargarTodo(); 
                            
                            Swal.fire({
                                icon: 'success',
                                title: 'Guardado Correctamente',
                                text: 'El presupuesto, los ponentes y las variables han sido actualizados.',
                                timer: 2000,
                                showConfirmButton: false
                            });
                            resolve(true);
                        },
                        error: (err) => {
                            console.error("Error al guardar ponentes:", err);
                            Swal.fire('Error Parcial', 'Se guardó el presupuesto pero hubo un error con los ponentes.', 'warning');
                            resolve(false);
                        }
                    });
                },
                error: (err) => {
                    console.error("Error crítico al guardar presupuesto:", err);
                    Swal.fire('Error', 'No se pudo guardar la información en el servidor.', 'error');
                    resolve(false);
                }
            });
        });
    }

  eliminarOpcionEspecifica(op: any) {
    Swal.fire({
        title: '¿Eliminar esta opción?',
        text: `Se borrará permanentemente "${op.de_nombre_opcion}"`,
        icon: 'warning',
        showCancelButton: true,
        confirmButtonColor: '#d33',
        confirmButtonText: 'Sí, eliminar',
        cancelButtonText: 'Cancelar'
    }).then((result) => {
        if (result.isConfirmed) {
            this.eventosService.deletePresupuesto(op.id_presupuesto).subscribe(() => {
                if (this.idPresupuestoActivo === op.id_presupuesto) {
                    this.idPresupuestoActivo = null;
                }
                this.cargarTodo();
                this.mostrarToast('Opción eliminada', 'info');
            });
        }
    });
  }

  eliminarGrupoCompletoJerarquia(grupo: any) {
    Swal.fire({
        title: '¿ELIMINAR TODO EL GRUPO?',
        text: `Se borrarán todas las versiones y opciones dentro de "${grupo.nombre}". Esta acción es irreversible.`,
        icon: 'error',
        showCancelButton: true,
        confirmButtonColor: '#d33',
        confirmButtonText: 'SÍ, ELIMINAR TODO',
        cancelButtonText: 'Cancelar'
    }).then((result) => {
        if (result.isConfirmed) {
            Swal.fire({ title: 'Eliminando grupo...', didOpen: () => Swal.showLoading() });
            
            // Creamos un arreglo de peticiones de borrado para todas las opciones del grupo
            const borrarPeticiones = grupo.opciones.map((op: any) => 
                this.eventosService.deletePresupuesto(op.id_presupuesto)
            );

            // Ejecutamos todas las peticiones y al finalizar recargamos
            forkJoin(borrarPeticiones).subscribe({
                next: () => {
                    this.idPresupuestoActivo = null;
                    this.grupoSeleccionadoNombre = '';
                    this.cargarTodo();
                    Swal.fire('Eliminado', 'El grupo y sus opciones han sido borrados.', 'success');
                },
                error: () => Swal.fire('Error', 'No se pudieron borrar algunas opciones.', 'error')
            });
        }
    });
  }

  /*esModoLectura(): boolean {
    if (!this.idPresupuestoActivo) return false;
    const opActual = this.opcionesPresupuesto.find(o => o.id_presupuesto === this.idPresupuestoActivo);
    const existeAlgunaAprobada = this.opcionesPresupuesto.some(o => o.co_estado === 'A');
    return existeAlgunaAprobada && opActual?.co_estado !== 'A';
  }*/

  esModoLectura(): boolean {
    if (!this.idPresupuestoActivo) return false;
    const opActual = this.opcionesPresupuesto.find((o: any) => o.id_presupuesto === this.idPresupuestoActivo);
    if (!opActual || opActual.nu_version === 99) return true;
    if (opActual.co_estado === 'A') return false;
    const nombreGrupoActual = opActual.de_nombre_opcion.includes(' - ') 
        ? opActual.de_nombre_opcion.split(' - ')[0].trim() 
        : opActual.de_nombre_opcion.trim();
    const opcionesDelMismoGrupo = this.opcionesPresupuesto.filter((o: any) => {
        const gName = o.de_nombre_opcion.includes(' - ') 
            ? o.de_nombre_opcion.split(' - ')[0].trim() 
            : o.de_nombre_opcion.trim();
        return gName === nombreGrupoActual;
    });
    const tieneAprobadaEnEsteGrupo = opcionesDelMismoGrupo.some((o: any) => o.co_estado === 'A');
    if (tieneAprobadaEnEsteGrupo) return true;
    return false;
  }

  grupoActualTieneAprobada(): boolean {
      const grupo = this.gruposJerarquia.find(g => g.nombre === this.grupoSeleccionadoNombre);
      return grupo ? grupo.tieneAprobada : false;
  }

  bloqueTieneItemsAgregables(bloque: any): boolean {
    return bloque.items.some((it: any) => it.nu_pax_agregar > 0 || it.tp_movimiento === 'P');
  }

  esLaAprobada(): boolean {
    const opActual = this.opcionesPresupuesto.find(o => o.id_presupuesto === this.idPresupuestoActivo);
    return opActual?.co_estado === 'A';
  }

  aprobarOpcionActual() {
    if (!this.idPresupuestoActivo) return;

    // 1. VALIDACIÓN DE CAMBIOS SIN GUARDAR (Igual que el HostListener)
    const hayCambiosSinGuardar = this.poolGrupos.some((bloque: any) => !bloque.isSaved);

    if (hayCambiosSinGuardar) {
        Swal.fire({
            title: '¡Atención!',
            text: 'Tienes cambios pendientes en la tabla. Debes hacer clic en "GUARDAR TODO" antes de poder aprobar esta opción.',
            icon: 'warning',
            confirmButtonColor: '#0d6efd',
            confirmButtonText: 'Entendido'
        });
        return;
    }

    // 2. LÓGICA DE APROBACIÓN (Si todo está guardado)
    Swal.fire({
        title: '¿Aprobar esta Opción?',
        text: "Esta se convertirá en la opción oficial (editable), las demás serán historial.",
        icon: 'warning',
        showCancelButton: true,
        confirmButtonColor: '#28a745',
        cancelButtonColor: '#d33',
        confirmButtonText: 'Sí, Aprobar',
        cancelButtonText: 'Cancelar'
    }).then((result) => {
        if (result.isConfirmed) {
            Swal.fire({ title: 'Aprobando...', allowOutsideClick: false, didOpen: () => Swal.showLoading() });
            
            this.eventosService.aprobarPresupuesto(this.idPresupuestoActivo!).subscribe({
                next: () => {
                    // Limpiamos el estado de edición local por seguridad
                    this.poolGrupos.forEach(b => b.isSaved = true);
                    
                    this.cargarTodo(); // Recargamos para refrescar los estados 'A' y 'P'
                    Swal.fire('¡Éxito!', 'Esta opción es ahora el presupuesto oficial.', 'success');
                },
                error: (err) => {
                    Swal.fire('Error', 'No se pudo aprobar la opción: ' + err.message, 'error');
                }
            });
        }
    });
  }

  haySeleccionados(): boolean {
    const hayItems = this.poolGrupos.some(g => g.items.some((i: any) => i.selected));
    const hayPonentes = this.poolPonentes.some(p => p.selected);
    return hayItems || hayPonentes;
  }

  formatearNroFactura(num: number | string): string {
    return num.toString().padStart(8, '0');
  }

  abrirModalEmail() {
    this.emailDestinatario = '';
    this.isModalEmailOpen = true;
  }

  abrirModalOrden() {
    const seleccionados: any[] = [];
    const idsRaicesSet = new Set<number>();

    // 1. Recopilar ítems marcados con checkbox que tengan saldo por agregar o sean penalidades
    this.poolGrupos.forEach(g => {
        g.items.filter((i: any) => i.selected).forEach((it: any) => {
            if (it.nu_pax_agregar > 0 || it.tp_movimiento === 'P') {
                seleccionados.push(it);
                const r = Number(it.id_item_raiz) || Number(it.id_presupuesto_item);
                if (r) {
                    idsRaicesSet.add(r);
                }
            }
        });
    });

    // 2. Validación: Debe existir al menos un ítem seleccionado
    if (seleccionados.length === 0) {
        Swal.fire('Atención', 'No hay registros con cantidad en "Agr." para procesar.', 'warning');
        return;
    }

    // 3. Reiniciar contenedores de documentos
    this.documentosDeItemsSeleccionados = [];
    this.cargandoDocumentosOrden = true;

    Swal.fire({ 
        title: 'Cargando datos de la orden...', 
        allowOutsideClick: false, 
        didOpen: () => Swal.showLoading() 
    });

    const idsRaicesArray = Array.from(idsRaicesSet);

    // 4. Preparar peticiones concurrentes (Correlativos + Documentos de cada ítem)
    const peticionesDoc = idsRaicesArray.map(idR => this.eventosService.getItemDocuments(idR));

    // Si no hay ítems con idRaiz o no hay peticiones de docs, usamos un arreglo vacío por defecto
    const docsObservable = peticionesDoc.length > 0 ? forkJoin(peticionesDoc) : null;

    this.eventosService.getCorrelativosSugeridos().subscribe({
        next: (res) => {
            // Asignación de correlativos y fechas iniciales
            this.formOrden.orden_pago = this.formatearOchoDigitos(res.orden + 1);
            this.formOrden.factura = this.evento?.de_invoice || '';
            this.formOrden.fecha = new Date().toISOString().split('T')[0];
            this.warningOrden = '';
            this.warningFactura = '';

            // Validar duplicado si ya cuenta con factura/invoice
            if (this.formOrden.factura) {
                this.verificarDuplicado('FACTURA');
            }

            // 5. Cargar los documentos de los ítems seleccionados
            if (docsObservable) {
                docsObservable.subscribe({
                    next: (resultados: any[][]) => {
                        const docsTotales: any[] = [];
                        const nombresUnicos = new Set<string>();

                        resultados.forEach((listaDocs, index) => {
                            const idR = idsRaicesArray[index];
                            const itemMatch = seleccionados.find(s => (s.id_item_raiz || s.id_presupuesto_item) === idR);
                            const etiquetaServicio = itemMatch ? (itemMatch.de_serv || 'SERVICIO') : 'SERVICIO';

                            if (listaDocs && listaDocs.length > 0) {
                                listaDocs.forEach(d => {
                                    const nombreArchivo = d.name || d.nombre_archivo;
                                    // Evitamos mostrar el mismo archivo duplicado en la lista
                                    const claveUnica = `${idR}_${nombreArchivo}`;
                                    if (!nombresUnicos.has(claveUnica)) {
                                        nombresUnicos.add(claveUnica);
                                        docsTotales.push({
                                            ...d,
                                            name: nombreArchivo,
                                            origen_servicio: etiquetaServicio,
                                            id_item_raiz: idR
                                        });
                                    }
                                });
                            }
                        });

                        this.documentosDeItemsSeleccionados = docsTotales;
                        this.cargandoDocumentosOrden = false;
                        Swal.close();
                        this.isModalOrdenOpen = true;
                        this.cdr.detectChanges();
                    },
                    error: (errDocs) => {
                        console.error("⚠️ Error consultando documentos de los ítems:", errDocs);
                        this.cargandoDocumentosOrden = false;
                        Swal.close();
                        this.isModalOrdenOpen = true;
                        this.cdr.detectChanges();
                    }
                });
            } else {
                this.cargandoDocumentosOrden = false;
                Swal.close();
                this.isModalOrdenOpen = true;
                this.cdr.detectChanges();
            }
        },
        error: (err) => {
            Swal.close();
            console.error("❌ Error al obtener correlativos sugeridos:", err);
            this.formOrden.factura = this.evento?.de_invoice || '';
            this.formOrden.fecha = new Date().toISOString().split('T')[0];
            this.cargandoDocumentosOrden = false;
            this.isModalOrdenOpen = true;
            this.cdr.detectChanges();
        }
    });
  }

  verificarDuplicado(tipo: 'ORDEN' | 'FACTURA') {
    let valor = tipo === 'ORDEN' ? this.formOrden.orden_pago : this.formOrden.factura;
    if (!valor) return;
    valor = this.formatearOchoDigitos(valor);
    if (tipo === 'ORDEN') this.formOrden.orden_pago = valor;
    else this.formOrden.factura = valor;
    this.eventosService.validarDuplicado(tipo, valor).subscribe(res => {
      if (res.existe) {
        if (tipo === 'ORDEN') {
          this.warningOrden = 'Esta Orden ya existe.';
          const nuevoVal = this.formatearOchoDigitos(Number(valor) + 1);
          this.formOrden.orden_pago = nuevoVal;
          this.verificarDuplicado('ORDEN'); 
        } else {
          this.warningFactura = 'Esta Factura ya existe.';
          const nuevoVal = this.formatearOchoDigitos(Number(valor) + 1);
          this.formOrden.factura = nuevoVal;
          this.verificarDuplicado('FACTURA');
        }
      } else {
        if (tipo === 'ORDEN') this.warningOrden = '';
        else this.warningFactura = '';
      }
    });
  }

    generarOrdenFinal() {
        // 1. Validaciones iniciales: Solo Fecha y Orden de Pago son obligatorios ahora
        if (!this.formOrden.orden_pago || !this.formOrden.fecha) {
            Swal.fire('Error', 'Debe ingresar al menos la Fecha de la orden.', 'error');
            return;
        }

        // El Invoice es opcional, lo formateamos solo si existe
        const facturaFormateada = this.formOrden.factura 
            ? this.formOrden.factura.toString().padStart(8, '0') 
            : '';
        this.formOrden.factura = facturaFormateada;

        Swal.fire({ title: 'Validando datos...', allowOutsideClick: false, didOpen: () => Swal.showLoading() });

        // 2. Verificación de duplicados dinámica (Solo valida Invoice si se ingresó uno)
        const validaciones: any = {
            checkOrden: this.eventosService.validarDuplicado('ORDEN', this.formOrden.orden_pago)
        };
        if (facturaFormateada) {
            validaciones.checkFactura = this.eventosService.validarDuplicado('FACTURA', facturaFormateada);
        }

        forkJoin(validaciones).subscribe({
            next: (res: any) => {
                if (res.checkOrden.existe || (res.checkFactura && res.checkFactura.existe)) {
                    let msg = '';
                    if (res.checkOrden.existe) {
                        msg += `El N° de Orden ${this.formOrden.orden_pago} ya existe. `;
                        this.warningOrden = 'Número de orden ya registrado.';
                    }
                    if (res.checkFactura && res.checkFactura.existe) {
                        msg += `El N° de Factura ${facturaFormateada} ya existe. `;
                        this.warningFactura = 'Número de factura ya registrado.';
                    }
                    Swal.fire('Correlativo Duplicado', msg + 'Por favor verifique los datos.', 'warning');
                    return;
                }

                // 3. Recopilación y Cálculo Proporcional de Items (Lógica de Negocio Original)
                const itemsDelta: any[] = [];
                this.poolGrupos.forEach(bloque => {
                    bloque.items.filter((i: any) => i.selected).forEach((it: any) => {
                        const cantidadIncremento = parseFloat(it.nu_pax_agregar) || 0;
                        if (cantidadIncremento > 0 || it.tp_movimiento === 'P') {
                            const s = parseFloat(it.nu_servicios) || 1;
                            const paxTotalesOriginales = parseFloat(it.nu_pax_total) || 1;
                            const ratio = it.tp_movimiento === 'P' ? 1 : (cantidadIncremento / paxTotalesOriginales);
                            
                            const afec = this.round((parseFloat(it.mo_unitario_afec) || 0) * cantidadIncremento * s);
                            const inaf = this.round((parseFloat(it.mo_unitario_inafec) || 0) * cantidadIncremento * s);
                            const igvS = it.isIgvManual
                                ? this.round((parseFloat(it.mo_igv) || 0) * ratio)
                                : this.round(afec * 0.18);
                            const otrosProporcional = this.round((parseFloat(it.mo_otros) || 0) * ratio);
                            const servicioProporcional = this.round((parseFloat(it.mo_servicio) || 0) * ratio);
                            
                            const tar = this.round(afec + inaf + igvS + otrosProporcional);

                            let fee = 0;
                            if (it.selectedFeeObject) {
                                const f = it.selectedFeeObject;
                                fee = f.esPorcentaje ? this.round(tar * f.valor) : this.round(f.valor * cantidadIncremento * s);
                            } else {
                                const feeBaseExistente = parseFloat(it.mo_fee) || 0;
                                fee = this.round((feeBaseExistente / paxTotalesOriginales) * cantidadIncremento);
                            }

                            const igvFee = this.round(fee * 0.18);
                            const totFee = this.round(fee + igvFee);

                            itemsDelta.push({
                                ...it,
                                nu_personas: cantidadIncremento, 
                                id_item_raiz: Number(it.id_item_raiz) || Number(it.id_presupuesto_item),
                                mo_total_afec: afec,
                                mo_total_inafec: inaf,
                                mo_igv: igvS,
                                mo_otros: otrosProporcional,
                                mo_servicio: servicioProporcional,
                                mo_tarifa_total: tar,
                                mo_fee: fee,
                                mo_igv_fee: igvFee,
                                mo_tot_fee: totFee,
                                mo_total: this.round(tar + totFee + servicioProporcional),
                                tp_movimiento: it.tp_movimiento || 'O'
                            });
                        }
                    });
                });

                // 4. Agregar Ponentes Seleccionados (Lógica Original)
                this.poolPonentes.filter(p => p.selected).forEach(p => {
                    itemsDelta.push({
                        de_serv: 'PONENCIA: ' + p.de_nombre,
                        de_proveedor: 'PONENTE DOC: ' + p.nu_documento,
                        nu_personas: p.nu_personas,
                        nu_servicios: p.nu_serv_dias,
                        mo_total_afec: p.mo_retenciones,
                        mo_total_inafec: 0,
                        mo_igv: p.mo_igv_refacturacion,
                        mo_otros: 0,
                        mo_servicio: 0,
                        mo_total: p.mo_total,
                        tp_movimiento: 'O',
                        id_item_raiz: 999000 + (Math.floor(Math.random() * 1000))
                    });
                });

                if (itemsDelta.length === 0) {
                    Swal.fire('Atención', 'No hay registros seleccionados para procesar.', 'warning');
                    return;
                }

                // 5. Preparación de datos de Usuario (Auditoría) y envío
                const user = this.authService.usuario;
                Swal.fire({ title: 'Generando Orden de Pago...', allowOutsideClick: false, didOpen: () => Swal.showLoading() });

                const payload = { 
                    id_evento: this.idEvento, 
                    items: itemsDelta, 
                    co_cia_u: user.co_cia,
                    co_tip_u: user.co_tip_maestro,
                    co_maestro_u: user.co_maestro,
                    co_solic_u: user.co_solicitante,
                    metadata: {
                        orden_pago: this.formatearOchoDigitos(this.formOrden.orden_pago),
                        fecha: this.formOrden.fecha,
                        factura: this.formOrden.factura, 
                        orden_cliente: this.formOrden.orden_cliente,
                        observaciones: this.formOrden.observaciones || ''
                    }
                };

                // 6. Ejecución del Guardado y Subida de Adjuntos
                this.eventosService.generarOrdenPago(payload).subscribe({
                    next: (res: any) => {
                        const newIdPresupuesto = res.id_presupuesto;

                        // --- NUEVA LÓGICA: SUBIR MÚLTIPLES ARCHIVOS ---
                        if (this.formOrden.archivos && this.formOrden.archivos.length > 0) {
                            // Creamos un array de peticiones de subida
                            const peticionesSubida = this.formOrden.archivos.map(file => {
                                const formData = new FormData();
                                formData.append('documento', file);
                                return this.eventosService.uploadOrdenDocumento(formData, newIdPresupuesto, this.idEvento);
                            });

                            // Ejecutamos todas las subidas en paralelo y esperamos a que terminen
                            forkJoin(peticionesSubida).subscribe({
                                next: () => {
                                    this.finalizarProcesoExitoso();
                                },
                                error: (err) => {
                                    console.error("Error en subida de adjuntos:", err);
                                    Swal.fire('Orden generada', 'La orden se creó pero hubo errores al subir los documentos.', 'warning');
                                    this.finalizarProcesoExitoso();
                                }
                            });
                        } else {
                            this.finalizarProcesoExitoso();
                        }
                    },
                    error: (err) => {
                        console.error(err);
                        Swal.fire('Error', 'Hubo un problema al comunicar con el servidor: ' + err.message, 'error');
                    }
                });
            },
            error: (err) => {
                Swal.fire('Error', 'No se pudo conectar con el servidor para validar los datos.', 'error');
            }
        });
    }

    private finalizarProcesoExitoso() {
        this.isModalOrdenOpen = false;
        // Resetear el formulario de la orden
        this.formOrden = { 
            orden_pago: '', 
            fecha: '', 
            factura: '', 
            orden_cliente: '', 
            observaciones: '',
            archivos: [],
            nombreArchivo: ''
        };
        this.warningOrden = '';
        this.warningFactura = '';
        this.cargarTodo(); 
        Swal.fire({
            icon: 'success',
            title: '¡Éxito!',
            text: 'La orden de pago ha sido generada correctamente.',
            timer: 2000,
            showConfirmButton: false
        });
    }

    procesarArchivos(files: FileList | File[]) {
        const allowedExtensions = ['pdf', 'jpg', 'jpeg', 'png'];
        
        for (let i = 0; i < files.length; i++) {
            const file = files[i];
            const fileExtension = file.name.split('.').pop()?.toLowerCase();
            
            if (fileExtension && allowedExtensions.includes(fileExtension)) {
                // Evitar duplicados por nombre y tamaño
                const existe = this.formOrden.archivos.some(f => f.name === file.name && f.size === file.size);
                if (!existe) {
                    this.formOrden.archivos.push(file);
                }
            } else {
                this.mostrarToast(`Archivo "${file.name}" no permitido (Solo PDF, JPG, PNG)`, 'warning');
            }
        }
        this.cdr.detectChanges();
    }

    onArchivoSeleccionado(event: any) {
        const files = event.target.files;
        if (files && files.length > 0) {
            for (let i = 0; i < files.length; i++) {
                this.procesarArchivoSeleccionado(files[i]);
            }
            event.target.value = ''; 
        }
    }

    quitarArchivo(index: number) {
        this.formOrden.archivos.splice(index, 1);
        this.cdr.detectChanges();
    }

  esUnaOrdenActual(): boolean {
    const op = this.opcionesPresupuesto.find(o => o.id_presupuesto === this.idPresupuestoActivo);
    return op?.nu_version === 99;
  }

  /*async procesarEnvioEmail() {
    if (!this.emailDestinatario || !this.emailDestinatario.includes('@')) {
        Swal.fire('Error', 'Ingrese un correo válido', 'error');
        return;
    }

    const itemsConsolidados = this.obtenerTodoLoAprobadoConsolidado();
    if (itemsConsolidados.length === 0) {
        Swal.fire('Error', 'No hay datos aprobados para enviar.', 'error');
        return;
    }

    this.isModalEmailOpen = false;
    Swal.fire({ title: 'Generando Consolidado y Enviando...', allowOutsideClick: false, didOpen: () => Swal.showLoading() });

    try {
        const dataVirtual = { detallePresupuesto: itemsConsolidados };
        const workbook = await this.crearLibroExcelOficial(dataVirtual);
        const buffer = await workbook.xlsx.writeBuffer();
        const base64File = btoa(new Uint8Array(buffer).reduce((data, byte) => data + String.fromCharCode(byte), ''));
        
        this.eventosService.enviarPresupuestoPorEmail({
            emailDestino: this.emailDestinatario,
            nombreArchivo: `Consolidado_Aprobado_${this.evento.de_nombre_evento}.xlsx`,
            base64File: base64File,
            nombreEvento: "[CONSOLIDADO] " + this.evento.de_nombre_evento
        }).subscribe({
            next: () => {
                Swal.fire('¡Enviado!', 'El consolidado de todas las opciones aprobadas ha sido enviado.', 'success');
                this.emailDestinatario = '';
            },
            error: (err) => Swal.fire('Error', 'No se pudo enviar el correo.', 'error')
        });
    } catch (error) {
        Swal.fire('Error', 'Error al generar el documento.', 'error');
    }
  }*/

  async procesarEnvioEmail() {
    if (!this.emailDestinatario || !this.emailDestinatario.includes('@')) {
        Swal.fire('Error', 'Ingrese un correo válido', 'error');
        return;
    }

    if (!this.idPresupuestoActivo) {
        Swal.fire('Error', 'No hay una opción seleccionada para enviar.', 'error');
        return;
    }

    // 1. OBTENER DATOS DE LA OPCIÓN ACTUAL
    const itemsActuales = this.recolectarTodosLosItems();
    const opActual = this.opcionesPresupuesto.find(o => o.id_presupuesto === this.idPresupuestoActivo);

    if (itemsActuales.length === 0) {
        Swal.fire('Error', 'La opción actual no tiene ítems para enviar.', 'error');
        return;
    }

    this.isModalEmailOpen = false;
    Swal.fire({ 
        title: 'Generando Excel y Enviando...', 
        allowOutsideClick: false, 
        didOpen: () => Swal.showLoading() 
    });

    try {
        // 2. PREPARAR DATA PARA EL MOTOR DE EXCEL
        const dataParaExcel = { 
            titulo: `PRESUPUESTO: ${opActual?.de_nombre_opcion || 'OPCIÓN ACTUAL'}`,
            detallePresupuesto: itemsActuales 
        };

        // 3. GENERAR EL BUFFER DEL EXCEL (Detecta si es formato Servicio o Estándar automáticamente)
        //const workbook = await this.crearLibroExcelOficial(dataParaExcel);
        const workbook = await this.crearLibroExcelOficial(dataParaExcel, false);
        const buffer = await workbook.xlsx.writeBuffer();
        
        // Convertir a Base64
        const base64File = btoa(
            new Uint8Array(buffer).reduce((data, byte) => data + String.fromCharCode(byte), '')
        );
        
        // 4. ENVIAR AL SERVICIO
        this.eventosService.enviarPresupuestoPorEmail({
            emailDestino: this.emailDestinatario,
            nombreArchivo: `Presupuesto_${this.evento.de_nombre_evento}_${opActual?.de_nombre_opcion}.xlsx`.replace(/ /g, '_'),
            base64File: base64File,
            //nombreEvento: `${this.evento.de_nombre_evento} - ${opActual?.de_nombre_opcion}`
            nombreEvento: `${this.evento.de_nombre_evento}`
        }).subscribe({
            next: () => {
                Swal.fire('¡Enviado!', `La opción "${opActual?.de_nombre_opcion}" ha sido enviada a ${this.emailDestinatario}`, 'success');
                this.emailDestinatario = '';
            },
            error: (err) => Swal.fire('Error', 'No se pudo enviar el correo electrónico.', 'error')
        });
    } catch (error) {
        console.error(error);
        Swal.fire('Error', 'Error crítico al generar el documento.', 'error');
    }
  }

  /*private async crearLibroExcelOficial(presu: any): Promise<ExcelJS.Workbook> {
    const items = presu.detallePresupuesto || [];
    const sumaTotalFee = items.reduce((acc: number, it: any) => acc + (parseFloat(it.mo_tot_fee) || 0), 0);
    const sumaTotalServicio = items.reduce((acc: number, it: any) => acc + (parseFloat(it.mo_servicio) || 0), 0);
    if (sumaTotalFee === 0 && sumaTotalServicio > 0) {
        return this.generarExcelFormatoServicio(presu);
    } else {
        return this.generarExcelFormatoEstandar(presu);
    }
  }*/
    private async crearLibroExcelOficial(presu: any, esParaEmail: boolean = false): Promise<ExcelJS.Workbook> {
        const items = presu.detallePresupuesto || [];
        const sumaTotalFee = items.reduce((acc: number, it: any) => acc + (parseFloat(it.mo_tot_fee) || 0), 0);
        const sumaTotalServicio = items.reduce((acc: number, it: any) => acc + (parseFloat(it.mo_servicio) || 0), 0);
        
        if (sumaTotalFee === 0 && sumaTotalServicio > 0) {
            return this.generarExcelFormatoServicio(presu, esParaEmail);
        } else {
            return this.generarExcelFormatoEstandar(presu, esParaEmail);
        }
    }

    private async generarExcelFormatoEstandar(presu: any, esParaEmail: boolean = false): Promise<ExcelJS.Workbook> {
        const workbook = new ExcelJS.Workbook();
        const worksheet = workbook.addWorksheet('Reporte');
        
        const borderThin = { top: { style: 'thin' }, left: { style: 'thin' }, bottom: { style: 'thin' }, right: { style: 'thin' } } as ExcelJS.Borders;
        const styleCenter = { vertical: 'middle', horizontal: 'center', wrapText: true } as ExcelJS.Alignment;
        const styleRight = { vertical: 'middle', horizontal: 'right' } as ExcelJS.Alignment;
        
        const fillDarkBlue = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF001d3d' } } as ExcelJS.Fill;
        const fillGrey = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8F9FA' } } as ExcelJS.Fill;
        
        // COLORES SOLICITADOS RGB
        const fillCelesteHeader = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFBDE0FE' } } as ExcelJS.Fill; // 189, 224, 254
        const fillNetos = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFA2D668' } } as ExcelJS.Fill;        // 162, 214, 104
        const fillServicioArea = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFABF8F' } } as ExcelJS.Fill; // 250, 191, 143
        const fillTotalCell = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF48CAE4' } } as ExcelJS.Fill;    // 72, 202, 228
        const fillTotalesGris = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFD9D9D9' } } as ExcelJS.Fill;  // 217, 217, 217

        worksheet.columns = [
            { width: 18 }, { width: 15 }, { width: 15 }, { width: 45 }, // A-D
            { width: 12 }, { width: 12 }, { width: 12 }, { width: 12 }, { width: 12 }, { width: 12 }, { width: 12 }, // E-K (VALORES NETOS)
            { width: 12 }, { width: 12 }, { width: 12 }, // L-N (VALOR DEL SERVICIO)
            { width: 15 } // O (TOTAL)
        ];

        // 1. TÍTULO PRINCIPAL
        worksheet.mergeCells('A1:O1');
        const tCell = worksheet.getCell('A1');
        tCell.value = presu.titulo;
        tCell.fill = fillDarkBlue; tCell.font = { color: { argb: 'FFFFFFFF' }, bold: true, size: 14 };
        tCell.alignment = styleCenter;

        // 2. FICHA DE DATOS
        const fichaData = [
            { l1: 'Cliente:', v1: this.evento.de_maestro_cl || this.evento.co_cliente, l2: 'Proveedor:', v2: this.evento.de_proveedor },
            { l1: 'Número de Pax:', v1: this.evento.nu_pax, l2: 'Evento:', v2: this.evento.de_nombre_evento },
            { l1: 'Invoice:', v1: this.evento.de_invoice || '-', l2: 'Fecha Reporte:', v2: new Date().toLocaleDateString() }
        ];
        fichaData.forEach((f, i) => {
            const rowIdx = i + 2;
            const row = worksheet.getRow(rowIdx);
            row.getCell(1).value = f.l1; 
            row.getCell(2).value = f.v1; 
            row.getCell(10).value = f.l2; 
            row.getCell(11).value = f.v2; 
            worksheet.mergeCells(`B${rowIdx}:I${rowIdx}`);
            worksheet.mergeCells(`K${rowIdx}:O${rowIdx}`);
            row.eachCell((c: any) => { 
                c.border = borderThin; c.font = { size: 9 }; 
                if(c.address.includes('A') || c.address.includes('J')) { c.fill = fillGrey; c.font = { bold: true }; } 
            });
        });

        // 3. CABECERA DE TABLA
        worksheet.addRow([]);
        const r7 = worksheet.getRow(7);
        ['Tipo', 'Número de Pax', 'Número de Servicios', 'Detalle del Servicio / Fechas'].forEach((h, i) => { 
            const cell = r7.getCell(i+1);
            cell.value = h;
            cell.fill = fillCelesteHeader;
        });
        worksheet.mergeCells('A7:A8'); worksheet.mergeCells('B7:B8'); worksheet.mergeCells('C7:C8'); worksheet.mergeCells('D7:D8'); 
        
        // VALORES NETOS (E a K)
        worksheet.mergeCells('E7:K7'); 
        const cellNetosH = r7.getCell(5);
        cellNetosH.value = 'VALORES NETOS';
        cellNetosH.fill = fillNetos;

        // VALOR DEL SERVICIO (L a N)
        worksheet.mergeCells('L7:N7'); 
        const cellServH = r7.getCell(12);
        cellServH.value = 'VALOR DEL SERVICIO';
        cellServH.fill = fillServicioArea;

        // TOTAL (O)
        worksheet.mergeCells('O7:O8'); 
        const cellTotalH = r7.getCell(15);
        cellTotalH.value = 'TOTAL';
        cellTotalH.fill = fillTotalCell;

        const r8 = worksheet.getRow(8);
        const subL = { 
            5: 'U. Neto Afec.', 6: 'T. Neto Afec.', 7: 'U. Neto Inaf.', 8: 'T. Neto Inaf.', 9: 'IGV 18%', 
            10: 'Otros', // POSICIÓN CORREGIDA: Columna J (Índice 10)
            11: 'Tarifa Total', 
            12: 'FEE Base', 13: 'IGV Fee', 14: 'Total Fee' 
        };
        Object.entries(subL).forEach(([c, v]) => { 
            const cell = r8.getCell(Number(c));
            cell.value = v;
            if (Number(c) <= 11) cell.fill = fillNetos;
            else cell.fill = fillServicioArea;
        });

        [7, 8].forEach(n => worksheet.getRow(n).eachCell((c: any) => { 
            c.border = borderThin; c.alignment = styleCenter; c.font = { bold: true, size: 8.5 }; 
        }));

        // 4. DATOS Y ACUMULADORES
        const items = presu.detallePresupuesto || [];
        let gAfec = 0, gInaf = 0, gIgv = 0, gTarifa = 0, gFeeBase = 0, gFeeIgv = 0, gOtros = 0, gFeeTot = 0, gTotal = 0;

        const imprimirFila = (it: any) => {
            let detalleBase = it.de_proveedor || '';
            let rangoFecha = it.fe_rango || this.generarTextoRango(it.fe_detalle_proveedor, it.fe_detallefinal_proveedor);
            let detalleCombinado = rangoFecha ? `${detalleBase}\n${rangoFecha}` : detalleBase;

            const row = worksheet.addRow([
                it.de_serv, it.nu_personas, it.nu_servicios, detalleCombinado, 
                it.mo_unitario_afec, it.mo_total_afec, it.mo_unitario_inafec, it.mo_total_inafec, it.mo_igv, 
                it.mo_otros || 0,
                it.mo_tarifa_total,
                it.mo_fee, it.mo_igv_fee, it.mo_tot_fee, it.mo_total
            ]);

            row.eachCell((c: any, n) => { 
                c.border = borderThin; c.font = { size: 9 }; 
                if(n === 4) c.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };
                else if(n >= 5) { c.numFmt = '#,##0.00'; c.alignment = styleRight; }
                else { c.alignment = styleCenter; }
            });

            gAfec += Number(it.mo_total_afec) || 0; gInaf += Number(it.mo_total_inafec) || 0;
            gIgv += Number(it.mo_igv) || 0; gOtros += Number(it.mo_otros) || 0; gTarifa += Number(it.mo_tarifa_total) || 0;
            gFeeBase += Number(it.mo_fee) || 0; gFeeIgv += Number(it.mo_igv_fee) || 0;
            gFeeTot += Number(it.mo_tot_fee) || 0; gTotal += Number(it.mo_total) || 0;
        };

        // ✅ Agrupación siempre activa tanto para descarga directa como para envío por correo
        const categorias = Array.from(new Set(items.map((it: any) => `${it.de_grupo || 'SIN GRUPO'} > ${it.de_subgrupo || 'GENERAL'}`)));
        categorias.forEach(cat => {
            const gRow = worksheet.addRow([cat]);
            worksheet.mergeCells(`A${gRow.number}:O${gRow.number}`);
            gRow.getCell(1).font = { bold: true, size: 9 }; 
            gRow.getCell(1).fill = fillGrey; 
            gRow.getCell(1).border = borderThin;
            items.filter((it: any) => `${it.de_grupo || 'SIN GRUPO'} > ${it.de_subgrupo || 'GENERAL'}` === cat)
                 .forEach((it: any) => imprimirFila(it));
        });

        // 5. FILA TOTALES GENERALES
        const totalRow = worksheet.addRow(['', '', '', 'TOTALES GENERALES', '', gAfec, '', gInaf, gIgv, gOtros, gTarifa, gFeeBase, gFeeIgv, gFeeTot, gTotal]);
        worksheet.mergeCells(`A${totalRow.number}:C${totalRow.number}`);
        totalRow.eachCell((c: any, n) => {
            c.font = { bold: true, size: 9 }; c.border = borderThin; c.fill = fillTotalesGris;
            if (n >= 5) { c.numFmt = '#,##0.00'; c.alignment = styleRight; }
        });

        // 6. RESUMEN
        worksheet.addRow([]);
        const resData = [
            { label: 'TOTAL INAFECTA', value: gInaf },
            { label: 'TOTAL AFECTA (T. Neto Afec. + FEE)', value: gAfec + gFeeBase },
            { label: 'TOTAL IGV (18%)', value: gIgv + gFeeIgv },
            { label: 'TOTAL GENERAL USD', value: gTotal }
        ];
        resData.forEach((r, idx) => {
            const row = worksheet.addRow(['','','','','','','','','', r.label, '', '', '', '', r.value]);
            worksheet.mergeCells(row.number, 10, row.number, 14);
            const cellL = row.getCell(10); const cellV = row.getCell(15);
            cellL.border = borderThin; cellL.font = { bold: true, size: 9 };
            cellL.fill = (idx === 3) ? fillTotalCell : fillCelesteHeader;
            cellV.numFmt = '#,##0.00'; cellV.border = borderThin; cellV.alignment = styleRight;
            if(idx === 3) cellV.font = { bold: true };
        });

        return workbook;
    }
    /*private async generarExcelFormatoEstandar(presu: any): Promise<ExcelJS.Workbook> {
        const workbook = new ExcelJS.Workbook();
        const worksheet = workbook.addWorksheet('Reporte');
        
        // DEFINICIÓN DE ESTILOS (Blindados para TS)
        const borderThin = { top: { style: 'thin' }, left: { style: 'thin' }, bottom: { style: 'thin' }, right: { style: 'thin' } } as ExcelJS.Borders;
        const styleCenter = { vertical: 'middle', horizontal: 'center', wrapText: true } as ExcelJS.Alignment;
        const styleRight = { vertical: 'middle', horizontal: 'right' } as ExcelJS.Alignment;
        
        const fillDarkBlue = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF001d3d' } } as ExcelJS.Fill;
        const fillGrey = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8F9FA' } } as ExcelJS.Fill;
        const fillHeader = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFBDE0FE' } } as ExcelJS.Fill;
        const fillCianTotal = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF48CAE4' } } as ExcelJS.Fill;

        worksheet.columns = [
            { width: 18 }, { width: 8 }, { width: 8 }, { width: 45 }, { width: 5 }, // A-E
            { width: 12 }, { width: 12 }, { width: 12 }, { width: 12 }, { width: 12 }, // F-J
            { width: 12 }, { width: 12 }, { width: 12 }, { width: 12 }, { width: 15 }  // K-O
        ];

        // 1. TÍTULO PRINCIPAL
        worksheet.mergeCells('A1:O1');
        const tCell = worksheet.getCell('A1');
        tCell.value = presu.titulo;
        tCell.fill = fillDarkBlue; tCell.font = { color: { argb: 'FFFFFFFF' }, bold: true, size: 14 };
        tCell.alignment = styleCenter;

        // 2. FICHA DE DATOS
        const fichaData = [
            { l1: 'Cliente:', v1: this.evento.de_maestro_cl || this.evento.co_cliente, l2: 'Proveedor:', v2: this.evento.de_proveedor },
            { l1: 'Pax:', v1: this.evento.nu_pax, l2: 'Evento:', v2: this.evento.de_nombre_evento },
            { l1: 'Invoice:', v1: this.evento.de_invoice || '-', l2: 'Fecha Reporte:', v2: new Date().toLocaleDateString() }
        ];
        fichaData.forEach((f, i) => {
            const rowIdx = i + 2;
            const row = worksheet.getRow(rowIdx);
            row.getCell(1).value = f.l1; row.getCell(2).value = f.v1;
            row.getCell(10).value = f.l2; row.getCell(12).value = f.v2; 
            worksheet.mergeCells(`B${rowIdx}:I${rowIdx}`);
            worksheet.mergeCells(`L${rowIdx}:O${rowIdx}`);
            row.eachCell((c: any) => { 
                c.border = borderThin; c.font = { size: 9 }; 
                if(c.address.includes('A') || c.address.includes('J')) { c.fill = fillGrey; c.font = { bold: true }; } 
            });
        });

        // 3. CABECERA DE TABLA (FILAS 7 Y 8)
        worksheet.addRow([]);
        const r7 = worksheet.getRow(7);
        ['Tipo', 'Pax', 'Serv', 'Detalle Consolidado / Fechas', ''].forEach((h, i) => { r7.getCell(i+1).value = h; });
        worksheet.mergeCells('A7:A8'); worksheet.mergeCells('B7:B8'); worksheet.mergeCells('C7:C8'); worksheet.mergeCells('D7:E8'); 
        worksheet.mergeCells('F7:K7'); r7.getCell(6).value = 'VALORES NETOS';
        worksheet.mergeCells('L7:N7'); r7.getCell(12).value = 'VALOR DEL SERVICIO';
        worksheet.mergeCells('O7:O8'); r7.getCell(15).value = 'TOTAL';

        const r8 = worksheet.getRow(8);
        const subL = { 6: 'U. Neto Afec.', 7: 'T. Neto Afec.', 8: 'U. Neto Inaf.', 9: 'T. Neto Inaf.', 10: 'IGV 18%', 11: 'Tarifa Total', 12: 'FEE Base', 13: 'IGV Fee', 14: 'Total Fee' };
        Object.entries(subL).forEach(([c, v]) => { r8.getCell(Number(c)).value = v; });
        [7, 8].forEach(n => worksheet.getRow(n).eachCell((c: any) => { 
            c.border = borderThin; c.alignment = styleCenter; c.font = { bold: true, size: 8.5 }; c.fill = fillHeader; 
        }));

        // 4. DATOS Y AGRUPACIÓN
        const items = presu.detallePresupuesto || [];
        const categorias = Array.from(new Set(items.map((it:any) => `${it.de_grupo || 'SIN GRUPO'} > ${it.de_subgrupo || 'GENERAL'}`)));

        let gAfec = 0, gInaf = 0, gIgv = 0, gTotal = 0, gFeeBase = 0;

        categorias.forEach(cat => {
            const itemsGrupo = items.filter((it:any) => `${it.de_grupo || 'SIN GRUPO'} > ${it.de_subgrupo || 'GENERAL'}` === cat);
            const gRow = worksheet.addRow([cat]);
            worksheet.mergeCells(`A${gRow.number}:O${gRow.number}`);
            gRow.getCell(1).font = { bold: true }; gRow.getCell(1).fill = fillGrey; gRow.getCell(1).border = borderThin;

            let sAfec = 0, sInaf = 0, sIgv = 0, sTarifa = 0, sFeeBase = 0, sFeeIgv = 0, sFeeTot = 0, sTotal = 0;

            itemsGrupo.forEach((it: any) => {
                let detalleTexto = it.de_proveedor || '';
                const nombreG = it.origen_opcion ? it.origen_opcion.split(' - ')[0] : 'N/A';
                const statusOP = it.flagOrden || 'NO';
                // En consolidado u órdenes, mostramos el origen y el estado
                if (presu.esConsolidado) {
                    detalleTexto = `[${nombreG}] ${detalleTexto} | ÓRDEN: ${statusOP}`;
                }

                const row = worksheet.addRow([
                    it.de_serv, it.nu_personas, it.nu_servicios, detalleTexto, '', 
                    it.mo_unitario_afec, it.mo_total_afec, it.mo_unitario_inafec, it.mo_total_inafec, it.mo_igv, it.mo_tarifa_total,
                    it.mo_fee, it.mo_igv_fee, it.mo_tot_fee, it.mo_total
                ]);
                worksheet.mergeCells(`D${row.number}:E${row.number}`);
                row.eachCell((c: any, n) => { c.border = borderThin; if(n>=6) { c.numFmt = '#,##0.00'; c.alignment = styleRight; } });

                sAfec += Number(it.mo_total_afec) || 0;
                sInaf += Number(it.mo_total_inafec) || 0;
                sIgv += Number(it.mo_igv) || 0;
                sTarifa += Number(it.mo_tarifa_total) || 0;
                sFeeBase += Number(it.mo_fee) || 0;
                sFeeIgv += Number(it.mo_igv_fee) || 0;
                sFeeTot += Number(it.mo_tot_fee) || 0;
                sTotal += Number(it.mo_total) || 0;
            });

            // FILA DE SUB-TOTAL
            const subRow = worksheet.addRow(['', '', '', `SUB-TOTAL ${cat}`, '', '', sAfec, '', sInaf, sIgv, sTarifa, sFeeBase, sFeeIgv, sFeeTot, sTotal]);
            worksheet.mergeCells(`A${subRow.number}:C${subRow.number}`);
            subRow.eachCell((c: any, n) => {
                c.font = { bold: true, italic: true, size: 8.5 }; c.border = borderThin;
                c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F3F5' } } as ExcelJS.Fill;
                if (n >= 6) { c.numFmt = '#,##0.00'; c.alignment = styleRight; }
            });

            gAfec += sAfec; gInaf += sInaf; gIgv += (sIgv + sFeeIgv); gFeeBase += sFeeBase; gTotal += sTotal;
        });

        // 5. RESUMEN FINAL
        worksheet.addRow([]);
        const resData = [
            { label: 'TOTAL INAFECTA', value: gInaf },
            { label: 'TOTAL AFECTA (BASE + FEE)', value: gAfec + gFeeBase },
            { label: 'TOTAL IGV (18%)', value: gIgv },
            { label: 'TOTAL GENERAL USD', value: gTotal }
        ];
        resData.forEach((r, idx) => {
            const row = worksheet.addRow(['','','','','','','','', r.label, '', '', '', '', '', r.value]);
            worksheet.mergeCells(row.number, 9, row.number, 14);
            const cellL = row.getCell(9); const cellV = row.getCell(15);
            cellL.border = borderThin; cellL.font = { bold: true, size: 9 };
            cellL.fill = (idx === 3) ? fillCianTotal : fillHeader;
            cellV.numFmt = '#,##0.00'; cellV.border = borderThin; cellV.alignment = styleRight;
            if(idx === 3) cellV.font = { bold: true };
        });

        return workbook;
    }*/

        // Agrega esto dentro de la clase EventoGruposComponent

    formatDateSimple(dateInput: any): string {
        if (!dateInput) return '';
        const dateStr = typeof dateInput === 'string' ? dateInput.split('T')[0] : dateInput;
        const parts = dateStr.toString().split('-');
        
        if (parts.length === 3) {
            return `${parts[2].substring(0,2)}/${parts[1]}/${parts[0]}`;
        }
        const d = new Date(dateInput);
        const day = String(d.getDate()).padStart(2, '0');
        const month = String(d.getMonth() + 1).padStart(2, '0');
        const year = d.getFullYear();
        return `${day}/${month}/${year}`;
    }

    getEventoDateRange(): string {
        if (!this.evento || !this.evento.fe_evento) return '';
        const inicio = this.formatDateSimple(this.evento.fe_evento);
        const fin = this.formatDateSimple(this.evento.fe_evento_fin || this.evento.fe_evento);
        return `/ DEL ${inicio} AL ${fin}`;
    }

    private async generarExcelFormatoServicio(presu: any, esParaEmail: boolean = false): Promise<ExcelJS.Workbook> {
        const workbook = new ExcelJS.Workbook();
        const worksheet = workbook.addWorksheet('Presupuesto');
        
        const borderThin: Partial<ExcelJS.Borders> = { top: { style: 'thin' }, left: { style: 'thin' }, bottom: { style: 'thin' }, right: { style: 'thin' } };
        const styleCenter: Partial<ExcelJS.Alignment> = { vertical: 'middle', horizontal: 'center', wrapText: true };
        const styleRight: Partial<ExcelJS.Alignment> = { vertical: 'middle', horizontal: 'right' };
        
        const fillDarkBlue = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF001d3d' } } as ExcelJS.Fill;
        const fillGrey = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8F9FA' } } as ExcelJS.Fill;
        const fillCelesteHeader = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFBDE0FE' } } as ExcelJS.Fill;
        const fillNetos = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFA2D668' } } as ExcelJS.Fill;
        const fillServicioArea = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFABF8F' } } as ExcelJS.Fill;
        const fillTotalCell = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF48CAE4' } } as ExcelJS.Fill;
        const fillTotalesGris = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFD9D9D9' } } as ExcelJS.Fill;

        worksheet.columns = [
            { width: 18 }, { width: 45 }, { width: 12 }, { width: 15 }, { width: 15 }, 
            { width: 12 }, { width: 12 }, { width: 12 }, { width: 12 }, { width: 15 }
        ];

        // 1. TÍTULO Y FICHA
        worksheet.mergeCells('A1:J1');
        const tCell = worksheet.getCell('A1');
        tCell.value = 'PRESUPUESTO DE SERVICIOS';
        tCell.fill = fillDarkBlue; tCell.font = { color: { argb: 'FFFFFFFF' }, bold: true, size: 14 };
        tCell.alignment = styleCenter;

        const ficha = [
            { l1: 'Cliente:', v1: this.evento.de_maestro_cl || this.evento.co_cliente, l2: 'Proveedor:', v2: this.evento.de_proveedor },
            { l1: 'Número de Pax:', v1: this.evento.nu_pax, l2: 'Evento:', v2: this.evento.de_nombre_evento },
            { l1: 'Categoría:', v1: this.evento.de_categoria || '-', l2: 'Invoice:', v2: this.evento.de_invoice || '-' }
        ];
        ficha.forEach((f, i) => {
            const rowIdx = i + 2;
            const row = worksheet.getRow(rowIdx);
            row.getCell(1).value = f.l1; row.getCell(2).value = f.v1;
            row.getCell(6).value = f.l2; row.getCell(7).value = f.v2; 
            worksheet.mergeCells(`B${rowIdx}:E${rowIdx}`);
            worksheet.mergeCells(`G${rowIdx}:J${rowIdx}`); 
            for (let c = 1; c <= 10; c++) {
                const cell = row.getCell(c);
                cell.border = borderThin; cell.font = { size: 9 };
                if (c === 1 || c === 6) { cell.fill = fillGrey; cell.font = { bold: true }; }
            }
        });

        // 2. CABECERA
        const headerRow = worksheet.getRow(6);
        const headers = ['Fecha', 'Detalle del Servicio / Fechas', 'U. Afec', 'Número de Pax', 'Número de Servicios', 'T. Afec', 'IGV', 'Otros', 'SERVICIO', 'TOTAL'];
        headers.forEach((h, i) => {
            const cell = headerRow.getCell(i + 1);
            cell.value = h; cell.border = borderThin; cell.alignment = styleCenter; cell.font = { bold: true, size: 9 };
            if (i === 0 || i === 1) cell.fill = fillCelesteHeader;
            else if (i >= 2 && i <= 7) cell.fill = fillNetos; // Incluye Otros (indice 7) en el área Verde
            else if (i === 8) cell.fill = fillServicioArea;
            else if (i === 9) cell.fill = fillTotalCell;
        });

        // 3. PROCESAR ITEMS
        const itemsReporte = presu.detallePresupuesto || [];
        let gAfec = 0, gIgv = 0, gOtros = 0, gServ = 0, gTotal = 0, gInaf = 0, gIgvFee = 0;

        const imprimirFilaServ = (it: any) => {
            let rangoFecha = it.fe_rango || this.generarTextoRango(it.fe_detalle_proveedor, it.fe_detallefinal_proveedor);
            let detalleTexto = it.de_serv || '';
            let detalleCombinado = rangoFecha ? `${detalleTexto}\n${rangoFecha}` : detalleTexto;

            const row = worksheet.addRow([
                it.fe_rango ? it.fe_rango.split(' ')[1] : '-', 
                detalleCombinado, it.mo_unitario_afec, it.nu_personas, it.nu_servicios, 
                it.mo_total_afec, it.mo_igv, it.mo_otros || 0, it.mo_servicio, it.mo_total
            ]);
            row.eachCell((c, colNum) => {
                c.border = borderThin; c.font = { size: 9 };
                if (colNum === 2) c.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };
                else if (colNum >= 6 || colNum === 3) { c.numFmt = '#,##0.00'; c.alignment = styleRight; }
                else { c.alignment = styleCenter; }
            });
            gAfec += Number(it.mo_total_afec) || 0; gIgv += Number(it.mo_igv) || 0;
            gOtros += Number(it.mo_otros) || 0; gServ += Number(it.mo_servicio) || 0;
            gTotal += Number(it.mo_total) || 0; gInaf += Number(it.mo_total_inafec) || 0;
            gIgvFee += Number(it.mo_igv_fee) || 0;
        };

        // ✅ Agrupación siempre activa tanto para descarga directa como para envío por correo
        const categorias = Array.from(new Set(itemsReporte.map((it: any) => `${it.de_grupo || 'SIN GRUPO'} > ${it.de_subgrupo || 'GENERAL'}`)));
        categorias.forEach(catName => {
            const groupRow = worksheet.addRow([catName]);
            worksheet.mergeCells(`A${groupRow.number}:J${groupRow.number}`);
            groupRow.getCell(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFCFE2F3' } };
            groupRow.getCell(1).font = { bold: true, size: 9 }; 
            groupRow.getCell(1).border = borderThin;
            itemsReporte.filter((it: any) => `${it.de_grupo || 'SIN GRUPO'} > ${it.de_subgrupo || 'GENERAL'}` === catName)
                        .forEach((it: any) => imprimirFilaServ(it));
        });

        // 4. TOTALES GENERALES
        const totalRow = worksheet.addRow(['', 'TOTALES GENERALES', '', '', '', gAfec, gIgv, gOtros, gServ, gTotal]);
        worksheet.mergeCells(`B${totalRow.number}:E${totalRow.number}`);
        totalRow.eachCell((cell, colNum) => {
            cell.font = { bold: true, size: 9 }; cell.fill = fillTotalesGris; cell.border = borderThin;
            if (colNum >= 6) { cell.numFmt = '#,##0.00'; cell.alignment = styleRight; }
        });

        // 5. RESUMEN
        worksheet.addRow([]); 
        const resumenData = [
            { label: 'TOTAL AFECTO', value: gAfec },
            { label: 'TOTAL INAFECTO', value: gInaf },
            { label: 'TOTAL IGV (18%)', value: gIgv + gIgvFee },
            { label: 'TOTAL GENERAL USD', value: gTotal }
        ];
        resumenData.forEach((item, index) => {
            const row = worksheet.addRow(['', '', '', '', '', '', '', '', item.label, item.value]);
            const cellL = row.getCell(9); const cellV = row.getCell(10);
            cellL.border = borderThin; cellL.font = { bold: true, color: { argb: index === 3 ? 'FFFFFFFF' : 'FF000000' }, size: 9 };
            cellL.fill = index === 3 ? fillTotalCell : fillCelesteHeader;
            cellV.border = borderThin; cellV.numFmt = '#,##0.00'; cellV.font = { bold: true, size: 10 };
            cellV.alignment = styleRight; if (index === 3) { cellV.fill = fillTotalCell; }
        });

        return workbook;
    }
    /*private async generarExcelFormatoServicio(presu: any): Promise<ExcelJS.Workbook> {
        const workbook = new ExcelJS.Workbook();
        const worksheet = workbook.addWorksheet('Presupuesto');
        
        // 1. DEFINICIÓN DE ESTILOS Y COLUMNAS
        const borderThin: Partial<ExcelJS.Borders> = {
            top: { style: 'thin' }, left: { style: 'thin' }, bottom: { style: 'thin' }, right: { style: 'thin' }
        };
        const styleCenter: Partial<ExcelJS.Alignment> = { vertical: 'middle', horizontal: 'center', wrapText: true };
        const styleRight: Partial<ExcelJS.Alignment> = { vertical: 'middle', horizontal: 'right' };
        const styleLeft: Partial<ExcelJS.Alignment> = { vertical: 'middle', horizontal: 'left' };
        
        const fillDarkBlue = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF001d3d' } } as ExcelJS.Fill;
        const fillGrey = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8F9FA' } } as ExcelJS.Fill;
        const fillHeader = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFBDE0FE' } } as ExcelJS.Fill;
        const fillCelesteGrupo = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFCFE2F3' } } as ExcelJS.Fill; 
        const fillResumenLabel = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF003566' } } as ExcelJS.Fill;
        const fillCianTotal = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF48CAE4' } } as ExcelJS.Fill; 

        worksheet.columns = [
            { width: 18 }, { width: 40 }, { width: 12 }, { width: 8 }, { width: 8 }, 
            { width: 12 }, { width: 12 }, { width: 15 }, { width: 12 }, { width: 15 }
        ];

        // 2. TÍTULO Y FICHA (IGUAL AL ANTERIOR)
        worksheet.mergeCells('A1:J1');
        const tCell = worksheet.getCell('A1');
        tCell.value = 'PRESUPUESTO DE SERVICIOS';
        tCell.fill = fillDarkBlue; tCell.font = { color: { argb: 'FFFFFFFF' }, bold: true, size: 14 };
        tCell.alignment = styleCenter;

        const ficha = [
            { l1: 'Cliente:', v1: this.evento.de_maestro_cl || this.evento.co_cliente, l2: 'Proveedor:', v2: this.evento.de_proveedor },
            { l1: 'Pax:', v1: this.evento.nu_pax, l2: 'Evento:', v2: this.evento.de_nombre_evento },
            { l1: 'Categoría:', v1: this.evento.de_categoria || '-', l2: 'INVOICE:', v2: this.evento.de_invoice || '-' }
        ];
        ficha.forEach((f, i) => {
            const rowIdx = i + 2;
            const row = worksheet.getRow(rowIdx);
            row.getCell(1).value = f.l1; row.getCell(2).value = f.v1;
            row.getCell(6).value = f.l2; row.getCell(8).value = f.v2;
            worksheet.mergeCells(`B${rowIdx}:E${rowIdx}`);
            worksheet.mergeCells(`H${rowIdx}:J${rowIdx}`);
            for (let c = 1; c <= 10; c++) {
                const cell = row.getCell(c);
                cell.border = borderThin; cell.font = { size: 9 };
                if (c === 1 || c === 6 || c === 7) { cell.fill = fillGrey; cell.font = { bold: true }; }
            }
        });

        // 3. CABECERA DE TABLA
        const headerRow = worksheet.getRow(6);
        const headers = ['Fecha', 'Detalle / Fechas', 'U. Afec', 'Pax', 'Serv.', 'T. Afec', 'IGV', 'Otros impuestos', 'SERVICIO', 'TOTAL'];
        headers.forEach((h, i) => {
            const cell = headerRow.getCell(i + 1);
            cell.value = h; cell.fill = fillHeader; cell.font = { bold: true, size: 9 };
            cell.border = borderThin; cell.alignment = styleCenter;
        });

        // ACUMULADORES GLOBALES PARA EL CUADRO RESUMEN
        let totalAfecGlobal = 0;
        let totalInafGlobal = 0;
        let totalIgvGlobal = 0;
        let totalGrandGlobal = 0;

        // 4. PROCESAR GRUPOS E ITEMS
        const itemsReporte = presu.detallePresupuesto || [];
        const categoriasReporte = Array.from(new Set(itemsReporte.map((it: any) => 
            `${it.de_grupo || 'SIN GRUPO'} > ${it.de_subgrupo || 'GENERAL'}`
        )));

        categoriasReporte.forEach(catName => {
            // Título del Grupo
            const groupRow = worksheet.addRow([catName]);
            worksheet.mergeCells(`A${groupRow.number}:J${groupRow.number}`);
            groupRow.getCell(1).fill = fillCelesteGrupo;
            groupRow.getCell(1).font = { bold: true, size: 9 };
            groupRow.getCell(1).border = borderThin;

            const itemsDelGrupo = itemsReporte.filter((it: any) => 
                `${it.de_grupo || 'SIN GRUPO'} > ${it.de_subgrupo || 'GENERAL'}` === catName
            );

            let subAfec = 0, subIgv = 0, subOtros = 0, subServ = 0, subTotal = 0;

            itemsDelGrupo.forEach((it: any) => {
                const row = worksheet.addRow([
                    it.fe_rango || this.generarTextoRango(it.fe_detalle_proveedor, it.fe_detallefinal_proveedor) || '-', 
                    it.de_serv || '-', 
                    it.mo_unitario_afec, 
                    it.nu_personas, 
                    it.nu_servicios, 
                    it.mo_total_afec, 
                    it.mo_igv, 
                    it.mo_otros || 0, 
                    it.mo_servicio, 
                    it.mo_total
                ]);
                
                row.eachCell((c, colNum) => {
                    c.border = borderThin; c.font = { size: 9 };
                    if (colNum >= 6 || colNum === 3) { c.numFmt = '#,##0.00'; c.alignment = styleRight; }
                    else { c.alignment = styleCenter; }
                });

                // Acumuladores
                subAfec += (parseFloat(it.mo_total_afec) || 0);
                subIgv += (parseFloat(it.mo_igv) || 0);
                subOtros += (parseFloat(it.mo_otros) || 0);
                subServ += (parseFloat(it.mo_servicio) || 0);
                subTotal += (parseFloat(it.mo_total) || 0);
                
                totalAfecGlobal += (parseFloat(it.mo_total_afec) || 0);
                totalInafGlobal += (parseFloat(it.mo_total_inafec) || 0);
                totalIgvGlobal += (parseFloat(it.mo_igv) || 0) + (parseFloat(it.mo_igv_fee) || 0);
                totalGrandGlobal += (parseFloat(it.mo_total) || 0);
            });

            // FILA DE SUB-TOTAL POR GRUPO
            const subtotalRow = worksheet.addRow(['', 'SUB-TOTAL SECCIÓN', '', '', '', subAfec, subIgv, subOtros, subServ, subTotal]);
            worksheet.mergeCells(`B${subtotalRow.number}:E${subtotalRow.number}`);
            subtotalRow.eachCell((cell, colNum) => {
                cell.font = { bold: true, italic: true, size: 8.5 };
                cell.fill = fillGrey; cell.border = borderThin;
                if (colNum >= 6) { cell.numFmt = '#,##0.00'; cell.alignment = styleRight; }
            });
            worksheet.addRow([]); 
        });

        // 5. CUADRO RESUMEN FINAL (AL ESTILO "TOTALES" A LA DERECHA)
        worksheet.addRow([]); // Espacio antes del resumen

        const resumenData = [
            { label: 'TOTAL AFECTO', value: totalAfecGlobal },
            { label: 'TOTAL INAFECTO', value: totalInafGlobal },
            { label: 'TOTAL IGV (18%)', value: totalIgvGlobal },
            { label: 'TOTAL GENERAL USD', value: totalGrandGlobal }
        ];

        resumenData.forEach((item, index) => {
            const row = worksheet.addRow(['', '', '', '', '', '', '', '', item.label, item.value]);
            
            // Estilo Label (Columna I)
            const cellLabel = row.getCell(9);
            cellLabel.value = item.label;
            cellLabel.border = borderThin;
            cellLabel.font = { bold: true, color: { argb: index === 3 ? 'FFFFFFFF' : 'FF000000' }, size: 9 };
            cellLabel.fill = index === 3 ? fillResumenLabel : fillHeader;
            cellLabel.alignment = styleLeft;

            // Estilo Valor (Columna J)
            const cellValue = row.getCell(10);
            cellValue.value = item.value;
            cellValue.border = borderThin;
            cellValue.numFmt = '#,##0.00';
            cellValue.font = { bold: true, size: 10 };
            cellValue.alignment = styleRight;
            if (index === 3) { cellValue.fill = fillCianTotal; }
        });

        return workbook;
    }*/

  irAListadoOrdenes() {
    this.router.navigate(['/eventos', this.idEvento, 'ordenes']);
  }

  /*eliminarFila(bloque: any, idx: number) {
    const itemAEliminar = bloque.items[idx];
    if (itemAEliminar.tp_movimiento === 'P') {
        const padre = bloque.items.find((i: any) => 
            i.tp_movimiento !== 'P' && (i.id_item_raiz === itemAEliminar.id_item_raiz)
        );
        if (padre) {
            padre.nu_pax_total = padre.nu_pax_original;
            this.calcular(padre, bloque, 'total'); // Sincroniza y recalcula montos
        }
    }
    bloque.items.splice(idx, 1);
    if (bloque.items.length === 0) {
        this.poolGrupos = this.poolGrupos.filter(p => p !== bloque);
    }
    this.cdr.detectChanges();
  }*/

  obtenerTodoLoAprobadoConsolidado(): any[] {
    const todosLosItems: any[] = [];
    const aprobadas = this.opcionesPresupuesto.filter(op => op.co_estado === 'A' && op.nu_version !== 99);
    
    aprobadas.forEach(op => {
        if (op.detallePresupuesto) {
            op.detallePresupuesto.forEach((it: any) => {
                todosLosItems.push({
                    ...it,
                    origen_opcion: op.de_nombre_opcion
                });
            });
        }
    });

    return todosLosItems.sort((a, b) => {
        const catA = (a.de_grupo || '') + (a.de_subgrupo || '');
        const catB = (b.de_grupo || '') + (b.de_subgrupo || '');
        return catA.localeCompare(catB);
    });
  }

  eliminarFila(bloque: any, idx: number) {
    if (this.esModoLectura() && !this.esLaAprobada()) return;

    const itemAEliminar = bloque.items[idx];
    
    if (itemAEliminar.tieneOrdenes) {
        Swal.fire('Bloqueado', 'Este ítem ya tiene órdenes de pago generadas.', 'error');
        return;
    }

    bloque.items.splice(idx, 1);
    if (bloque.items.length === 0) {
        this.poolGrupos = this.poolGrupos.filter(p => p !== bloque);
    }
    this.marcarCambio(bloque);
    this.cdr.detectChanges();
  }

  private mostrarToast(mensaje: string, icono: 'warning' | 'info') {
    const Toast = Swal.mixin({
      toast: true,
      position: 'top-end',
      showConfirmButton: false,
      timer: 2000,
      timerProgressBar: true
    });
    Toast.fire({ icon: icono, title: mensaje });
  }

  onDrop(event: CdkDragDrop<any[]>, targetBloque: any) {
    if (this.esModoLectura()) return;

    if (event.previousContainer === event.container) {
      if (event.previousIndex === event.currentIndex) return;
      moveItemInArray(event.container.data, event.previousIndex, event.currentIndex);
    } else {
      transferArrayItem(
        event.previousContainer.data,
        event.container.data,
        event.previousIndex,
        event.currentIndex
      );
      const itemMovido = event.container.data[event.currentIndex];
      itemMovido.id_grupo = targetBloque.id_grupo;
      itemMovido.id_subgrupo = targetBloque.id_subgrupo;
      itemMovido.de_grupo = targetBloque.de_grupo;
      itemMovido.de_subgrupo = targetBloque.de_subgrupo;
      targetBloque.isSaved = false;
    }

    this.persistirOrdenBatch(false);
    this.cdr.detectChanges();
  }

  persistirOrdenBatch(esReordenBloque: boolean = false) {
    const itemsParaActualizar: any[] = [];

    // Orden compuesto: (índiceBloque + 1) * 1000 + (índiceFila + 1)
    // Garantiza persistencia exacta tanto del orden de categorías como del orden interno de filas
    this.poolGrupos.forEach((bloque, bloqueIdx) => {
      bloque.items.forEach((it: any, itemIdx: number) => {
        const ordenCompuesto = (bloqueIdx + 1) * 1000 + (itemIdx + 1);
        it.nu_orden = ordenCompuesto;

        if (it.id_presupuesto_item) {
          itemsParaActualizar.push({
            id_presupuesto_item: it.id_presupuesto_item,
            id_grupo: bloque.id_grupo,
            id_subgrupo: bloque.id_subgrupo,
            nu_orden: ordenCompuesto
          });
        }
      });
    });

    // Sincronizar también el detalle en memoria de la opción activa (para Excel / cambios de pestaña)
    const opActiva = this.opcionesPresupuesto.find(o => o.id_presupuesto === this.idPresupuestoActivo);
    if (opActiva && Array.isArray(opActiva.detallePresupuesto)) {
      const ordenPorId = new Map<number, { nu_orden: number; id_grupo: any; id_subgrupo: any }>();
      itemsParaActualizar.forEach(x => ordenPorId.set(x.id_presupuesto_item, x));

      opActiva.detallePresupuesto.forEach((d: any) => {
        const upd = ordenPorId.get(d.id_presupuesto_item);
        if (upd) {
          d.nu_orden = upd.nu_orden;
          d.id_grupo = upd.id_grupo;
          d.id_subgrupo = upd.id_subgrupo;
        }
      });
      opActiva.detallePresupuesto.sort(
        (a: any, b: any) => (Number(a.nu_orden) || 999999) - (Number(b.nu_orden) || 999999)
      );
    }

    if (itemsParaActualizar.length > 0) {
      this.eventosService.actualizarOrdenBatch(itemsParaActualizar).subscribe({
        next: () => {
          this.mostrarToast(
            esReordenBloque ? 'Orden de categorías guardado' : 'Orden y Grupos actualizados',
            'info'
          );
        },
        error: (err) => {
          console.error('Error al guardar orden:', err);
          Swal.fire('Error', 'No se pudo guardar el nuevo orden en el servidor.', 'error');
        }
      });
    }
  }

  abrirMenuMover(event: MouseEvent, item: any, bloqueOrigen: any) {
    event.preventDefault(); // Evita el menú contextual del navegador
    const opciones: { [key: string]: string } = {};
    this.poolGrupos.forEach(b => {
      const key = `${b.id_grupo}-${b.id_subgrupo || 0}`;
      opciones[key] = `${b.de_grupo} > ${b.de_subgrupo}`;
    });
    Swal.fire({
      title: 'Mover a:',
      input: 'select',
      inputOptions: opciones,
      inputPlaceholder: 'Seleccione un destino',
      showCancelButton: true,
      confirmButtonText: 'Mover',
      cancelButtonText: 'Cancelar',
      confirmButtonColor: '#0d6efd',
    }).then((result) => {
      if (result.isConfirmed && result.value) {
        const [idG, idSG] = result.value.split('-').map(Number);
        const bloqueDestino = this.poolGrupos.find(b => b.id_grupo === idG && (b.id_subgrupo || 0) === idSG);
        if (bloqueDestino && bloqueDestino !== bloqueOrigen) {
          this.ejecutarMovimientoRapido(item, bloqueOrigen, bloqueDestino);
        }
      }
    });
  }

  private ejecutarMovimientoRapido(item: any, origen: any, destino: any) {
    const index = origen.items.indexOf(item);
    if (index > -1) {
      origen.items.splice(index, 1);
    }
    item.id_grupo = destino.id_grupo;
    item.id_subgrupo = destino.id_subgrupo;
    destino.items.push(item);
    destino.isSaved = false;
    origen.isSaved = false;
    this.persistirOrdenBatch();
    setTimeout(() => {
      const element = document.getElementById(`grupo-${destino.id_grupo}-${destino.id_subgrupo || '0'}`);
      if (element) {
        element.scrollIntoView({ behavior: 'smooth', block: 'start' });
        element.style.transition = 'background-color 0.5s';
        element.style.backgroundColor = '#fff9c4';
        setTimeout(() => element.style.backgroundColor = 'transparent', 1000);
      }
    }, 300);
    this.mostrarToast('Ítem movido correctamente', 'info');
  }

  async confirmarEliminarGrupo(grupo: any) {
    this.showGroups = false; 
      this.eventosService.getSubGrupos(grupo.id_grupo).subscribe(async (subs: any[]) => {
          let mensaje = `¿Estás seguro de eliminar el grupo "<strong>${grupo.de_grupo}</strong>"?`;
          if (subs.length > 0) {
              const listaSubs = subs.map(s => `<li>${s.de_subgrupo}</li>`).join('');
              mensaje += `<br><br><span class="text-danger">También se eliminarán los siguientes sub-grupos:</span><ul class="text-start x-small">${listaSubs}</ul>`;
          }
          const result = await Swal.fire({
              title: 'Confirmar eliminación',
              html: mensaje,
              icon: 'warning',
              showCancelButton: true,
              confirmButtonColor: '#d33',
              cancelButtonColor: '#3085d6',
              confirmButtonText: 'Sí, eliminar todo',
              cancelButtonText: 'Cancelar'
          });
          if (result.isConfirmed) {
              this.eventosService.eliminarGrupoCatalogo(grupo.id_grupo).subscribe(() => {
                  Swal.fire('Eliminado', 'El grupo y sus dependencias han sido borrados.', 'success');
                  this.cargarCatalogoGlobal(); // Recargar la lista
                  this.grupoInput = '';
                  this.idGrupoSeleccionado = null;
              });
          }
      });
  }

  confirmarEliminarSubGrupo(sub: any) {
    this.showSubs = false;
      Swal.fire({
          title: '¿Eliminar Sub-grupo?',
          text: `Se borrará "${sub.de_subgrupo}" del catálogo.`,
          icon: 'question',
          showCancelButton: true,
          confirmButtonColor: '#d33',
          confirmButtonText: 'Sí, eliminar'
      }).then((result) => {
          if (result.isConfirmed) {
              this.eventosService.eliminarSubGrupoCatalogo(sub.id_subgrupo).subscribe(() => {
                Swal.fire('Eliminado', '', 'success');
                if (this.idGrupoSeleccionado) {
                    this.eventosService.getSubGrupos(this.idGrupoSeleccionado).subscribe(res => {
                        this.listaSubGrupos = res;
                        this.filteredSubs = res;
                    });
                }
                this.subGrupoInput = '';
            });
        }
    });
  }

  aplicarFeeBoletoAutomatico(item: any) {
    if (item.de_serv && item.de_serv.toUpperCase().includes('BOLETO')) {
        const feeEspecial = this.feesList.find(f => 
            f.desc === 'SERVICIOS TERRESTRES Y EN DESTINO (hotel, transfers, etc)'
        );
        if (feeEspecial) {
            item.selectedFeeObject = feeEspecial;
            item.currentFeePct = 8;
        }
    }
  }

  abrirCalculadora(item: any, field: string, event: MouseEvent) {
    this.calcVisible = true;
    this.calcActiveItem = item;
    this.calcField = field;

    if (field === 'mo_unitario_afec') {
        this.calcExpression = item.de_formula_afec || (item.mo_unitario_afec > 0 ? item.mo_unitario_afec.toString() : '');
    } else if (field === 'mo_unitario_inafec') {
        this.calcExpression = item.de_formula_inafec || (item.mo_unitario_inafec > 0 ? item.mo_unitario_inafec.toString() : '');
    } else {
        this.calcExpression = item[field] > 0 ? item[field].toString() : '';
    }

    this.evaluarExpresion();
    
    const rect = (event.target as HTMLElement).getBoundingClientRect();
    this.calcPos = {
      x: rect.left - 180,
      y: rect.top + 25
    };

    setTimeout(() => {
      const input = document.querySelector('.mini-calc-container input') as HTMLInputElement;
      input?.focus();
    }, 100);
  }

  insertarVariableEnCalc(codigo: string) {
    this.calcExpression = (this.calcExpression || '') + codigo;
    this.evaluarExpresion();
    setTimeout(() => {
        const input = document.querySelector('.mini-calc-container input') as HTMLInputElement;
        input?.focus();
    }, 50);
  }

  evaluarExpresion() {
    try {
        let expresionParaEvaluar = this.calcExpression.toUpperCase();
        const keys = Object.keys(this.variablesGlobales).sort((a, b) => b.length - a.length);
        keys.forEach(key => {
            const variableUpper = key.toUpperCase();
            if (expresionParaEvaluar.includes(variableUpper)) {
                const valor = this.variablesGlobales[key] || 0;
                const regex = new RegExp(variableUpper, 'g');
                expresionParaEvaluar = expresionParaEvaluar.replace(regex, valor.toString());
            }
        });
        const cleanExpr = expresionParaEvaluar.replace(/[^-+*/.0-9()]/g, '');
        if (cleanExpr) {
            this.calcResult = new Function('return ' + cleanExpr)();
        } else {
            this.calcResult = 0;
        }
    } catch (e) {
        this.calcResult = 0;
        console.error("Error en cálculo:", e);
    }
  }

    aplicarResultadoCalc() {
        if (this.calcActiveItem && this.calcField) {
            this.calcActiveItem[this.calcField] = this.calcResult;

            if (this.calcField === 'mo_unitario_afec') {
                this.calcActiveItem.de_formula_afec = this.calcExpression.toUpperCase();
            } else if (this.calcField === 'mo_unitario_inafec') {
                this.calcActiveItem.de_formula_inafec = this.calcExpression.toUpperCase();
            } else if (this.calcField === 'mo_otros') {
                this.calcActiveItem.fg_otros_pct = 'N';
                this.calcActiveItem.de_formula_otros = this.calcExpression.toUpperCase();
            }

            if (this.poolPonentes.includes(this.calcActiveItem)) {
                this.calcularPonente(this.calcActiveItem);
            } else {
                const bloque = this.poolGrupos.find(g => g.items.includes(this.calcActiveItem));
                this.onCambioBase(this.calcActiveItem, bloque);
            }
            this.calcVisible = false;
        }
    }

  actualizarVariableGlobal(codigo: string, nuevoValor: number) {
    this.variablesGlobales[codigo] = nuevoValor;
    this.eventosService.guardarParametroEvento(this.idEvento, codigo, nuevoValor).subscribe(() => {
      this.recalcularTodoElPresupuesto();
      this.mostrarToast('T.C. guardado y presupuesto actualizado', 'info');
    });
  }

    recalcularTodoElPresupuesto() {
        this.poolGrupos.forEach(bloque => {
            bloque.items.forEach((it: any) => {
                let huboCambio = false;
                if (it.de_formula_afec) {
                    it.mo_unitario_afec = this.evaluarFormulaConVariables(it.de_formula_afec);
                    huboCambio = true;
                }
                if (it.de_formula_inafec) {
                    it.mo_unitario_inafec = this.evaluarFormulaConVariables(it.de_formula_inafec);
                    huboCambio = true;
                }
                if (huboCambio) {
                    it.isIgvManual = false;
                    this.calcular(it, bloque, 'base');
                }
            });
        });
        this.cdr.detectChanges();
        this.mostrarToast('Presupuesto actualizado con el nuevo T.C.', 'info');
    }

  evaluarFormulaConVariables(formula: string): number {
    try {
        let expresionFinal = formula;
        const keys = Object.keys(this.variablesGlobales).sort((a, b) => b.length - a.length);
        keys.forEach(key => {
            const regex = new RegExp(key, 'g');
            expresionFinal = expresionFinal.replace(regex, this.variablesGlobales[key].toString());
        });
        const cleanExpr = expresionFinal.replace(/[^-+*/.0-9()]/g, '');
        return new Function('return ' + cleanExpr)(); 
    } catch (e) {
        return 0;
    }
  }

  abrirEditorDetalle(item: any) {
    this.itemEnEdicionDetalle = item;
    this.tempDetalleTexto = item.de_proveedor || '';
    this.isEditorDetalleOpen = true;
    item.showDetalleTooltip = false;
    setTimeout(() => {
      const textarea = document.querySelector('.modal-card textarea') as HTMLTextAreaElement;
      textarea?.focus();
    }, 100);
  }

  cerrarEditorDetalle(guardar: boolean) {
    if (guardar && this.itemEnEdicionDetalle) {
      this.itemEnEdicionDetalle.de_proveedor = this.tempDetalleTexto;
      this.marcarCambio(this.poolGrupos.find(g => g.items.includes(this.itemEnEdicionDetalle)));
    }
    this.isEditorDetalleOpen = false;
    this.itemEnEdicionDetalle = null;
  }

  abrirEditorTipo(item: any) {
    this.itemEnEdicionTipo = item;
    this.tempTipoTexto = item.de_serv || '';
    this.isEditorTipoOpen = true;
    item.showTipoTooltip = false;
    setTimeout(() => {
        const textarea = document.querySelector('.modal-card textarea') as HTMLTextAreaElement;
        textarea?.focus();
    }, 100);
  }

    cerrarEditorTipo(guardar: boolean) {
        if (guardar && this.itemEnEdicionTipo) {
            this.itemEnEdicionTipo.de_serv = this.tempTipoTexto;
            const bloque = this.poolGrupos.find(g => g.items.includes(this.itemEnEdicionTipo));
            if (bloque) this.marcarCambio(bloque);
            this.buscarTipo(this.itemEnEdicionTipo);
        }
        this.isEditorTipoOpen = false;
        this.itemEnEdicionTipo = null;
    }

    iniciarEdicionIgv(event: Event, item: any): void {
        const input = event.target as HTMLInputElement;
        item._editandoIgv = true;
        item._igvTexto = input.value;
    }

    marcarIgvManual(item: any, bloque?: any) {
        item.isIgvManual = true;
        const bloqueActual = bloque || this.poolGrupos.find(g => g.items.includes(item));
        this.calcular(item, bloqueActual, 'igv_manual');
        if (bloqueActual) {
            this.marcarCambio(bloqueActual);
        }
    }

  hayAlgunDesmarcado(): boolean {
    const algunItemSinCheck = this.poolGrupos.some(g => g.items.some((i: any) => !i.selected));
    const algunPonenteSinCheck = this.poolPonentes.some(p => !p.selected);
    return algunItemSinCheck || algunPonenteSinCheck;
  }

  toggleSeleccionarTodo() {
    if (!this.esLaAprobada()) return;
    const debeMarcar = this.hayAlgunDesmarcado();
    this.poolGrupos.forEach(bloque => {
        if (bloque.isSaved || !debeMarcar) {
            bloque.checkboxMaestro = debeMarcar;
            bloque.items.forEach((it: any) => {
                if (!it.bloqueado && !it.tieneOrdenes && (it.nu_pax_agregar > 0 || it.tp_movimiento === 'P')) {
                    it.selected = debeMarcar;
                } else {
                    it.selected = false;
                }
            });
        } 
    });
    if (this.poolPonentes) {
        this.poolPonentes.forEach(p => p.selected = debeMarcar);
    }
    this.cdr.detectChanges();
  }

  cargarPonentes(idPresu: number) {
    if (!idPresu) return;
    this.poolPonentes = []; 
    this.eventosService.getPonentesPresupuesto(idPresu).subscribe({
        next: (res) => {
            if (res && res.length > 0) {
                this.poolPonentes = res.map((p: any) => ({ ...p, selected: false }));
                this.poolPonentes.forEach(p => this.calcularPonente(p));
            }
            this.cdr.detectChanges();
        }
    });
  }

  agregarTablaPonentes() {
    if (this.poolPonentes.length > 0) return;
    this.poolPonentes = [{
        nu_documento: '',
        de_nombre: '',
        mo_neto_ponencia: 0,
        nu_personas: 1,
        nu_serv_dias: 1,
        mo_retenciones: 0,
        mo_igv_refacturacion: 0,
        mo_otros_impuestos: 0,
        mo_total: 0
    }];
  }

  agregarFilaPonente() {
      this.poolPonentes.push({
          selected: false,
          nu_documento: '', de_nombre: '', mo_neto_ponencia: 0, nu_personas: 1, 
          nu_serv_dias: 1, mo_retenciones: 0, mo_igv_refacturacion: 0, mo_otros_impuestos: 0, mo_total: 0
      });
  }

  calcularPonente(p: any) {
      const neto = parseFloat(p.mo_neto_ponencia) || 0;
      const pax = parseInt(p.nu_personas) || 0;
      const dias = parseInt(p.nu_serv_dias) || 0;
      const retenciones = parseFloat(p.mo_retenciones) || 0;
      const otros = parseFloat(p.mo_otros_impuestos) || 0;

      p.mo_igv_refacturacion = this.round(retenciones * 0.18);

      p.mo_total = retenciones + p.mo_igv_refacturacion + otros;
  }

  eliminarPonentes() {
      Swal.fire({
          title: '¿Eliminar bloque de ponentes?',
          text: "Se borrarán todos los datos de ponentes de esta opción.",
          icon: 'warning',
          showCancelButton: true
      }).then(r => {
          if (r.isConfirmed) this.poolPonentes = [];
      });
  }

  guardarPonentesManual() {
    if (!this.idPresupuestoActivo) {
        Swal.fire('Error', 'No hay una opción activa para guardar los ponentes', 'error');
        return;
    }

    Swal.fire({ title: 'Guardando ponentes...', allowOutsideClick: false, didOpen: () => Swal.showLoading() });

    this.eventosService.guardarPonentes(this.idPresupuestoActivo, this.poolPonentes).subscribe({
        next: () => {
            Swal.fire({ title: '¡Éxito!', text: 'Ponentes guardados correctamente', icon: 'success', timer: 1000, showConfirmButton: false });
            // Opcional: Recargar para asegurar IDs de BD
            this.cargarPonentes(this.idPresupuestoActivo!);
        },
        error: (err) => {
            Swal.fire('Error', 'No se pudo guardar: ' + err.message, 'error');
        }
    });
  }

  formatearFee(valor: any): string {
    const numero = Number(valor);

    if (!isFinite(numero)) {
        return '0.00';
    }

    return numero.toFixed(2);
}

    formatearIgv(valor: any): string {
        const numero = Number(valor);
        if (!isFinite(numero)) {
            return '0.00';
        }
        return numero.toFixed(2);
    }

    actualizarIgvDesdeInput(event: Event, item: any, bloque?: any): void {
        const input = event.target as HTMLInputElement;
        item._editandoIgv = true;
        item._igvTexto = input.value;

        const valorLimpio = input.value
            .replace(',', '.')
            .replace(/[^0-9.-]/g, '');

        if (valorLimpio === '' || valorLimpio === '-' || valorLimpio === '.' || valorLimpio === '-.') {
            item.mo_igv = 0;
            this.marcarIgvManual(item, bloque);
            return;
        }

        const numero = parseFloat(valorLimpio);
        if (!isNaN(numero)) {
            item.mo_igv = numero;
            this.marcarIgvManual(item, bloque);
        }
    }

    formatearIgvInput(event: Event, item: any, bloque?: any): void {
        const input = event.target as HTMLInputElement;
        const valorLimpio = input.value
            .replace(',', '.')
            .replace(/[^0-9.-]/g, '');
        const numero = parseFloat(valorLimpio);

        item._editandoIgv = false;
        item._igvTexto = undefined;

        if (!isNaN(numero)) {
            item.mo_igv = this.round(numero);
        } else if (valorLimpio === '') {
            item.mo_igv = 0;
        } else {
            item.mo_igv = this.round(item.mo_igv);
        }

        input.value = this.formatearIgv(item.mo_igv);

        const bloqueActual = bloque || this.poolGrupos.find(g => g.items.includes(item));
        this.calcular(item, bloqueActual, item.isIgvManual ? 'igv_manual' : 'otro');
    }

actualizarFeeDesdeInput(event: Event, item: any): void {
    const input = event.target as HTMLInputElement;

    const valor = input.value
        .replace(',', '.')
        .replace(/[^0-9.-]/g, '');

    const numero = parseFloat(valor);

    if (!isNaN(numero)) {
        item.mo_fee = numero;
        item.selectedFeeObject = null;
        item.currentFeePct = null;

        this.calcular(item);
    }
}

formatearFeeInput(event: Event, item: any): void {
    const input = event.target as HTMLInputElement;

    input.value = this.formatearFee(item.mo_fee);
}

  agruparOpcionesPorGrupo() {
    const mapaGrupos = new Map();

    this.opcionesPresupuesto.forEach(op => {
        const nombreCompleto = op.de_nombre_opcion || '';
        // Usamos una separación más segura
        const nombreGrupo = nombreCompleto.includes(' - ') 
            ? nombreCompleto.split(' - ')[0].trim() 
            : nombreCompleto.trim();

        if (!mapaGrupos.has(nombreGrupo)) {
            mapaGrupos.set(nombreGrupo, {
                nombre: nombreGrupo,
                opciones: [],
                tieneAprobada: false
            });
        }

        const grupo = mapaGrupos.get(nombreGrupo);
        grupo.opciones.push(op);
        if (op.co_estado === 'A' && op.nu_version !== 99) grupo.tieneAprobada = true;
    });

    this.gruposJerarquia = Array.from(mapaGrupos.values());

    this.actualizarGrupoActivo();
  }

  actualizarGrupoActivo() {
    if (this.idPresupuestoActivo) {
        const opActiva = this.opcionesPresupuesto.find(o => o.id_presupuesto === this.idPresupuestoActivo);
        if (opActiva) {
            this.grupoSeleccionadoNombre = opActiva.de_nombre_opcion.includes(' - ') 
                ? opActiva.de_nombre_opcion.split(' - ')[0] 
                : opActiva.de_nombre_opcion;
        }
    } else if (this.gruposJerarquia.length > 0) {
        this.grupoSeleccionadoNombre = this.gruposJerarquia[0].nombre;
    }
}

  /**
   * Propiedad
   * @param prop
   */
  sumarColumnaPonentes(prop: string): number {
      if (!this.poolPonentes || this.poolPonentes.length === 0) return 0;
      
      const sumaPrecisa = this.poolPonentes.reduce((acc: number, p: any) => {
          return acc + (parseFloat(p[prop]) || 0);
      }, 0);
      
      return this.round(sumaPrecisa);
  }

  togglePonentes(event: any) {
    const state = event.target.checked;
    this.poolPonentes.forEach(p => p.selected = state);
  }

    onFileSelected(event: any) {
        if (event.target.files.length > 0) {
            this.selectedFile = event.target.files[0];
        }
    }

    uploadDocument() {
        if (!this.selectedFile || !this.idPresupuestoActivo) return;

        const formData = new FormData();
        formData.append('documento', this.selectedFile);

        Swal.fire({ title: 'Subiendo...', didOpen: () => Swal.showLoading() });

        // Llamada al servicio con los 3 parámetros: Archivo, ID Presupuesto, ID Evento
        this.eventosService.uploadOrdenDocumento(formData, this.idPresupuestoActivo, this.idEvento).subscribe({
            next: () => {
                Swal.fire({ icon: 'success', title: 'Guardado', timer: 1000, showConfirmButton: false });
                this.selectedFile = null;
                this.loadEventDocuments(); // Refrescar la lista de documentos
            },
            error: (err) => {
                console.error(err);
                Swal.fire('Error', 'No se pudo subir el archivo', 'error');
            }
        });
    }

    loadEventDocuments() {
        if (!this.idPresupuestoActivo) return;
        this.showDocsTooltip = true;
        this.eventosService.getPresupuestoDocuments(this.idPresupuestoActivo).subscribe(docs => {
            this.eventDocuments = docs;
        });
    }

    viewDocument(doc: any) {
        const url = `https://actoursapps.com.pe:3000/presupuestos/documentos/${this.idEvento}/${doc.name}`;
        Swal.fire({
            title: `<small>${doc.name}</small>`,
            width: '85%',
            html: `<iframe src="${url}" width="100%" height="700px" style="border:none;"></iframe>`,
            confirmButtonText: 'Cerrar'
        });
    }

    confirmDeleteDocument(doc: any, event: MouseEvent) {
        event.stopPropagation();
        Swal.fire({
            title: '¿Eliminar documento?',
            text: `Se borrará permanentemente: ${doc.name}`,
            icon: 'warning',
            showCancelButton: true,
            confirmButtonColor: '#d33',
            confirmButtonText: 'Sí, eliminar'
        }).then((result) => {
            if (result.isConfirmed) {
                this.eventosService.deletePresupuestoDocumento(doc.id_doc).subscribe({
                    next: () => {
                        this.loadEventDocuments();
                        Swal.fire('Eliminado', 'El archivo ha sido borrado.', 'success');
                    },
                    error: (err) => {
                        console.error(err);
                        Swal.fire('Error', 'No se pudo eliminar el registro de la base de datos.', 'error');
                    }
                });
            }
        });
    }

    abrirModalCostos(item: any, bloque: any) {
        if (!item.id_item_raiz) {
            item.id_item_raiz = Number(item.id_presupuesto_item) || Math.floor(Date.now() / 1000);
        }
        if (!item.de_serv && bloque?.de_proveedor_bloque) {
            item.de_serv = bloque.de_proveedor_bloque;
        }
        this.itemParaCostos = item;
        this.bloqueParaCostos = bloque;
        this.showModalCostos = true;
    }

    private parsearFechaLocal(valor: any): Date | null {
        if (!valor) return null;
        if (valor instanceof Date) {
        return isNaN(valor.getTime())
            ? null
            : new Date(valor.getFullYear(), valor.getMonth(), valor.getDate());
        }

        const match = valor.toString().trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
        if (match) {
        return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
        }

        const d = new Date(valor);
        return isNaN(d.getTime())
        ? null
        : new Date(d.getFullYear(), d.getMonth(), d.getDate());
    }

    private formatearYMD(valor: any): string | null {
        const d = this.parsearFechaLocal(valor);
        if (!d) return null;
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        return `${y}-${m}-${day}`;
    }
    
    actualizarDesdeCostos(filasDesdeModal: any[]) {
        if (!this.itemParaCostos || !this.bloqueParaCostos) return;

        const indexOriginal = this.bloqueParaCostos.items.indexOf(this.itemParaCostos);
        if (indexOriginal === -1) return;

        // 1. FUNCIONES AUXILIARES DE PARSEO DE FECHAS (Indispensables)
        const parsearFechaLocal = (f: any): Date | null => {
            if (!f) return null;
            if (f instanceof Date) return isNaN(f.getTime()) ? null : f;
            const str = f.toString().trim();
            const match = str.match(/^(\d{4})-(\d{2})-(\d{2})/);
            if (match) {
                return new Date(parseInt(match[1], 10), parseInt(match[2], 10) - 1, parseInt(match[3], 10));
            }
            const d = new Date(str);
            return isNaN(d.getTime()) ? null : d;
        };

        const formatearAStringYMD = (f: any): string | null => {
            const d = parsearFechaLocal(f);
            if (!d) return null;
            const y = d.getFullYear();
            const m = String(d.getMonth() + 1).padStart(2, '0');
            const day = String(d.getDate()).padStart(2, '0');
            return `${y}-${m}-${day}`;
        };

        // 2. OBTENER / CONSERVAR EL ID ITEM RAÍZ EXACTO
        const idRaizExistente = Number(this.itemParaCostos.id_item_raiz) || Number(this.itemParaCostos.id_presupuesto_item) || Math.floor(Date.now() / 1000);

        // 3. RECOPILACIÓN Y SUBIDA DE ARCHIVOS ADJUNTOS
        const archivosUnicosParaSubir = new Map<string, File>();
        let documentosYaGuardadosEnModal: any[] = [];

        filasDesdeModal.forEach(f => {
            if (f.archivos_pendientes_subir && f.archivos_pendientes_subir.length > 0) {
                f.archivos_pendientes_subir.forEach((file: File) => {
                    archivosUnicosParaSubir.set(file.name, file);
                });
            }
            if (f.documentos_guardados && f.documentos_guardados.length > 0) {
                documentosYaGuardadosEnModal = [...f.documentos_guardados];
            }
        });
        if (archivosUnicosParaSubir.size > 0) {
            archivosUnicosParaSubir.forEach((file: File) => {
                if (!documentosYaGuardadosEnModal.some(d => (d.name || d.nombre_archivo) === file.name)) {
                    documentosYaGuardadosEnModal.push({
                        name: file.name,
                        nombre_archivo: file.name,
                        id_item_raiz: idRaizExistente,
                        esNuevo: false
                    });
                }
                const formData = new FormData();
                formData.append('documento', file);
                this.eventosService.uploadItemDocumento(
                    formData,
                    this.idEvento,
                    idRaizExistente,
                    this.idPresupuestoActivo || 0
                ).subscribe({
                    next: () => console.log(`✅ Archivo [${file.name}] subido y vinculado a item raíz: ${idRaizExistente}`),
                    error: (err) => console.error(`❌ Error subiendo adjunto [${file.name}]:`, err)
                });
            });
        }

        // 4. ELIMINAR LA FILA MOLDE ORIGINAL
        this.bloqueParaCostos.items.splice(indexOriginal, 1);

        // 5. INSERTAR CADA UNO DE LOS NUEVOS DESGLOSES
        filasDesdeModal.forEach((f, i) => {
            const fechaIniObj = parsearFechaLocal(f.fe_inicio || f.fe_detalle_proveedor);
            const fechaFinObj = parsearFechaLocal(f.fe_fin || f.fe_detallefinal_proveedor) || fechaIniObj;
            const strIni = formatearAStringYMD(fechaIniObj);
            const strFin = formatearAStringYMD(fechaFinObj);
            const metaCosto = f.costo_detalle_propio ? { ...f.costo_detalle_propio } : {};
            metaCosto.documentos_asociados = documentosYaGuardadosEnModal.map(d => ({
                id_doc: d.id_doc,
                name: d.name || d.nombre_archivo
            }));

            const nuevoItem = {
                ...this.itemParaCostos,
                id_presupuesto_item: null,
                id_item_raiz: idRaizExistente,
                de_serv: f.nuevo_proveedor || this.itemParaCostos.de_serv,
                de_proveedor: f.nuevo_detalle || this.itemParaCostos.de_proveedor,
                co_serv: f.co_serv !== undefined ? f.co_serv : this.itemParaCostos.co_serv,
                co_maestro: f.co_maestro !== undefined ? f.co_maestro : '',
                nu_personas: f.nu_pax,
                nu_pax_original: f.nu_pax,
                nu_servicios: f.nu_servicios,
                fe_inicio: fechaIniObj,
                fe_fin: fechaFinObj,
                fe_detalle_proveedor: strIni,
                fe_detallefinal_proveedor: strFin,
                fe_rango: this.generarTextoRango(fechaIniObj, fechaFinObj),
                mo_unitario_afec: f.uAfec,
                mo_unitario_inafec: f.uInaf,
                mo_total_afec: f.tAfec,
                mo_total_inafec: f.tInaf,
                mo_igv: f.igv,
                isIgvManual: false,
                _editandoIgv: false,
                _igvTexto: undefined,
                mo_otros: f.otros,
                mo_servicio: f.servicio,
                mo_tarifa_total: f.total - (f.servicio || 0) - (f.mo_tot_fee || 0),
                mo_total: f.total,
                costo_detalle_propio: metaCosto,
                documentos_guardados: documentosYaGuardadosEnModal,
                tieneCostosDetallados: true,
                isNew: true,
                selected: false
            };

            this.bloqueParaCostos.items.splice(indexOriginal + i, 0, nuevoItem);
            this.calcular(nuevoItem, this.bloqueParaCostos, 'otro');
        });

        // 6. ACTUALIZAR ESTADOS Y CERRAR
        this.bloqueParaCostos.isSaved = false;
        this.showModalCostos = false;
        this.itemParaCostos = null;
        this.cdr.detectChanges();

        // 7. CONFIRMACIÓN VISUAL
        Swal.fire({
            icon: 'success',
            title: 'Costos Aplicados',
            text: `Se actualizaron las fechas, montos y documentos adjuntos del presupuesto.`,
            timer: 1500,
            showConfirmButton: false
        });
    }

    // 1. Añade esta variable al inicio de la clase
    isDragging = false;

    // 2. Añade estos 3 métodos para el Drag & Drop
    onDragOver(event: DragEvent) {
        event.preventDefault();
        event.stopPropagation();
        this.isDragging = true;
    }

    onDragLeave(event: DragEvent) {
        event.preventDefault();
        event.stopPropagation();
        this.isDragging = false;
    }

    onFileDropped(event: DragEvent) {
        event.preventDefault();
        event.stopPropagation();
        this.isDragging = false;
        
        const files = event.dataTransfer?.files;
        if (files && files.length > 0) {
            for (let i = 0; i < files.length; i++) {
                this.procesarArchivoSeleccionado(files[i]);
            }
        }
    }

    // 3. Centralizamos la lógica de selección (para que funcione con Examinar y Drop)
    procesarArchivoSeleccionado(file: File) {
        const allowedExtensions = ['pdf', 'jpg', 'jpeg', 'png'];
        const fileExtension = file.name.split('.').pop()?.toLowerCase();
        if (fileExtension && allowedExtensions.includes(fileExtension)) {
            const yaExiste = this.formOrden.archivos.some(f => f.name === file.name && f.size === file.size);
            if (!yaExiste) {
                this.formOrden.archivos.push(file);
                this.formOrden.nombreArchivo = file.name; 
                this.cdr.detectChanges();
            }
        } else {
            Swal.fire('Archivo no permitido', `El archivo "${file.name}" no es PDF, JPG o PNG`, 'error');
        }
    }

    abrirModalResumen() {
    const items = this.recolectarTodosLosItems();
    const opActual = this.opcionesPresupuesto.find(o => o.id_presupuesto === this.idPresupuestoActivo);

    let gAfec = 0;
    let gInaf = 0;
    let gIgv = 0;
    let gFeeBase = 0;
    let gFeeIgv = 0;
    let gTotal = 0;

    items.forEach((it: any) => {
      gAfec += Number(it.mo_total_afec) || 0;
      gInaf += Number(it.mo_total_inafec) || 0;
      gIgv += Number(it.mo_igv) || 0;
      gFeeBase += Number(it.mo_fee) || 0;
      gFeeIgv += Number(it.mo_igv_fee) || 0;
      gTotal += Number(it.mo_total) || 0;
    });

    this.resumenOpcionActual = {
      titulo: opActual?.de_nombre_opcion || this.nombreOpcionInput || 'OPCIÓN ACTUAL',
      totalInafecta: this.round(gInaf),
      totalAfecta: this.round(gAfec + gFeeBase),
      totalIgv: this.round(gIgv + gFeeIgv),
      totalGeneral: this.round(gTotal)
    };

    this.isModalResumenOpen = true;
    this.cdr.detectChanges();
  }

  getConnectedRowLists(): string[] {
    return this.poolGrupos.map((_, idx) => `tbody-bloque-${idx}`);
  }

  onDropBloque(event: CdkDragDrop<any[]>) {
    if (this.esModoLectura()) return;
    if (event.previousIndex === event.currentIndex) return;

    moveItemInArray(this.poolGrupos, event.previousIndex, event.currentIndex);

    // Si algún bloque todavía tiene ítems nuevos sin guardar en BD, marcamos cambio pendiente
    const tieneItemsSinId = this.poolGrupos.some(b => b.items.some((it: any) => !it.id_presupuesto_item));
    if (tieneItemsSinId) {
      this.poolGrupos.forEach(b => (b.isSaved = false));
    }

    this.persistirOrdenBatch(true);
    this.cdr.detectChanges();
  }

  verPresupuestosActuales() { this.router.navigate(['/eventos', this.idEvento]); }
  volver() { this.router.navigate(['/eventos-list']); }
}