import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { EventosService } from '../../../services/eventos.service';
import { FormsModule } from '@angular/forms';
import * as ExcelJS from 'exceljs';
import { saveAs } from 'file-saver';
import Swal from 'sweetalert2';

@Component({
  selector: 'app-evento-consolidado',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './evento-consolidado.component.html',
  styleUrls: ['./evento-consolidado.component.css']
})
export class EventoConsolidadoComponent implements OnInit {
  idEvento!: number;
  idPresupuestoExistente: number | null = null;
  evento: any = null;
  itemsConsolidados: any[] = [];
  cargando = true;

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
        this.route.queryParams.subscribe(qParams => {
          this.idPresupuestoExistente = qParams['edit'] ? Number(qParams['edit']) : null;
          this.cargarTodo();
        });
      }
    });
  }

  cargarTodo() {
    this.cargando = true;
    this.eventosService.getEventos().subscribe(lista => {
        this.evento = lista.find((e: any) => (e.id_evento || e.ID_EVENTO) === this.idEvento);
    });

    // 1. Siempre obtenemos la fuente de verdad (Opciones Aprobadas Actuales)
    this.eventosService.getConsolidado(this.idEvento).subscribe(techosActualizados => {
        
        if (this.idPresupuestoExistente) {
            // 2. Cargamos el Consolidado anterior para recuperar tus penalidades
            this.eventosService.getPresupuestosPorEvento(this.idEvento).subscribe(presus => {
                const consolidadoGuardado = presus.find(p => p.id_presupuesto === this.idPresupuestoExistente);
                const itemsAnteriores = consolidadoGuardado?.detallePresupuesto || [];

                // 3. CONCILIACIÓN
                this.itemsConsolidados = techosActualizados.map(techoActual => {
                    
                    // Buscamos la penalidad que habías guardado para este item
                    const penalidadPrevia = itemsAnteriores.find((db:any) => 
                        db.id_item_raiz === techoActual.id_item_raiz && db.tp_movimiento === 'P'
                    );

                    // Cuántos pasajeros habías restado en la versión anterior
                    const cantPenalidadPax = penalidadPrevia ? penalidadPrevia.nu_personas : 0;

                    return {
                        ...techoActual,
                        pax_max: techoActual.nu_personas || 0, // El nuevo máximo (ej: 8)
                        serv_max: techoActual.nu_servicios || 0,
                        mo_fee_original: techoActual.mo_fee,
                        mo_total_original_fijo: techoActual.mo_total,
                        fe_rango: this.generarTextoRango(techoActual.fe_detalle_proveedor, techoActual.fe_detallefinal_proveedor),
                        
                        // --- LÓGICA CORREGIDA ---
                        // Pasajeros: Se restan los que habías penalizado del nuevo total (8 - 1 = 7)
                        nu_personas: (techoActual.nu_personas || 0) - cantPenalidadPax,
                        
                        // Servicios: NUNCA SE RESTA. Se toma el valor actual aprobado (techoActual)
                        nu_servicios: (techoActual.nu_servicios || 0), 

                        // Restaurar montos de penalidad
                        tiene_penalidad: cantPenalidadPax > 0,
                        penalidad_mo_unitario_afec: penalidadPrevia ? penalidadPrevia.mo_unitario_afec : 0,
                        penalidad_mo_unitario_inafec: penalidadPrevia ? penalidadPrevia.mo_unitario_inafec : 0,
                    };
                });

                // Calculamos montos para refrescar la vista
                this.itemsConsolidados.forEach(it => this.validarYCalcular(it, 'load'));
                this.cargando = false;
                this.cdr.detectChanges();
            });
        } else {
            // 4. MODO NUEVO
            this.itemsConsolidados = techosActualizados.map(t => ({
                ...t,
                pax_max: t.nu_personas,
                serv_max: t.nu_servicios,
                mo_fee_original: t.mo_fee,
                mo_total_original_fijo: t.mo_total,
                tiene_penalidad: false,
                penalidad_mo_unitario_afec: 0,
                penalidad_mo_unitario_inafec: 0
            }));
            this.cargando = false;
            this.cdr.detectChanges();
        }
    });
  }

  validarYCalcular(item: any, campo: string) {
    if (campo === 'pax' && item.nu_personas > item.pax_max) item.nu_personas = item.pax_max;
    if (campo === 'serv' && item.nu_servicios > item.serv_max) item.nu_servicios = item.serv_max;

    const pax = item.nu_personas || 0;
    const serv = item.nu_servicios || 0;
    
    item.mo_total_afec = this.round(item.mo_unitario_afec * pax * serv);
    item.mo_total_inafec = this.round(item.mo_unitario_inafec * pax * serv);
    item.mo_igv = this.round(item.mo_total_afec * 0.18);
    item.mo_tarifa_total = this.round(item.mo_total_afec + item.mo_total_inafec + item.mo_igv);

    if (item.mo_fee_original > 0) {
        const feePorPax = item.mo_fee_original / (item.pax_max || 1);
        item.mo_fee = this.round(feePorPax * pax);
        item.mo_igv_fee = this.round(item.mo_fee * 0.18);
        item.mo_tot_fee = this.round(item.mo_fee + item.mo_igv_fee);
    }
    item.mo_total = this.round(item.mo_tarifa_total + (item.mo_tot_fee || 0));

    // Lógica de Penalidad
    const qPenPax = item.pax_max - pax;
    const qPenServ = item.serv_max - serv;
    
    if (qPenPax > 0 || qPenServ > 0) {
        item.tiene_penalidad = true;
        const qBase = qPenPax > 0 ? qPenPax : qPenServ;
        item.penalidad_mo_total_afec = this.round(item.penalidad_mo_unitario_afec * qBase);
        item.penalidad_mo_total_inafec = this.round(item.penalidad_mo_unitario_inafec * qBase);
        item.penalidad_mo_igv = this.round(item.penalidad_mo_total_afec * 0.18);
        item.penalidad_mo_tarifa_total = this.round(item.penalidad_mo_total_afec + item.penalidad_mo_total_inafec + item.penalidad_mo_igv);
        item.penalidad_mo_total = item.penalidad_mo_tarifa_total;
    } else {
        item.tiene_penalidad = false;
    }
    this.cdr.detectChanges();
  }

  async grabarConsolidado() {
    const confirm = await Swal.fire({ 
        title: '¿Actualizar Consolidado?', 
        text: "Se guardarán los ajustes actuales manteniendo la sincronización con las opciones aprobadas.", 
        icon: 'warning', 
        showCancelButton: true,
        confirmButtonText: 'Sí, Guardar'
    });
    
    if (!confirm.isConfirmed) return;

    const itemsParaGuardar: any[] = [];
    this.itemsConsolidados.forEach(it => {
        itemsParaGuardar.push({ 
            ...it, 
            id_presupuesto_item: null, 
            nu_pax: it.nu_personas, 
            nu_servicios: it.nu_servicios,
            pax_max: it.pax_max, 
            serv_max: it.serv_max 
        });
        
        if (it.tiene_penalidad && it.penalidad_mo_total > 0) {
            const q = (it.pax_max - it.nu_personas) || (it.serv_max - it.nu_servicios);
            itemsParaGuardar.push({
                de_serv: 'PENALIDAD - ' + it.de_serv, 
                co_serv: it.co_serv, 
                nu_pax: q, 
                nu_servicios: 0, 
                de_detalle: 'Cobro por anulación parcial',
                mo_unitario_afec: it.penalidad_mo_unitario_afec, 
                mo_total_afec: it.penalidad_mo_total_afec,
                mo_unitario_inafec: it.penalidad_mo_unitario_inafec, 
                mo_total_inafec: it.penalidad_mo_total_inafec,
                mo_igv: it.penalidad_mo_igv, 
                mo_tarifa_total: it.penalidad_mo_tarifa_total,
                mo_total: it.penalidad_mo_total, 
                id_item_raiz: it.id_item_raiz, 
                tp_movimiento: 'P'
            });
        }
    });

    const payload = { 
        id_evento: this.idEvento, 
        id_presupuesto: this.idPresupuestoExistente, 
        items: itemsParaGuardar,
        de_nombre_opcion: 'CONSOLIDADO'
    };

    this.eventosService.guardarPresupuestoCompleto(payload).subscribe(() => {
        Swal.fire('Éxito', 'Consolidado actualizado correctamente.', 'success');
        this.router.navigate(['/eventos', this.idEvento]);
    });
  }

  private round = (v: number) => Math.round((v + Number.EPSILON) * 100) / 100;
  sumarColumna(prop: string): number { return this.round(this.itemsConsolidados.reduce((acc, it) => acc + (it[prop] || 0) + (it['penalidad_' + prop] || 0), 0)); }
  getResumenInafecta() { return this.sumarColumna('mo_total_inafec'); }
  getResumenAfecta() { return this.sumarColumna('mo_total_afec') + this.sumarColumna('mo_fee'); }
  getResumenIGV() { return this.round(this.getResumenAfecta() * 0.18); }
  getResumenTotal() { return this.round(this.getResumenInafecta() + this.getResumenAfecta() + this.getResumenIGV()); }
  getResumenOriginalTotal() { return this.itemsConsolidados.reduce((acc, it) => acc + (it.mo_total_original_fijo || 0), 0); }
  volver() { this.router.navigate(['/eventos', this.idEvento]); }
  generarTextoRango(i: any, f: any): string { if (!i) return ''; const d1 = new Date(i); const d2 = f ? new Date(f) : null; return (!d2 || d1.getTime() === d2.getTime()) ? d1.toLocaleDateString('es-ES', {day:'numeric', month:'long'}) : `del ${d1.toLocaleDateString('es-ES', {day:'numeric', month:'long'})} al ${d2.toLocaleDateString('es-ES', {day:'numeric', month:'long'})}`; }
}