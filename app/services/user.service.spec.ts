import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { UserInfo } from '../domain/userInfo';
import { UserService } from './user.service';

describe('UserService', () => {
  let service: UserService;
  let http: HttpTestingController;
  const isUserInfo = (request: {url: string}) => request.url.endsWith('/user/info');

  beforeEach(() => {
    TestBed.configureTestingModule({providers: [UserService, provideHttpClient(), provideHttpClientTesting()]});
    service = TestBed.inject(UserService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => sessionStorage.clear());

  it('shares the user info request in progress', () => {
    const received: UserInfo[] = [];
    service.getUserInfo().subscribe(info => received.push(info));
    service.getUserInfo().subscribe(info => received.push(info));
    service.getUserObservable().subscribe();

    const info = new UserInfo();
    http.expectOne(isUserInfo).flush(info);

    expect(received).toEqual([info, info]);
    expect(service.getCurrentUserInfo()).toEqual(info);
  });

  it('emits the user info once when several subscribers wait for it', () => {
    const received: UserInfo[] = [];
    service.getUserObservable().subscribe(info => received.push(info));
    service.getUserObservable().subscribe();

    const info = new UserInfo();
    http.expectOne(isUserInfo).flush(info);

    expect(received).toEqual([null, info]);
  });

  it('keeps the user info of an update when an older request answers later', () => {
    service.getUserObservable().subscribe();
    service.updateUserInfo();
    const [older, newer] = http.match(isUserInfo);

    const updated = Object.assign(new UserInfo(), {admin: true});
    newer.flush(updated);
    expect(older.cancelled).toBe(true);
    expect(service.getCurrentUserInfo()).toEqual(updated);
  });

  it('does not keep the user info once the request has completed', () => {
    service.getUserInfo().subscribe();
    http.expectOne(isUserInfo).flush(new UserInfo());

    service.getUserInfo().subscribe();
    http.expectOne(isUserInfo);
  });

  it('sends a new request for an update while another is in progress', () => {
    service.getUserInfo().subscribe();
    service.updateUserInfo();

    expect(http.match(isUserInfo).length).toBe(2);
  });
});
