import { Injectable } from '@angular/core';
import { Observable, throwError, EMPTY } from 'rxjs';
import { HttpClient, HttpHeaders, HttpErrorResponse } from '@angular/common/http';
import { Usuario } from '../pages/usuarios/usuario';
import { environment } from '../environment/environment';
import { Router } from '@angular/router';
import { catchError, map } from 'rxjs/operators';
import { BehaviorSubject } from 'rxjs';
import Swal from 'sweetalert2';

const base_url = environment.apiUrl;

@Injectable({
  providedIn: 'root'
})
export class AuthService {
  private _usuario: Usuario | null = null;
  private _token: string | null = null;
  private httpHeaders = new HttpHeaders({ 'Content-Type': 'application/json' });
  // 🔥 USUARIO REACTIVO GLOBAL
  private usuarioSubject = new BehaviorSubject<Usuario | null>(null);
  usuario$ = this.usuarioSubject.asObservable();

  constructor(private http: HttpClient, private router: Router) {
    const userLS = localStorage.getItem('usuario');
    if (userLS) {
      try {
        this._usuario = JSON.parse(userLS);
        this.usuarioSubject.next(this._usuario);
        console.log("🟢 AuthService restauró usuario desde localStorage");
      } catch(e){}
    }
  }

  private agregarAuthorizationHeader(): HttpHeaders {
    const token = this.token;
    if (token) {
      return this.httpHeaders.append('Authorization', 'Bearer ' + token);
    }
    return this.httpHeaders;
  }

  private isNoAutorizado(e: HttpErrorResponse): boolean {
    if (e.status === 401) {
      Swal.fire('Credenciales inválidas', 'Intente nuevamente!', 'warning');
      this.router.navigate(['/login']);
      return true;
    }
    if (e.status === 403) {
      Swal.fire(
        'Acceso denegado',
        'Hola, no tienes acceso a esta plataforma!',
        'warning'
      );
      this.router.navigate(['/']);
      return true;
    }
    return false;
  }

  public get usuario(): Usuario {
    if (this._usuario) {
      return this._usuario;
    }
    const token = this.token;
    if (token) {
      const payload = this.obtenerDatosToken(token);
      if (payload) {
        this._usuario = new Usuario();
        this._usuario.co_cia = payload.co_cia;
        this._usuario.co_tip_maestro = payload.co_tip_maestro;
        this._usuario.co_maestro = payload.co_maestro;
        this._usuario.co_solicitante = payload.co_solicitante;
        this._usuario.de_nom_solicitante = payload.de_nombre;
        this._usuario.de_pat_solicitante = payload.de_apellido;
        this._usuario.de_email = payload.user_name;
        this._usuario.roles = payload.authorities || [];
        this._usuario.de_img = payload.de_img || 'no-img.jpg';
        console.log("🛠️ [AuthService] Objeto Usuario construido desde el Token:", this._usuario);
        return this._usuario;
      }
    }

    return new Usuario();
  }

  public get token(): string {
    if (this._token) return this._token;
    const ls = localStorage.getItem('token');
    if (ls) {
      this._token = ls;
      return ls;
    }
    const match = document.cookie.match(/token=([^;]+)/);
    if (match) {
      this._token = match[1];
      return match[1];
    }
    return '';
  }

  login(uname: string, password: string): Observable<any> {
    const urlEndpoint = 'https://actoursapps.com.pe:8080/erequest/oauth/token';
    const credenciales = btoa('angularapp' + ':' + '12345');
    const httpHeaders = new HttpHeaders({
      'Content-Type': 'application/x-www-form-urlencoded',
      'Authorization': 'Basic ' + credenciales
    });
    const params = new URLSearchParams();
    params.set('grant_type', 'password');
    params.set('username', uname);
    params.set('password', password);
    params.set('co_plataforma', '800');

    console.log("📡 [AuthService] Intentando login en:", urlEndpoint);

    return this.http.post<any>(urlEndpoint, params.toString(), { headers: httpHeaders }).pipe(
      map((response) => {
        console.log("✅ [AuthService] Login exitoso");
        this.guardarToken(response.access_token);
        this.guardarUsuario(response.access_token);
        return response;
      }),
      catchError((e: HttpErrorResponse) => {
        let mensajeError = 'Error en la conexión';
        if (e.status === 400 || e.status === 401) {
          mensajeError = 'Usuario o clave incorrectos';
        } else if (e.error && e.error.error_description) {
          mensajeError = e.error.error_description;
        }
        return throwError(() => mensajeError);
      })
    );
  }

  public get username(): string {
    return this.usuario.de_email || '';
  }

  public get co_cia(): string {
    return this.usuario.co_cia || '';
  }

  public get co_tip_maestro(): string {
    return this.usuario.co_tip_maestro || '';
  }

  public get co_maestro(): string {
    return this.usuario.co_maestro || '';
  }

