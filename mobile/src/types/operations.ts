export type MeetingTypeEnum =
  | 'ClientMeeting'
  | 'SalesMeeting'
  | 'FieldVisit'
  | 'OnlineMeeting'
  | 'InternalMeeting'
  | 'ProjectDiscussion';

export const MEETING_TYPES: MeetingTypeEnum[] = [
  'ClientMeeting',
  'SalesMeeting',
  'FieldVisit',
  'OnlineMeeting',
  'InternalMeeting',
  'ProjectDiscussion',
];

export type ReminderCategoryEnum =
  | 'LeadFollowUp'
  | 'ClientFollowUp'
  | 'MeetingReminder'
  | 'QuotationFollowUp'
  | 'InvoiceDue'
  | 'PaymentFollowUp'
  | 'TaskDeadline'
  | 'Custom';

export const REMINDER_CATEGORIES: ReminderCategoryEnum[] = [
  'LeadFollowUp',
  'ClientFollowUp',
  'MeetingReminder',
  'QuotationFollowUp',
  'InvoiceDue',
  'PaymentFollowUp',
  'TaskDeadline',
  'Custom',
];

export type RepeatFrequencyEnum = 'None' | 'Daily' | 'Weekly' | 'Monthly';

export interface MeetingSummaryDto {
  id: string;
  title: string;
  meetingType: MeetingTypeEnum;
  status: 'Scheduled' | 'Rescheduled' | 'Completed' | 'Cancelled';
  meetingDate: string;
  startTime: string;
  endTime: string;
  location: string | null;
  googleMeetLink: string | null;
  clientId: string | null;
  clientName: string | null;
  leadId: string | null;
  leadName: string | null;
  assignedEmployeeId: string;
  assignedEmployeeName: string;
  reminderMinutesBefore: number;
  notesCount: number;
}

export interface MeetingNoteDto {
  id: string;
  versionNumber: number;
  summary: string;
  discussionPoints: string | null;
  clientRequirements: string | null;
  decisionsTaken: string | null;
  promisedDeliverables: string | null;
  followUpActions: string | null;
  responsibleEmployeeId: string | null;
  responsibleEmployeeName: string | null;
  nextMeetingDate: string | null;
  isLatest: boolean;
  createdAtUtc: string;
}

export interface MeetingDetailDto {
  id: string;
  title: string;
  description: string | null;
  meetingType: MeetingTypeEnum;
  status: 'Scheduled' | 'Rescheduled' | 'Completed' | 'Cancelled';
  meetingDate: string;
  startTime: string;
  endTime: string;
  location: string | null;
  agenda: string | null;
  googleMeetLink: string | null;
  clientId: string | null;
  clientName: string | null;
  leadId: string | null;
  leadName: string | null;
  projectId: string | null;
  assignedEmployeeId: string;
  assignedEmployeeName: string;
  reminderMinutesBefore: number;
  participants: {
    id: string;
    employeeId: string | null;
    employeeName: string | null;
    externalName: string | null;
    externalEmail: string | null;
    attendanceStatus: string;
  }[];
  notes: MeetingNoteDto[];
  createdAtUtc: string;
}

export interface SaveMeetingPayload {
  title: string;
  description?: string | null;
  clientId?: string | null;
  leadId?: string | null;
  meetingDate: string;
  startTime: string;
  endTime: string;
  location?: string | null;
  meetingType: MeetingTypeEnum;
  assignedEmployeeId?: string | null;
  agenda?: string | null;
  googleMeetLink?: string | null;
  reminderMinutesBefore?: number;
}

export interface ReminderDto {
  id: string;
  title: string;
  description: string | null;
  category: ReminderCategoryEnum;
  remindAtUtc: string;
  repeatFrequency: RepeatFrequencyEnum;
  status: 'Pending' | 'Snoozed' | 'Completed' | 'Cancelled';
  snoozedUntilUtc: string | null;
  assignedEmployeeId: string;
  assignedEmployeeName: string;
  relatedEntityType: string | null;
  relatedEntityId: string | null;
  isDispatched: boolean;
  dispatchedAtUtc: string | null;
  createdAtUtc: string;
}

export interface SaveReminderPayload {
  title: string;
  description?: string | null;
  category: ReminderCategoryEnum;
  remindAtUtc: string;
  repeatFrequency: RepeatFrequencyEnum;
  assignedEmployeeId?: string | null;
}

export type TaskPriorityEnum = 'Low' | 'Medium' | 'High' | 'Urgent';
export type TaskStatusEnum = 'Pending' | 'InProgress' | 'UnderReview' | 'Completed' | 'Cancelled';

export const TASK_PRIORITIES: TaskPriorityEnum[] = ['Low', 'Medium', 'High', 'Urgent'];
export const TASK_STATUSES: TaskStatusEnum[] = [
  'Pending',
  'InProgress',
  'UnderReview',
  'Completed',
  'Cancelled',
];

export interface TaskSummaryDto {
  id: string;
  title: string;
  priority: TaskPriorityEnum;
  status: TaskStatusEnum;
  startDateUtc: string | null;
  dueDateUtc: string | null;
  completedAtUtc: string | null;
  assignedEmployeeId: string;
  assignedEmployeeName: string;
  createdByEmployeeId: string;
  createdByEmployeeName: string;
  relatedClientId: string | null;
  relatedClientName: string | null;
  relatedLeadId: string | null;
  relatedLeadName: string | null;
  commentCount: number;
  isOverdue: boolean;
  createdAtUtc: string;
}

export interface TaskCommentDto {
  id: string;
  taskId: string;
  authorEmployeeId: string;
  authorEmployeeName: string;
  content: string;
  isReviewRequest: boolean;
  createdAtUtc: string;
}

export interface TaskDetailDto {
  id: string;
  title: string;
  description: string | null;
  priority: TaskPriorityEnum;
  status: TaskStatusEnum;
  startDateUtc: string | null;
  dueDateUtc: string | null;
  completedAtUtc: string | null;
  assignedEmployeeId: string;
  assignedEmployeeName: string;
  createdByEmployeeId: string;
  createdByEmployeeName: string;
  relatedClientId: string | null;
  relatedClientName: string | null;
  relatedLeadId: string | null;
  relatedLeadName: string | null;
  relatedProjectId: string | null;
  sourceMeetingNoteId: string | null;
  isOverdue: boolean;
  comments: TaskCommentDto[];
  createdAtUtc: string;
  updatedAtUtc: string;
}

export interface SaveTaskPayload {
  title: string;
  description?: string | null;
  priority: TaskPriorityEnum;
  assignedEmployeeId?: string | null;
  startDateUtc?: string | null;
  dueDateUtc?: string | null;
  relatedClientId?: string | null;
  relatedLeadId?: string | null;
}

export interface NotificationDto {
  id: string;
  type: string;
  title: string;
  message: string;
  relatedEntityType: string | null;
  relatedEntityId: string | null;
  isRead: boolean;
  readAtUtc: string | null;
  createdAtUtc: string;
}

export interface NotificationPreferenceDto {
  pushEnabled: boolean;
  leadAlerts: boolean;
  meetingAlerts: boolean;
  taskAlerts: boolean;
  billingAlerts: boolean;
  announcementAlerts: boolean;
  quietHoursStart: string | null;
  quietHoursEnd: string | null;
}

