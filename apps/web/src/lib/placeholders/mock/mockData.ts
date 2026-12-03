import type {
  CareerPath,
  LearningResource,
  NewsAndOssItem,
  Opportunity,
  Timestamp,
} from '../../../types/schema.ts';
import { toTimestamp } from '../../dates.ts';

const inDays = (days: number): Timestamp =>
  toTimestamp(new Date(Date.now() + days * 86_400_000));

const baseOpportunities: Opportunity[] = [
  {
    id: 'sample-hackathon',
    title: 'Campus Build Sprint',
    organizer: 'Example Tech Club',
    category: 'Hackathon',
    domainTag: 'Web',
    locationType: 'Hybrid',
    locationDetail: 'Penang',
    costType: 'Free',
    difficulty: 'Beginner',
    deadline: inDays(2),
    externalUrl: 'https://example.com/campus-build',
    description: 'A sample weekend build challenge for student teams. Example information only.',
    sourceType: 'admin',
    status: 'published',
    submittedByUid: 'sample-admin',
    updatedAt: inDays(-1),
  },
  {
    id: 'sample-ctf',
    title: 'Beginner Capture the Flag',
    organizer: 'Example Security Society',
    category: 'CTF',
    domainTag: 'Cybersecurity',
    locationType: 'Remote',
    locationDetail: 'Online',
    costType: 'Free',
    difficulty: 'Intermediate',
    deadline: inDays(4),
    externalUrl: 'https://example.com/beginner-ctf',
    description: 'A fictional beginner CTF used to demonstrate the opportunity layout.',
    sourceType: 'admin',
    status: 'published',
    submittedByUid: 'sample-admin',
    updatedAt: inDays(-1),
  },
  {
    id: 'sample-internship',
    title: 'Software Engineering Intern',
    organizer: 'Example Software Co.',
    category: 'Internship',
    domainTag: 'Cloud',
    locationType: 'Hybrid',
    locationDetail: 'Kuala Lumpur',
    costType: 'Paid',
    difficulty: 'Beginner',
    deadline: inDays(12),
    externalUrl: 'https://example.com/software-intern',
    description: 'A fictional internship listing for testing search, filters, and saved items.',
    sourceType: 'admin',
    status: 'published',
    submittedByUid: 'sample-admin',
    updatedAt: inDays(-2),
  },
  {
    id: 'sample-summit',
    title: 'Regional Developer Summit',
    organizer: 'Example Dev Community',
    category: 'Conference',
    domainTag: 'AI',
    locationType: 'On-Site',
    locationDetail: 'Kuala Lumpur',
    costType: 'Paid',
    difficulty: 'Intermediate',
    deadline: inDays(21),
    externalUrl: 'https://example.com/dev-summit',
    description: 'A fictional student-friendly conference sample.',
    sourceType: 'admin',
    status: 'published',
    submittedByUid: 'sample-admin',
    updatedAt: inDays(-3),
  },
  {
    id: 'sample-cert',
    title: 'Cloud Fundamentals Exam Voucher',
    organizer: 'Example Cloud Programme',
    category: 'Certification',
    domainTag: 'Cloud',
    locationType: 'Remote',
    locationDetail: 'Online',
    costType: 'Free',
    difficulty: 'Beginner',
    deadline: inDays(30),
    externalUrl: 'https://example.com/cloud-fundamentals',
    description: 'A sample certification opportunity. Check official details in a real deployment.',
    sourceType: 'admin',
    status: 'published',
    submittedByUid: 'sample-admin',
    updatedAt: inDays(-3),
  },
  {
    id: 'sample-perks',
    title: 'Student Developer Perks Bundle',
    organizer: 'Example Tools Group',
    category: 'Certification',
    domainTag: 'Data',
    locationType: 'Remote',
    locationDetail: 'Online',
    costType: 'Free',
    difficulty: 'Beginner',
    deadline: inDays(-1),
    externalUrl: 'https://example.com/student-perks',
    description: 'An expired sample listing for the deadline state.',
    sourceType: 'admin',
    status: 'published',
    submittedByUid: 'sample-admin',
    updatedAt: inDays(-5),
  },
];

export const opportunities: Opportunity[] = [
  ...baseOpportunities,
  ...Array.from({ length: 19 }, (_, index) => {
    const example = baseOpportunities[index % 5];
    return {
      ...example,
      id: `sample-opportunity-${index + 1}`,
      title: `Example ${example.category} opportunity ${index + 1}`,
      organizer: `Example ${example.category} Group`,
      deadline: inDays(index + 7),
      externalUrl: `https://example.com/opportunity-${index + 1}`,
      description: `Fictional ${example.category.toLowerCase()} sample content for the directory preview.`,
      updatedAt: inDays(-1),
    };
  }),
];

