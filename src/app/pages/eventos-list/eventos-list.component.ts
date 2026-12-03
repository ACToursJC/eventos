import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { forkJoin, of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { EventosService } from '../../services/eventos.service';
import { EventoFormComponent } from '../eventos/evento-form/evento-form.component';
import { TooltipDirective } from '../../directives/tooltip';
import * as ExcelJS from 'exceljs';
import { saveAs } from 'file-saver';
import Swal from 'sweetalert2';

interface ConsolidadoCliente {
  id_evento: number;
  de_nombre_evento: string;
  cliente: string;
  co_cliente: string;
  de_invoice: string;
  nu_pax: number;
  fe_evento: any;
  nombre_opcion: string;
  items: any[];
  total_tarifa: number;
  total_fee_base: number;
  total_igv_fee: number;
  total_fee: number;
  total_servicio: number;
  total_afecto: number;
  total_inafecto: number;
  total_igv: number;
  total_otros: number;
  total_general: number;
}

@Component({
  selector: 'app-eventos-list',
  standalone: true,
  imports: [CommonModule, EventoFormComponent, TooltipDirective, FormsModule],
  templateUrl: './eventos-list.component.html',
  styleUrls: ['./eventos-list.component.css']
})
export class EventosListComponent implements OnInit {
  eventos: any[] = [];
  eventosFiltrados: any[] = [];
  isModalOpen = false;
  eventoParaEditar: any = null;
  cargando: boolean = false;

  // Modelos para filtros
  filterNombre: string = '';
  filterFechaInicio: string = '';
  filterFechaFin: string = '';

  // Estado del Modal de Consolidado (90% x 90%)
  isConsolidadoModalOpen = false;
  cargandoConsolidado = false;
  consolidadoPorCliente: ConsolidadoCliente[] = [];
  tituloConsolidado: string = '';
  resumenConsolidado = {
    totalClientes: 0,
    totalItems: 0,
    totalAfecto: 0,
    totalInafecto: 0,
    totalIgv: 0,
    totalOtros: 0,
    totalServicio: 0,
    totalTarifa: 0,
    totalFeeBase: 0,
    totalIgvFee: 0,
    totalFee: 0,
    totalGeneral: 0
  };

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
      const cumpleNombre =
        ev.de_nombre_evento.toLowerCase().includes(this.filterNombre.toLowerCase()) ||
        (ev.de_maestro_cl || '').toLowerCase().includes(this.filterNombre.toLowerCase());

      let cumpleFecha = true;
      if (ev.fe_evento) {
        const fechaEv = new Date(ev.fe_evento).getTime();
        if (this.filterFechaInicio) {
          cumpleFecha = cumpleFecha && fechaEv >= new Date(this.filterFechaInicio).getTime();
        }
        if (this.filterFechaFin) {
          cumpleFecha = cumpleFecha && fechaEv <= new Date(this.filterFechaFin).getTime();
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

  getEstado(ev: any): string {
    return ev.co_estado_evento === 'A' ? 'EN PROCESO' : 'FINALIZADO';
  }

  abrirModal() { this.eventoParaEditar = null; this.isModalOpen = true; }
  editarMaestro(ev: any) { this.eventoParaEditar = ev; this.isModalOpen = true; }
  irADetalle(id: number) { this.router.navigate(['/eventos', id, 'configurar']); }

  procesarGuardado(datos: any) {
    if (this.eventoParaEditar) {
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
        error: () => Swal.fire('Error', 'No se pudo guardar el evento', 'error')
      });
    }
  }

  eliminar(id: number) {
    Swal.fire({
      title: '¿Está seguro?',
      text: 'Se borrará el evento y sus presupuestos.',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#d33',
      confirmButtonText: 'Sí, eliminar'
    }).then(r => {
      if (r.isConfirmed) {
        this.eventosService.deleteEventoCompleto(id).subscribe(() => {
          this.cargarEventos();
          Swal.fire('Eliminado', 'Removido con éxito.', 'success');
        });
      }
    });
  }

  // =========================================================================
  // LÓGICA DE CONSOLIDADO MULTI-CLIENTE (COTIZACIÓN 1)
  // =========================================================================

  private round(v: any): number {
    const n = parseFloat(v);
    return isNaN(n) ? 0 : Number(n.toFixed(2));
  }

  private normalizarTexto(txt: string): string {
    return (txt || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toUpperCase()
      .trim();
  }

  generarTextoRango(inicio: any, fin: any): string {
    if (!inicio) return '';
    const f1 = new Date(inicio);
    const f2 = fin ? new Date(fin) : null;
    if (isNaN(f1.getTime())) return '';
    const opt: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'long' };
    return !f2 || isNaN(f2.getTime()) || f1.getTime() === f2.getTime()
      ? f1.toLocaleDateString('es-ES', opt)
      : `del ${f1.toLocaleDateString('es-ES', opt)} al ${f2.toLocaleDateString('es-ES', opt)}`;
  }

  /**
   * Extrae la COTIZACIÓN 1 de la lista de presupuestos de un evento:
   * - Excluye órdenes de pago (nu_version === 99).
   * - Busca las opciones cuyo grupo (antes de ' - ') sea "COTIZACIÓN 1".
   * - Si una opción de COTIZACIÓN 1 está aprobada ('A'), prioriza esa; si no, toma la primera creada.
   * - Respaldo: si fue renombrada, toma la aprobada o la primera versión existente.
   */
  private obtenerCotizacion1(presupuestos: any[]): any | null {
    const validos = (presupuestos || []).filter((p: any) => p.nu_version !== 99);
    if (validos.length === 0) return null;

    const ordenadosAsc = [...validos].sort(
      (a, b) => (a.nu_version || 0) - (b.nu_version || 0) || (a.id_presupuesto || 0) - (b.id_presupuesto || 0)
    );

    const opcionesCot1 = ordenadosAsc.filter((p: any) => {
      const grupo = this.normalizarTexto((p.de_nombre_opcion || '').split(' - ')[0]);
      return grupo === 'COTIZACION 1' || grupo.startsWith('COTIZACION 1 ');
    });

    if (opcionesCot1.length > 0) {
      return opcionesCot1.find(p => p.co_estado === 'A') || opcionesCot1[0];
    }

    return ordenadosAsc.find(p => p.co_estado === 'A') || ordenadosAsc[0];
  }

  private cargarDatosConsolidado(callback: () => void) {
    if (this.eventosFiltrados.length === 0) {
      Swal.fire('Sin resultados', 'No hay eventos en la búsqueda actual para consolidar.', 'info');
      return;
    }

    this.cargandoConsolidado = true;
    Swal.fire({
      title: 'Consolidando COTIZACIÓN 1...',
      text: `Procesando ${this.eventosFiltrados.length} cliente(s)...`,
      allowOutsideClick: false,
      didOpen: () => Swal.showLoading()
    });

    const peticiones = this.eventosFiltrados.map(ev =>
      this.eventosService.getPresupuestosPorEvento(ev.id_evento).pipe(
        catchError(() => of([]))
      )
    );

    forkJoin(peticiones).subscribe({
      next: (respuestas: any[][]) => {
        const gruposClientes: ConsolidadoCliente[] = [];

        let gItems = 0;
        let gAfecto = 0;
        let gInafecto = 0;
        let gIgv = 0;
        let gOtros = 0;
        let gServicio = 0;
        let gTarifa = 0;
        let gFeeBase = 0;
        let gIgvFee = 0;
        let gFee = 0;
        let gGeneral = 0;

        this.eventosFiltrados.forEach((ev, idx) => {
          const presusEvento = respuestas[idx] || [];
          const cot1 = this.obtenerCotizacion1(presusEvento);
          const rawItems = cot1?.detallePresupuesto || [];

          const itemsOrdenados = [...rawItems]
            .filter(it => it.tp_movimiento !== 'E')
            .sort((a, b) => {
              const catA = `${a.de_grupo || ''} ${a.de_subgrupo || ''}`;
              const catB = `${b.de_grupo || ''} ${b.de_subgrupo || ''}`;
              return catA.localeCompare(catB) || (a.nu_orden || 0) - (b.nu_orden || 0);
            })
            .map(it => ({
              ...it,
              fe_rango: this.generarTextoRango(it.fe_detalle_proveedor, it.fe_detallefinal_proveedor)
            }));

          const totAfecto = this.round(itemsOrdenados.reduce((acc, it) => acc + (parseFloat(it.mo_total_afec) || 0), 0));
          const totInafecto = this.round(itemsOrdenados.reduce((acc, it) => acc + (parseFloat(it.mo_total_inafec) || 0), 0));
          const totIgv = this.round(itemsOrdenados.reduce((acc, it) => acc + (parseFloat(it.mo_igv) || 0), 0));
          const totOtros = this.round(itemsOrdenados.reduce((acc, it) => acc + (parseFloat(it.mo_otros) || 0), 0));
          const totServicio = this.round(itemsOrdenados.reduce((acc, it) => acc + (parseFloat(it.mo_servicio) || 0), 0));
          const totTarifa = this.round(itemsOrdenados.reduce((acc, it) => acc + (parseFloat(it.mo_tarifa_total) || 0), 0));
          const totFeeBase = this.round(itemsOrdenados.reduce((acc, it) => acc + (parseFloat(it.mo_fee) || 0), 0));
          const totIgvFee = this.round(itemsOrdenados.reduce((acc, it) => acc + (parseFloat(it.mo_igv_fee) || 0), 0));
          const totFee = this.round(itemsOrdenados.reduce((acc, it) => acc + (parseFloat(it.mo_tot_fee) || 0), 0));
          const totGeneral = this.round(itemsOrdenados.reduce((acc, it) => acc + (parseFloat(it.mo_total) || 0), 0));

          gruposClientes.push({
            id_evento: ev.id_evento,
            de_nombre_evento: ev.de_nombre_evento || 'SIN NOMBRE',
            cliente: ev.de_maestro_cl || ev.co_cliente || 'CLIENTE SIN NOMBRE',
            co_cliente: ev.co_cliente || '',
            de_invoice: ev.de_invoice || '-',
            nu_pax: Number(ev.nu_pax) || 0,
            fe_evento: ev.fe_evento,
            nombre_opcion: cot1 ? cot1.de_nombre_opcion : 'SIN COTIZACIÓN 1',
            items: itemsOrdenados,
            total_afecto: totAfecto,
            total_inafecto: totInafecto,
            total_igv: totIgv,
            total_otros: totOtros,
            total_servicio: totServicio,
            total_tarifa: totTarifa,
            total_fee_base: totFeeBase,
            total_igv_fee: totIgvFee,
            total_fee: totFee,
            total_general: totGeneral
          });

          gItems += itemsOrdenados.length;
          gAfecto += totAfecto;
          gInafecto += totInafecto;
          gIgv += totIgv;
          gOtros += totOtros;
          gServicio += totServicio;
          gTarifa += totTarifa;
          gFeeBase += totFeeBase;
          gIgvFee += totIgvFee;
          gFee += totFee;
          gGeneral += totGeneral;
        });

        const nombresUnicos = Array.from(new Set(gruposClientes.map(c => c.de_nombre_evento.trim())));
        this.tituloConsolidado = this.filterNombre.trim()
          ? this.filterNombre.trim().toUpperCase()
          : (nombresUnicos.length === 1 ? nombresUnicos[0] : 'VARIOS EVENTOS');

        this.consolidadoPorCliente = gruposClientes;
        this.resumenConsolidado = {
          totalClientes: gruposClientes.length,
          totalItems: gItems,
          totalAfecto: this.round(gAfecto),
          totalInafecto: this.round(gInafecto),
          totalIgv: this.round(gIgv),
          totalOtros: this.round(gOtros),
          totalServicio: this.round(gServicio),
          totalTarifa: this.round(gTarifa),
          totalFeeBase: this.round(gFeeBase),
          totalIgvFee: this.round(gIgvFee),
          totalFee: this.round(gFee),
          totalGeneral: this.round(gGeneral)
        };

        this.cargandoConsolidado = false;
        Swal.close();
        this.cdr.detectChanges();
        callback();
      },
      error: (err) => {
        console.error('Error al consolidar eventos:', err);
        this.cargandoConsolidado = false;
        Swal.fire('Error', 'No se pudo obtener la información consolidada.', 'error');
      }
    });
  }

  abrirModalConsolidado() {
    this.cargarDatosConsolidado(() => {
      this.isConsolidadoModalOpen = true;
      this.cdr.detectChanges();
    });
  }

  cerrarModalConsolidado() {
    this.isConsolidadoModalOpen = false;
    this.cdr.detectChanges();
  }

  exportarConsolidadoDirectoExcel() {
    this.cargarDatosConsolidado(() => {
      this.exportarConsolidadoExcel();
    });
  }

  getIconoCategoria(grupo: string): string {
    const g = (grupo || '').toUpperCase();
    if (g.includes('ALOJ') || g.includes('HOTEL')) return 'fa-solid fa-bed text-secondary';
    if (g.includes('BOLET') || g.includes('AER') || g.includes('VUELO')) return 'fa-solid fa-plane text-secondary';
    if (g.includes('TRANS') || g.includes('MOVIL')) return 'fa-solid fa-bus text-secondary';
    if (g.includes('ALIM') || g.includes('CATER') || g.includes('CENA')) return 'fa-solid fa-utensils text-secondary';
    if (g.includes('SALON') || g.includes('EVEN')) return 'fa-solid fa-building text-secondary';
    return 'fa-solid fa-layer-group text-secondary';
  }

  // =========================================================================
  // EXPORTACIÓN A EXCEL EJECUTIVO (Tonos Sobrios y Grises Pastel)
  // =========================================================================
  async exportarConsolidadoExcel() {
    if (this.consolidadoPorCliente.length === 0) {
      Swal.fire('Sin datos', 'No hay registros para exportar.', 'info');
      return;
    }

    Swal.fire({ title: 'Generando Informe Excel...', allowOutsideClick: false, didOpen: () => Swal.showLoading() });

    try {
      const workbook = new ExcelJS.Workbook();
      const ws = workbook.addWorksheet('Consolidado Ejecutivo', {
        views: [{ state: 'frozen', ySplit: 4 }]
      });

      const borderSubtle: Partial<ExcelJS.Borders> = {
        top: { style: 'thin', color: { argb: 'FFD1D5DB' } },
        left: { style: 'thin', color: { argb: 'FFD1D5DB' } },
        bottom: { style: 'thin', color: { argb: 'FFD1D5DB' } },
        right: { style: 'thin', color: { argb: 'FFD1D5DB' } }
      };
      const borderSubtotal: Partial<ExcelJS.Borders> = {
        top: { style: 'thin', color: { argb: 'FF9CA3AF' } },
        bottom: { style: 'double', color: { argb: 'FF6B7280' } },
        left: { style: 'thin', color: { argb: 'FFD1D5DB' } },
        right: { style: 'thin', color: { argb: 'FFD1D5DB' } }
      };

      const styleCenter: Partial<ExcelJS.Alignment> = { vertical: 'middle', horizontal: 'center', wrapText: true };
      const styleRight: Partial<ExcelJS.Alignment> = { vertical: 'middle', horizontal: 'right' };
      const styleLeft: Partial<ExcelJS.Alignment> = { vertical: 'middle', horizontal: 'left', wrapText: true };

      // Paleta ejecutiva sobria (grises pastel y pizarra oscuro)
      const fillTitle = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } } as ExcelJS.Fill;       // Slate 800
      const fillHeader = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } } as ExcelJS.Fill;      // Slate 200
      const fillClientA = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE5E7EB' } } as ExcelJS.Fill;     // Gray 200 (Cliente par)
      const fillClientB = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEDF2F7' } } as ExcelJS.Fill;     // Gray-blue pastel (Cliente impar)
      const fillZebra = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFAFAFA' } } as ExcelJS.Fill;       // Casi blanco
      const fillSubtotal = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF3F4F6' } } as ExcelJS.Fill;    // Gray 100
      const fillGrandTotal = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFD1D5DB' } } as ExcelJS.Fill;  // Gray 300

      ws.columns = [
        { width: 24 }, // A: Categoría
        { width: 26 }, // B: Servicio / Alojamiento
        { width: 7 },  // C: Pax
        { width: 7 },  // D: Serv.
        { width: 38 }, // E: Detalle / Fechas
        { width: 11 }, // F: U. Afec
        { width: 12 }, // G: T. Afec
        { width: 11 }, // H: U. Inaf
        { width: 12 }, // I: T. Inaf
        { width: 11 }, // J: IGV
        { width: 11 }, // K: Otros
        { width: 11 }, // L: Servicio
        { width: 13 }, // M: Tarifa Total
        { width: 12 }, // N: Fee Base
        { width: 11 }, // O: IGV Fee
        { width: 12 }, // P: Total Fee
        { width: 15 }  // Q: TOTAL
      ];

      // 1. TÍTULO EJECUTIVO
      ws.mergeCells('A1:Q1');
      const titleCell = ws.getCell('A1');
      titleCell.value = `INFORME CONSOLIDADO DE EVENTO — ${this.tituloConsolidado} (COTIZACIÓN 1)`;
      titleCell.fill = fillTitle;
      titleCell.font = { name: 'Calibri', color: { argb: 'FFFFFFFF' }, bold: true, size: 12 };
      titleCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
      ws.getRow(1).height = 28;

      // 2. METADATA SOBRIA
      ws.mergeCells('A2:Q2');
      const metaCell = ws.getCell('A2');
      metaCell.value = `Fecha de Emisión: ${new Date().toLocaleDateString('es-PE')}   |   Federaciones / Clientes: ${this.resumenConsolidado.totalClientes}   |   Servicios Consolidados: ${this.resumenConsolidado.totalItems}   |   Moneda: USD`;
      metaCell.fill = fillZebra;
      metaCell.font = { name: 'Calibri', size: 9, color: { argb: 'FF475569' }, italic: true };
      metaCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
      metaCell.border = borderSubtle;
      ws.getRow(2).height = 20;

      ws.addRow([]).height = 8;

      // 3. CABECERA DE TABLA
      const headerRow = ws.addRow([
        'Categoría / Subgrupo', 'Servicio / Alojamiento', 'Pax', 'Serv.', 'Detalle / Fechas',
        'U. Afec', 'T. Afec', 'U. Inaf', 'T. Inaf', 'IGV 18%', 'Otros', 'Servicio', 'Tarifa Total',
        'Fee Base', 'IGV Fee', 'Total Fee', 'TOTAL USD'
      ]);
      headerRow.height = 24;
      headerRow.eachCell((c) => {
        c.fill = fillHeader;
        c.border = borderSubtle;
        c.alignment = styleCenter;
        c.font = { name: 'Calibri', bold: true, size: 9, color: { argb: 'FF1E293B' } };
      });

      // 4. BLOQUES POR CLIENTE / FEDERACIÓN CON TONOS GRISES PASTELES ALTERNADOS
      this.consolidadoPorCliente.forEach((cl, clientIndex) => {
        const fillClienteBanner = clientIndex % 2 === 0 ? fillClientA : fillClientB;

        const clientRow = ws.addRow([
          `${clientIndex + 1}. ${cl.cliente}   —   ${cl.nombre_opcion}   |   Pax: ${cl.nu_pax}   |   Invoice: ${cl.de_invoice}`
        ]);
        ws.mergeCells(`A${clientRow.number}:Q${clientRow.number}`);
        clientRow.height = 22;
        const cc = clientRow.getCell(1);
        cc.fill = fillClienteBanner;
        cc.font = { name: 'Calibri', bold: true, color: { argb: 'FF111827' }, size: 9.5 };
        cc.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
        cc.border = borderSubtle;

        if (cl.items.length === 0) {
          const emptyRow = ws.addRow(['Sin ítems registrados en Cotización 1']);
          ws.mergeCells(`A${emptyRow.number}:Q${emptyRow.number}`);
          emptyRow.getCell(1).alignment = styleCenter;
          emptyRow.getCell(1).font = { name: 'Calibri', italic: true, size: 9, color: { argb: 'FF6B7280' } };
          emptyRow.getCell(1).border = borderSubtle;
        } else {
          cl.items.forEach((it, itemIdx) => {
            const detalle = it.fe_rango
              ? `${it.de_proveedor || ''}\n${it.fe_rango}`.trim()
              : (it.de_proveedor || '-');

            const row = ws.addRow([
              `${it.de_grupo || 'SIN GRUPO'} > ${it.de_subgrupo || 'GENERAL'}`,
              it.de_serv || '-',
              Number(it.nu_personas) || 0,
              Number(it.nu_servicios) || 0,
              detalle,
              Number(it.mo_unitario_afec) || 0,
              Number(it.mo_total_afec) || 0,
              Number(it.mo_unitario_inafec) || 0,
              Number(it.mo_total_inafec) || 0,
              Number(it.mo_igv) || 0,
              Number(it.mo_otros) || 0,
              Number(it.mo_servicio) || 0,
              Number(it.mo_tarifa_total) || 0,
              Number(it.mo_fee) || 0,
              Number(it.mo_igv_fee) || 0,
              Number(it.mo_tot_fee) || 0,
              Number(it.mo_total) || 0
            ]);

            row.eachCell((c, col) => {
              c.border = borderSubtle;
              c.font = { name: 'Calibri', size: 8.5, color: { argb: 'FF1F2937' }, bold: col === 17 };
              if (itemIdx % 2 === 1) c.fill = fillZebra;

              if (col === 1 || col === 2 || col === 5) c.alignment = styleLeft;
              else if (col === 3 || col === 4) c.alignment = styleCenter;
              else {
                c.numFmt = '#,##0.00';
                c.alignment = styleRight;
              }
            });
          });
        }

        // Subtotal Cliente sobrio
        const subRow = ws.addRow([
          '', '', '', '', `SUB-TOTAL ${cl.cliente}`,
          '', cl.total_afecto, '', cl.total_inafecto, cl.total_igv, cl.total_otros, cl.total_servicio,
          cl.total_tarifa, cl.total_fee_base, cl.total_igv_fee, cl.total_fee, cl.total_general
        ]);
        ws.mergeCells(`A${subRow.number}:D${subRow.number}`);
        subRow.height = 20;
        subRow.eachCell((c, col) => {
          c.font = { name: 'Calibri', bold: true, size: 8.5, color: { argb: 'FF111827' } };
          c.fill = fillSubtotal;
          c.border = borderSubtotal;
          if (col === 5) c.alignment = styleRight;
          if (col >= 6) {
            c.numFmt = '#,##0.00';
            c.alignment = styleRight;
          }
        });

        // Separador sutil entre clientes
        ws.addRow([]).height = 6;
      });

      // 5. TOTAL GENERAL CONSOLIDADO
      const totalRow = ws.addRow([
        '', '', '', '', 'TOTAL GENERAL DEL EVENTO',
        '',
        this.resumenConsolidado.totalAfecto,
        '',
        this.resumenConsolidado.totalInafecto,
        this.resumenConsolidado.totalIgv,
        this.resumenConsolidado.totalOtros,
        this.resumenConsolidado.totalServicio,
        this.resumenConsolidado.totalTarifa,
        this.resumenConsolidado.totalFeeBase,
        this.resumenConsolidado.totalIgvFee,
        this.resumenConsolidado.totalFee,
        this.resumenConsolidado.totalGeneral
      ]);
      ws.mergeCells(`A${totalRow.number}:D${totalRow.number}`);
      totalRow.height = 24;
      totalRow.eachCell((c, col) => {
        c.font = { name: 'Calibri', bold: true, size: 9.5, color: { argb: 'FF0F172A' } };
        c.fill = fillGrandTotal;
        c.border = borderSubtotal;
        if (col === 5) c.alignment = styleRight;
        if (col >= 6) {
          c.numFmt = '#,##0.00';
          c.alignment = styleRight;
        }
      });

      // 6. CUADRO RESUMEN EJECUTIVO
      ws.addRow([]);
      const cuadro = [
        { label: 'TOTAL TARIFA NETA + IMPUESTOS', value: this.resumenConsolidado.totalTarifa, isFinal: false },
        { label: 'TOTAL FEE DE GESTIÓN (INC. IGV)', value: this.resumenConsolidado.totalFee, isFinal: false },
        ...(this.resumenConsolidado.totalServicio > 0
          ? [{ label: 'TOTAL SERVICIOS ADICIONALES', value: this.resumenConsolidado.totalServicio, isFinal: false }]
          : []),
        { label: 'TOTAL GENERAL CONSOLIDADO USD', value: this.resumenConsolidado.totalGeneral, isFinal: true }
      ];

      cuadro.forEach(item => {
        const r = ws.addRow(['', '', '', '', '', '', '', '', '', '', '', '', '', item.label, '', '', item.value]);
        ws.mergeCells(`N${r.number}:P${r.number}`);
        r.height = 20;
        const cellL = r.getCell(14);
        const cellV = r.getCell(17);

        cellL.border = borderSubtle;
        cellL.alignment = styleRight;
        cellL.fill = item.isFinal ? fillTitle : fillSubtotal;
        cellL.font = { name: 'Calibri', bold: true, size: 9, color: { argb: item.isFinal ? 'FFFFFFFF' : 'FF1E293B' } };

        cellV.border = borderSubtle;
        cellV.numFmt = '$ #,##0.00';
        cellV.alignment = styleRight;
        cellV.fill = item.isFinal ? fillHeader : { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFFFFF' } };
        cellV.font = { name: 'Calibri', bold: true, size: item.isFinal ? 10.5 : 9.5, color: { argb: 'FF0F172A' } };
      });

      const buffer = await workbook.xlsx.writeBuffer();
      const nombreLimpio = (this.tituloConsolidado || 'EVENTO').replace(/[^a-zA-Z0-9_-]/g, '_');
      saveAs(new Blob([buffer]), `CONSOLIDADO_${nombreLimpio}_COT1.xlsx`);
      Swal.close();
    } catch (error) {
      console.error(error);
      Swal.fire('Error', 'No se pudo generar el archivo Excel.', 'error');
    }
  }

  // =========================================================================
  // EXPORTACIÓN A PDF EJECUTIVO (Mismo estilo sobrio)
  // =========================================================================
  exportarConsolidadoPdf() {
    if (this.consolidadoPorCliente.length === 0) {
      Swal.fire('Sin datos', 'No hay registros para exportar a PDF.', 'info');
      return;
    }

    const fmt = (n: any) =>
      (Number(n) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

    const bloquesHtml = this.consolidadoPorCliente
      .map((cl, idx) => {
        const bannerBg = idx % 2 === 0 ? '#e5e7eb' : '#edf2f7';
        const filasHtml =
          cl.items.length === 0
            ? `<tr><td colspan="12" style="text-align:center;color:#6b7280;font-style:italic;padding:8px;">Sin ítems registrados en Cotización 1</td></tr>`
            : cl.items
                .map(
                  it => `
              <tr>
                <td>${it.de_grupo || 'SIN GRUPO'} &gt; ${it.de_subgrupo || 'GENERAL'}</td>
                <td>${it.de_serv || '-'}</td>
                <td class="c">${it.nu_personas || 0}</td>
                <td class="c">${it.nu_servicios || 0}</td>
                <td>${it.de_proveedor || ''}${it.fe_rango ? '<br><small style="color:#475569;">' + it.fe_rango + '</small>' : ''}</td>
                <td class="r">${fmt(it.mo_total_afec)}</td>
                <td class="r">${fmt(it.mo_total_inafec)}</td>
                <td class="r">${fmt(it.mo_igv)}</td>
                <td class="r">${fmt(it.mo_otros)}</td>
                <td class="r fw">${fmt(it.mo_tarifa_total)}</td>
                <td class="r">${fmt(it.mo_tot_fee)}</td>
                <td class="r fw bg-tot">${fmt(it.mo_total)}</td>
              </tr>`
                )
                .join('');

        return `
          <div class="client-block">
            <div class="client-banner" style="background:${bannerBg};">
              <span><strong>${idx + 1}. ${cl.cliente}</strong> &nbsp;|&nbsp; ${cl.de_nombre_evento}</span>
              <span>${cl.nombre_opcion} &nbsp;|&nbsp; Pax: ${cl.nu_pax} &nbsp;|&nbsp; Invoice: ${cl.de_invoice}</span>
            </div>
            <table>
              <thead>
                <tr>
                  <th>Categoría</th>
                  <th>Servicio / Alojamiento</th>
                  <th class="c">Pax</th>
                  <th class="c">Serv.</th>
                  <th>Detalle / Fechas</th>
                  <th class="r">T. Afec</th>
                  <th class="r">T. Inaf</th>
                  <th class="r">IGV</th>
                  <th class="r">Otros</th>
                  <th class="r">Tarifa</th>
                  <th class="r">Total Fee</th>
                  <th class="r">TOTAL USD</th>
                </tr>
              </thead>
              <tbody>${filasHtml}</tbody>
              <tfoot>
                <tr>
                  <td colspan="5" class="r fw">SUB-TOTAL ${cl.cliente}:</td>
                  <td class="r fw">${fmt(cl.total_afecto)}</td>
                  <td class="r fw">${fmt(cl.total_inafecto)}</td>
                  <td class="r fw">${fmt(cl.total_igv)}</td>
                  <td class="r fw">${fmt(cl.total_otros)}</td>
                  <td class="r fw">${fmt(cl.total_tarifa)}</td>
                  <td class="r fw">${fmt(cl.total_fee)}</td>
                  <td class="r fw bg-tot">${fmt(cl.total_general)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        `;
      })
      .join('');

    const htmlDoc = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <title>Consolidado ${this.tituloConsolidado}</title>
        <style>
          @page { size: landscape; margin: 10mm; }
          body { font-family: 'Segoe UI', Arial, sans-serif; font-size: 9px; color: #1f2937; margin: 0; }
          .doc-header { background: #1e293b; color: #fff; padding: 10px 14px; display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; }
          .doc-header h2 { margin: 0; font-size: 13px; letter-spacing: 0.4px; }
          .client-block { margin-bottom: 14px; page-break-inside: avoid; }
          .client-banner { color: #111827; padding: 6px 10px; font-size: 9.5px; display: flex; justify-content: space-between; border: 1px solid #cbd5e1; border-bottom: none; }
          table { width: 100%; border-collapse: collapse; }
          th, td { border: 1px solid #cbd5e1; padding: 4px 6px; vertical-align: middle; }
          thead th { background: #e2e8f0; color: #1e293b; font-size: 8.5px; font-weight: bold; }
          tfoot td { background: #f3f4f6; }
          .r { text-align: right; }
          .c { text-align: center; }
          .fw { font-weight: bold; }
          .bg-tot { background: #f8fafc; }
          .grand-bar { margin-top: 12px; border: 1px solid #1e293b; background: #f8fafc; padding: 10px 14px; display: flex; justify-content: space-between; align-items: center; page-break-inside: avoid; }
          .kpi-group { display: flex; gap: 26px; }
          .kpi { text-align: right; }
          .kpi small { display: block; color: #64748b; font-weight: bold; font-size: 8px; }
          .kpi span { font-size: 13px; font-weight: bold; color: #0f172a; }
        </style>
      </head>
      <body>
        <div class="doc-header">
          <h2>INFORME CONSOLIDADO DE EVENTO: ${this.tituloConsolidado} (COTIZACIÓN 1)</h2>
          <div>Clientes: <strong>${this.resumenConsolidado.totalClientes}</strong> &nbsp;|&nbsp; Servicios: <strong>${this.resumenConsolidado.totalItems}</strong> &nbsp;|&nbsp; Fecha: ${new Date().toLocaleDateString('es-PE')}</div>
        </div>
        ${bloquesHtml}
        <div class="grand-bar">
          <div><strong>TOTALES GENERALES DEL EVENTO</strong></div>
          <div class="kpi-group">
            <div class="kpi"><small>TOTAL TARIFA</small><span>$ ${fmt(this.resumenConsolidado.totalTarifa)}</span></div>
            <div class="kpi"><small>TOTAL FEE (INC. IGV)</small><span>$ ${fmt(this.resumenConsolidado.totalFee)}</span></div>
            <div class="kpi"><small>TOTAL GENERAL (CON FEE)</small><span>$ ${fmt(this.resumenConsolidado.totalGeneral)}</span></div>
          </div>
        </div>
      </body>
      </html>
    `;

    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    document.body.appendChild(iframe);

    const doc = iframe.contentWindow?.document;
    if (doc) {
      doc.open();
      doc.write(htmlDoc);
      doc.close();
      setTimeout(() => {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
        setTimeout(() => document.body.removeChild(iframe), 1000);
      }, 250);
    }
  }
}