import { Injectable, OnDestroy } from "@angular/core";
import { environment } from "../../../environments/environment";
import { HttpClient } from "@angular/common/http";
import { Administrator, Coordinator, GroupMembers, Profile, Settings, Stakeholder, User, UserInfo } from "../domain/userInfo";
import { BehaviorSubject, Observable, Subject, Subscription } from "rxjs";
import { finalize, shareReplay, takeUntil } from "rxjs/operators";

@Injectable()
export class UserService implements OnDestroy {

  private _destroyed: Subject<boolean> = new Subject();
  private userInfoChangeSubject = new BehaviorSubject<UserInfo>(null);
  private currentUserInfo: UserInfo = null;
  private pendingUserInfo: Observable<UserInfo> = null;
  private userInfoLoad: Subscription = null;
  private readonly intervalId = null;

  options = {withCredentials: true};
  base = environment.API_ENDPOINT;

  userId = null;
  // userInfo = new BehaviorSubject<UserInfo>(null);
  currentStakeholder = new BehaviorSubject<Stakeholder>(null);
  currentCoordinator = new BehaviorSubject<Coordinator>(null);
  currentAdministrator = new BehaviorSubject<Administrator>(null);

  constructor(public http: HttpClient) {
    this.intervalId = setInterval(() => {
      this.updateUserInfo();
    }, 60 * 60 * 1000);
  }


  changeCurrentStakeholder(currentGroup: Stakeholder) {
    this.currentStakeholder.next(currentGroup);
    // console.log(this.currentStakeholder);
    sessionStorage.setItem('currentStakeholder', JSON.stringify(currentGroup));
    sessionStorage.removeItem('currentCoordinator');
    sessionStorage.removeItem('currentAdministrator');
    // if (currentGroup === null) return;
    this.currentCoordinator.next(null);
    this.currentAdministrator.next(null);
  }

  changeCurrentCoordinator(currentCoordinator: Coordinator) {
    this.currentCoordinator.next(currentCoordinator);
    // console.log(this.currentCoordinator);
    sessionStorage.setItem('currentCoordinator', JSON.stringify(currentCoordinator));
    sessionStorage.removeItem('currentStakeholder');
    sessionStorage.removeItem('currentAdministrator');
    // if (currentCoordinator === null) return;
    this.currentStakeholder.next(null);
    this.currentAdministrator.next(null);
  }

  changeCurrentAdministrator(current: Administrator) {
    this.currentAdministrator.next(current);
    // console.log(this.currentAdministrator);
    sessionStorage.setItem('currentAdministrator', JSON.stringify(current));
    sessionStorage.removeItem('currentStakeholder');
    sessionStorage.removeItem('currentCoordinator');
    // if (current === null) return;
    this.currentStakeholder.next(null);
    this.currentCoordinator.next(null);
  }

  /** Requests the user info, or joins the request already in progress. */
  getUserInfo(): Observable<UserInfo> {
    if (!this.pendingUserInfo) {
      const request: Observable<UserInfo> = this.http.get<UserInfo>(this.base + '/user/info').pipe(
        finalize(() => {
          if (this.pendingUserInfo === request) this.pendingUserInfo = null;
        }),
        shareReplay({bufferSize: 1, refCount: true})
      );
      this.pendingUserInfo = request;
    }
    return this.pendingUserInfo;
  }

  /** Always sends a new request, since one already in progress may predate the change that asks for the update. */
  updateUserInfo() {
    this.pendingUserInfo = null;
    this.loadUserInfo();
  }

  private loadUserInfo() {
    // An older answer could otherwise arrive last and replace the newer one
    this.userInfoLoad?.unsubscribe();
    this.userInfoLoad = this.getUserInfo().pipe(takeUntil(this._destroyed)).subscribe({
      next: value => this.setUserInfo(value),
      error: err => {
        console.error(err);
        this.clearUserInfo();
      },
    });
  }

  getUserObservable() {
    // A load already in progress emits to every subscriber
    if (!this.currentUserInfo && (!this.userInfoLoad || this.userInfoLoad.closed)) {
      this.loadUserInfo();
    }

    return this.userInfoChangeSubject.asObservable();
  }

  getCurrentUserInfo() {
    return this.currentUserInfo;
  }

  setUserInfo(userInfo: UserInfo){
    sessionStorage.setItem('userInfo', JSON.stringify(userInfo));
    this.currentUserInfo = userInfo;
    this.userInfoChangeSubject.next(userInfo);
  }

  clearUserInfo() {
    this.currentUserInfo = null;
    this.userInfoChangeSubject.next(null);
    sessionStorage.removeItem('userInfo');
    this.userInfoChangeSubject.complete();
  }

  setUserConsent(id: string) {
    return this.http.patch(this.base + `/user/policies/${id}`, null);
  }

  getStakeholdersMembers(id: string) {
    return this.http.get<GroupMembers>(this.base + `/stakeholders/${id}/users`, this.options);
  }

  getAdministratorUsers(id: string) {
    return this.http.get<GroupMembers>(this.base + `/administrators/${id}/users`);
  }

  getCoordinatorUsers(id: string) {
    return this.http.get<GroupMembers>(this.base + `/coordinators/${id}/users`);
  }

  updateProfile(profile: Profile, id: string) {
    return this.http.put<User>(this.base + `/users/${id}/profile`, profile);
  }

  updateProfilePicture(picture: string | ArrayBuffer, id: string) {
    return this.http.post(this.base + `/users/${id}/profile/picture`, {picture});
  }

  updateSettings(settings: Settings, id: string) {
    return this.http.put<User>(this.base + `/users/${id}/settings`, settings);
  }


  ngOnDestroy(): void {
    this.clearUserInfo();
    clearInterval(this.intervalId);
    this.currentStakeholder.next(null);
    this.currentStakeholder.complete();
    this.currentCoordinator.next(null);
    this.currentCoordinator.complete();
    this._destroyed.next(true);
    this._destroyed.complete();
  }
}