const stage = (slug: string, order: number, title: string, skills: string[]): CareerPath['stages'][number] => ({
  stageId: `${slug}-${order}`,
  stageOrder: order,
  stageTitle: title,
  skills,
  projectIdea: `Build a small ${title.toLowerCase()} portfolio project.`,
});

export const careerPaths: CareerPath[] = [
  {
    title: 'Software Engineering',
    slug: 'software-engineering',
    summary: 'Backend, full-stack, and mobile foundations.',
    targetRoles: ['Software Engineer', 'Backend Developer'],
    recommendedCerts: ['Example entry-level developer certificate'],
    stages: [
      stage('software-engineering', 1, 'Foundations', ['Programming', 'Git', 'CLI']),
      stage('software-engineering', 2, 'Build interfaces', ['HTML', 'CSS', 'JavaScript']),
      stage('software-engineering', 3, 'Data and APIs', ['SQL', 'HTTP', 'REST']),
      stage('software-engineering', 4, 'Ship a project', ['Testing', 'Deployment', 'Docs']),
      stage('software-engineering', 5, 'Portfolio and interviews', ['Portfolio', 'Communication']),
    ],
  },
  {
    title: 'Data Analytics',
    slug: 'data-analytics',
    summary: 'Data analysis, BI, and visualization.',
    targetRoles: ['Data Analyst', 'BI Analyst'],
    recommendedCerts: ['Example analytics certificate'],
    stages: [
      stage('data-analytics', 1, 'Foundations', ['Spreadsheets', 'Statistics']),
      stage('data-analytics', 2, 'Query data', ['SQL', 'Data cleaning']),
      stage('data-analytics', 3, 'Python analysis', ['Python', 'Pandas']),
      stage('data-analytics', 4, 'Visualize insights', ['Charts', 'Dashboards']),
      stage('data-analytics', 5, 'Present a portfolio', ['Storytelling', 'Portfolio']),
    ],
  },
  {
    title: 'Cybersecurity',
    slug: 'cybersecurity',
    summary: 'Security analyst and penetration testing foundations.',
    targetRoles: ['Security Analyst', 'SOC Analyst', 'Pen Tester'],
    recommendedCerts: ['Example entry-level security certificate', 'Example cloud security certificate'],
    stages: [
      stage('cybersecurity', 1, 'Foundations', ['Networking', 'Linux CLI', 'Python basics']),
      stage('cybersecurity', 2, 'Security basics', ['CIA triad', 'Web attacks', 'Cryptography']),
      stage('cybersecurity', 3, 'Hands-on practice', ['CTF skills', 'Log analysis', 'Scripting']),
      stage('cybersecurity', 4, 'Specialise', ['Blue team', 'Red team', 'Cloud security']),
      stage('cybersecurity', 5, 'Certify and show your work', ['Portfolio', 'Interview skills']),
    ],
  },
  {
    title: 'Cloud Computing',
    slug: 'cloud-computing',
    summary: 'Cloud engineer and DevOps skills.',
    targetRoles: ['Cloud Engineer', 'DevOps Engineer'],
    recommendedCerts: ['Example cloud fundamentals certificate'],
    stages: [
      stage('cloud-computing', 1, 'Linux and networks', ['Linux', 'TCP/IP']),
      stage('cloud-computing', 2, 'Cloud foundations', ['Compute', 'Storage', 'IAM']),
      stage('cloud-computing', 3, 'Automate infrastructure', ['Containers', 'IaC']),
      stage('cloud-computing', 4, 'Observe services', ['Monitoring', 'Security']),
      stage('cloud-computing', 5, 'Deploy a project', ['CI/CD', 'Portfolio']),
    ],
  },
  {
    title: 'Front-End Development',
    slug: 'front-end-development',
    summary: 'UI engineering and accessible web products.',
    targetRoles: ['Front-End Engineer', 'UI Engineer'],
    recommendedCerts: ['Example accessible web certificate'],
    stages: [
      stage('front-end-development', 1, 'Web foundations', ['HTML', 'CSS', 'JavaScript']),
      stage('front-end-development', 2, 'Modern interfaces', ['React', 'Components']),
      stage('front-end-development', 3, 'Accessible design', ['Semantics', 'WCAG']),
      stage('front-end-development', 4, 'Test and ship', ['Testing', 'Build tools']),
      stage('front-end-development', 5, 'Portfolio', ['Case studies', 'Performance']),
    ],
  },
  {
    title: 'Artificial Intelligence',
    slug: 'artificial-intelligence',
    summary: 'Machine learning, data, and responsible AI.',
    targetRoles: ['Machine Learning Engineer', 'AI Developer'],
    recommendedCerts: ['Example machine learning certificate'],
    stages: [
      stage('artificial-intelligence', 1, 'Math and Python', ['Python', 'Statistics']),
      stage('artificial-intelligence', 2, 'Work with data', ['Pandas', 'Data quality']),
      stage('artificial-intelligence', 3, 'Machine learning', ['Models', 'Evaluation']),
      stage('artificial-intelligence', 4, 'Build an application', ['APIs', 'Responsible AI']),
      stage('artificial-intelligence', 5, 'Portfolio and review', ['Documentation', 'Deployment']),
    ],
  },
];

