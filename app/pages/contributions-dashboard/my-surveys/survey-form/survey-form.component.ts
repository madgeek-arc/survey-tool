import { Component, DestroyRef, inject, OnDestroy, OnInit, ViewChild, ChangeDetectionStrategy, signal, viewChild, ElementRef, effect } from "@angular/core";
import { ActivatedRoute, Router, RouterLink } from "@angular/router";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import { UntypedFormGroup } from "@angular/forms";
import { zip } from "rxjs/internal/observable/zip";
import { shareReplay } from "rxjs/operators";
import { SurveyComponent } from "../../../../../catalogue-ui/pages/dynamic-form/survey.component";
import { Model } from "../../../../../catalogue-ui/domain/dynamic-form-model";
import { SurveyService } from "../../../../services/survey.service";
import { SurveyAnswer } from "../../../../domain/survey";
import { Stakeholder, UserInfo } from "../../../../domain/userInfo";
import { UserActivity, WebsocketService } from "../../../../../catalogue-ui/services/websocket.service";
import { StakeholdersService } from "../../../../services/stakeholders.service";
import { UserService } from "../../../../services/user.service";
import { DashboardSideMenuService } from "../../../../shared/dashboard-side-menu/dashboard-side-menu.service";
import { MentionableUsersProvider } from "../../../../../catalogue-ui/domain/mentionable-user";
import seedRandom from 'seedrandom';
import * as UIkit from 'uikit';
import { PageContentComponent } from "../../../../shared/page-content/page-content.component";
import { SidebarMobileToggleComponent } from "../../../../shared/dashboard-side-menu/mobile-toggle/sidebar-mobile-toggle.component";
import { SmallScreenNoticeComponent } from "./small-screen-notice.component";

// Parts below the element whose id is the focus position that draw the field's visible border: the element itself
// (inputs, textarea, date wrapper), ng-select's container, the rich text editor's toolbar and surface, and the radios of a group.
const HIGHLIGHT_BORDER_TARGETS = ['', ' .ng-select-container', ' .rte__toolbar', ' .rte__surface', ' .uk-radio'];

@Component({
    selector: 'app-survey-form',
    templateUrl: 'survey-form.component.html',
    providers: [SurveyService, StakeholdersService, WebsocketService],
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [PageContentComponent, SidebarMobileToggleComponent, SurveyComponent, RouterLink, SmallScreenNoticeComponent]
})

