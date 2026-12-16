import { Routes } from '@angular/router';

import { adminGuard } from './core/admin.guard';
import { PublicLayoutComponent } from './layout/public-layout.component';

export const routes: Routes = [
  {
    path: '',
    component: PublicLayoutComponent,
    children: [
      {
        path: '',
        title: 'Case Technologies | Mission software and secure cloud',
        loadComponent: () => import('./pages/home/home.component').then((m) => m.HomeComponent),
      },
      {
        path: 'careers',
        title: 'Careers | Case Technologies',
        loadComponent: () => import('./pages/careers/careers.component').then((m) => m.CareersComponent),
      },
      {
        path: 'careers/:id',
        title: 'Job opening | Case Technologies',
        loadComponent: () =>
          import('./pages/job-detail/job-detail.component').then((m) => m.JobDetailComponent),
      },
      {
        path: 'courses',
        title: 'Courses | Case Technologies',
        loadComponent: () => import('./pages/courses/courses.component').then((m) => m.CoursesComponent),
      },
      {
        path: 'courses/register',
        title: 'Course registration | Case Technologies',
        loadComponent: () => import('./pages/register/register.component').then((m) => m.RegisterComponent),
      },
      {
        path: 'courses/:id',
        title: 'Course | Case Technologies',
        loadComponent: () =>
          import('./pages/course-detail/course-detail.component').then((m) => m.CourseDetailComponent),
      },
      {
        path: 'videos',
        title: 'Videos | Case Technologies',
        loadComponent: () => import('./pages/videos/videos.component').then((m) => m.VideosComponent),
      },
    ],
  },
  {
    path: 'admin/login',
    title: 'Admin sign in | Case Technologies',
    loadComponent: () => import('./admin/login/login.component').then((m) => m.LoginComponent),
  },
  {
    path: 'admin',
    canActivate: [adminGuard],
    loadComponent: () =>
      import('./admin/layout/admin-layout.component').then((m) => m.AdminLayoutComponent),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'jobs' },
      {
        path: 'jobs',
        title: 'Jobs | Admin',
        loadComponent: () => import('./admin/jobs/admin-jobs.component').then((m) => m.AdminJobsComponent),
      },
      {
        path: 'jobs/new',
        title: 'New job | Admin',
        loadComponent: () => import('./admin/job-form/job-form.component').then((m) => m.JobFormComponent),
      },
      {
        path: 'jobs/:id',
        title: 'Edit job | Admin',
        loadComponent: () => import('./admin/job-form/job-form.component').then((m) => m.JobFormComponent),
      },
      {
        path: 'courses',
        title: 'Courses | Admin',
        loadComponent: () =>
          import('./admin/courses/admin-courses.component').then((m) => m.AdminCoursesComponent),
      },
      {
        path: 'courses/new',
        title: 'New course | Admin',
        loadComponent: () =>
          import('./admin/course-form/course-form.component').then((m) => m.CourseFormComponent),
      },
      {
        path: 'courses/:id',
        title: 'Edit course | Admin',
        loadComponent: () =>
          import('./admin/course-form/course-form.component').then((m) => m.CourseFormComponent),
      },
      {
        path: 'registrations',
        title: 'Registrations | Admin',
        loadComponent: () =>
          import('./admin/registrations/admin-registrations.component').then((m) => m.AdminRegistrationsComponent),
      },
      {
        path: 'videos',
        title: 'Videos | Admin',
        loadComponent: () =>
          import('./admin/videos/admin-videos.component').then((m) => m.AdminVideosComponent),
      },
    ],
  },
  { path: '**', redirectTo: '' },
];
