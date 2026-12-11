import { inject, Injectable, signal } from '@angular/core';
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
  finalize,
  withLatestFrom
} from 'rxjs/operators';

import { UserService } from '../../../../services/user.service';
import { StakeholdersService } from '../../../../services/stakeholders.service';
import { SurveyService } from '../../../../services/survey.service';

import { Administrator } from '../../../../domain/userInfo';
import { ResponseCounts } from '../../../../domain/survey';

/** Provided by the page, so that it reads the page's route. */
@Injectable()
export class AdminSurveysFacade {
  private userService = inject(UserService);
  private route = inject(ActivatedRoute);
  private stakeholdersService = inject(StakeholdersService);
  private surveyService = inject(SurveyService);

  /** Trigger a refresh of surveys (and survey-answer aggregation) */
  private readonly refresh$ = new Subject<void>();

  /** The administrator of the page's address */
  readonly administrator$ = this.route.params.pipe(
    map(params => params['id'] as string),
    filter(Boolean),
    distinctUntilChanged(),
    switchMap(id => {
      const stored = readStored<Administrator>('currentAdministrator');
      if (stored?.id === id) return of(stored);
      return this.stakeholdersService.getAdministratorById(id).pipe(
        catchError(err => {
          console.error('Failed to load administrator', id, err);
          return EMPTY;
        })
      );
    }),
    tap(administrator => this.userService.changeCurrentAdministrator(administrator)),
    shareReplay({ bufferSize: 1, refCount: true })
  );

  /**
   * Surveys stream — reacts to administrator and refresh trigger.
   * startWith ensures we fetch immediately once admin is resolved.
   */
  readonly surveys$ = this.administrator$.pipe(
    filter(Boolean),
    switchMap((admin: Administrator) =>
      this.refresh$.pipe(
        startWith(undefined as void), // forces an initial emission of the refresh$ subject.
        switchMap(() => this.surveyService.getSurveySummaries({ type: admin.type }))
      )
    ),
    shareReplay({ bufferSize: 1, refCount: true })
  ) as ReturnType<typeof this.surveyService.getSurveySummaries>;

  /** The answer counts by survey id. Empty if they could not be loaded. */
  readonly surveyAnswersMap$ = this.surveys$.pipe(
    withLatestFrom(this.administrator$),
    switchMap(([surveys, administrator]) => this.surveyService.getAnswerCounts(administrator.id).pipe(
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

  /**
   * Trigger a refresh from outside (component or other consumers)
   */
  refresh(): void {
    this.refresh$.next();
  }

  /**
   * Returns an Observable for generating answers.
   * We also expose generateAndRefresh() below for convenience (it subscribes internally).
   */
  generateAnswers$(surveyId: string) {
    return this.surveyService.generateAnswers(surveyId).pipe(
      tap(() => this.refresh()), // refresh on success
      catchError(err => {
        // rethrow or transform for the caller to handle
        throw err;
      })
    );
  }

  /**
   * Convenience: fire-and-forget with internal handling for UI actions.
   * This will subscribe internally, so callers (components) don't need to subscribe.
   * This is handy for UI button handlers where you don't want to repeat .subscribe everywhere.
   */
  generateAnswersAndRefresh(surveyId: string): void {
    // subscribe and swallow errors (but log them). If you want to bubble errors, use generateAnswers$ above.
    this.generateAnswers$(surveyId).subscribe({
      next: () => {
        // intentionally empty; tap() already triggered refresh()
      },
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

  activateAndRefresh(surveyId: string, closeDate?: string | null): void {
    this.activateSurvey$(surveyId, closeDate).subscribe({
      next: () => {},
      error: (err) => {
        console.error('Failed to activate survey', surveyId, err);
      }
    });
  }

  deactivateSurvey$(surveyId: string) {
    return this.surveyService.patchSurvey(surveyId, { active: false }).pipe(
      tap(() => this.refresh()),
      catchError(err => {
        throw err;
      })
    );
  }

  /** Id of the survey whose deactivation is in progress (drives the button spinner) */
  readonly deactivatingId = signal<string | null>(null);

  deactivateAndRefresh(surveyId: string): void {
    this.deactivatingId.set(surveyId);
    this.deactivateSurvey$(surveyId).pipe(
      finalize(() => this.deactivatingId.set(null))
    ).subscribe({
      next: () => {},
      error: (err) => {
        console.error('Failed to deactivate survey', surveyId, err);
      }
    });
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
