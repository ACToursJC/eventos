import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';

@Injectable({
  providedIn: 'root'
})
export class EventosService {
  // private apiUrl = 'http://localhost:3000/api';
  private apiUrl = 'https://actoursapps.com.pe:3000/api';

  constructor(private http: HttpClient) { }

  // --- EVENTOS ---
  getEventos(): Observable<any[]> {
    return this.http.get<any[]>(`${this.apiUrl}/eventos`);
  }

  verificarNombreEvento(nombre: string): Observable<{existe: boolean}> {
    return this.http.get<{existe: boolean}>(`${this.apiUrl}/eventos/check/${nombre}`);
  }

  createEvento(evento: any): Observable<any> {
    return this.http.post(`${this.apiUrl}/eventos`, evento);
  }

  updateEvento(id: number, evento: any): Observable<any> {
    return this.http.put(`${this.apiUrl}/eventos/${id}`, evento);
  }

  deleteEventoCompleto(id: number): Observable<any> {
    return this.http.delete(`${this.apiUrl}/eventos/${id}`);
  }

  getPresupuestosPorEvento(idEvento: number): Observable<any[]> {
    return this.http.get<any[]>(`${this.apiUrl}/eventos/${idEvento}/presupuestos`);
  }

  // --- GRUPOS Y SUB-GRUPOS (GLOBALES) ---
  
  // Obtener todos los grupos registrados en el sistema
  getGruposGlobales(): Observable<any[]> {
    return this.http.get<any[]>(`${this.apiUrl}/grupos`);
  }

  // Obtener sub-grupos de un grupo específico
  getSubGrupos(idGrupo: number): Observable<any[]> {
    return this.http.get<any[]>(`${this.apiUrl}/grupos/${idGrupo}/subgrupos`);
  }

  // Crear un nuevo grupo global
  crearGrupo(data: any): Observable<any> {
    return this.http.post(`${this.apiUrl}/grupos`, data);
  }

  // Crear un nuevo sub-grupo para un grupo específico
  crearSubGrupo(data: any): Observable<any> {
    return this.http.post(`${this.apiUrl}/subgrupos`, data);
  }

  // --- POOL DE ÍTEMS (POR EVENTO) ---

  // Obtener todos los ítems guardados en el pool de un evento (agrupados)
  getItemsPool(idEvento: number): Observable<any[]> {
    return this.http.get<any[]>(`${this.apiUrl}/eventos/${idEvento}/items-pool`);
  }

  // Guardar/Actualizar un bloque de ítems en el pool
  guardarItemsPool(payload: any): Observable<any> {
    return this.http.post(`${this.apiUrl}/items-pool/guardar`, payload);
  }

  // --- PRESUPUESTOS ---
  getConsolidado(idEvento: number): Observable<any[]> {
    return this.http.get<any[]>(`${this.apiUrl}/eventos/${idEvento}/consolidado`);
  }

  guardarPresupuestoCompleto(data: any): Observable<any> {
    return this.http.post(`${this.apiUrl}/presupuestos/guardar-completo`, data);
  }

  duplicarPresupuesto(idPresupuesto: number): Observable<any> {
    return this.http.post(`${this.apiUrl}/presupuestos/duplicar`, { id_presupuesto_origen: idPresupuesto });
  }

  aprobarPresupuesto(idPresupuesto: number): Observable<any> {
    return this.http.put(`${this.apiUrl}/presupuestos/${idPresupuesto}/aprobar`, {});
  }

  deletePresupuesto(idPresupuesto: number): Observable<any> {
    return this.http.delete(`${this.apiUrl}/presupuestos/${idPresupuesto}`);
  }

  getTiposServicio(term: string): Observable<any[]> {
    return this.http.get<any[]>(`${this.apiUrl}/tipos-servicio?term=${term}`);
  }

  enviarPresupuestoPorEmail(data: any): Observable<any> {
    return this.http.post(`${this.apiUrl}/enviar-presupuesto-email`, data);
  }

  eliminarBloquePool(idEvento: number, idGrupo: number, idSubgrupo: number | null): Observable<any> {
    return this.http.delete(`${this.apiUrl}/items-pool/eliminar-bloque`, {
        params: { 
            id_evento: idEvento.toString(), 
            id_grupo: idGrupo.toString(), 
            id_subgrupo: idSubgrupo ? idSubgrupo.toString() : '' 
        }
    });
  }

  duplicarOpcion(payload: any) {
    return this.http.post(`${this.apiUrl}/presupuestos/duplicar-opcion`, payload);
  }

  generarOrdenPago(payload: any) {
    return this.http.post(`${this.apiUrl}/orden-pago/generar`, payload);
  }

  actualizarOrdenBatch(items: any[]) {
    return this.http.post(`${this.apiUrl}/presupuestos/actualizar-orden`, { items });
  }

  inicializarPresupuesto(id_evento: number, nombre: string) {
    return this.http.post(`${this.apiUrl}/presupuestos/inicializar`, { id_evento, nombre_opcion: nombre });
  }

  getCorrelativosSugeridos(): Observable<{ orden: number, factura: number }> {
    return this.http.get<{ orden: number, factura: number }>(`${this.apiUrl}/ordenes/siguiente-correlativo`);
  }

