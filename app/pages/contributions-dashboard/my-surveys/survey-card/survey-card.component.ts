import { Component, ChangeDetectionStrategy, DestroyRef, inject, input, output } from "@angular/core";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import { ResourcePermission, SurveyInfo, SurveySummary } from "../../../../domain/survey";
import { SurveyService } from "../../../../services/survey.service";
import { Router, RouterLink } from "@angular/router";
import { ImportSurveyData } from "../../../../../catalogue-ui/domain/dynamic-form-model";
import { ReadMoreTextComponent } from "../../../../../catalogue-ui/shared/reusable-components/read-more.component";
import { DatePipe } from "@angular/common";

@Component({
    selector: 'app-survey-card',
    templateUrl: './survey-card.component.html',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [ReadMoreTextComponent, RouterLink, DatePipe]
})

export class SurveyCardComponent {
  private surveyService = inject(SurveyService);
  private router = inject(Router);
  private destroyRef = inject(DestroyRef);

  readonly survey = input.required<SurveySummary>();
  readonly stakeholderId = input.required<string>();
  /** The stakeholder's latest answer to the survey, if there is one. */
  readonly surveyInfo = input<SurveyInfo>(null);
  /** The user's permissions on that answer. */
  readonly permission = input<ResourcePermission>(null);
  readonly selectedSurvey = output<ImportSurveyData>();
  /** The answer was opened for editing again, so its info and permissions are out of date. */
  readonly answerOpened = output<void>();

  daysLeft(): number | null {
    if (!this.survey().submissionCloseAt) return null;
    const diff = new Date(this.survey().submissionCloseAt).getTime() - Date.now();
    return Math.ceil(diff / (1000 * 60 * 60 * 24));
  }

  checkForPermission(right: string): boolean {
    return this.permission()?.permissions.includes(right) ?? false;
  }

  changeValidStatus() {
    if (this.surveyInfo().validated) {
      this.surveyService.changeAnswerValidStatus(this.surveyInfo().surveyAnswerId, false)
        .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
          next: () => this.answerOpened.emit(),
          error: error => {console.error(error)}
        });
    } else {
      this.router.navigate([`contributions/${this.stakeholderId()}/mySurveys/${this.survey().id}/answer/validate`]);
    }
  }

  emitSurveyForImport() {
    this.selectedSurvey.emit({
      importFrom: this.survey().configuration.importFrom,
      importFromNames: [],
      surveyId: this.survey().id,
      surveyAnswerId: this.surveyInfo().surveyAnswerId
    });
  }

}
