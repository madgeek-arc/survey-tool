import { Component, Input } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { CompareSurveysComponent } from '../../../../catalogue-ui/pages/dynamic-form/compare-versions/surveys/compare-surveys.component';
import { SurveyService } from '../../../services/survey.service';
import { HistoryComponent } from './history.component';

@Component({ selector: 'app-compare-surveys', template: '' })
class CompareSurveysStub {
  @Input() model: unknown;
  @Input() payloadA: any;
  @Input() payloadB: any;
  @Input() entryA: any;
  @Input() entryB: any;
  @Input() tabsHeader: string;
}

describe('HistoryComponent', () => {
  let fixture: ComponentFixture<HistoryComponent>;
  const entries = [3, 2, 1].map(version => ({ version: `v${version}`, time: version, editors: [], action: { type: 'updated' } }));

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { params: of({ id: 'group', surveyId: 'survey', answerId: 'answer' }) } },
        {
          provide: SurveyService, useValue: {
            getAnswerHistory: () => of({ entries: [...entries] }),
            getSurvey: () => of({ id: 'survey', sections: [] }),
            getAnswerWithVersion: (_id: string, version: string) => of({ answer: { version } }),
          }
        },
      ]
    });
    TestBed.overrideComponent(HistoryComponent, {
      remove: { imports: [CompareSurveysComponent] },
      add: { imports: [CompareSurveysStub] },
    });
    fixture = TestBed.createComponent(HistoryComponent);
    fixture.detectChanges();
  });

  /** The versions of every survey on the page; a comparison shows two. */
  function shown(): string[] {
    fixture.detectChanges();
    return fixture.debugElement.queryAll(element => element.componentInstance instanceof CompareSurveysStub
      && element.name === 'app-compare-surveys')
      .map(({ componentInstance: survey }) => [survey.payloadA, survey.payloadB].filter(Boolean).map(payload => payload.answer.version).join(' / '));
  }

  /** Compares without opening UIkit's window, which needs a real browser. */
  function compare(...versions: number[]) {
    versions.forEach(version => fixture.componentInstance.selectVersionsToCompare({ target: { checked: true } }, entries[3 - version]));
    modal().nativeElement.addEventListener('beforeshow', (event: Event) => event.preventDefault());
    fixture.componentInstance.showComparison();
  }

  const modal = () => fixture.debugElement.query(By.css('.uk-modal-full'));

  function hide(target: unknown) {
    modal().triggerEventHandler('hide', { target, currentTarget: modal().nativeElement });
  }

  it('builds the survey once', () => {
    expect(shown()).toEqual(['v3']);
  });

  it('builds only the comparison while comparing, older version first', () => {
    compare(2, 1);

    expect(shown()).toEqual(['v1 / v2']);
    expect(modal().query(By.css('app-compare-surveys'))).not.toBeNull();
  });

  it('shows the selected version again when the comparison is closed', () => {
    compare(2, 1);
    shown();
    hide(modal().nativeElement);

    expect(shown()).toEqual(['v3']);
  });

  it('keeps the comparison open when a tab inside it is hidden', () => {
    compare(2, 1);
    shown();
    hide(modal().query(By.css('app-compare-surveys')).nativeElement);

    expect(shown()).toEqual(['v1 / v2']);
  });

  it('removes the comparison window from the page when leaving the history', () => {
    const window = modal().nativeElement;
    document.body.appendChild(window); // where UIkit moves an opened window

    fixture.destroy();

    expect(window.isConnected).toBe(false);
  });
});
