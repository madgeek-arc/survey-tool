import { Routes } from '@angular/router';
import { SurveyFormComponent } from "./my-surveys/survey-form/survey-form.component";
import { ContributionsHomeComponent } from "./home/contributions-home.component";
import { MySurveysComponent } from "./my-surveys/my-surveys.component";
import { MyGroupComponent } from "./my-group/my-group.component";
import { AuthGuard } from "../../services/auth-guard.service";
import { CoordinatorsComponent } from "./coordinators/coordinators.component";
import { SurveyTemplatesComponent } from "./survey-templates/survey-templates.component";
import { HistoryComponent } from "./survey-history/history.component";
import { StakeholdersComponent } from "./coordinators/stakeholders/stakeholders.component";
import { NewCoordinatorComponent} from "./coordinators/add-coordinator/coordinators-list.component";
import {AdminStakeholderComponent} from "./administrators/stakeholders/admin-stakeholder.component";
import {SupportPageComponent} from "./support-page/support-page.component";

export const CONTRIBUTIONS_DASHBOARD_ROUTES: Routes = [
  {
    path: '',
    children: [
      {
        path: '',
        pathMatch: 'full',
        redirectTo: 'home'
      },
      {
        path: 'home',
        component: ContributionsHomeComponent,
        canActivate: [AuthGuard]
      },
      {
        path: 'mySurveys',
        component: MySurveysComponent,
        canActivate: [AuthGuard]
      },
      {
        path: 'mySurveys/:surveyId/answer',
        component: SurveyFormComponent,
        canActivate: [AuthGuard],
        data: {
          hasSidebar: false,
          hasHeader: false,
          showFooter: false
        }
      },
      {
        path: 'surveyTemplates/:surveyId/freeView',
        component: SurveyFormComponent,
        canActivate: [AuthGuard],
        data: {
          hasSidebar: false,
          hasHeader: false,
          showFooter: false
        }
      },
      {
        path: 'admin-surveyTemplates/:surveyId/freeView',
        component: SurveyFormComponent,
        canActivate: [AuthGuard],
        data: {
          hasSidebar: false,
          hasHeader: false,
          showFooter: false
        }
      },
      {
        path: 'mySurveys/:surveyId/answer/view',
        component: SurveyFormComponent,
        canActivate: [AuthGuard],
        data: {
          hasSidebar: false,
          hasHeader: false,
          showFooter: false
        }
      },
      {
        path: 'stakeholder/:stakeholderId/survey/:surveyId/view',
        component: SurveyFormComponent,
        canActivate: [AuthGuard],
        data: {
          hasSidebar: false,
          hasHeader: false,
          showFooter: false
        }
      },
      {
        path: 'mySurveys/:surveyId/answer/validate',
        component: SurveyFormComponent,
        canActivate: [AuthGuard],
        data: {
          hasSidebar: false,
          hasHeader: false,
          showFooter: false
        }
      },
      {
        path: 'mySurveys/:surveyId/:answerId/history',
        component: HistoryComponent,
        canActivate: [AuthGuard],
        data: {
          hasSidebar: false,
          hasHeader: false,
          showFooter: false
        }
      },
      {
        path: 'surveys/:surveyId/:answerId/history',
        component: HistoryComponent,
        canActivate: [AuthGuard],
        data: {
          hasSidebar: false,
          hasHeader: false,
          showFooter: false
        }
      },
      {
        path: 'my-group/:group',
        component: MyGroupComponent,
        canActivate: [AuthGuard]
      },
      {
        path: 'surveys',
        component: CoordinatorsComponent,
        canActivate: [AuthGuard]
      },
      {
        path: 'surveyTemplates',
        component: SurveyTemplatesComponent,
        canActivate: [AuthGuard],
        data: { groupRole: 'coordinator' }
      },
      {
        path: 'admin-surveyTemplates',
        component: SurveyTemplatesComponent,
        canActivate: [AuthGuard],
        data: { groupRole: 'administrator' }
      },
      {
        path: 'stakeholders',
        component: StakeholdersComponent,
        canActivate: [AuthGuard]
      },
      {
        path: 'coordinators',
        component: NewCoordinatorComponent,
        canActivate: [AuthGuard]
      },
      {
        path: 'stakeholders-admin',
        component: AdminStakeholderComponent,
        canActivate: [AuthGuard]
      },
      {
        path: 'support',
        component: SupportPageComponent,
        canActivate: [AuthGuard]
      }
    ]
  }
];