export class SurveyFormComponent implements OnInit, OnDestroy {
  private destroyRef = inject(DestroyRef);
  private surveyService = inject(SurveyService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private layoutService = inject(DashboardSideMenuService);
  private wsService = inject(WebsocketService);
  private userService =  inject(UserService);
  private mentionableUsersProvider = inject(MentionableUsersProvider);

  @ViewChild(SurveyComponent) child: SurveyComponent

  survey = signal<Model>(null);
  subType = signal<string>(undefined);
  surveyAnswer = signal<SurveyAnswer>(null);
  activeUsers = signal<UserActivity[]>([]);
  readonly liveEditingRefused = this.wsService.refused;
  userInfo = signal<UserInfo>(null);
  tabsHeader: string = null;
  mandatoryFieldsText: string = 'Fields with (*) are mandatory and must be completed in order for the survey to be validated.';
  downloadPDF: boolean = true;
  surveyId: string = null;
  stakeholderId: string = null;
  freeView = signal(false);
  readonly = signal(false);
  validate = signal(false);
  ready = signal(false);
  action: string = null;
  successMessage = signal('');
  errorMessage = signal('');
  hasHeader = signal(true);
  backRoute = signal<any[]>(null);

  noticeExpanded = signal(false);
  noticeOverflows = signal(false);
  private noticeEl = viewChild<ElementRef<HTMLElement>>('notice');

  // Shows "Show more" only when the clamped notice actually cuts text; re-checked on resize since wrapping depends on width.
  private noticeOverflowWatcher = effect(onCleanup => {
    const el = this.noticeEl()?.nativeElement;
    if (!el) return;
    const observer = new ResizeObserver(() => {
      if (!this.noticeExpanded()) this.noticeOverflows.set(el.scrollHeight > el.clientHeight + 1);
    });
    observer.observe(el);
    onCleanup(() => observer.disconnect());
  });

  // Holds the per-user `.user-<sessionId>` border rules. Adopted sheets sort after every <link>/<style>
  // sheet, so these rules win over the global `.uk-input { border: ... !important }` regardless of build output order.
  private userHighlightSheet = new CSSStyleSheet();
  private highlightedSessions = new Set<string>();

  ngOnInit() {
    this.ready.set(false);
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, this.userHighlightSheet];
    this.tabsHeader = 'Sections';
    this.layoutService.setOpen(false);

    this.route.url.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(
    next => {
      this.validate.set((next[next.length - 1].path === 'validate'));
      this.freeView.set((next[next.length - 1].path === 'freeView'));
      this.readonly.set((next[next.length - 1].path === 'view'));
      // First segment of this route's own path, e.g. 'mySurveys', 'surveyTemplates', 'admin-surveyTemplates', 'stakeholder'.
      const routeRoot = next[0]?.path;

      this.route.params.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
        this.surveyId = params['surveyId'];
        if (params['stakeholderId']) {
          this.stakeholderId = params['stakeholderId'];
          // Coordinator/admin viewing a specific stakeholder's survey answer -> back to the coordinator's surveys list.
          this.backRoute.set(['/contributions', params['id'], 'surveys']);
        } else {
          this.stakeholderId = params['id'];
          this.backRoute.set(['/contributions', this.stakeholderId, routeRoot]);
        }
        this.mentionableUsersProvider.contextId = this.stakeholderId;
        this.updateUserInfo();

        if (!this.freeView()) {
          // Shared so the websocket connect below and the zip() further down both trigger off
          // the same HTTP response instead of firing getLatestAnswer twice.
          const latestAnswer$ = this.surveyService.getLatestAnswer(this.stakeholderId, this.surveyId).pipe(
            takeUntilDestroyed(this.destroyRef),
            shareReplay(1)
          );

          // Open the websocket connection as soon as the answer id/type are known, instead of
          // also waiting on getSurvey() (needed only to render the form, not to open the socket).
          latestAnswer$.subscribe(
            answer => {
              this.wsService.initializeWebSocketConnection(answer.id, answer.type);
              if (this.router.url.includes('/view')) {
                this.action = 'view';
              } else if (this.router.url.includes('/validate')) {
                this.action = 'validate';
              } else {
                this.action = 'edit';
              }
              this.wsService.WsJoin(this.action);
            },
            error => {console.log(error)}
          );

          zip(
            latestAnswer$,
            this.surveyService.getSurvey(this.surveyId).pipe(takeUntilDestroyed(this.destroyRef))
          ).subscribe(
            next => {
              this.surveyAnswer.set(next[0]);
              this.survey.set(next[1]);
            },
            error => {console.log(error)},
            () => {
              this.ready.set(true);
            }
          );
        } else {

          this.activeUsers.set([]);
          this.surveyService.getSurvey(this.surveyId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe(
            next => {this.survey.set(next);},
            error => {console.log(error)},
            () => { this.ready.set(true); }
          );
        }
      });
    });


    this.layoutService.hasHeader.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(hasHeader => {
      this.hasHeader.set(hasHeader);
    });

