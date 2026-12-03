import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../../services/auth.service';
import Swal from 'sweetalert2';

@Component({
  selector: 'app-side-login',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './side-login.component.html',
  styleUrls: ['./side-login.component.scss']
})
export class SideLoginComponent {
  loginData = {
    usuario: '',
    clave: '',
    remember: false
  };

  loading: boolean = false; // Para el estado del botón

  constructor(
    private authService: AuthService, 
    private router: Router
  ) {
    if (this.authService.isAuthenticated()) {
      this.router.navigate(['/eventos-list']);
    }
  }

  onLogin(event: Event) {
    event.preventDefault();

    if (!this.loginData.usuario || !this.loginData.clave) {
      Swal.fire('Campos vacíos', 'Por favor ingrese su usuario y clave', 'warning');
      return;
    }

    this.loading = true;

    // Llamada al servicio con la API real
    this.authService.login(this.loginData.usuario, this.loginData.clave).subscribe({
      next: (response) => {
        this.loading = false;
        
        Swal.fire({
          icon: 'success',
          title: '¡Ingreso Exitoso!',
          text: `Bienvenido al sistema`,
          timer: 1500,
          showConfirmButton: false,
          timerProgressBar: true,
          background: '#fff',
          color: '#0f3d2e',
          iconColor: '#0f3d2e',
        }).then(() => {
          this.router.navigate(['/eventos-list']);
        });
      },
      error: (errMensaje) => {
        this.loading = false;
        Swal.fire({
          icon: 'error',
          title: 'Error de acceso',
          text: errMensaje,
          confirmButtonColor: '#0f3d2e'
        });
      }
    });
  }
}