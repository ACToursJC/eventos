import { CanDeactivateFn } from '@angular/router';
import { EventoGruposComponent } from '../../pages/eventos/evento-grupos/evento-grupos.component';
import Swal from 'sweetalert2';

export const unsavedChangesGuard: CanDeactivateFn<EventoGruposComponent> = async (component) => {
  const tieneCambios = component.poolGrupos.some((bloque: any) => !bloque.isSaved);

  if (tieneCambios) {
    const result = await Swal.fire({
      title: 'Cambios sin guardar',
      text: '¿Deseas guardar los cambios antes de salir de esta página?',
      icon: 'warning',
      showDenyButton: true,
      showCancelButton: true,
      confirmButtonText: 'Guardar y Salir',
      denyButtonText: 'Salir sin guardar',
      cancelButtonText: 'Cancelar',
      confirmButtonColor: '#28a745',
      denyButtonColor: '#dc3545',
      cancelButtonColor: '#6e7d88'
    });

    if (result.isConfirmed) {
      Swal.fire({ title: 'Guardando...', allowOutsideClick: false, didOpen: () => Swal.showLoading() });
      const guardadoExitoso = await component.generarOpcionCompleta();
      Swal.close();
      return guardadoExitoso;
    } 
    
    if (result.isDenied) {
      return true; 
    }

    return false;
  }

  return true;
};