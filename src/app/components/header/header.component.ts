import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { AuthService } from '../../services/auth.service'; // Ajusta la ruta
import { Router } from '@angular/router';
import { Usuario } from '../../pages/usuarios/usuario';

@Component({
  selector: 'app-header',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './header.component.html',
  styleUrl: './header.component.css',
})
export class HeaderComponent implements OnInit {
  public usuario!: Usuario;

  constructor(private authService: AuthService, private router: Router) {
    // Obtenemos el usuario actual del servicio
    this.usuario = this.authService.usuario;
  }

  ngOnInit(): void {
    // MOSTRAR DATOS EN CONSOLA
    console.log("👤 DATOS DEL USUARIO LOGUEADO:");
    console.table(this.usuario);
    console.log("🔑 Roles:", this.usuario.roles);
  }

  getInicial(): string {
    return this.usuario?.de_nom_solicitante?.charAt(0).toUpperCase() || 'U';
  }

  logout(): void {
    this.authService.logout();
    this.router.navigate(['/login']);
  }
}