import { ComponentFixture, TestBed } from '@angular/core/testing';

import { CostosComponent } from './costos.component';

describe('CostosComponent', () => {
  let component: CostosComponent;
  let fixture: ComponentFixture<CostosComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CostosComponent]
    })
    .compileComponents();

    fixture = TestBed.createComponent(CostosComponent);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
