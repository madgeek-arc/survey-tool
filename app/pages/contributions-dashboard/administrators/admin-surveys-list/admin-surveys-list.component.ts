import { Component, computed, DestroyRef, inject, signal, OnInit, ChangeDetectionStrategy } from '@angular/core';
import { toSignal, takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AdminSurveysFacade } from './admin-surveys.facade';
import { NotificationSettingsService } from '../../../../services/notification-settings.service';
import { SurveyModalsService } from '../../../../services/survey-modals.service';
import { ResponseCounts, SurveySummary } from '../../../../domain/survey';
import { distinctUntilChanged, filter, map } from 'rxjs/operators';
import { Observable } from 'rxjs';
import { Administrator } from '../../../../domain/userInfo';
import { SidebarMobileToggleComponent } from '../../../../shared/dashboard-side-menu/mobile-toggle/sidebar-mobile-toggle.component';
import { PageContentComponent } from '../../../../shared/page-content/page-content.component';
import { FormsModule } from '@angular/forms';
import { SurveyTemplateCardComponent } from '../../survey-template-card/survey-template-card.component';
import { SurveyTemplateTableComponent } from '../../survey-template-table/survey-template-table.component';
import { NotificationSettingsDrawerComponent } from '../../notification-settings-drawer/notification-settings-drawer.component';
import { SurveyModalsComponent } from '../../survey-modals/survey-modals.component';

@Component({
  selector: 'app-admin-surveys-list',
  templateUrl: 'admin-surveys-list.component.html',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [AdminSurveysFacade],
  imports: [
    SidebarMobileToggleComponent,
    PageContentComponent,
    FormsModule,
    SurveyTemplateCardComponent,
    SurveyTemplateTableComponent,
    NotificationSettingsDrawerComponent,
    SurveyModalsComponent
  ]
})
export class AdminSurveysListComponent implements OnInit {
  private readonly facade = inject(AdminSurveysFacade);
  protected readonly notifSettings = inject(NotificationSettingsService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly modals = inject(SurveyModalsService);

  readonly administrator = toSignal(this.facade.administrator$, { initialValue: null });
  readonly surveys = toSignal(this.facade.surveys$, { initialValue: null });
  readonly surveyAnswersMap = toSignal(this.facade.surveyAnswersMap$, { initialValue: {} as Record<string, ResponseCounts> });

  readonly draftSurveys = computed(() => this.surveys()?.results?.filter(s => !s.locked) ?? []);
  readonly currentSurveys = computed(() => this.surveys()?.results?.filter(s => s.locked && s.active) ?? []);
  readonly previousSurveys = computed(() => this.surveys()?.results?.filter(s => s.locked && !s.active) ?? []);

  readonly viewMode = signal<'cards' | 'table'>('cards');
  readonly deactivatingId = this.facade.deactivatingId;

  constructor() {
    this.modals.confirmAction$.pipe(takeUntilDestroyed()).subscribe(({ action, surveyId }) => {
      if (action === 'activate') this.facade.activateAndRefresh(surveyId);
      else this.facade.deactivateAndRefresh(surveyId);
    });

    this.modals.confirmReactivate$.pipe(takeUntilDestroyed()).subscribe(({ surveyId, closeDate }) => {
      this.facade.activateAndRefresh(surveyId, closeDate);
    });

    this.modals.confirmEditDates$.pipe(takeUntilDestroyed()).subscribe(({ surveyId, startDate, closeDate }) => {
      this.facade.updateDatesAndRefresh(surveyId, startDate, closeDate);
    });
  }

  ngOnInit(): void {
    (this.facade.administrator$ as Observable<Administrator>).pipe(
      map(c => c?.type),
      filter(Boolean),
      distinctUntilChanged(),
      takeUntilDestroyed(this.destroyRef)
    ).subscribe(type => this.notifSettings.initialize(type));
  }

  openNotificationSettings(): void {
    const type = this.administrator()?.type;
    if (!type) return;
    const deadline = this.currentSurveys()[0]?.submissionCloseAt ?? null;
    this.notifSettings.currentSurveyDeadline.set(deadline);
    this.notifSettings.open(type);
  }

  generateAnswers(surveyId: string): void {
    this.facade.generateAnswersAndRefresh(surveyId);
  }

  openConfirmModal(action: 'activate' | 'deactivate', surveyId: string): void {
    this.modals.openConfirmModal(action, surveyId);
  }

  openReactivateModal(surveyId: string): void {
    this.modals.openReactivateModal(surveyId);
  }

  /** Unified table has one 'activate' output shared by draft and previous rows */
  onActivate(surveyId: string): void {
    if (this.previousSurveys().some(s => s.id === surveyId)) {
      this.openReactivateModal(surveyId);
    } else {
      this.openConfirmModal('activate', surveyId);
    }
  }

  openEditDatesModal(survey: SurveySummary): void {
    this.modals.openEditDatesModal(survey);
  }
}
