import { Directive, ElementRef, OnInit, OnDestroy, Input } from '@angular/core';
import * as bootstrap from 'bootstrap'; // Cambiamos la forma de importar

@Directive({
  selector: '[appTooltip]',
  standalone: true
})
export class TooltipDirective implements OnInit, OnDestroy {
  @Input('appTooltip') tooltipTitle: string = '';
  private tooltip: any;

  constructor(private el: ElementRef) {}

  ngOnInit() {
    // Inicializamos el tooltip usando la instancia de la librería
    this.tooltip = new bootstrap.Tooltip(this.el.nativeElement, {
      title: this.tooltipTitle,
      placement: 'top',
      trigger: 'hover',
      customClass: 'custom-tooltip'
    });
  }

  ngOnDestroy() {
    if (this.tooltip) {
      this.tooltip.dispose();
    }
  }
}