import { Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute } from '@angular/router';
import { BehaviorSubject, of, throwError } from 'rxjs';
import { StakeholdersService } from '../../services/stakeholders.service';
import { SurveyService } from '../../services/survey.service';
import { UserService } from '../../services/user.service';
import { AdminSurveysFacade } from './administrators/admin-surveys-list/admin-surveys.facade';
import { CoordinatorSurveysFacade } from './coordinators/surveys-list/coordinator-surveys.facade';

describe.each([
  ['administrator', 'currentAdministrator', AdminSurveysFacade as Type<AdminSurveysFacade | CoordinatorSurveysFacade>],
  ['coordinator', 'currentCoordinator', CoordinatorSurveysFacade as Type<AdminSurveysFacade | CoordinatorSurveysFacade>],
])('surveys of a %s', (_name, storageKey, type) => {
  const getGroup = vi.fn((id: string) => of({ id, type: `type of ${id}` }));
  const changeGroup = vi.fn();
  const surveyService = {
    getSurveySummaries: vi.fn((_filter: object) => of({ results: [{ id: 'answered' }, { id: 'new' }] })),
    getAnswerCounts: vi.fn((_groupId: string) => of({ answered: { responded: 1, total: 2 } })),
    patchSurvey: vi.fn((_id: string, _changes: object) => of({})),
  };
  let params: BehaviorSubject<{ id: string }>;
  let facade: AdminSurveysFacade | CoordinatorSurveysFacade;

  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
    params = new BehaviorSubject({ id: 'a' });
    TestBed.configureTestingModule({
      providers: [
        type,
        { provide: ActivatedRoute, useValue: { params } },
        { provide: StakeholdersService, useValue: { getAdministratorById: getGroup, getCoordinatorById: getGroup } },
        { provide: SurveyService, useValue: surveyService },
        { provide: UserService, useValue: { changeCurrentAdministrator: changeGroup, changeCurrentCoordinator: changeGroup } },
      ]
    });
    facade = TestBed.inject(type);
  });

  it('are those of the group in the address, whichever group was open before', () => {
    sessionStorage.setItem(storageKey, JSON.stringify({ id: 'b', type: 'stored type' }));
    const subscription = facade.surveys$.subscribe();
    params.next({ id: 'b' });

    expect(getGroup).toHaveBeenCalledExactlyOnceWith('a');
    expect(changeGroup.mock.calls.map(([group]) => group.id)).toEqual(['a', 'b']);
    expect(surveyService.getSurveySummaries.mock.calls).toEqual([[{ type: 'type of a' }], [{ type: 'stored type' }]]);
    subscription.unsubscribe();
  });

  it('are those of the group requested when the saved group cannot be read', () => {
    sessionStorage.setItem(storageKey, '{not json');
    const subscription = facade.surveys$.subscribe();

    expect(getGroup).toHaveBeenCalledExactlyOnceWith('a');
    expect(surveyService.getSurveySummaries).toHaveBeenCalledExactlyOnceWith({ type: 'type of a' });
    subscription.unsubscribe();
  });

  it('get their answer counts in one request', () => {
    const counts = vi.fn();
    const subscription = facade.surveyAnswersMap$.subscribe(counts);

    expect(surveyService.getAnswerCounts).toHaveBeenCalledExactlyOnceWith('a');
    expect(counts).toHaveBeenCalledExactlyOnceWith({ answered: { responded: 1, total: 2 }, new: { responded: 0, total: 0 } });
    subscription.unsubscribe();
  });

  it('have no answer counts when the request fails', () => {
    vi.spyOn(console, 'error').mockImplementationOnce(() => {});
    surveyService.getAnswerCounts.mockReturnValueOnce(throwError(() => new Error('failed')));
    const counts = vi.fn();
    const subscription = facade.surveyAnswersMap$.subscribe(counts);

    expect(counts).toHaveBeenCalledExactlyOnceWith({});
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
