import { ComponentFixture, TestBed } from '@angular/core/testing';

import { EventoFormComponent } from './evento-form.component';

describe('EventoFormComponent', () => {
  let component: EventoFormComponent;
  let fixture: ComponentFixture<EventoFormComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [EventoFormComponent]
    })
    .compileComponents();

    fixture = TestBed.createComponent(EventoFormComponent);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