  public get co_solicitante(): string {
    return this.usuario.co_solicitante || '';
  }

  // ---------------------------------------

  guardarUsuario(accessToken: string): void {
    const payload = this.obtenerDatosToken(accessToken);
    if (payload) {
      this._usuario = new Usuario();
      this._usuario.co_cia = payload.co_cia;
      this._usuario.co_tip_maestro = payload.co_tip_maestro;
      this._usuario.co_maestro = payload.co_maestro;
      this._usuario.co_solicitante = payload.co_solicitante;
      this._usuario.de_nom_solicitante = payload.de_nombre;
      this._usuario.de_pat_solicitante = payload.de_apellido;
      
      // El username usualmente viene en el campo user_name del JWT
      this._usuario.de_email = payload.user_name; 
      
      this._usuario.roles = payload.authorities || [];
      this._usuario.de_img = payload.de_img || 'no-img.jpg';
      console.log("💾 [AuthService] Guardando en LocalStorage el usuario mapeado:", this._usuario);
      localStorage.setItem('usuario', JSON.stringify(this._usuario));

      this.usuarioSubject.next(this._usuario);
    }
  }

  /*guardarToken(accessToken: string): void {
    this._token = accessToken;
    localStorage.setItem('token', accessToken);
  }  

    guardarToken(token: string) {
      try {
        localStorage.setItem('token', token);
      } catch {
        sessionStorage.setItem('token', token);
      }
    }*/

    guardarToken(token: string) {
      this._token = token;
      localStorage.setItem('token', token);
      document.cookie =
        "token=" + token +
        "; path=/" +
        "; max-age=86400" +
        "; secure" +
        "; samesite=None";
    }

  obtenerDatosToken(accessToken: string): any {
    if (accessToken) {
      try {
        const payload = JSON.parse(atob(accessToken.split('.')[1]));
        console.log("🔍 [AuthService] Payload crudo extraído del JWT:", payload);
        return payload;
      } catch (error) {
        console.error('Invalid access token:', error);
        return null;
      }
    }
    return null;
  }

  isAuthenticated(): boolean {
    const token = this.token;
    if (!token) return false;
    const payload = this.obtenerDatosToken(token);
    if (!payload) return false;
    const now = Math.floor(Date.now() / 1000);
    return payload.exp && payload.exp > now;
  }

  hasRole(role: string): boolean {
    return this.usuario.roles.includes(role);
  }
  logout(): void {
    this._token = null;
    this._usuario = null;
    localStorage.clear();
    sessionStorage.clear();
    document.cookie = "token=; path=/; expires=Thu, 01 Jan 1970 00:00:00 UTC; secure; samesite=None";
    this.usuarioSubject.next(null);
    console.log("🚫 Sesión cerrada y cookies eliminadas.");
  }

  getUsuarioObservable(){
    return this.usuario$;
  }

  getUsuario(co_usuario: string) : Observable<Usuario>{
    let accessToken: string | null = localStorage.getItem('token');
    if (accessToken === null) {
      console.error('No se encontró el token en sessionStorage');
      accessToken = '';
    }
    let payload = this.obtenerDatosToken(accessToken);
    let co_cia         = payload.co_cia ;
    let co_tip_maestro = payload.co_tip_maestro ;
    let co_maestro     = payload.co_maestro ;
    return this.http.get<Usuario>(`${base_url}/usuarios/${co_cia}/${co_tip_maestro}/${co_maestro}/${co_usuario}`,{headers: this.agregarAuthorizationHeader()}) ;
  }

  setUsuario(usuario: Usuario): void {
    this.usuario.co_cia = usuario.co_cia;
    this.usuario.co_tip_maestro = usuario.co_tip_maestro;
    this.usuario.co_maestro = usuario.co_maestro;
    this.usuario.co_solicitante = usuario.co_solicitante;
    this.usuario.de_nom_solicitante = usuario.de_nom_solicitante;
    this.usuario.de_pat_solicitante = usuario.de_pat_solicitante;
    this.usuario.de_email = usuario.de_email;
    this.usuario.roles = usuario.roles;
    if (this.usuario.de_img == '' || this.usuario.de_img == undefined) {
      this.usuario.de_img = 'no-img.jpg' ;    //./assets/images/users/
    }else {
      this.usuario.de_img = usuario.de_img;
    }
    sessionStorage.setItem('usuario', JSON.stringify(this.usuario));
  }

