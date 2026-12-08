import { apiClient } from './client';
import { PagedResult } from '../types/employees';
import {
  MeetingDetailDto,
  MeetingNoteDto,
  MeetingSummaryDto,
  NotificationDto,
  NotificationPreferenceDto,
  ReminderDto,
  SaveMeetingPayload,
  SaveReminderPayload,
  SaveTaskPayload,
  TaskCommentDto,
  TaskDetailDto,
  TaskPriorityEnum,
  TaskStatusEnum,
  TaskSummaryDto,
} from '../types/operations';

export const operationsApi = {
  async listMeetings(params?: {
    fromDate?: string;
    toDate?: string;
    page?: number;
    pageSize?: number;
  }): Promise<PagedResult<MeetingSummaryDto>> {
    const { data } = await apiClient.get<PagedResult<MeetingSummaryDto>>('/meetings', { params });
    return data;
  },

  async getMeeting(meetingId: string): Promise<MeetingDetailDto> {
    const { data } = await apiClient.get<MeetingDetailDto>(`/meetings/${meetingId}`);
    return data;
  },

  async createMeeting(payload: SaveMeetingPayload): Promise<MeetingDetailDto> {
    const { data } = await apiClient.post<MeetingDetailDto>('/meetings', payload);
    return data;
  },

  async rescheduleMeeting(
    meetingId: string,
    payload: { meetingDate: string; startTime: string; endTime: string; location?: string }
  ): Promise<MeetingDetailDto> {
    const { data } = await apiClient.patch<MeetingDetailDto>(
      `/meetings/${meetingId}/reschedule`,
      payload
    );
    return data;
  },

  async cancelMeeting(meetingId: string): Promise<MeetingDetailDto> {
    const { data } = await apiClient.post<MeetingDetailDto>(`/meetings/${meetingId}/cancel`);
    return data;
  },

  async completeMeeting(meetingId: string): Promise<MeetingDetailDto> {
    const { data } = await apiClient.post<MeetingDetailDto>(`/meetings/${meetingId}/complete`);
    return data;
  },

  async addMeetingNote(
    meetingId: string,
    payload: {
      summary: string;
      discussionPoints?: string;
      clientRequirements?: string;
      decisionsTaken?: string;
      promisedDeliverables?: string;
      followUpActions?: string;
    }
  ): Promise<MeetingNoteDto> {
    const { data } = await apiClient.post<MeetingNoteDto>(`/meetings/${meetingId}/notes`, payload);
    return data;
  },

  async convertNoteToTask(
    meetingId: string,
    noteId: string,
    payload: { title: string; description?: string; priority?: 'Low' | 'Medium' | 'High' | 'Urgent' }
  ): Promise<{ taskId: string }> {
    const { data } = await apiClient.post<{ taskId: string }>(
      `/meetings/${meetingId}/notes/${noteId}/convert-to-task`,
      payload
    );
    return data;
  },

  async listReminders(params?: {
    includeCompleted?: boolean;
    page?: number;
    pageSize?: number;
  }): Promise<PagedResult<ReminderDto>> {
    const { data } = await apiClient.get<PagedResult<ReminderDto>>('/reminders', { params });
    return data;
  },

  async createReminder(payload: SaveReminderPayload): Promise<ReminderDto> {
    const { data } = await apiClient.post<ReminderDto>('/reminders', payload);
    return data;
  },

  async updateReminder(reminderId: string, payload: SaveReminderPayload): Promise<ReminderDto> {
    const { data } = await apiClient.put<ReminderDto>(`/reminders/${reminderId}`, payload);
    return data;
  },

  async completeReminder(reminderId: string): Promise<ReminderDto> {
    const { data } = await apiClient.post<ReminderDto>(`/reminders/${reminderId}/complete`);
    return data;
  },

  async snoozeReminder(reminderId: string, snoozeMinutes: number): Promise<ReminderDto> {
    const { data } = await apiClient.post<ReminderDto>(`/reminders/${reminderId}/snooze`, {
      snoozeMinutes,
    });
    return data;
  },

  async deleteReminder(reminderId: string): Promise<void> {
    await apiClient.delete(`/reminders/${reminderId}`);
  },

  // Tasks
  async listTasks(params?: {
    status?: TaskStatusEnum;
    priority?: TaskPriorityEnum;
    overdueOnly?: boolean;
    search?: string;
    page?: number;
    pageSize?: number;
  }): Promise<PagedResult<TaskSummaryDto>> {
    const { data } = await apiClient.get<PagedResult<TaskSummaryDto>>('/tasks', { params });
    return data;
  },

  async getTask(taskId: string): Promise<TaskDetailDto> {
    const { data } = await apiClient.get<TaskDetailDto>(`/tasks/${taskId}`);
    return data;
  },

  async createTask(payload: SaveTaskPayload): Promise<TaskDetailDto> {
    const { data } = await apiClient.post<TaskDetailDto>('/tasks', payload);
    return data;
  },

  async updateTaskStatus(
    taskId: string,
    payload: { status: TaskStatusEnum; comment?: string }
  ): Promise<TaskDetailDto> {
    const { data } = await apiClient.patch<TaskDetailDto>(`/tasks/${taskId}/status`, payload);
    return data;
  },

  async addTaskComment(
    taskId: string,
    payload: { content: string; isReviewRequest: boolean }
  ): Promise<TaskCommentDto> {
    const { data } = await apiClient.post<TaskCommentDto>(`/tasks/${taskId}/comments`, payload);
    return data;
  },

  async reviewTask(
    taskId: string,
    payload: { approved: boolean; comment?: string }
  ): Promise<TaskDetailDto> {
    const { data } = await apiClient.post<TaskDetailDto>(`/tasks/${taskId}/review`, payload);
    return data;
  },

  async deleteTask(taskId: string): Promise<void> {
    await apiClient.delete(`/tasks/${taskId}`);
  },

  // Notifications
  async listNotifications(params?: {
    unreadOnly?: boolean;
    page?: number;
    pageSize?: number;
  }): Promise<PagedResult<NotificationDto>> {
    const { data } = await apiClient.get<PagedResult<NotificationDto>>('/notifications', {
      params,
    });
    return data;
  },

  async getUnreadNotificationCount(): Promise<{ unreadCount: number }> {
    const { data } = await apiClient.get<{ unreadCount: number }>('/notifications/unread-count');
    return data;
  },

  async markNotificationRead(notificationId: string): Promise<NotificationDto> {
    const { data } = await apiClient.post<NotificationDto>(`/notifications/${notificationId}/read`);
    return data;
  },

  async markAllNotificationsRead(): Promise<{ unreadCount: number }> {
    const { data } = await apiClient.post<{ unreadCount: number }>('/notifications/read-all');
    return data;
  },

  async getNotificationPreferences(): Promise<NotificationPreferenceDto> {
    const { data } = await apiClient.get<NotificationPreferenceDto>('/notifications/preferences');
    return data;
  },

  async updateNotificationPreferences(
    payload: NotificationPreferenceDto
  ): Promise<NotificationPreferenceDto> {
    const { data } = await apiClient.put<NotificationPreferenceDto>(
      '/notifications/preferences',
      payload
    );
    return data;
  },

  async sendAnnouncement(payload: {
    title: string;
    message: string;
    targetEmployeeIds?: string[] | null;
  }): Promise<{ recipientCount: number }> {
    const { data } = await apiClient.post<{ recipientCount: number }>(
      '/notifications/announcements',
      payload
    );
    return data;
  },
};
