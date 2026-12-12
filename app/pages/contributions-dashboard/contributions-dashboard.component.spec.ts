import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter, Router } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { Administrator, Coordinator, Stakeholder, UserInfo } from '../../domain/userInfo';
import { UserService } from '../../services/user.service';
import { ContributionsDashboardComponent } from './contributions-dashboard.component';

/**
 * UserService starts its user info at null and emits null again when it is cleared. rxjs 6 silently dropped a subscriber
 * whose handler threw, rxjs 7 keeps it and reports the error, so the handler has to cope with null itself.
 */
describe('ContributionsDashboardComponent', () => {
  let userInfo$: BehaviorSubject<UserInfo>;
  let userService: {userId: string, getUserObservable: () => BehaviorSubject<UserInfo>};

  const userInfo = (email: string) => {
    const info = new UserInfo();
    info.user.email = email;
    info.stakeholders = [];
    info.coordinators = [];
    info.administrators = [];
    return info;
  };

  // Not rendered: the constructor is where the user info is subscribed.
  const create = () => {
    const component = TestBed.createComponent(ContributionsDashboardComponent).componentInstance;
    vi.spyOn(component, 'setGroup').mockReturnValue(undefined);
    return component;
  };

  beforeEach(() => {
    vi.useFakeTimers();
    userInfo$ = new BehaviorSubject<UserInfo>(null);
    userService = {userId: null, getUserObservable: () => userInfo$};
    TestBed.configureTestingModule({
      providers: [provideRouter([]), {provide: UserService, useValue: userService}]
    });
  });

  afterEach(() => vi.useRealTimers());

  it('ignores the initial null and handles the user info that follows', () => {
    const component = create();
    // rxjs reports an error thrown by a subscriber on a timer, so the failure only shows up on tick
    vi.advanceTimersByTime(0);

    expect(component.userInfo).toBeNull();
    expect(userService.userId).toBeNull();
    expect(component.setGroup).not.toHaveBeenCalled();

    userInfo$.next(userInfo('admin@example.org'));
    vi.advanceTimersByTime(0);

    expect(component.userInfo.user.email).toBe('admin@example.org');
    expect(userService.userId).toBe('admin@example.org');
    expect(component.setGroup).toHaveBeenCalledTimes(1);
  });

  it('copes with the user info being cleared', () => {
    const component = create();
    userInfo$.next(userInfo('admin@example.org'));
    vi.advanceTimersByTime(0);

    userInfo$.next(null);
    vi.advanceTimersByTime(0);

    expect(component.userInfo).toBeNull();
    expect(component.setGroup).toHaveBeenCalledTimes(1);
  });
});

describe('ContributionsDashboardComponent opened at a group address', () => {
  @Component({template: ''})
  class PageComponent {}

  const group = <T extends {id: string, type: string, name: string}>(id: string, type = 'eosc-sb') => ({id, type, name: id, admins: []} as unknown as T);
  let userService: UserService;

  const userInfo = () => {
    const info = new UserInfo();
    info.user.email = 'member@example.org';
    info.stakeholders = [group<Stakeholder>('sh-1')];
    info.coordinators = [group<Coordinator>('co-1')];
    info.administrators = [group<Administrator>('admin-1')];
    return info;
  };

  const open = async (url: string) => {
    await TestBed.inject(Router).navigateByUrl(url);
    const fixture = TestBed.createComponent(ContributionsDashboardComponent);
    fixture.detectChanges();
    await vi.advanceTimersByTimeAsync(0);
    return fixture.componentInstance;
  };

  const sectionHomes = (component: ContributionsDashboardComponent) =>
    component.menuSections().map(section => section.items[0].route).filter(route => !route?.endsWith('/support'));

  beforeEach(() => {
    vi.useFakeTimers();
    sessionStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{path: 'contributions/:id/:page', component: PageComponent}]),
        provideHttpClient(), provideHttpClientTesting(), UserService
      ]
    });
    userService = TestBed.inject(UserService);
    userService.setUserInfo(userInfo());
  });

  afterEach(() => {
    vi.useRealTimers();
    sessionStorage.clear();
  });

  it('makes the group of the address the current one', async () => {
    const component = await open('/contributions/sh-1/mySurveys');

    expect(userService.currentStakeholder.value?.id).toBe('sh-1');
    expect(sectionHomes(component)).toEqual(['/contributions/sh-1/stakeholder']);
  });

  it('shows only the menu of the group of the address when another group was saved', async () => {
    sessionStorage.setItem('currentAdministrator', JSON.stringify(group<Administrator>('admin-1')));

    const component = await open('/contributions/sh-1/mySurveys');

    expect(sectionHomes(component)).toEqual(['/contributions/sh-1/stakeholder']);
    expect(sessionStorage.getItem('currentAdministrator')).toBeNull();
  });

  it('follows the group when the address changes', async () => {
    const component = await open('/contributions/sh-1/mySurveys');

    await TestBed.inject(Router).navigateByUrl('/contributions/co-1/surveys');
    await vi.advanceTimersByTimeAsync(0);

    expect(userService.currentCoordinator.value?.id).toBe('co-1');
    expect(userService.currentStakeholder.value).toBeNull();
    expect(sectionHomes(component)).toEqual(['/contributions/co-1/coordinator']);
  });
});
