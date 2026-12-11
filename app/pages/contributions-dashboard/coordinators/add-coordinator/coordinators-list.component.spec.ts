import { TestBed } from '@angular/core/testing';
import { ActivatedRoute } from '@angular/router';
import { of } from 'rxjs';
import { StakeholdersService } from '../../../../services/stakeholders.service';
import { UserService } from '../../../../services/user.service';
import { NewCoordinatorComponent } from './coordinators-list.component';

describe('NewCoordinatorComponent', () => {
  const administrator = { id: 'admin-a', type: 'eosc-sb' };
  const stakeholdersService = {
    getAdministrators: vi.fn(() => of(administrator)),
    getCoordinators: vi.fn(() => of({ results: [{ id: 'co-a', name: 'A' }] })),
    getCoordinatorUsers: vi.fn(() => of({ members: [] }))
  };

  const create = () => {
    TestBed.configureTestingModule({
      providers: [
        { provide: ActivatedRoute, useValue: { params: of({ id: 'admin-a' }) } },
        { provide: UserService, useValue: { changeCurrentAdministrator: vi.fn() } }
      ]
    });
    TestBed.overrideComponent(NewCoordinatorComponent, {
      set: { template: '', imports: [], providers: [{ provide: StakeholdersService, useValue: stakeholdersService }] }
    });
    const fixture = TestBed.createComponent(NewCoordinatorComponent);
    fixture.detectChanges();
    return fixture.componentInstance;
  };

  beforeEach(() => vi.clearAllMocks());
  afterEach(() => sessionStorage.removeItem('currentAdministrator'));

  it.each([
    ['the stored group', administrator, 0],
    ['a requested group', null, 1]
  ])('loads the coordinators once with %s', (_, stored, groupRequests) => {
    if (stored) sessionStorage.setItem('currentAdministrator', JSON.stringify(stored));

    const component = create();

    expect(stakeholdersService.getAdministrators).toHaveBeenCalledTimes(groupRequests);
    expect(stakeholdersService.getCoordinators).toHaveBeenCalledExactlyOnceWith('eosc-sb');
    expect(stakeholdersService.getCoordinatorUsers).toHaveBeenCalledExactlyOnceWith('co-a');
    expect(component.administrator).toEqual(administrator);
    expect(component.isLoading()).toBe(false);
  });
});
