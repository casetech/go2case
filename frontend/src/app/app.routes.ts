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
        title: 'Case Technologies | Government Software & Secure Cloud Development',
        data: {
          description:
            'Case Technologies builds mission software and secure cloud solutions for federal, state and local agencies: legacy modernization, cloud migration and DevSecOps. CAGE 8UCW9.',
        },
        loadComponent: () => import('./pages/home/home.component').then((m) => m.HomeComponent),
      },
      {
        path: 'careers',
        title: 'Careers | Software & Cloud Jobs at Case Technologies',
        data: {
          description:
            'Open positions at Case Technologies: software engineering, cloud and DevSecOps roles supporting government missions. See current openings and apply.',
        },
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
        title: 'IT Training Courses | CompTIA Security+, AWS, Terraform, Linux | Case Technologies',
        data: {
          description:
            'Instructor-led IT training from Case Technologies: CompTIA Security+, AWS Cloud, Terraform, Linux and building projects with Claude. See dates and prices and register online.',
        },
        loadComponent: () => import('./pages/courses/courses.component').then((m) => m.CoursesComponent),
      },
      {
        path: 'courses/register',
        title: 'Register for a Course | Case Technologies',
        data: {
          description:
            'Register for a Case Technologies training course. Pick a course and date, tell us about your needs, and our team will follow up to confirm your seat.',
        },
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
        data: {
          description:
            'Videos from Case Technologies on government software, secure cloud development and IT training.',
        },
        loadComponent: () => import('./pages/videos/videos.component').then((m) => m.VideosComponent),
      },
    ],
  },
  {
    path: 'admin/login',
    title: 'Admin sign in | Case Technologies',
    data: { noindex: true },
    loadComponent: () => import('./admin/login/login.component').then((m) => m.LoginComponent),
  },
  {
    path: 'admin',
    canActivate: [adminGuard],
    data: { noindex: true },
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
