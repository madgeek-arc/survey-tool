import { Component, computed, input, output, ChangeDetectionStrategy } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { ReadMoreTextComponent } from '../../../../catalogue-ui/shared/reusable-components/read-more.component';
import { Model } from '../../../../catalogue-ui/domain/dynamic-form-model';
import { getStatusBadge, getDaysLeft, getResponsePercent } from './survey-card.utils';

export type SurveyCategory = 'draft' | 'current' | 'previous';
export type ResponseCounts = { responded: number; total: number };

@Component({
  selector: 'app-survey-template-card',
  templateUrl: './survey-template-card.component.html',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, DatePipe, ReadMoreTextComponent]
})
export class SurveyTemplateCardComponent {
  readonly survey = input.required<Model>();
  readonly category = input.required<SurveyCategory>();
  /** undefined = still loading; null = API error; object = loaded */
  readonly responses = input<ResponseCounts | null | undefined>(undefined);
  readonly notificationsCount = input<number | null>(null);
  /** True while this survey's deactivate request is running */
  readonly deactivating = input(false);

  readonly activate = output<string>();
  readonly deactivate = output<string>();
  readonly generate = output<string>();
  readonly editDates = output<Model>();
  readonly openNotifications = output<void>();

  readonly statusBadge = computed(() => getStatusBadge(this.survey()));
  readonly daysLeft = computed(() => getDaysLeft(this.survey()));
  readonly responsePercent = computed(() => getResponsePercent(this.responses()));

  /** Show Generate only when answer records have NOT been created yet (total === 0) */
  readonly showGenerate = computed(() => this.responses()?.total === 0);
}
