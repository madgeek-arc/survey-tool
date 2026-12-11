import { HttpRequest, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { BehaviorSubject, of } from 'rxjs';
import { PageContentComponent } from '../../../shared/page-content/page-content.component';
import { SidebarMobileToggleComponent } from '../../../shared/dashboard-side-menu/mobile-toggle/sidebar-mobile-toggle.component';
import { UserService } from '../../../services/user.service';
import { MySurveysComponent } from './my-surveys.component';

@Component({selector: '[page-content]', template: '<ng-content></ng-content>', inputs: ['fullWidth']})
class PageContentStub {}

@Component({selector: 'sidebar-mobile-toggle', template: ''})
class SidebarToggleStub {}

describe('MySurveysComponent', () => {
  let fixture: ComponentFixture<MySurveysComponent>;
  let http: HttpTestingController;

  const path = (suffix: string) => (request: HttpRequest<unknown>) => request.url.split('?')[0].endsWith(suffix);
  const survey = (id: string, active: boolean) => ({id, name: id, active, locked: true, configuration: {prefillable: true, importFrom: []}});
  const answer = (surveyId: string, surveyAnswerId: string, validated: boolean) =>
    ({surveyId, surveyAnswerId, validated, editedBy: [], progressTotal: {current: 1, total: 2}, progressRequired: {current: 1, total: 1}});
  const cards = () => [...(fixture.nativeElement as HTMLElement).querySelectorAll('app-survey-card')].map(card => card.textContent);

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]), provideHttpClient(), provideHttpClientTesting(),
        {provide: ActivatedRoute, useValue: {params: of({id: 'sh-1'})}},
        {provide: UserService, useValue: {
          currentStakeholder: new BehaviorSubject(null),
          getUserObservable: () => of({stakeholders: [{id: 'sh-1', type: 'eosc-sb'}]})
        }}
      ]
    });
    TestBed.overrideComponent(MySurveysComponent, {
      remove: {imports: [PageContentComponent, SidebarMobileToggleComponent]},
      add: {imports: [PageContentStub, SidebarToggleStub]}
    });
    fixture = TestBed.createComponent(MySurveysComponent);
    http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    http.match(path('/stakeholders/sh-1'));
  });

  const loadSurveys = () => {
    const request = http.expectOne(path('/surveys'));
    expect(request.request.params.get('summary')).toBe('true');
    request.flush({results: [survey('current', true), survey('previous', false), survey('unanswered', false)]});
  };

  it('loads the answers and the permissions once and gives each card its own', () => {
    loadSurveys();
    const info = http.expectOne(path('/answers/info'));
    expect(info.request.params.get('facets')).toBe('false');
    info.flush({results: [answer('current', 'sa-2', false), answer('current', 'sa-old', true), answer('previous', 'sa-1', true)]});
    const permissions = http.expectOne(path('/permissions'));
    expect(permissions.request.urlWithParams).toContain('resourceIds=sa-2,sa-1');
    permissions.flush([
      {resourceId: 'sa-1', permissions: ['read']},
      {resourceId: 'sa-2', permissions: ['read', 'write', 'manage']}
    ]);
    fixture.detectChanges();

    const [current, previous, unanswered] = cards();
    expect(current).toContain('Edit answers');
    expect(current).toContain('Validate & publish');
    expect(previous).toContain('History');
    expect(previous).not.toContain('Open');
    expect(previous).not.toContain('Import answers');
    expect(unanswered).not.toContain('History');
    http.expectNone(path('/answers/latest'));
    http.verify();
  });

  it('asks for no permissions when there are no answers', () => {
    loadSurveys();
    http.expectOne(path('/answers/info')).flush({results: []});

    http.expectNone(path('/permissions'));
  });

  it('shows an error when the answers cannot be loaded', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    loadSurveys();
    http.expectOne(path('/answers/info')).flush(null, {status: 500, statusText: 'Server Error'});
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Your answers could not be loaded');
    expect(cards().length).toBe(3);
  });

  it('reloads the answers and the permissions after an answer is opened', () => {
    loadSurveys();
    http.expectOne(path('/answers/info')).flush({results: [answer('previous', 'sa-1', true)]});
    http.expectOne(path('/permissions')).flush([{resourceId: 'sa-1', permissions: ['read', 'manage']}]);
    fixture.detectChanges();

    (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('app-survey-card button.uk-button-primary').click();
    http.expectOne(path('/answers/sa-1/validation')).flush({});

    http.expectOne(path('/answers/info')).flush({results: [answer('previous', 'sa-1', false)]});
    http.expectOne(path('/permissions')).flush([{resourceId: 'sa-1', permissions: ['read', 'write', 'manage']}]);
    fixture.detectChanges();
    expect(cards()[1]).toContain('Edit answers');
  });
});
