import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

interface Capability {
  title: string;
  text: string;
}

@Component({
  selector: 'app-home',
  imports: [RouterLink],
  templateUrl: './home.component.html',
  styleUrl: './home.component.css',
})
export class HomeComponent {
  // Content from the Case Technologies capability statement.
  capabilities: Capability[] = [
    { title: 'Software Engineering', text: 'Custom software development, application modernization and DevSecOps.' },
    { title: 'Systems Engineering', text: 'System architecture, integration and optimization.' },
    { title: 'Network Engineering', text: 'Design, deployment and management of secure networks.' },
    { title: 'Cloud Engineering', text: 'AWS, Azure and hybrid cloud solutions.' },
    { title: 'AI & Machine Learning', text: 'Data-driven automation and predictive analytics.' },
    { title: 'Cyber Security', text: 'Threat intelligence, risk management and compliance solutions.' },
    { title: 'Project Management', text: 'Agile and PMP-certified leadership for complex projects.' },
  ];

  practices: Capability[] = [
    { title: 'Proven in government', text: 'An experienced team with a track record in government contracting.' },
    { title: 'Certified professionals', text: 'Certified experts who keep every project aligned with industry best practices and compliance.' },
    { title: 'Secure and scalable', text: 'Expertise in secure, scalable and innovative technology solutions.' },
    { title: 'Agile delivery', text: 'An agile, adaptive project management approach.' },
  ];

  pastPerformance = [
    {
      meta: 'Federal agency · Cloud engineering',
      title: 'Secure cloud solution',
      text: 'Designed and implemented a secure cloud solution for a federal agency.',
    },
    {
      meta: 'Network engineering · Cyber security',
      title: 'Automated network platform',
      text: 'Developed an automated network platform to enhance data security and compliance.',
    },
  ];

  naics = [
    { code: '541511', label: 'Custom Computer Programming Services' },
    { code: '541512', label: 'Computer Systems Design Services' },
    { code: '541513', label: 'Computer Facilities Management Services' },
  ];

  certifications = [
    { name: 'CISSP', detail: 'Certified Information Systems Security Professional' },
    { name: 'CCNA, CCNP', detail: 'Cisco Certified Network Associate & Professional' },
    { name: 'AWS Certified', detail: 'Cloud Practitioner, Solutions Architect' },
    { name: 'Azure Certified', detail: 'Microsoft Azure Solutions Architect' },
  ];

  pad(n: number): string {
    return String(n + 1).padStart(2, '0');
  }
}
