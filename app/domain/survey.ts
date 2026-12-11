import {Stakeholder, User} from "./userInfo";
import {Model} from "../../catalogue-ui/domain/dynamic-form-model";

/** A survey as listed, without its sections and fields. */
export type SurveySummary = Pick<Model, 'id' | 'name' | 'description' | 'type' | 'subType' | 'series' | 'creationDate' | 'modificationDate'
  | 'submissionStartAt' | 'submissionCloseAt' | 'configuration' | 'locked' | 'active'>;

/** The submission settings of a survey to change. */
export type SurveyPatch = Partial<Pick<Model, 'active' | 'submissionStartAt' | 'submissionCloseAt'>>;

/** The answers of a survey, and how many of them are validated or published. */
export type ResponseCounts = { responded: number; total: number };

export class SurveyAnswer {
  id: string;
  surveyId: string;
  stakeholderId: string;
  type: string;
  answer: Object;
  metadata: Metadata;
  history: History;
  validated: boolean;
  published: boolean;
}

export class History {
  entries: Entries[];
}

export class DisplayHistory {
  entries: DisplayEntries[];
}

export class ChapterAnswer {
  chapterId: string;
  answer: Object;
  metadata: Metadata;
  id: string;
}

export class ResourcePermission {
  resourceId: string;
  permissions: string[];
}

export class Metadata {
  creationDate: string;
  createdBy: string;
  modificationDate: string;
  modifiedBy: string;
}

export class SurveyInfo {
  surveyId: string;
  surveyAnswerId: string;
  surveyName: string;
  validated: boolean;
  published: boolean;
  lastUpdate: Date;
  editedBy: string[];
  progressRequired: Progress;
  progressTotal: Progress;
  stakeholder: Stakeholder;
}

export class Progress {
  current: number;
  total: number;
}

export class Entries {
  userId: string;
  time: number;
  action: string;
}

export class DisplayEntries {
  time: number;
  editors: Editor[] = [];
  comment: string;
  action: Action;
  resourceId: string;
  version: string;
}

export class Action {
  type: string;
  registryVersion: string;
  pointsTo: string;
}

export class Editor {
  email: string;
  fullname: string;
  role: string;
  updateDate: Date;
}

export class SurveyAnswerPublicMetadata {
  lastUpdate: Date;
  editors: User[];
}

export class SurveyNotifications {
  id: string;
  surveyType: string;
  notifyOnStart: boolean;
  notifyOnEnd: boolean;
  notifyOnDeadlineChange: boolean;
  notifyOnDeadlineApproaching: boolean;
  notifyOnDeadlineDay: boolean;
  notifyOnReopened: boolean;
  deadlineApproachingDays: number;
}
