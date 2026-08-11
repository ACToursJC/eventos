import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { EventoFormComponent } from './evento-form/evento-form.component';
import { EventoPresupuestoComponent } from './evento-presupuesto/evento-presupuesto.component';
import { EventosService } from '../../services/eventos.service';
import { FormsModule } from '@angular/forms';
import * as ExcelJS from 'exceljs';
import { saveAs } from 'file-saver';
import Swal from 'sweetalert2';

@Component({
  selector: 'app-eventos',
  standalone: true,
  imports: [
    CommonModule, 
    EventoFormComponent, 
    EventoPresupuestoComponent, 
    FormsModule
  ],
  templateUrl: './eventos.component.html',
  styleUrls: ['./eventos.component.css']
})
export class EventosComponent implements OnInit {
  idEvento!: number;
  evento: any = null;
  presupuestos: any[] = [];
  activeTab: number = 0;
  gruposPresupuestos: any[] = []; 
  activeTabIndex: number = 0;
  
  isModalEmailOpen = false;
  emailDestinatario: string = '';
  presupuestoParaEmail: any = null;
  
  isModalEventoOpen = false;
  isModalPresupuestoOpen = false;

  dataParaEditarEvento: any = null;
  dataParaDuplicar: any[] = [];
  presupuestoSeleccionadoId: number | null = null;
  idPresupuestoPadreParaNuevo: number | null = null;

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private eventosService: EventosService,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit() {
    this.route.paramMap.subscribe(params => {
      const id = params.get('id');
      if (id) {
        this.idEvento = Number(id);
        this.cargarDatosMaestros();
        this.cargarYAgruparPresupuestos();
      }
    });
  }

  cargarDatosMaestros() {
    this.eventosService.getEventos().subscribe(lista => {
      this.evento = lista.find((e: any) => (e.id_evento || e.ID_EVENTO) === this.idEvento);
      this.cdr.detectChanges();
    });
  }

  cargarYAgruparPresupuestos() {
    this.eventosService.getPresupuestosPorEvento(this.idEvento).subscribe({
      next: (data) => {
        this.presupuestos = data.map(p => {
          if (p.detallePresupuesto) {
            p.detallePresupuesto = p.detallePresupuesto.map((it: any) => ({
              ...it,
              fe_rango: this.generarTextoRango(it.fe_detalle_proveedor, it.fe_detallefinal_proveedor)
            }));
          }
          return p;
        });

        const raices = this.presupuestos.filter(p => !p.id_presupuesto_padre);
        const hijos = this.presupuestos.filter(p => p.id_presupuesto_padre);

        this.gruposPresupuestos = raices.map(raiz => {
          const versionesDelGrupo = [raiz, ...hijos.filter(h => this.obtenerIdRaiz(h, this.presupuestos) === raiz.id_presupuesto)];
          
          return {
            maestro: raiz,
            // CORRECCIÓN: Orden cronológico (v1, v2, v3...)
            versiones: versionesDelGrupo.sort((a, b) => a.nu_version - b.nu_version)
          };
        });

        this.cdr.detectChanges();
      }
    });
  }

  getPorcentajeAprobado(grupo: any): number {
    if (!grupo.versiones || grupo.versiones.length === 0) return 0;
    const aprobados = grupo.versiones.filter((v: any) => v.co_estado === 'A').length;
    return Math.round((aprobados / grupo.versiones.length) * 100);
  }

  obtenerIdRaiz(p: any, todos: any[]): number {
    if (!p.id_presupuesto_padre) return p.id_presupuesto;
    const padre = todos.find(item => item.id_presupuesto === p.id_presupuesto_padre);
    return padre ? this.obtenerIdRaiz(padre, todos) : p.id_presupuesto;
  }

  cargarPresupuestos() {
    this.eventosService.getPresupuestosPorEvento(this.idEvento).subscribe(data => {
      this.presupuestos = data.map(p => {
        if (p.detallePresupuesto) {
          p.detallePresupuesto = p.detallePresupuesto.map((it: any) => ({
            ...it,
            fe_rango: this.generarTextoRango(it.fe_detalle_proveedor, it.fe_detallefinal_proveedor)
          }));
        }
        return p;
      });
      if (this.presupuestos.length > 0) this.activeTab = 0;
      this.cdr.detectChanges();
    });
  }

  generarTextoRango(inicio: any, fin: any): string {
    if (!inicio) return '';
    const f1 = new Date(inicio);
    const f2 = fin ? new Date(fin) : null;
    const opciones: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'long' };

