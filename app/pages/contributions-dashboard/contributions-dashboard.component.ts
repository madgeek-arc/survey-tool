import { Component, computed, DestroyRef, inject, OnInit, ChangeDetectionStrategy, signal } from "@angular/core";
import { UserService } from "../../services/user.service";
import { Administrator, Coordinator, Stakeholder, UserInfo } from "../../domain/userInfo";
import { ActivatedRoute, NavigationEnd, PRIMARY_OUTLET, Router, RouterOutlet } from "@angular/router";
import { combineLatest } from "rxjs";
import { distinctUntilChanged, map } from "rxjs/operators";
import {
  DashboardSideMenuComponent,
  MenuItem,
  MenuSection
} from "../../shared/dashboard-side-menu/dashboard-side-menu.component";

import { FooterComponent } from "src/app/shared/footer/footer.component";
import { takeUntilDestroyed, toSignal } from "@angular/core/rxjs-interop";
import { DashboardSideMenuService } from "../../shared/dashboard-side-menu/dashboard-side-menu.service";


@Component({
  selector: 'app-contributions-dashboard',
  templateUrl: 'contributions-dashboard.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterOutlet,
    DashboardSideMenuComponent,
    FooterComponent
  ]
})

export class ContributionsDashboardComponent implements OnInit {
  private destroyRef = inject(DestroyRef);
  public userService = inject(UserService);
  public router = inject(Router);
  public route = inject(ActivatedRoute);
  private layoutService = inject(DashboardSideMenuService);

  // subscriptions = [];
  showFooter = signal(true);

  userInfo: UserInfo;
  currentStakeholder: Stakeholder = null;
  currentCoordinator: Coordinator = null;
  currentAdministrator: Administrator = null;
  // isManager = false;

  menuItems: MenuItem[] = [];
  menuSections = signal<MenuSection[]>([]);
  hasSidebar = signal(true);
  hasAdminMenu = false;


  // Pages such as the survey form close the sidebar while they initialise, so follow the service, not a getter.
  open = toSignal(this.layoutService.isOpen, {initialValue: this.layoutService.open});
  // Below the medium breakpoint the sidebar is off-canvas, so the footer must not be offset by its width.
  isMobile = toSignal(this.layoutService.isMobile, {initialValue: this.layoutService.isMobileValue});
  footerOffset = computed(() => this.isMobile() ? null : (this.open() ? '280px' : '100px'));

  constructor() {
    this.userService.getUserObservable().pipe(takeUntilDestroyed(this.destroyRef)).subscribe(
      res => {
        this.userInfo = res;
        // The service emits null until /user/info answers, and again when the user info is cleared.
        if (this.userInfo) {
          this.userService.userId = this.userInfo.user.email;
          this.setGroup();
          // Items such as News & Stories depend on the user
          this.createMenuItems();
        }
      }, error => {
        console.error(error);
      }
    );

    this.findChildRouteData();

  }

  ngOnInit() {
    this.router.events.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(
      event => {
        if (event instanceof NavigationEnd) {
          this.findChildRouteData();
          if (this.userInfo) {
            this.setGroup();
          }
        }
      }
    );

    combineLatest([
      this.userService.currentStakeholder.pipe(map(next => next ?? readStored<Stakeholder>('currentStakeholder'))),
      this.userService.currentCoordinator.pipe(map(next => next ?? readStored<Coordinator>('currentCoordinator'))),
      this.userService.currentAdministrator.pipe(map(next => next ?? readStored<Administrator>('currentAdministrator'))),
    ]).pipe(
      distinctUntilChanged((previous, current) => previous.every((group, i) => group?.id === current[i]?.id)),
      takeUntilDestroyed(this.destroyRef)
    ).subscribe(([stakeholder, coordinator, administrator]) => {
      this.currentStakeholder = stakeholder;
      this.currentCoordinator = coordinator;
      this.currentAdministrator = administrator;
      this.createMenuItems();
    });

    this.layoutService.hasSidebar.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(hasSidebar => {
      this.hasSidebar.set(hasSidebar);
    });

    this.layoutService.setOpen(true);
  }

  /** Makes the group of the address the current one, if the user belongs to it */
  setGroup() {
    const groupId = this.groupIdFromUrl();
    const current = [this.currentStakeholder, this.currentCoordinator, this.currentAdministrator].filter(Boolean);
    if (!groupId || (current.length === 1 && current[0].id === groupId)) return;

    const stakeholder = this.userInfo.stakeholders?.find(group => group.id === groupId);
    const coordinator = this.userInfo.coordinators?.find(group => group.id === groupId);
    const administrator = this.userInfo.administrators?.find(group => group.id === groupId);
    if (stakeholder) {
      this.userService.changeCurrentStakeholder(stakeholder);
    } else if (coordinator) {
      this.userService.changeCurrentCoordinator(coordinator);
    } else if (administrator) {
      this.userService.changeCurrentAdministrator(administrator);
    }
  }

  /** The group id in a /contributions/{id}/... address */
  private groupIdFromUrl(): string | null {
    const segments = this.router.parseUrl(this.router.url).root.children[PRIMARY_OUTLET]?.segments ?? [];
    return segments[0]?.path === 'contributions' ? segments[1]?.path ?? null : null;
  }

  findChildRouteData() {

    this.showFooter.set(true);

    let child = this.route.firstChild;
    while (child) {
      if (child.firstChild) {
        child = child.firstChild;
      } else if (child.snapshot && child.snapshot.data) {
        if (child.snapshot.data['showFooter'] !== undefined)
          this.showFooter.set(child.snapshot.data['showFooter']);
        return null;
      } else {
        return null;
      }
    }
  }

