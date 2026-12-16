import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import {
  Course,
  CourseInput,
  Job,
  JobInput,
  Registration,
  RegistrationCreate,
  RegistrationReceipt,
  RegistrationStatus,
  Video,
  VideoCreate,
  VideoUpdate,
} from './models';

@Injectable({ providedIn: 'root' })
export class ApiService {
  private http = inject(HttpClient);

  // ----- Public -----
  publicJobs(): Observable<Job[]> {
    return this.http.get<Job[]>('/api/jobs');
  }

  publicJob(id: number): Observable<Job> {
    return this.http.get<Job>(`/api/jobs/${id}`);
  }

  publicVideos(): Observable<Video[]> {
    return this.http.get<Video[]>('/api/videos');
  }

  publicCourses(): Observable<Course[]> {
    return this.http.get<Course[]>('/api/courses');
  }

  publicCourse(id: number): Observable<Course> {
    return this.http.get<Course>(`/api/courses/${id}`);
  }

  register(courseId: number, body: RegistrationCreate): Observable<RegistrationReceipt> {
    return this.http.post<RegistrationReceipt>(`/api/courses/${courseId}/registrations`, body);
  }

  // ----- Admin: jobs -----
  adminJobs(): Observable<Job[]> {
    return this.http.get<Job[]>('/api/admin/jobs');
  }

  adminJob(id: number): Observable<Job> {
    return this.http.get<Job>(`/api/admin/jobs/${id}`);
  }

  createJob(job: JobInput): Observable<Job> {
    return this.http.post<Job>('/api/admin/jobs', job);
  }

  updateJob(id: number, changes: Partial<JobInput>): Observable<Job> {
    return this.http.patch<Job>(`/api/admin/jobs/${id}`, changes);
  }

  deleteJob(id: number): Observable<void> {
    return this.http.delete<void>(`/api/admin/jobs/${id}`);
  }

  // ----- Admin: videos -----
  adminVideos(): Observable<Video[]> {
    return this.http.get<Video[]>('/api/admin/videos');
  }

  addVideo(body: VideoCreate): Observable<Video> {
    return this.http.post<Video>('/api/admin/videos', body);
  }

  updateVideo(id: number, changes: VideoUpdate): Observable<Video> {
    return this.http.patch<Video>(`/api/admin/videos/${id}`, changes);
  }

  deleteVideo(id: number): Observable<void> {
    return this.http.delete<void>(`/api/admin/videos/${id}`);
  }

  // ----- Admin: courses -----
  adminCourses(): Observable<Course[]> {
    return this.http.get<Course[]>('/api/admin/courses');
  }

  adminCourse(id: number): Observable<Course> {
    return this.http.get<Course>(`/api/admin/courses/${id}`);
  }

  createCourse(course: CourseInput): Observable<Course> {
    return this.http.post<Course>('/api/admin/courses', course);
  }

  /** Sending `sessions` replaces the course's whole schedule. */
  updateCourse(id: number, changes: Partial<CourseInput>): Observable<Course> {
    return this.http.patch<Course>(`/api/admin/courses/${id}`, changes);
  }

  deleteCourse(id: number): Observable<void> {
    return this.http.delete<void>(`/api/admin/courses/${id}`);
  }

  // ----- Admin: registrations -----
  adminRegistrations(status?: RegistrationStatus | ''): Observable<Registration[]> {
    const params = status ? new HttpParams().set('status_filter', status) : undefined;
    return this.http.get<Registration[]>('/api/admin/registrations', { params });
  }

  registrationCounts(): Observable<{ new: number; total: number }> {
    return this.http.get<{ new: number; total: number }>('/api/admin/registrations/counts');
  }

  updateRegistration(
    id: number,
    changes: Partial<Pick<Registration, 'status' | 'admin_notes' | 'payment_status'>>,
  ): Observable<Registration> {
    return this.http.patch<Registration>(`/api/admin/registrations/${id}`, changes);
  }

  deleteRegistration(id: number): Observable<void> {
    return this.http.delete<void>(`/api/admin/registrations/${id}`);
  }
}