    if (!f2 || f1.getTime() === f2.getTime()) {
      return f1.toLocaleDateString('es-ES', opciones);
    } else {
      return `del ${f1.toLocaleDateString('es-ES', opciones)} al ${f2.toLocaleDateString('es-ES', opciones)}`;
    }
  }

  /*emitirConsolidado() {
    Swal.fire({ title: 'Generando Consolidado...', didOpen: () => { Swal.showLoading(); } });

    this.eventosService.getConsolidado(this.idEvento).subscribe({
      next: (items) => {
        if (!items || items.length === 0) {
          Swal.fire('Atención', 'No hay presupuestos aprobados para consolidar.', 'warning');
          return;
        }

        // Procesar items consolidados (fechas y totales)
        const itemsConsolidados = items.map(it => ({
          ...it,
          fe_rango: this.generarTextoRango(it.fe_detalle_proveedor, it.fe_detallefinal_proveedor)
        }));

        const objetoConsolidado = {
          nu_version: 'CONSOLIDADO FINAL',
          detallePresupuesto: itemsConsolidados,
          totalGeneral: itemsConsolidados.reduce((acc, cur) => acc + (parseFloat(cur.mo_total) || 0), 0)
        };

        this.generarExcel(objetoConsolidado, true);
        Swal.close();
      },
      error: () => Swal.fire('Error', 'No se pudo obtener el consolidado', 'error')
    });
  }*/

  emitirConsolidado(idPresupuesto?: number) {
    // 1. Buscamos si ya existe un consolidado pendiente (Borrador)
    const borrador = idPresupuesto 
        ? this.presupuestos.find(p => p.id_presupuesto === idPresupuesto)
        : this.presupuestos.find(p => p.de_nombre_opcion === 'CONSOLIDADO' && p.co_estado !== 'A');

    if (borrador) {
        // 2. Si existe, navegamos pasando el ID para EDITARLO
        this.router.navigate(['/eventos', this.idEvento, 'consolidado'], { 
            queryParams: { edit: borrador.id_presupuesto } 
        });
    } else {
        // 3. Si no existe, es la primera vez (CREACIÓN)
        this.router.navigate(['/eventos', this.idEvento, 'consolidado']);
    }
  }

  // --- ACCIONES DE FICHA MAESTRA ---
  abrirModalEditarEvento() {
    this.dataParaEditarEvento = { ...this.evento };
    this.isModalEventoOpen = true;
  }

  procesarEdicionEvento(datos: any) {
    this.eventosService.updateEvento(this.idEvento, datos).subscribe(() => {
      this.cargarDatosMaestros();
      this.cerrarModales();
      Swal.fire('Actualizado', 'La ficha técnica ha sido actualizada', 'success');
    });
  }

  borrarEventoCompleto() {
    Swal.fire({
      title: '¿Eliminar Evento?',
      text: "Esta acción borrará el evento y todos sus presupuestos asociados.",
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#d33',
      confirmButtonText: 'Sí, eliminar todo'
    }).then((result) => {
      if (result.isConfirmed) {
        this.eventosService.deleteEventoCompleto(this.idEvento).subscribe(() => {
          this.router.navigate(['/eventos-list']);
        });
      }
    });
  }

  abrirModalNuevoPresupuesto() {
    this.presupuestoSeleccionadoId = null;
    this.idPresupuestoPadreParaNuevo = null;
    this.dataParaDuplicar = [];
    this.isModalPresupuestoOpen = true;
  }

  modificarItems(p: any) {
    if (p.co_estado === 'A') return;
    this.presupuestoSeleccionadoId = p.id_presupuesto;
    this.idPresupuestoPadreParaNuevo = p.id_presupuesto_padre;
    this.dataParaDuplicar = JSON.parse(JSON.stringify(p.detallePresupuesto));
    this.isModalPresupuestoOpen = true;
    this.router.navigate(['/eventos', this.idEvento, 'configurar', p.id_presupuesto]);
  }

  guardarDetallePresupuesto(items: any[]) {
    const payload = { 
        id_evento: this.idEvento, 
        id_presupuesto: this.presupuestoSeleccionadoId, 
        id_presupuesto_padre: this.idPresupuestoPadreParaNuevo,
        items: items 
    };
    this.eventosService.guardarPresupuestoCompleto(payload).subscribe(() => {
      this.cargarYAgruparPresupuestos();
      this.cerrarModales();
      Swal.fire('¡Éxito!', 'Guardado correctamente.', 'success');
    });
  }

  duplicarPresupuesto(p: any) {
  this.presupuestoSeleccionadoId = null; 
  
  this.idPresupuestoPadreParaNuevo = (p.co_estado === 'A') ? p.id_presupuesto : null;

  this.dataParaDuplicar = JSON.parse(JSON.stringify(p.detallePresupuesto)).map((it: any) => ({
    ...it,
    // CLAVE: Mantener el id_item_raiz original para el consolidado
    id_item_raiz: it.id_item_raiz || it.id_presupuesto_item, 
    id_item_sustituido: it.id_presupuesto_item,
    id_presupuesto_item: null, // Es un nuevo registro en la tabla
    nu_presupuesto: null
  }));
  this.isModalPresupuestoOpen = true;
}

  agregarVersionEnBlanco(p: any) {
    this.presupuestoSeleccionadoId = null;
    this.idPresupuestoPadreParaNuevo = p.id_presupuesto;
    this.dataParaDuplicar = [];
    this.isModalPresupuestoOpen = true;
  }

  existeAprobadoGlobal(): boolean {
    return this.presupuestos.some(p => p.co_estado === 'A' && p.de_nombre_opcion !== 'CONSOLIDADO');
  }

  eliminarPresupuesto(presu: any) {
    Swal.fire({
      title: '¿Eliminar esta versión?',
      text: `Se borrará permanentemente la ${presu.de_nombre_opcion} y todos sus servicios.`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#d33',
      cancelButtonColor: '#3085d6',
      confirmButtonText: 'Sí, eliminar',
      cancelButtonText: 'Cancelar'
    }).then((result) => {
      if (result.isConfirmed) {
        // Mostrar cargando
        Swal.fire({
          title: 'Eliminando...',
          allowOutsideClick: false,
          didOpen: () => { Swal.showLoading(); }
        });

        this.eventosService.deletePresupuesto(presu.id_presupuesto).subscribe({
          next: () => {
            this.cargarYAgruparPresupuestos();
            
            Swal.fire(
              '¡Eliminado!',
              'El presupuesto ha sido borrado con éxito.',
              'success'
            );
          },
          error: (err) => {
            console.error(err);
            Swal.fire(
              'Error',
              'No se pudo eliminar el presupuesto. Intente de nuevo.',
              'error'
            );
          }
        });
      }
    });
  }

  aprobarPresupuesto(p: any) {
    const esConsolidado = p.de_nombre_opcion === 'CONSOLIDADO';
    const titulo = esConsolidado ? '¿Finalizar Todo el Proceso?' : '¿Aprobar Versión?';
    
    Swal.fire({
      title: titulo,
      text: esConsolidado ? "Se cerrará el evento definitivamente." : "Se bloqueará esta versión.",
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Sí, Confirmar'
    }).then((result) => {
      if (result.isConfirmed) {
        this.eventosService.aprobarPresupuesto(p.id_presupuesto).subscribe(() => {
          this.cargarYAgruparPresupuestos();
          Swal.fire('Éxito', esConsolidado ? 'Proceso finalizado.' : 'Aprobado correctamente.', 'success');
        });
      }
    });
  }

  sumarColumna(presu: any, prop: string): number {
    if (!presu.detallePresupuesto) return 0;
    return presu.detallePresupuesto.reduce((acc: number, item: any) => acc + (parseFloat(item[prop]) || 0), 0);
  }

  obtenerBloquesDePresupuesto(items: any[]) {
    const bloques: any[] = [];
    items.forEach(it => {
      // Definimos la llave del bloque
      const nombreGrupo = it.de_grupo || 'SIN CATEGORÍA';
      const nombreSub = it.de_subgrupo || 'GENERAL';
      
      let bloque = bloques.find(b => b.de_grupo === nombreGrupo && b.de_subgrupo === nombreSub);
      
      if (!bloque) {
        bloque = {
          de_grupo: nombreGrupo,
          de_subgrupo: nombreSub,
          items: []
        };
        bloques.push(bloque);
      }
      bloque.items.push(it);
    });
    return bloques;
  }

  // Sumar columnas por bloque para los subtotales
  sumarColumnaBloque(items: any[], prop: string): number {
    return items.reduce((acc, it) => acc + (parseFloat(it[prop]) || 0), 0);
  }

  getResumenInafecta(p: any): number { return this.sumarColumna(p, 'mo_total_inafec'); }
  getResumenAfecta(p: any): number { return this.sumarColumna(p, 'mo_total_afec') + this.sumarColumna(p, 'mo_fee'); }
  getResumenIGV(p: any): number { return this.getResumenAfecta(p) * 0.18; }
  getResumenTotal(p: any): number { return this.getResumenInafecta(p) + this.getResumenAfecta(p) + this.getResumenIGV(p); }

  cerrarModales() {
    this.isModalEventoOpen = false;
    this.isModalPresupuestoOpen = false;
    this.dataParaDuplicar = [];
    this.dataParaEditarEvento = null;
  }

  volver() { this.router.navigate(['/eventos-list']); }

  // --- GENERACIÓN EXCEL (CORREGIDO) ---
  async generarExcel(presu: any, esConsolidado: boolean = false) {
    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet('Presupuesto');
    
    const borderThin: Partial<ExcelJS.Borders> = {
      top: { style: 'thin' as ExcelJS.BorderStyle }, left: { style: 'thin' as ExcelJS.BorderStyle },
      bottom: { style: 'thin' as ExcelJS.BorderStyle }, right: { style: 'thin' as ExcelJS.BorderStyle }
    };
    const styleCenter: Partial<ExcelJS.Alignment> = { vertical: 'middle', horizontal: 'center', wrapText: true };
    const styleRight: Partial<ExcelJS.Alignment> = { vertical: 'middle', horizontal: 'right' };

    const fillDarkBlue: ExcelJS.Fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF001d3d' } };
    const fillGrey: ExcelJS.Fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8F9FA' } };
    const fillCeleste: ExcelJS.Fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFBDE0FE' } };
    const fillVerdeStrong: ExcelJS.Fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF99D98C' } };
    const fillAzulMedio: ExcelJS.Fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFA2D2FF' } };
    const fillCianTotal: ExcelJS.Fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF48CAE4' } };
    const fillDataVerde: ExcelJS.Fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE8F5E9' } };

    worksheet.columns = Array(15).fill({ width: 12 });
    worksheet.getColumn(4).width = 30; 
    worksheet.getColumn(5).width = 25;

    // --- 1. TÍTULO ---
    worksheet.mergeCells('A1:O1');
    const tCell = worksheet.getCell('A1');
    tCell.value = (esConsolidado ? 'PRESUPUESTO DE SERVICIOS' : 'PRESUPUESTO DE SERVICIOS') as ExcelJS.CellValue;
    tCell.fill = fillDarkBlue; tCell.font = { color: { argb: 'FFFFFFFF' }, bold: true, size: 14 };
    tCell.alignment = styleCenter;

    // --- 2. FICHA TÉCNICA ---
    const fichaData = [
      { l1: 'Cliente:', v1: this.evento.co_cliente, l2: 'Nombre del proveedor:', v2: this.evento.de_proveedor },
      { l1: 'Pax:', v1: this.evento.nu_pax, l2: 'Nombre del evento:', v2: this.evento.de_nombre_evento },
      { l1: 'Categoría:', v1: this.evento.de_categoria || '-', l2: 'OBSERVACIONES:', v2: this.evento.de_observacion || '-' }
    ];

    fichaData.forEach((f, i) => {
      const rowIdx = i + 2;
      const row = worksheet.getRow(rowIdx);
      row.getCell(1).value = f.l1 as ExcelJS.CellValue;
      row.getCell(2).value = f.v1 as ExcelJS.CellValue;
      row.getCell(8).value = f.l2 as ExcelJS.CellValue;
      row.getCell(11).value = f.v2 as ExcelJS.CellValue;
      worksheet.mergeCells(`B${rowIdx}:G${rowIdx}`); 
      worksheet.mergeCells(`H${rowIdx}:J${rowIdx}`); 
      worksheet.mergeCells(`K${rowIdx}:O${rowIdx}`); 
      for (let c = 1; c <= 15; c++) {
        const cell = row.getCell(c);
        cell.border = borderThin;
        cell.font = { size: 9, name: 'Segoe UI' };
        cell.alignment = { vertical: 'middle', horizontal: 'left' };
        if (c === 1 || (c >= 8 && c <= 10)) {
          cell.fill = fillGrey;
          cell.font = { bold: true, size: 9, name: 'Segoe UI' };
        }
      }
    });

    worksheet.addRow([]);

    // --- 3. HEADER DETALLE ---
    worksheet.mergeCells('A6:O6');
    const hDetalle = worksheet.getCell('A6');
    hDetalle.value = 'DETALLE DE SERVICIOS';
    hDetalle.fill = fillDarkBlue; hDetalle.font = { color: { argb: 'FFFFFFFF' }, bold: true };
    hDetalle.alignment = styleCenter;

    // Merges de cabecera
    ['A', 'B', 'C', 'O'].forEach(col => worksheet.mergeCells(`${col}7:${col}8`));
    
    // CAMBIO 1: Merge de Detalle/Proveedor y su celda derecha
    worksheet.mergeCells('D7:E8'); 
    
    worksheet.mergeCells('F7:K7'); 
    worksheet.mergeCells('L7:N7');

    const row7 = worksheet.getRow(7);
    row7.getCell(1).value = 'Tipo'; 
    row7.getCell(2).value = 'Número de personas'; 
    row7.getCell(3).value = 'Número de servicios';
    row7.getCell(4).value = 'Detalle/Proveedor'; 
    row7.getCell(6).value = ''; 
    row7.getCell(12).value = 'VALOR DEL SERVICIO'; 
    row7.getCell(15).value = 'TOTAL';

    const row8 = worksheet.getRow(8);
    // Mantenemos tus nombres exactos de encabezado
    const subL: { [key: number]: string } = { 
      6: 'Valor Unitario Neto Afecto', 7: 'Valor Total Neto Afecto', 8: 'Valor Unitario Neto Inafecto', 
      9: 'Valor Total  Inafecto', 10: 'IGV 18%', 11: 'Valor Tarifa Total', 
      12: 'FEE', 13: 'IGV', 14: 'Total Fee' 
    };
    Object.entries(subL).forEach(([c, v]) => { row8.getCell(Number(c)).value = v as ExcelJS.CellValue; });

    [7, 8].forEach(n => {
      worksheet.getRow(n).eachCell((cell, colNum) => {
        cell.border = borderThin; cell.alignment = styleCenter; cell.font = { bold: true, size: 8 };
        if (colNum <= 5) cell.fill = fillCeleste;
        else if (colNum <= 11) cell.fill = fillVerdeStrong;
        else if (colNum <= 14) cell.fill = fillAzulMedio;
        else cell.fill = fillCianTotal;
      });
    });

    // --- 4. DATOS ---
    presu.detallePresupuesto.forEach((it: any) => {
      // Concatenamos detalle y rango para no perder info al unir celdas
      const infoDetalle = (it.de_proveedor || it.de_detalle || '') + (it.fe_rango ? ' - ' + it.fe_rango : '');
      const row = worksheet.addRow([
        it.de_serv, it.nu_personas || it.nu_pax, it.nu_servicios, infoDetalle, '',
        it.mo_unitario_afec, it.mo_total_afec, it.mo_unitario_inafec, it.mo_total_inafec,
        it.mo_igv, it.mo_tarifa_total, it.mo_fee, it.mo_igv_fee, it.mo_tot_fee, it.mo_total
      ]);

      // Merge en la fila de datos
      worksheet.mergeCells(`D${row.number}:E${row.number}`);

      row.eachCell((c, colNum) => {
        c.border = borderThin; c.font = { size: 9 };
        if (colNum >= 6) {
          c.numFmt = '#,##0.00';
          c.alignment = styleRight;
        }
      });
    });

    // --- 5. TOTALES TABLA (Suma de columna O) ---
    const totalSumaO = this.sumarColumna(presu, 'mo_total');

    const tRow = worksheet.addRow(['TOTAL GENERAL', '', '', '', '', 
      this.sumarColumna(presu, 'mo_unitario_afec'), this.sumarColumna(presu, 'mo_total_afec'),
      this.sumarColumna(presu, 'mo_unitario_inafec'), this.sumarColumna(presu, 'mo_total_inafec'),
      this.sumarColumna(presu, 'mo_igv'), this.sumarColumna(presu, 'mo_tarifa_total'),
      this.sumarColumna(presu, 'mo_fee'), this.sumarColumna(presu, 'mo_igv_fee'),
      this.sumarColumna(presu, 'mo_tot_fee'), totalSumaO
    ]);
    worksheet.mergeCells(`A${tRow.number}:E${tRow.number}`);
    tRow.eachCell((c, colNum) => { 
        c.font = { bold: true, size: 9 }; 
        c.border = borderThin; 
        if (colNum >= 6) c.numFmt = '#,##0.00';
    });

    // --- 6. RESUMEN FINAL ---
    worksheet.addRow([]);
    const startResumen = worksheet.rowCount + 1;
    const resItems = [
      { label: 'INAFECTA', value: this.getResumenInafecta(presu) },
      { label: 'AFECTA', value: this.getResumenAfecta(presu) },
      { label: 'IGV', value: this.getResumenIGV(presu) },
      { label: 'TOTAL', value: this.getResumenTotal(presu) }
    ];

    resItems.forEach((r, i) => {
      const rowIdx = startResumen + i;
      const row = worksheet.getRow(rowIdx);
      worksheet.mergeCells(`B${rowIdx}:E${rowIdx}`);
      worksheet.mergeCells(`F${rowIdx}:K${rowIdx}`);
      worksheet.mergeCells(`L${rowIdx}:N${rowIdx}`);
      
      const cT = row.getCell(2); if (i === 0) cT.value = 'TOTAL';
      cT.fill = fillCeleste; cT.border = borderThin; cT.alignment = styleCenter;
      
      const cL = row.getCell(6); cL.value = r.label as ExcelJS.CellValue;
      cL.fill = (i === 3) ? fillCianTotal : fillCeleste; cL.border = borderThin; cL.alignment = styleCenter; cL.font = { bold: true };
      
      const cV = row.getCell(12); cV.value = r.value as ExcelJS.CellValue;
      cV.fill = (i === 3) ? fillVerdeStrong : fillDataVerde; cV.border = borderThin; cV.alignment = styleRight; cV.numFmt = '#,##0.00';

      // CAMBIO 2: Columna O con la sumatoria de todos los totales
      /*const cellO = row.getCell(15);
      cellO.border = borderThin;
      if (i === 3) {
        cellO.value = totalSumaO;
        cellO.font = { bold: true, size: 9 };
        cellO.numFmt = '#,##0.00';
        cellO.alignment = styleRight;
      }*/
    });

    // --- 7. DESCARGA ---
    const nombreArchivo = esConsolidado ? `Consolidado_${this.evento.de_nombre_evento}.xlsx` : `Presupuesto_${this.evento.de_nombre_evento}_V${presu.nu_version}.xlsx`;
    const buffer = await workbook.xlsx.writeBuffer();
    saveAs(new Blob([buffer]), nombreArchivo);
  }

  abrirModalEmail(p: any) {
    this.presupuestoParaEmail = p;
    this.emailDestinatario = '';
    this.isModalEmailOpen = true;
  }

  async procesarEnvioEmail() {
    // 1. VALIDACIÓN DE ENTRADA
    if (!this.emailDestinatario || !this.emailDestinatario.includes('@')) {
      Swal.fire('Error', 'Por favor ingrese un correo válido', 'error');
      return;
    }

    const p = this.presupuestoParaEmail;
    this.isModalEmailOpen = false; 
    
    Swal.fire({
      title: 'Generando Presupuesto...',
      text: 'Estamos preparando el archivo y conectando con el servidor de correo.',
      allowOutsideClick: false,
      didOpen: () => { Swal.showLoading(); }
    });

    try {
      // 2. CONFIGURACIÓN INICIAL DEL LIBRO EXCEL
      const workbook = new ExcelJS.Workbook();
      const worksheet = workbook.addWorksheet('Presupuesto');

      // Definición de Estilos
      const borderThin: Partial<ExcelJS.Borders> = {
        top: { style: 'thin' as ExcelJS.BorderStyle },
        left: { style: 'thin' as ExcelJS.BorderStyle },
        bottom: { style: 'thin' as ExcelJS.BorderStyle },
        right: { style: 'thin' as ExcelJS.BorderStyle }
      };

      const styleCenter: Partial<ExcelJS.Alignment> = { vertical: 'middle', horizontal: 'center', wrapText: true };
      const styleRight: Partial<ExcelJS.Alignment> = { vertical: 'middle', horizontal: 'right' };
      const styleLeft: Partial<ExcelJS.Alignment> = { vertical: 'middle', horizontal: 'left' };

      const fillDarkBlue: ExcelJS.Fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF001d3d' } };
      const fillGrey: ExcelJS.Fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8F9FA' } };
      const fillCeleste: ExcelJS.Fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFBDE0FE' } };
      const fillVerdeStrong: ExcelJS.Fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF99D98C' } };
      const fillAzulMedio: ExcelJS.Fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFA2D2FF' } };
      const fillCianTotal: ExcelJS.Fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF48CAE4' } };
      const fillDataVerde: ExcelJS.Fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE8F5E9' } };

      worksheet.columns = Array(15).fill({ width: 12 });
      worksheet.getColumn(4).width = 30; 
      worksheet.getColumn(5).width = 25; 

      // --- 3. TÍTULO PRINCIPAL ---
      worksheet.mergeCells('A1:O1');
      const tCell = worksheet.getCell('A1');
      tCell.value = 'PRESUPUESTO DE SERVICIOS';
      tCell.fill = fillDarkBlue;
      tCell.font = { color: { argb: 'FFFFFFFF' }, bold: true, size: 14 };
      tCell.alignment = styleCenter;

      // --- 4. FICHA TÉCNICA ---
      const fichaData = [
        { l1: 'Cliente:', v1: this.evento.co_cliente, l2: 'Nombre del proveedor:', v2: this.evento.de_proveedor },
        { l1: 'Pax:', v1: this.evento.nu_pax, l2: 'Nombre del evento:', v2: this.evento.de_nombre_evento },
        { l1: 'Categoría:', v1: this.evento.de_categoria || '-', l2: 'OBSERVACIONES:', v2: this.evento.de_observacion || '-' }
      ];

      fichaData.forEach((f, i) => {
        const rowIdx = i + 2;
        const row = worksheet.getRow(rowIdx);
        row.getCell(1).value = f.l1;
        row.getCell(2).value = f.v1;
        row.getCell(8).value = f.l2;
        row.getCell(11).value = f.v2;

        worksheet.mergeCells(`B${rowIdx}:G${rowIdx}`);
        worksheet.mergeCells(`H${rowIdx}:J${rowIdx}`);
        worksheet.mergeCells(`K${rowIdx}:O${rowIdx}`);

        for (let c = 1; c <= 15; c++) {
          const cell = row.getCell(c);
          cell.border = borderThin;
          cell.font = { size: 9, name: 'Segoe UI' };
          cell.alignment = styleLeft;
          if (c === 1 || (c >= 8 && c <= 10)) {
            cell.fill = fillGrey;
            cell.font = { bold: true, size: 9 };
          }
        }
      });

      worksheet.addRow([]); 

      // --- 5. DETALLE DE SERVICIOS ---
      worksheet.mergeCells('A6:O6');
      const hDetalle = worksheet.getCell('A6');
      hDetalle.value = 'DETALLE DE SERVICIOS';
      hDetalle.fill = fillDarkBlue;
      hDetalle.font = { color: { argb: 'FFFFFFFF' }, bold: true };
      hDetalle.alignment = styleCenter;

      // Merges de Cabecera
      ['A', 'B', 'C', 'O'].forEach(col => worksheet.mergeCells(`${col}7:${col}8`));
      
      // CAMBIO 1: Merge Detalle/Proveedor y celda derecha (D y E)
      worksheet.mergeCells('D7:E8'); 
      
      worksheet.mergeCells('F7:K7'); 
      worksheet.mergeCells('L7:N7');

      const r7 = worksheet.getRow(7);
      r7.getCell(1).value = 'Tipo'; 
      r7.getCell(2).value = 'Número de personas'; 
      r7.getCell(3).value = 'Número de servicios';
      r7.getCell(4).value = 'Detalle/Proveedor'; 
      r7.getCell(6).value = ''; 
      r7.getCell(12).value = 'VALOR DEL SERVICIO'; 
      r7.getCell(15).value = 'TOTAL';

      const r8 = worksheet.getRow(8);
      const subL: { [key: number]: string } = { 
          6: 'Valor Unitario Neto Afecto', 7: 'Valor Total Neto Afecto', 8: 'Valor Unitario Neto Inafecto', 9: 'Valor Total  Inafecto', 10: 'IGV 18%', 11: 'Valor Tarifa Total', 
          12: 'FEE', 13: 'IGV', 14: 'Total' 
      };
      Object.entries(subL).forEach(([c, v]) => { r8.getCell(Number(c)).value = v; });

      [7, 8].forEach(n => {
        worksheet.getRow(n).eachCell((cell, colNum) => {
          cell.border = borderThin; cell.alignment = styleCenter; cell.font = { bold: true, size: 8 };
          if (colNum <= 5) cell.fill = fillCeleste;
          else if (colNum <= 11) cell.fill = fillVerdeStrong;
          else if (colNum <= 14) cell.fill = fillAzulMedio;
          else cell.fill = fillCianTotal;
        });
      });

      // --- 6. DATOS DE LOS ITEMS ---
      p.detallePresupuesto.forEach((it: any) => {
        const infoDetalle = (it.de_proveedor || it.de_detalle || '') + (it.fe_rango ? ' - ' + it.fe_rango : '');
        const row = worksheet.addRow([
          it.de_serv, it.nu_personas || it.nu_pax, it.nu_servicios, infoDetalle, '', 
          it.mo_unitario_afec, it.mo_total_afec, it.mo_unitario_inafec, it.mo_total_inafec,
          it.mo_igv, it.mo_tarifa_total, it.mo_fee, it.mo_igv_fee, it.mo_tot_fee, it.mo_total
        ]);

        // Merge de columnas D y E en la fila de datos
        worksheet.mergeCells(`D${row.number}:E${row.number}`);

        row.eachCell((c, colNum) => {
          c.border = borderThin; c.font = { size: 9 };
          if (colNum >= 6) {
            c.numFmt = '#,##0.00';
            c.alignment = styleRight;
          }
        });
      });

      // --- CORRECCIÓN: SUMATORIA DE COLUMNA O EN TOTAL GENERAL ---
      const totalColumnaO = this.sumarColumna(p, 'mo_total'); // Suma de todos los it.mo_total

      const tRow = worksheet.addRow(['TOTAL GENERAL', '', '', '', '', 
        this.sumarColumna(p, 'mo_unitario_afec'), this.sumarColumna(p, 'mo_total_afec'),
        this.sumarColumna(p, 'mo_unitario_inafec'), this.sumarColumna(p, 'mo_total_inafec'),
        this.sumarColumna(p, 'mo_igv'), this.sumarColumna(p, 'mo_tarifa_total'),
        this.sumarColumna(p, 'mo_fee'), this.sumarColumna(p, 'mo_igv_fee'),
        this.sumarColumna(p, 'mo_tot_fee'), totalColumnaO
      ]);
      
      worksheet.mergeCells(`A${tRow.number}:E${tRow.number}`);
      
      tRow.eachCell((c, colNum) => { 
        c.font = { bold: true, size: 9 }; 
        c.border = borderThin; 
        if (colNum >= 6) {
          c.numFmt = '#,##0.00';
          c.alignment = styleRight;
        }
      });

      // --- 7. TABLA RESUMEN FINAL ---
      worksheet.addRow([]);
      const startResumen = worksheet.rowCount + 1;
      const resData = [
        { l: 'INAFECTA', v: this.getResumenInafecta(p) },
        { l: 'AFECTA', v: this.getResumenAfecta(p) },
        { l: 'IGV', v: this.getResumenIGV(p) },
        { l: 'TOTAL', v: this.getResumenTotal(p) }
      ];

      resData.forEach((r, i) => {
        const rowIdx = startResumen + i;
        const row = worksheet.getRow(rowIdx);
        worksheet.mergeCells(`B${rowIdx}:E${rowIdx}`);
        worksheet.mergeCells(`F${rowIdx}:K${rowIdx}`);
        worksheet.mergeCells(`L${rowIdx}:N${rowIdx}`);
        
        const cT = row.getCell(2); if (i === 0) cT.value = 'TOTAL';
        cT.fill = fillCeleste; cT.border = borderThin; cT.alignment = styleCenter;
        
        const cL = row.getCell(6); cL.value = r.l;
        cL.fill = (i === 3) ? fillCianTotal : fillCeleste; cL.border = borderThin; cL.alignment = styleCenter; cL.font = { bold: true };
        
        const cV = row.getCell(12); cV.value = r.v;
        cV.fill = (i === 3) ? fillVerdeStrong : fillDataVerde; cV.border = borderThin; cV.alignment = styleRight; cV.numFmt = '#,##0.00';

        // CAMBIO: La última celda de la columna O con la sumatoria, sin fondo y con bordes
        const cellOFinal = row.getCell(15);
        cellOFinal.border = borderThin;
        if (i === 3) {
            cellOFinal.value = totalColumnaO; 
            cellOFinal.font = { bold: true, size: 9 };
            cellOFinal.numFmt = '#,##0.00';
            cellOFinal.alignment = styleRight;
        }
      });

      // --- 8. CONVERSIÓN Y ENVÍO ---
      const buffer = await workbook.xlsx.writeBuffer();
      const base64File = btoa(
        new Uint8Array(buffer).reduce((data, byte) => data + String.fromCharCode(byte), '')
      );

      const payload = {
        emailDestino: this.emailDestinatario,
        nombreArchivo: `Presupuesto_${this.evento.de_nombre_evento}_V${p.nu_version}.xlsx`,
        base64File: base64File,
        nombreEvento: this.evento.de_nombre_evento
      };

      this.eventosService.enviarPresupuestoPorEmail(payload).subscribe({
        next: () => {
          Swal.fire('¡Enviado!', 'El correo se envió correctamente a ' + this.emailDestinatario, 'success');
        },
        error: (err) => {
          console.error(err);
          Swal.fire('Error', 'No se pudo enviar el correo.', 'error');
        }
      });

    } catch (error) {
      console.error(error);
      Swal.fire('Error', 'Hubo un fallo al generar el archivo.', 'error');
    }
  }

  esteGrupoTieneAprobado(grupo: any): boolean {
    return grupo.versiones.some((p: any) => p.co_estado === 'A');
  }

  grupoTieneAprobado(grupo: any): boolean {
    return grupo.versiones.some((v: any) => v.co_estado === 'A');
  }

  // Añadir este método dentro de la clase EventosComponent
  existeConsolidadoFinalizado(): boolean {
    return this.presupuestos.some(p => p.de_nombre_opcion === 'CONSOLIDADO' && p.co_estado === 'A');
  }

  existeConsolidadoPendiente(): boolean {
    return this.presupuestos.some(p => p.de_nombre_opcion === 'CONSOLIDADO' && p.co_estado !== 'A');
  }

  agruparItemsPorCategoria(items: any[]) {
    const grupos: any[] = [];
    items.forEach(it => {
      const nombreGrupo = it.de_grupo || 'SIN CATEGORÍA';
      const nombreSub = it.de_subgrupo || 'GENERAL';
      
      let g = grupos.find(x => x.nombre === nombreGrupo);
      if (!g) {
        g = { nombre: nombreGrupo, subgrupos: [] };
        grupos.push(g);
      }
      
      let s = g.subgrupos.find((x:any) => x.nombre === nombreSub);
      if (!s) {
        s = { nombre: nombreSub, items: [] };
        g.subgrupos.push(s);
      }
      s.items.push(it);
    });
    return grupos;
  }

  duplicarOpcionCompleta(p: any) {
    Swal.fire({
      title: 'Nombre de la nueva copia',
      input: 'text',
      inputValue: p.de_nombre_opcion + ' (COPIA)',
      showCancelButton: true,
      confirmButtonText: 'Duplicar Ahora',
      cancelButtonText: 'Cancelar'
    }).then(res => {
      if (res.isConfirmed) {
        // Mostrar cargando para que el usuario no desespere
        Swal.fire({ title: 'Duplicando...', allowOutsideClick: false, didOpen: () => Swal.showLoading() });

        this.eventosService.duplicarOpcion({ 
          id_presupuesto_origen: p.id_presupuesto, 
          nuevo_nombre: res.value 
        }).subscribe({
          next: (resp: any) => {
            this.cargarYAgruparPresupuestos(); // Refrescar pestañas
            Swal.fire('¡Éxito!', 'La opción se ha duplicado.', 'success');
          },
          error: (err) => {
            console.error(err);
            Swal.fire('Error', 'No se pudo duplicar: ' + err.error, 'error');
          }
        });
      }
    });
  }
}