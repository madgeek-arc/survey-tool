import { ChangeDetectionStrategy, Component, ElementRef, effect, inject, viewChild } from "@angular/core";
import { toSignal } from "@angular/core/rxjs-interop";
import * as UIkit from 'uikit';
import { DashboardSideMenuService } from "../../../../shared/dashboard-side-menu/dashboard-side-menu.service";

const SEEN_KEY = 'surveyFormSmallScreenNoticeSeen';

/**
 * The survey form is not laid out for phones, and survey emails link straight to it.
 * Below the medium breakpoint, suggest a larger screen once per browser session, but let the user continue.
 */
@Component({
  selector: 'app-small-screen-notice',
  template: `
    <div #modal uk-modal="container: false">
      <div class="uk-modal-dialog uk-modal-body">
        <h2 class="uk-modal-title">Best viewed on a larger screen</h2>
        <p>This questionnaire has wide tables and multi-column questions that don't display well on a phone.
          We suggest opening this link on a computer to view and answer it.</p>
        <div class="uk-text-right">
          <button class="uk-button uk-button-primary uk-modal-close" type="button">Continue anyway</button>
        </div>
      </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class SmallScreenNoticeComponent {
  private layoutService = inject(DashboardSideMenuService);
  private modal = viewChild.required<ElementRef<HTMLElement>>('modal');
  private isMobile = toSignal(this.layoutService.isMobile, {initialValue: this.layoutService.isMobileValue});

  // isMobile can turn true shortly after load, once the service's ResizeObserver reports the width, so react to it.
  private showOnSmallScreen = effect(() => {
    if (!this.isMobile() || sessionStorage.getItem(SEEN_KEY)) return;
    sessionStorage.setItem(SEEN_KEY, 'true');
    UIkit.modal(this.modal().nativeElement).show();
  });
}