  update(usuario: Usuario): Observable<Usuario>{
    let accessToken: string | null = localStorage.getItem('token');
    if (accessToken === null) {
      // Maneja el caso en el que el valor es null
      console.error('No se encontró el token en sessionStorage');
      accessToken = ''; // O puedes redirigir a login, etc.
    }
    let payload = this.obtenerDatosToken(accessToken);
    let co_cia         = payload.co_cia ;
    let co_tip_maestro = payload.co_tip_maestro ;
    let co_maestro     = payload.co_maestro ;
    console.log("Service");
    console.log(`${base_url}/usuarios/${co_cia}/${co_tip_maestro}/${co_maestro}/${usuario.co_solicitante}`);
    console.log(usuario);
    return this.http.put<Usuario>(`${base_url}/usuarios/${co_cia}/${co_tip_maestro}/${co_maestro}/${usuario.co_solicitante}`,usuario,{headers: this.agregarAuthorizationHeader()}).pipe(
    //return this.http.put<any>(`${this.urlEndPoint}/${cliente.id}`, cliente, { headers: this.agregarAuthorizationHeader() }).pipe(
      catchError(e => {
        console.error(e.error.mensaje);
        Swal.fire(e.error.mensaje, e.error.error, 'error');
        return throwError(e);
      })
    );
  }

  subirFoto(archivo: File ): Observable<Usuario> {
    let formData       = new FormData();
    let accessToken: string | null = localStorage.getItem('token');
    if (accessToken === null) {
      // Maneja el caso en el que el valor es null
      console.error('No se encontró el token en sessionStorage');
      accessToken = ''; // O puedes redirigir a login, etc.
    }
    let payload = this.obtenerDatosToken(accessToken);
    let co_cia         = payload.co_cia ;
    let co_tip_maestro = payload.co_tip_maestro ;
    let co_maestro     = payload.co_maestro ;
    let co_usuario     = payload.co_solicitante ;
    console.log(co_cia + co_tip_maestro + co_maestro + co_usuario)
    formData.append("archivo", archivo);
    formData.append("co_cia", co_cia) ;
    formData.append("co_tip_maestro", co_tip_maestro) ;
    formData.append("co_maestro", co_maestro) ;
    formData.append("co_usuario", co_usuario) ;
    console.log("Usuario Service subir foto");
    console.log(formData.get("archivo"));
    console.log(formData.get("co_usuario"));
    console.log(formData);
    console.log(`${base_url}/usuarios/upload`);
    return this.http.post(`${base_url}/usuarios/upload/`, formData ).pipe(
    map( (response: any) => response.usuario as Usuario ),
    catchError(e => {
            console.error(e.error.mensaje);
            return throwError(e);
        })
    );
  }

  isTokenExpired(token: string): boolean {
    if (!token) return true;
    try {
      const payload = JSON.parse(atob(token.split('.')[1]));
      const now = Math.floor(Date.now() / 1000);
      return payload.exp && payload.exp < now;
    } catch (e) {
      console.error('Error al verificar expiración del token', e);
      return true;
    }
  }

  checkTokenOrRedirect(): boolean {
    const token = this.token;
    if (!token || this.isTokenExpired(token)) {
      Swal.fire('Sesión expirada', 'Por favor inicia sesión nuevamente.', 'warning');
      this.logout();
      this.router.navigate(['/']);
      return false;
    }
    return true;
  }

  // Obtiene los datos del usuario desde el localStorage
  /*getUser(): any {
    const u = JSON.parse(sessionStorage.getItem('usuario') || '{}');
    u.roles = u.roles || [];
    return u;
  }*/

  public getUser(): Usuario {
    return this.usuario; 
  }

  // Almacenar los datos del usuario después de un login exitoso
  setUser(userData: any): void {
    localStorage.setItem('user', JSON.stringify(userData));
  }

  // Obtiene el token JWT desde el localStorage
  /*getToken(): string | null {
    return localStorage.getItem('token');
  }*/

    getToken(): string | null {
      return (
        localStorage.getItem('token') ??
        sessionStorage.getItem('token')
      );
    }

  // Añadir el token JWT en los encabezados para las peticiones autenticadas
  getAuthHeaders(): HttpHeaders {
    const token = this.getToken();
    if (!token) {
      console.warn('Advertencia: Intentando obtener encabezados sin token disponible.');
    }
    return new HttpHeaders().set('Authorization', `Bearer ${token || ''}`);
  }

  getCoAcceso(): number {
    const token = this.token;
    if (!token) return 1;
    const payload = this.obtenerDatosToken(token);
    
    // Si co_acceso viene en el JSON lo devuelve, si no, devuelve 1
    const acceso = payload?.co_acceso;
    console.log("🔍 [AuthService] co_acceso detectado en el token:", acceso);
    
    return acceso !== undefined ? Number(acceso) : 1;
  }

  /*enviarCorreoRegistro(destinatario: string, clave: string) {
    const body = {
      to: destinatario,
      subject: 'Registro de Solicitudes',
      message: `Muchas gracias por aceptar las políticas de privacidad y uso de datos, por favor ingrese su clave en nuestra página para que pueda acceder a sus solicitudes:\n\n${clave}\n\nSaludos cordiales`
    };
    return this.http.post(`${this.apiUrl}/enviarCorreo`, body);
  }
  */
}