    this.wsService.activeUsers.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(
      next => {
        this.removeClass(this.activeUsers());
        next?.forEach( user => {
          user.color = this.getRandomDarkColor(user.sessionId);
          if (user.position && !this.isCurrentUser(user) && !this.highlightedSessions.has(user.sessionId)) {
            // UIkit override attempted: UIkit has no per-session dynamic colour utility, and the global
            // .uk-input border in overrides.less is !important, so the highlight is injected as a last-in-cascade adopted stylesheet.
            const selector = HIGHLIGHT_BORDER_TARGETS.map(target => `.user-${user.sessionId}${target}`).join(', ');
            this.userHighlightSheet.insertRule(`${selector} { border-color: ${user.color} !important}`, this.userHighlightSheet.cssRules.length);
            this.highlightedSessions.add(user.sessionId);
          }

          setTimeout(()=> {
            // Add user tool tip
            UIkit.tooltip('#'+user.sessionId, {title: user.fullname + ' currently ' + this.actionTooltip(user.action), pos: 'bottom'});
          });

        });
        this.activeUsers.set(next);
        this.addClass(next);
      }
    );
  }

  ngOnDestroy() {
    document.adoptedStyleSheets = document.adoptedStyleSheets.filter(sheet => sheet !== this.userHighlightSheet);
    this.layoutService.setOpen(true);
    if (this.surveyAnswer()?.id) {
      this.wsService.WsLeave(this.action);
    }
    this.wsService.closeWs();
  }


  findSubType(stakeholders: Stakeholder[], stakeholderId: string): string {
    for (const stakeholder of stakeholders) {
      if (stakeholder.id === stakeholderId)
        return stakeholder.subType;
    }
    return null;
  }

  validateSurveyAnswer(valid: boolean) {
    console.log('Is valid: ', valid);
    this.surveyService.changeAnswerValidStatus(this.surveyAnswer().id, !this.surveyAnswer().validated).subscribe({
      next: () => {
        UIkit.modal('#validation-modal').hide();
        this.router.navigate([`/contributions/${this.stakeholderId}/mySurveys`]).then();
      }, error: (error) => {
        console.error(error)
      }
    });
  }

  submitForm(form: UntypedFormGroup) {
    if (this.freeView()) {
      return;
    } else {
      this.surveyService.putAnswer(form.value, this.surveyAnswer().id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe(
        res => {
          this.successMessage.set('Updated successfully!');
          this.child.clearChapterChangesMap();
          UIkit.modal('#unsaved-changes-modal').hide();
          this.surveyAnswer().answer = res;
        },
        error => {
          this.errorMessage.set('Something went bad, server responded: ' + JSON.stringify(error?.error?.message));
          UIkit.modal('#unsaved-changes-modal').hide();
          // this.showLoader = false;
          // console.log(error);
        },
        () => {
          this.child.closeSuccessAlert();
          // this.showLoader = false;
        }
      );
    }
  }

  updateUserInfo() {
    this.userService.getUserObservable().pipe(takeUntilDestroyed(this.destroyRef)).subscribe(next => {
      this.userInfo.set(next);
      if (this.userInfo()) {
        this.subType.set(this.findSubType(this.userInfo().stakeholders, this.stakeholderId));

        this.userInfo().stakeholders.every(sh => {
          if (sh.id === this.stakeholderId) {
            this.userService.changeCurrentStakeholder(sh);
            return false;
          }
          return true;
        });

        this.userInfo().coordinators.every(co => {
          if (co.id === this.stakeholderId) {
            this.userService.changeCurrentCoordinator(co);
            return false;
          }
          return true;
        });

      }
    });
  }

  // Other
  getInitials(fullName: string) {
    return fullName.split(" ").map((n)=>n[0]).join("")
  }

  actionIcon(action: string) {
    switch (action) {
      case 'view':
        return 'visibility';
      case 'validate':
        return 'task_alt';
      case 'edit':
        return 'edit';
      default:
        return '';
    }
  }

  actionTooltip(action: string) {
    switch (action) {
      case 'view':
        return 'viewing';
      case 'validate':
        return 'validating';
      case 'edit':
        return 'editing';
      default:
        return '';
    }
  }

  getRandomDarkColor(sessionId: string) { // (use for a background with white/light font color)
    const rng = seedRandom(sessionId);
    const h = Math.floor(rng() * 1000 % 361),
      s = Math.floor(rng() * 80 + 20) + '%', // set s above 20 to avoid similar grayish tones
      // max value of l is 100, but limit it from 15 to 70 to generate darker colors
      l = Math.floor(rng() * 55 + 15) + '%';
    // console.log(`h= ${h}, s= ${s}, l= ${l}`);
    return `hsl(${h},${s},${l})`;
  };


  isCurrentUser(user: UserActivity): boolean {
    return user.sessionId === this.wsService.userId;
  }

  /** Mark the field as active --> **/
  addClass(users: UserActivity[]) {
    users?.forEach( user => {
      if (!user.position || this.isCurrentUser(user)) // only other users get a colored field, mine keeps the default
        return;

      const htmlElement = document.getElementById(user.position);
      if (htmlElement)
        htmlElement.classList.add(`user-${user.sessionId}`)
    });
  }

  removeClass(users: UserActivity[]) {
    users?.forEach( user => {
      if (!user.position)
        return;

      const htmlElement = document.getElementById(user.position);
      if (htmlElement)
        htmlElement.classList.remove(`user-${user.sessionId}`);
    });
  }
  /** <-- Mark field as active **/
}
