import { inject, Injectable, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { Subject, forkJoin, of } from 'rxjs';
import {
  filter,
  map,
  shareReplay,
  startWith,
  switchMap,
  tap,
  catchError, take,
  finalize
} from 'rxjs/operators';

import { UserService } from '../../../../services/user.service';
import { StakeholdersService } from '../../../../services/stakeholders.service';
import { SurveyService } from '../../../../services/survey.service';

import { Paging } from '../../../../../catalogue-ui/domain/paging';
import { Model } from '../../../../../catalogue-ui/domain/dynamic-form-model';
import { Administrator } from '../../../../domain/userInfo';
import { URLParameter } from '../../../../domain/url-parameter';
import { SurveyInfo } from '../../../../domain/survey';

export type ResponseCounts = { responded: number; total: number };
type AnswersMap = Record<string, ResponseCounts | null>;

@Injectable({ providedIn: 'root' })
export class AdminSurveysFacade {
  private userService = inject(UserService);
  private route = inject(ActivatedRoute);
  private stakeholdersService = inject(StakeholdersService);
  private surveyService = inject(SurveyService);

  /** Trigger a refresh of surveys (and survey-answer aggregation) */
  private readonly refresh$ = new Subject<void>();

  /**
   * Administrator stream:
   * - prefer currentAdministrator from userService or session storage
   * - fallback to route param id -> fetch admin and set currentAdministrator
   */
  readonly administrator$ = this.userService.currentAdministrator.pipe(
    switchMap((admin: Administrator) => {
      if (admin) return of(admin);

      // Try sessionStorage
      const stored = sessionStorage.getItem('currentAdministrator');
      if (stored) {
        try {
          const parsed: Administrator = JSON.parse(stored);

          // hydrate service so the rest of the app stays consistent
          this.userService.changeCurrentAdministrator(parsed);

          return of(parsed);
        } catch {
          // corrupted storage, ignore it
          sessionStorage.removeItem('currentAdministrator');
        }
      }

      // if current admin not present, try route param id
      return this.route.params.pipe(
        map(params => params['id']),
        filter(Boolean),
        switchMap((id: string) =>
          this.stakeholdersService.getAdministratorById(id).pipe(
            tap(found => this.userService.changeCurrentAdministrator(found))
          )
        )
      );
    }),
    // Use refCount: true when the stream must die when the component dies, else the stream lives as long as the app.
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
        switchMap(() => this.surveyService.getSurveys('type', admin.type))
      )
    ),
    shareReplay({ bufferSize: 1, refCount: true })
  ) as ReturnType<typeof this.surveyService.getSurveys>;

  /**
   * Aggregated map: { [surveyId]: hasAnswers }
   * - a single stream using forkJoin to avoid leaving N open subscriptions
   * - if paging results is empty we return {}
   */
  readonly surveyAnswersMap$ = this.surveys$.pipe(
    switchMap((paging: Paging<Model> | null) => {
      if (!paging?.results?.length) return of({} as AnswersMap);

      // we need current admin id for URL params
      // use the latest value from administrator$ (safe because paging exists only after admin)
      return this.administrator$.pipe(
        take(1),
        switchMap(admin => {
          const calls = paging.results.map(model => {
            const params: URLParameter[] = [
              { key: 'groupId', values: [admin.id] },
              { key: 'surveyId', values: [model.id] },
              { key: 'quantity', values: ['1000'] },
            ];

            return this.surveyService.getSurveyEntries(params).pipe(
              map((res: Paging<SurveyInfo>) => ({
                id: model.id,
                counts: res ? {
                  responded: res.results?.filter(s => s.validated || s.published).length ?? 0,
                  total: res.total ?? 0
                } : null
              })),
              catchError(() => of({ id: model.id, counts: null as ResponseCounts | null }))
            );
          });

          return forkJoin(calls).pipe(
            map(results =>
              results.reduce((acc, cur) => {
                acc[cur.id] = cur.counts;
                return acc;
              }, {} as AnswersMap)
            )
          );
        })
      );
    }),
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
    return this.surveyService.getSurvey(surveyId).pipe(
      switchMap((model: Model) => {
        model.active = true;
        if (closeDate) model.submissionCloseAt = closeDate;
        return this.surveyService.updateSurvey(surveyId, model);
      }),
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
    return this.surveyService.getSurvey(surveyId).pipe(
      switchMap((model: Model) => {
        model.active = false;
        return this.surveyService.updateSurvey(surveyId, model);
      }),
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

  updateDates$(survey: Model, startDate: string | null, closeDate: string | null) {
    const updated = Object.assign(new Model(), survey, { submissionStartAt: startDate, submissionCloseAt: closeDate });
    return this.surveyService.updateSurvey(survey.id, updated).pipe(
      tap(() => this.refresh()),
      catchError(err => {
        throw err;
      })
    );
  }

  updateDatesAndRefresh(survey: Model, startDate: string | null, closeDate: string | null): void {
    this.updateDates$(survey, startDate, closeDate).subscribe({
      next: () => {},
      error: (err) => {
        console.error('Failed to update dates for survey', survey.id, err);
      }
    });
  }
}
