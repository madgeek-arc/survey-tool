import { Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute } from '@angular/router';
import { of } from 'rxjs';
import { StakeholdersService } from '../../services/stakeholders.service';
import { SurveyService } from '../../services/survey.service';
import { UserService } from '../../services/user.service';
import { AdminSurveysFacade } from './administrators/admin-surveys-list/admin-surveys.facade';
import { CoordinatorSurveysFacade } from './coordinators/surveys-list/coordinator-surveys.facade';

describe.each([
  ['administrator', AdminSurveysFacade as Type<AdminSurveysFacade | CoordinatorSurveysFacade>],
  ['coordinator', CoordinatorSurveysFacade as Type<AdminSurveysFacade | CoordinatorSurveysFacade>],
])('surveys of a %s', (_name, type) => {
  const group = of({ id: 'group', type: 'type' });
  const surveyService = {
    getSurveySummaries: vi.fn(() => of({ results: [{ id: 'survey' }] })),
    patchSurvey: vi.fn((_id: string, _changes: object) => of({})),
  };
  let facade: AdminSurveysFacade | CoordinatorSurveysFacade;

  beforeEach(() => {
    vi.clearAllMocks();
    TestBed.configureTestingModule({
      providers: [
        { provide: ActivatedRoute, useValue: {} },
        { provide: StakeholdersService, useValue: {} },
        { provide: SurveyService, useValue: surveyService },
        { provide: UserService, useValue: { currentAdministrator: group, currentCoordinator: group } },
      ]
    });
    facade = TestBed.inject(type);
  });

  it('are listed without their sections', () => {
    const subscription = facade.surveys$.subscribe();

    expect(surveyService.getSurveySummaries).toHaveBeenCalledExactlyOnceWith({ type: 'type' });
    subscription.unsubscribe();
  });

  it('are changed one field at a time and listed again', () => {
    const subscription = facade.surveys$.subscribe();

    facade.updateDatesAndRefresh('survey', '2026-01-01', null);
    facade.activateAndRefresh('survey');
    facade.activateAndRefresh('survey', '2026-02-01');
    facade.deactivateAndRefresh('survey');

    expect(surveyService.patchSurvey.mock.calls).toEqual([
      ['survey', { submissionStartAt: '2026-01-01', submissionCloseAt: null }],
      ['survey', { active: true }],
      ['survey', { active: true, submissionCloseAt: '2026-02-01' }],
      ['survey', { active: false }],
    ]);
    expect(surveyService.getSurveySummaries).toHaveBeenCalledTimes(5);
    subscription.unsubscribe();
  });
});
