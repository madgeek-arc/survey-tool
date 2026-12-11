import { inject, Injectable } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { EMPTY, Subject, of } from 'rxjs';
import {
  distinctUntilChanged,
  filter,
  map,
  shareReplay,
  startWith,
  switchMap,
  tap,
  catchError,
  withLatestFrom
} from 'rxjs/operators';

import { UserService } from '../../../../services/user.service';
import { StakeholdersService } from '../../../../services/stakeholders.service';
import { SurveyService } from '../../../../services/survey.service';

import { Coordinator } from '../../../../domain/userInfo';
import { ResponseCounts } from '../../../../domain/survey';

/** Provided by the page, so that it reads the page's route. */
@Injectable()
export class CoordinatorSurveysFacade {
  private userService = inject(UserService);
  private route = inject(ActivatedRoute);
  private stakeholdersService = inject(StakeholdersService);
  private surveyService = inject(SurveyService);

  /** Trigger a refresh of surveys (and survey-answer aggregation) */
  private readonly refresh$ = new Subject<void>();

  /** The coordinator of the page's address */
  readonly coordinator$ = this.route.params.pipe(
    map(params => params['id'] as string),
    filter(Boolean),
    distinctUntilChanged(),
    switchMap(id => {
      const stored = readStored<Coordinator>('currentCoordinator');
      if (stored?.id === id) return of(stored);
      return this.stakeholdersService.getCoordinatorById(id).pipe(
        catchError(err => {
          console.error('Failed to load coordinator', id, err);
          return EMPTY;
        })
      );
    }),
    tap(coordinator => this.userService.changeCurrentCoordinator(coordinator)),
    shareReplay({ bufferSize: 1, refCount: true })
  );

  /**
   * Surveys stream — reacts to coordinator and refresh trigger.
   * startWith ensures we fetch immediately once coordinator is resolved.
   */
  readonly surveys$ = this.coordinator$.pipe(
    filter(Boolean),
    switchMap((coordinator: Coordinator) =>
      this.refresh$.pipe(
        startWith(undefined as void),
        switchMap(() => this.surveyService.getSurveySummaries({ type: coordinator.type }))
      )
    ),
    shareReplay({ bufferSize: 1, refCount: true })
  ) as ReturnType<typeof this.surveyService.getSurveySummaries>;

  /** The answer counts by survey id. Empty if they could not be loaded. */
  readonly surveyAnswersMap$ = this.surveys$.pipe(
    withLatestFrom(this.coordinator$),
    switchMap(([surveys, coordinator]) => this.surveyService.getAnswerCounts(coordinator.id).pipe(
      map(counts => Object.fromEntries(
        (surveys?.results ?? []).map(survey => [survey.id, counts[survey.id] ?? { responded: 0, total: 0 }])
      ) as Record<string, ResponseCounts>),
      catchError(err => {
        console.error('Failed to load the answer counts', err);
        return of({} as Record<string, ResponseCounts>);
      })
    )),
    shareReplay({ bufferSize: 1, refCount: true })
  );

  refresh(): void {
    this.refresh$.next();
  }

  generateAnswers$(surveyId: string) {
    return this.surveyService.generateAnswers(surveyId).pipe(
      tap(() => this.refresh()),
      catchError(err => {
        throw err;
      })
    );
  }

  generateAnswersAndRefresh(surveyId: string): void {
    this.generateAnswers$(surveyId).subscribe({
      next: () => {},
      error: (err) => {
        console.error('Failed to generate answers for', surveyId, err);
      }
    });
  }

  activateSurvey$(surveyId: string, closeDate?: string | null) {
    return this.surveyService.patchSurvey(surveyId, closeDate ? { active: true, submissionCloseAt: closeDate } : { active: true }).pipe(
      tap(() => this.refresh()),
      catchError(err => {
        throw err;
      })
    );
  }

  deactivateSurvey$(surveyId: string) {
    return this.surveyService.patchSurvey(surveyId, { active: false }).pipe(
      tap(() => this.refresh()),
      catchError(err => {
        throw  err;
      })
    )
  }

  activateAndRefresh(surveyId: string, closeDate?: string | null): void {
    this.activateSurvey$(surveyId, closeDate).subscribe({
      next: () => {},
      error: (err) => {
        console.error('Failed to activate survey', surveyId, err);
      }
    });
  }

  deactivateAndRefresh(surveyId: string): void {
    this.deactivateSurvey$(surveyId).subscribe({
      next: () => {},
      error: (err) => {
        console.error('Failed to deactivate survey', err);
      }
    })
  }

  updateDates$(surveyId: string, startDate: string | null, closeDate: string | null) {
    return this.surveyService.patchSurvey(surveyId, { submissionStartAt: startDate, submissionCloseAt: closeDate }).pipe(
      tap(() => this.refresh()),
      catchError(err => {
        throw err;
      })
    );
  }

  updateDatesAndRefresh(surveyId: string, startDate: string | null, closeDate: string | null): void {
    this.updateDates$(surveyId, startDate, closeDate).subscribe({
      next: () => {},
      error: (err) => {
        console.error('Failed to update dates for survey', surveyId, err);
      }
    });
  }
}

/** The group saved in the session, or null if there is none or it cannot be read */
function readStored<T>(key: string): T | null {
  try {
    return JSON.parse(sessionStorage.getItem(key));
  } catch {
    return null;
  }
}