  validarDuplicado(tipo: 'ORDEN' | 'FACTURA', valor: string): Observable<{ existe: boolean }> {
      return this.http.get<{ existe: boolean }>(`${this.apiUrl}/ordenes/validar-duplicado`, {
          params: { tipo, valor }
      });
  }

  eliminarGrupoCatalogo(idGrupo: number): Observable<any> {
    return this.http.delete(`${this.apiUrl}/grupos/${idGrupo}`);
  }

  eliminarSubGrupoCatalogo(idSubgrupo: number): Observable<any> {
    return this.http.delete(`${this.apiUrl}/subgrupos/${idSubgrupo}`);
  }

  getParametrosEvento(idEvento: number): Observable<any[]> {
    return this.http.get<any[]>(`${this.apiUrl}/eventos/${idEvento}/parametros`);
  }

  getEventoById(id: number): Observable<any> {
    return this.http.get<any>(`${this.apiUrl}/eventos/${id}`);
  }

  buscarClientes(termino: string): Observable<any[]> {
    return this.http.get<any[]>(`${this.apiUrl}/clientes/search`, {
        params: { term: termino }
    });
  }

  guardarParametroEvento(idEvento: number, codigo: string, valor: number, idParam?: number): Observable<any> {
    return this.http.post(`${this.apiUrl}/eventos/${idEvento}/parametros`, { 
        id_param: idParam,
        codigo_param: codigo, 
        valor_param: valor 
    });
  }

  eliminarParametroEvento(idEvento: number, codigo: string): Observable<any> {
      return this.http.delete(`${this.apiUrl}/eventos/${idEvento}/parametros/${codigo}`);
  }

  getPonentesPresupuesto(idPresupuesto: number): Observable<any[]> {
    return this.http.get<any[]>(`${this.apiUrl}/presupuestos/${idPresupuesto}/ponentes`);
  }

  guardarPonentes(idPresupuesto: number, ponentes: any[]): Observable<any> {
      return this.http.post(`${this.apiUrl}/presupuestos/ponentes/guardar`, { id_presupuesto: idPresupuesto, ponentes });
  }

  revertirAprobacion(idPresupuesto: number): Observable<any> {
    return this.http.put(`${this.apiUrl}/presupuestos/${idPresupuesto}/revertir`, {});
  }

  guardarDetalleCostos(idItem: number, data: any) {
    return this.http.post(`${this.apiUrl}/presupuestos/item-costos/${idItem}`, data);
  }

  /**
   * @param formData
   */
  uploadPresupuestoDocumento(formData: FormData, idEvento: number): Observable<any> {
    return this.http.post(`${this.apiUrl}/presupuestos/upload-document?id_evento=${idEvento}`, formData);
  }

  getPresupuestoDocuments(idPresupuesto: number): Observable<any[]> {
    return this.http.get<any[]>(`${this.apiUrl}/presupuestos/documents-v2/${idPresupuesto}`);
  }

  deletePresupuestoDocumento(idDoc: number): Observable<any> {
    return this.http.delete(`${this.apiUrl}/presupuestos/documents-v2/${idDoc}`);
  }

  updatePresupuestoMetadata(id: number, de_observacion: string, nu_orden_cl: string): Observable<any> {
      return this.http.put(`${this.apiUrl}/presupuestos/${id}/metadata`, { 
          de_observacion, 
          nu_orden_cl 
      });
  }

  getDetalleCostos(idItem: number): Observable<any[]> {
    return this.http.get<any[]>(`${this.apiUrl}/presupuestos/item-costos/${idItem}`);
  }

  uploadOrdenDocumento(formData: FormData, idPresupuesto: number, idEvento: number): Observable<any> {
      return this.http.post(`${this.apiUrl}/ordenes/upload-document/${idPresupuesto}?id_evento=${idEvento}`, formData);
  }

  getDatosHotelSho(co_serv: string): Observable<any> {
    const params = new HttpParams()
      .set('co_cia', '01')
      .set('co_serv', co_serv);
    return this.http.get(`${this.apiUrl}/presupuestos/hotel-sho`, { params });
  }

  getMaestroDatos(co_maestro: string): Observable<any> {
    return this.http.get(`${this.apiUrl}/maestro-datos/${co_maestro}`);
  }

  getMaestroOperador(co_maestro: string): Observable<any> {
    return this.http.get(`${this.apiUrl}/maestro-operador/${co_maestro}`);
  }

  // Subir documento por ítem de costo
  uploadItemDocumento(formData: FormData, idEvento: number, idItemRaiz: number, idPresupuesto?: number) {
    let url = `${this.apiUrl}/ordenes/upload-document/${idPresupuesto || 0}?id_evento=${idEvento}&id_item_raiz=${idItemRaiz}`;
    return this.http.post(url, formData);
  }

  // Obtener documentos de un ítem por id_item_raiz
  getItemDocuments(idItemRaiz: number) {
    return this.http.get<any[]>(`${this.apiUrl}/presupuestos/item-documents/${idItemRaiz}`);
  }

  // Eliminar documento
  deleteDocumento(idDoc: number) {
    return this.http.delete(`${this.apiUrl}/presupuestos/documents-v2/${idDoc}`);
  }
}