  createMenuItems() {

    // console.log('Administrator object', this.currentAdministrator);
    // console.log('Stakeholder object', this.currentStakeholder);
    // console.log('Coordinator object', this.currentCoordinator);

    setTimeout(() => {
      const menuSections: MenuSection[] = [];
      this.menuItems = [];


      if (this.currentStakeholder) {
        menuSections.push({
          items: [
            new MenuItem('0', 'Home', null, '/contributions/' + this.currentStakeholder.id + '/stakeholder', '/contributions/' + this.currentStakeholder.id + '/stakeholder', {name: 'home'}),
            new MenuItem('1', 'My Surveys', null, '/contributions/' + this.currentStakeholder?.id + '/mySurveys', null, {name: 'assignment'}),
            new MenuItem('2', 'My Group', null, '/contributions/' + this.currentStakeholder?.id + '/my-group/stakeholder', null, {name: 'group'}),
            new MenuItem('3', this.currentStakeholder.type.toUpperCase() + ' Surveys', null, '/contributions/' + this.currentStakeholder?.id + '/surveys', null, {name: 'assignment'}),
            ...(this.isStakeholderManager ? [new MenuItem('16', 'News & Stories', null, '/contributions/' + this.currentStakeholder?.id + '/news-and-stories', null, {name: 'article'})] : []),
            new MenuItem('6', 'Messages', null, '/contributions/' + (this.currentStakeholder?.id ?? this.currentCoordinator?.id ?? this.currentAdministrator?.id) + '/messages', null, {name: 'chat'})
          ]
        });
      }
      if (this.currentCoordinator) {
        menuSections.push({
          items: [
            new MenuItem('0', 'Home', null, '/contributions/' + this.currentCoordinator.id + '/coordinator', '/contributions/' + this.currentCoordinator.id + '/coordinator', {name: 'home'}),
            new MenuItem('14', 'My Group', null, '/contributions/' + this.currentCoordinator?.id + '/my-group/coordinator', null, {name: 'group'}),
            new MenuItem('4', 'Surveys', null, '/contributions/' + this.currentCoordinator?.id + '/surveys', null, {name: 'assignment'}),
            new MenuItem('5', 'Survey Templates', null, '/contributions/' + this.currentCoordinator?.id + '/surveyTemplates', null, {name: 'assignment'}),
            new MenuItem('6', 'Messages', null, '/contributions/' + (this.currentStakeholder?.id ?? this.currentCoordinator?.id ?? this.currentAdministrator?.id) + '/messages', null, {name: 'chat'}),
            new MenuItem('7', 'Stakeholders', null, '/contributions/' + this.currentCoordinator?.id + '/stakeholders', null, {name: 'manage_accounts'}),
            ...(this.currentCoordinator.type === 'eosc-sb' ? [new MenuItem('17', 'Country Pages Configuration', null, '/country/EU/configuration', null, {name: 'tune'})] : []),
          ]
        });
      }

      if (this.currentAdministrator) {

        this.menuItems = [];

        this.menuItems.push(
          new MenuItem('0', 'Home', null, '/contributions/' + this.currentAdministrator.id + '/administrator', '/contributions/' + this.currentAdministrator.id + '/administrator', {name: 'home'})
        );

        this.menuItems.push(
          new MenuItem('13', 'My Group', null, '/contributions/' + this.currentAdministrator?.id + '/my-group/administration', null, {name: 'group'})
        );

        this.menuItems.push(
          new MenuItem('15', 'Survey Templates', null, '/contributions/' + this.currentAdministrator?.id + '/admin-surveyTemplates', null, {name: 'assignment'}),
        )

        this.menuItems.push(
          new MenuItem('12', 'User Groups', null, '/contributions/' + this.currentAdministrator?.id + '/coordinators', null, {name: 'manage_accounts'})
        );

        this.menuItems[3].items.push(
          new MenuItem('12-0', 'Coordinators', null, '/contributions/' + this.currentAdministrator?.id + '/coordinators', null, { name: ''})
        );

        this.menuItems[3].items.push(
          new MenuItem('12-1', 'Stakeholders', null, '/contributions/' + this.currentAdministrator?.id + '/stakeholders-admin', null, { name: ''})
        );

        this.menuItems.push(
          new MenuItem('11', 'Resources Registry', null, '/contributions/' + (this.currentAdministrator?.id) + '/resources-registry/search', null, {name: 'manage_accounts'})
        );

        if (this.currentAdministrator.type === 'eosc-sb') {
          this.menuItems.push(
            new MenuItem('18', 'Country Pages Configuration', null, '/country/EU/configuration', null, {name: 'tune'})
          );
        }

        menuSections.push({ items: this.menuItems });
      }


      this.menuItems = [];
      menuSections.push({
        items: [
          new MenuItem('8', 'Support', null, '/contributions/' + (this.currentStakeholder?.id ?? this.currentCoordinator?.id ?? this.currentAdministrator?.id) + '/support', null, {name:
              'help'}),
          new MenuItem('9', 'Privacy policy', '../assets/pdf/EOSC-SB%20Privacy%20Policy%20V3.0.pdf', null, null, {name: 'policy'}),
          new MenuItem('10', 'Use Policy', '../assets/pdf/EOSC%20Observatory%20Acceptable%20Use%20Policy%20V2.pdf', null, null, {name: 'policy'})
        ]
      });
      this.menuSections.set(menuSections);

    }, 0);

  }


  get isStakeholderManager(): boolean {
    return this.currentStakeholder?.admins?.includes(this.userInfo?.user?.email) ?? false;
  }

  public get hover() {
    return this.layoutService.hover;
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