const baseLearningResources: LearningResource[] = [
  { title: 'Intro to Networking for Security', provider: 'Example Learning', resourceType: 'Course', careerPathSlug: 'cybersecurity', skillLevel: 'Beginner', isFree: true, thumbnailUrl: null, duration: '6 hours', url: 'https://example.com/networking', status: 'published' },
  { title: 'Linux Command Line Crash Course', provider: 'Example Channel', resourceType: 'YouTube', careerPathSlug: 'cybersecurity', skillLevel: 'Beginner', isFree: true, thumbnailUrl: null, duration: '1h 20m', url: 'https://example.com/linux', status: 'published' },
  { title: 'Entry-level Security Certificate', provider: 'Example Certifying Body', resourceType: 'Certification', careerPathSlug: 'cybersecurity', skillLevel: 'Intermediate', isFree: false, thumbnailUrl: null, duration: 'Self-paced', url: 'https://example.com/security-cert', status: 'published' },
  { title: 'Cloud Engineering Bootcamp', provider: 'Example Academy', resourceType: 'Bootcamp', careerPathSlug: 'cloud-computing', skillLevel: 'Intermediate', isFree: false, thumbnailUrl: null, duration: '12 weeks', url: 'https://example.com/cloud-bootcamp', status: 'published' },
  { title: 'Python for Automation', provider: 'Example Learning', resourceType: 'Course', careerPathSlug: 'software-engineering', skillLevel: 'Beginner', isFree: true, thumbnailUrl: null, duration: '8 hours', url: 'https://example.com/python', status: 'published' },
  { title: 'Web Security Walkthroughs', provider: 'Example Channel', resourceType: 'YouTube', careerPathSlug: 'front-end-development', skillLevel: 'Intermediate', isFree: true, thumbnailUrl: null, duration: '45m', url: 'https://example.com/web-security', status: 'published' },
];

export const learningResources: LearningResource[] = [
  ...baseLearningResources,
  ...Array.from({ length: 14 }, (_, index) => {
    const example = baseLearningResources[index % baseLearningResources.length];
    return {
      ...example,
      title: `Example ${example.resourceType} resource ${index + 1}`,
      provider: `Example Learning ${index + 1}`,
      url: `https://example.com/resource-${index + 1}`,
    };
  }),
];

export const newsAndOssItems: NewsAndOssItem[] = [
  { entryType: 'news', title: 'Example: open model targets small devices', summary: 'A sample summary written for the visual preview.', techTags: ['AI'], repoLanguage: null, difficultyTag: null, externalUrl: 'https://example.com/sample-news', status: 'published', publishedAt: inDays(-1) },
  { entryType: 'news', title: 'Example: widely used library patches a serious flaw', summary: 'A fictional security update with a link to sample reading.', techTags: ['Security'], repoLanguage: null, difficultyTag: null, externalUrl: 'https://example.com/sample-security', status: 'published', publishedAt: inDays(-3) },
  { entryType: 'oss', title: 'example-org/starter-cli', summary: 'A fictional command-line tool with clearly labelled beginner issues.', techTags: ['CLI'], repoLanguage: 'Python', difficultyTag: 'Good First Issue', externalUrl: 'https://example.com/starter-cli', status: 'published', publishedAt: inDays(-2) },
  { entryType: 'oss', title: 'example-org/ui-kit', summary: 'A fictional component library that welcomes documentation fixes.', techTags: ['Web'], repoLanguage: 'TypeScript', difficultyTag: 'Good First Issue', externalUrl: 'https://example.com/ui-kit', status: 'published', publishedAt: inDays(-4) },
];

export const pendingOpportunities = opportunities.slice(0, 3).map((item) => ({
  ...item,
  status: 'pending_review' as const,
  sourceType: 'organizer_submission' as const,
}));
