import { 
  Component, EventEmitter, Input, OnInit, Output, ViewChild, ElementRef, 
  AfterViewInit, HostListener, ChangeDetectorRef 
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { EventosService } from '../../../services/eventos.service';
import flatpickr from 'flatpickr';
import { Spanish } from 'flatpickr/dist/l10n/es';

@Component({
  selector: 'app-evento-form',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule],
  templateUrl: './evento-form.component.html',
  styleUrls: ['./evento-form.component.css']
})
export class EventoFormComponent implements OnInit, AfterViewInit {
  @Input() data: any = null;
  @Output() onSave = new EventEmitter<any>();
  @Output() onCancel = new EventEmitter<void>();
  @ViewChild('rangePicker') rangePickerElement!: ElementRef;

  form: FormGroup;
  mostrarAvisoDuplicado = false;
  confirmadoManual = false;
  textoBoton = 'Guardar Evento';
  fp: any;
  

  // Clientes
  clientesFiltrados: any[] = [];
  showClientesDropdown = false;
  buscandoCliente = false;
  clienteSeleccionadoDeLista = false;

  constructor(
    private fb: FormBuilder, 
    private eventosService: EventosService,
    private el: ElementRef,
    private cdr: ChangeDetectorRef 
  ) {
    this.form = this.fb.group({
      id_evento: [null],
      co_cliente: ['000000'], // Por defecto código genérico
      de_maestro_visual: ['', Validators.required],
      de_proveedor: ['AC TOURS'],
      nu_pax: ['', [Validators.required, Validators.pattern("^[0-9]*$")]],
      de_nombre_evento: ['', Validators.required],
      de_categoria: [''],
      fe_evento: ['', Validators.required],     
      fe_evento_fin: ['', Validators.required], 
      de_invoice: [''],
      de_observacion: [''],
      co_cia_cl: ['01'],
      de_maestro_cl: [''],
      co_ruc_cl: [''],
      nu_dni_cl: ['']
    });
  }

  ngOnInit() {
    if (this.data) {
      this.form.patchValue({
        ...this.data,
        de_maestro_visual: this.data.de_maestro_cl || this.data.co_cliente
      });
      if (this.data.co_cliente && this.data.co_cliente !== '000000') {
          this.clienteSeleccionadoDeLista = true;
      }
      this.textoBoton = 'Actualizar Evento';
    }
  }

  onClienteInput() {
    const valor = this.form.get('de_maestro_visual')?.value;
    this.clienteSeleccionadoDeLista = false; // Resetear flag al escribir

    if (valor && valor.length >= 2) {
      this.buscandoCliente = true;
      this.eventosService.buscarClientes(valor).subscribe({
        next: (res) => {
          this.clientesFiltrados = res;
          this.showClientesDropdown = res.length > 0;
          this.buscandoCliente = false;
          this.cdr.detectChanges(); 
        },
        error: () => { this.buscandoCliente = false; this.cdr.detectChanges(); }
      });
    } else {
      this.showClientesDropdown = false;
    }
  }

  onClienteBlur() {
    setTimeout(() => {
      this.showClientesDropdown = false;
      this.verificarYSetearClienteManual();
      this.cdr.detectChanges();
    }, 200);
  }

  seleccionarCliente(cl: any) {
    this.form.patchValue({ 
      co_cliente: cl.co_maestro,
      de_maestro_visual: cl.de_maestro,
      co_cia_cl: cl.co_cia,
      de_maestro_cl: cl.de_maestro,
      co_ruc_cl: cl.co_ruc,
      nu_dni_cl: cl.nu_dni
    });
    this.clienteSeleccionadoDeLista = true;
    this.showClientesDropdown = false;
    this.cdr.detectChanges();
  }

  // Cierre y validación de cliente manual al hacer clic fuera
  @HostListener('document:click', ['$event'])
  clickout(event: any) {
    if (!this.el.nativeElement.contains(event.target)) {
      this.showClientesDropdown = false;
      this.verificarYSetearClienteManual();
      this.cdr.detectChanges();
    }
  }

  verificarYSetearClienteManual() {
    const nombreVisual = this.form.get('de_maestro_visual')?.value;
    // Si hay texto pero no se eligió de la lista, forzamos valores manuales
    if (nombreVisual && !this.clienteSeleccionadoDeLista) {
      this.form.patchValue({
        co_cliente: '000000',
        de_maestro_cl: nombreVisual.toUpperCase(),
        co_cia_cl: '01',
        co_ruc_cl: '',
        nu_dni_cl: ''
      });
    }
  }

  // --- RESTO DE MÉTODOS ---

  ngAfterViewInit() { this.initPicker(); }

  initPicker() {
    this.fp = flatpickr(this.rangePickerElement.nativeElement, {
      mode: 'range', locale: Spanish, dateFormat: 'Y-m-d',
      onChange: (selectedDates) => {
        if (selectedDates.length > 0) {
          const inicio = selectedDates[0];
          const fin = selectedDates[1] || selectedDates[0];
          this.form.patchValue({
            fe_evento: this.formatDbDate(inicio),
            fe_evento_fin: this.formatDbDate(fin)
          });
        }
      }
    });
  }

  formatDbDate(date: Date): string {
    const year = date.getFullYear();
    const month = ('0' + (date.getMonth() + 1)).slice(-2);
    const day = ('0' + date.getDate()).slice(-2);
    return `${year}-${month}-${day}`;
  }

  submit() {
    this.verificarYSetearClienteManual(); // Asegurar antes de enviar
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.onSave.emit(this.form.value);
  }

  cancel() { this.onCancel.emit(); }
}