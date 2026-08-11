import { ComponentFixture, TestBed } from '@angular/core/testing';

import { EventoPresupuestoComponent } from './evento-presupuesto.component';

describe('EventoPresupuestoComponent', () => {
  let component: EventoPresupuestoComponent;
  let fixture: ComponentFixture<EventoPresupuestoComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [EventoPresupuestoComponent]
    })
    .compileComponents();

    fixture = TestBed.createComponent(EventoPresupuestoComponent);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
