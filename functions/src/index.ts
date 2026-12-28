import { getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { defineSecret } from 'firebase-functions/params';
import { requireAdmin } from './shared/auth.js';
import { writeAuditLog } from './shared/audit.js';
import { setAdminRoleRequestSchema } from './shared/validate.js';

if (!getApps().length) {
  initializeApp();
}

export { aiCareerChat } from './ai/aiCareerChat.js';
export { parseEventFlyerOrCaption } from './ingest/parseEventFlyerOrCaption.js';
export { scrapePublicEvents } from './ingest/scrapePublicEvents.js';
export { youtubeResourceSearch } from './youtube/youtubeResourceSearch.js';

export const setAdminRole = onCall(async (request) => {
  requireAdmin(request);
  const parsed = setAdminRoleRequestSchema.safeParse(request.data);
  if (!parsed.success) {
    throw new HttpsError('invalid-argument', 'Provide a valid uid.');
  }

  const auth = getAuth();
  const userRecord = await auth.getUser(parsed.data.uid);
  await auth.setCustomUserClaims(userRecord.uid, {
    ...(userRecord.customClaims ?? {}),
    role: 'admin',
  });
  await getFirestore()
    .collection('users')
    .doc(userRecord.uid)
    .set({ role: 'admin' }, { merge: true });

  return { uid: userRecord.uid, role: 'admin' };
});

const db = getFirestore();
const youtubeApiKey = defineSecret('YOUTUBE_API_KEY');

type LevelQuery = {
  level: 'Beginner' | 'Intermediate' | 'Advanced';
  query: string;
};

const PATH_QUERIES: Record<string, LevelQuery[]> = {
  'software-engineering': [
    { level: 'Beginner', query: 'software engineering full course beginner' },
    { level: 'Intermediate', query: 'rest api backend architecture tutorial' },
    { level: 'Advanced', query: 'system design distributed systems course' },
  ],
  'data-analytics': [
    { level: 'Beginner', query: 'data analytics sql spreadsheets beginner' },
    { level: 'Intermediate', query: 'python pandas data analysis project' },
    { level: 'Advanced', query: 'advanced sql power bi data modeling' },
  ],
  'cybersecurity': [
    { level: 'Beginner', query: 'cybersecurity beginner crash course' },
    { level: 'Intermediate', query: 'ctf walkthrough web security log analysis' },
    { level: 'Advanced', query: 'penetration testing cloud security advanced' },
  ],
  'cloud-computing': [
    { level: 'Beginner', query: 'cloud computing linux fundamentals beginner' },
    { level: 'Intermediate', query: 'docker terraform infrastructure as code tutorial' },
    { level: 'Advanced', query: 'kubernetes devops cicd production architecture' },
  ],
  'front-end-development': [
    { level: 'Beginner', query: 'html css javascript react beginner course' },
    { level: 'Intermediate', query: 'web accessibility react testing tutorial' },
    { level: 'Advanced', query: 'frontend performance optimization architecture' },
  ],
  'artificial-intelligence': [
    { level: 'Beginner', query: 'machine learning python course beginner' },
    { level: 'Intermediate', query: 'deep learning neural networks pytorch project' },
    { level: 'Advanced', query: 'llm deployment mlops production tutorial' },
  ],
};

// 1. Pull real YouTube tutorials (all levels) -> Firestore 'learningResources' (admin only)
export const syncYouTubeResources = onCall(
  { secrets: [youtubeApiKey] },
  async (request) => {
    const admin = requireAdmin(request);
    const apiKey = youtubeApiKey.value();
    const batch = db.batch();
    let count = 0;

    for (const [slug, queries] of Object.entries(PATH_QUERIES)) {
      for (const { level, query } of queries) {
        const url = `https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&maxResults=2&q=${encodeURIComponent(query)}&key=${apiKey}`;
        const response = await fetch(url);
        if (!response.ok) {
          throw new HttpsError('unavailable', `YouTube API returned HTTP ${response.status}.`);
        }
        const data: any = await response.json();

        for (const item of data.items ?? []) {
          const videoId = item.id?.videoId;
          if (!videoId) continue;

          const docRef = db.collection('learningResources').doc(`yt-${videoId}`);
          batch.set(docRef, {
            title: item.snippet.title,
            provider: item.snippet.channelTitle,
            resourceType: 'YouTube',
            careerPathSlug: slug,
            skillLevel: level,
            isFree: true,
            thumbnailUrl: item.snippet.thumbnails?.high?.url ?? null,
            duration: 'Video',
            url: `https://www.youtube.com/watch?v=${videoId}`,
            status: 'published',
          });
          count++;
        }
      }
    }

    await batch.commit();
    await writeAuditLog(db, {
      adminUid: admin.uid,
      adminEmail: admin.email,
      action: 'PUBLISH',
      targetCollection: 'learningResources',
      targetId: `sync-youtube-${count}`,
    });
    return { ok: true, synced: count };
  }
);

// 2. Pull tech news (Dev.to) & OSS repos (GitHub) -> Firestore 'newsAndOss' (admin only)
export const syncNewsAndOss = onCall(async (request) => {
  const admin = requireAdmin(request);
  const batch = db.batch();
  let count = 0;

  const newsRes = await fetch('https://dev.to/api/articles?top=7&per_page=5');
  if (!newsRes.ok) {
    throw new HttpsError('unavailable', `Dev.to API returned HTTP ${newsRes.status}.`);
  }
  const articles: any[] = await newsRes.json();

  for (const article of articles) {
    const docRef = db.collection('newsAndOss').doc(`news-${article.id}`);
    batch.set(docRef, {
      entryType: 'news',
      title: article.title,
      summary: article.description || 'Tech news article from Dev.to.',
      techTags: (article.tag_list || ['Tech']).slice(0, 3),
      repoLanguage: null,
      difficultyTag: null,
      externalUrl: article.url,
      status: 'published',
      publishedAt: Timestamp.fromDate(new Date(article.published_at)),
    });
    count++;
  }

  const ossRes = await fetch(
    'https://api.github.com/search/repositories?q=topic:good-first-issue+stars:>500&sort=updated&per_page=5',
    { headers: { 'User-Agent': 'CS-CareerPrep-App' } }
  );
  if (!ossRes.ok) {
    throw new HttpsError('unavailable', `GitHub API returned HTTP ${ossRes.status}.`);
  }
  const ossData: any = await ossRes.json();

  for (const repo of ossData.items ?? []) {
    const docRef = db.collection('newsAndOss').doc(`oss-${repo.id}`);
    batch.set(docRef, {
      entryType: 'oss',
      title: repo.full_name,
      summary: repo.description || 'Open-source repository welcoming contributors.',
      techTags: (repo.topics || ['OSS']).slice(0, 3),
      repoLanguage: repo.language || 'Unknown',
      difficultyTag: 'Good First Issue',
      externalUrl: repo.html_url,
      status: 'published',
      publishedAt: Timestamp.fromDate(new Date(repo.updated_at)),
    });
    count++;
  }

  await batch.commit();
  await writeAuditLog(db, {
    adminUid: admin.uid,
    adminEmail: admin.email,
    action: 'PUBLISH',
    targetCollection: 'newsAndOss',
    targetId: `sync-news-oss-${count}`,
  });
  return { ok: true, synced: count };
});

// 3. Seed Career Roadmaps -> Firestore 'careerPaths' (admin only)
const stage = (slug: string, order: number, title: string, skills: string[]) => ({
  stageId: `${slug}-${order}`,
  stageOrder: order,
  stageTitle: title,
  skills,
  projectIdea: `Build a small ${title.toLowerCase()} portfolio project.`,
});

export const seedCareerPaths = onCall(async (request) => {
  const admin = requireAdmin(request);
  const paths = [
    {
      title: 'Software Engineering',
      slug: 'software-engineering',
      summary: 'Backend, full-stack, and mobile foundations.',
      targetRoles: ['Software Engineer', 'Backend Developer'],
      recommendedCerts: ['AWS Certified Developer - Associate', 'GitHub Foundations'],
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
      recommendedCerts: ['Google Data Analytics Professional Certificate', 'Microsoft Power BI Data Analyst'],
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
      recommendedCerts: ['CompTIA Security+', 'ISC2 Certified in Cybersecurity (CC)'],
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
      recommendedCerts: ['AWS Certified Cloud Practitioner', 'Google Cloud Digital Leader'],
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
      recommendedCerts: ['Meta Front-End Developer Professional Certificate'],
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
      recommendedCerts: ['AWS Certified AI Practitioner', 'DeepLearning.AI Machine Learning Specialization'],
      stages: [
        stage('artificial-intelligence', 1, 'Math and Python', ['Python', 'Statistics']),
        stage('artificial-intelligence', 2, 'Work with data', ['Pandas', 'Data quality']),
        stage('artificial-intelligence', 3, 'Machine learning', ['Models', 'Evaluation']),
        stage('artificial-intelligence', 4, 'Build an application', ['APIs', 'Responsible AI']),
        stage('artificial-intelligence', 5, 'Portfolio and review', ['Documentation', 'Deployment']),
      ],
    },
  ];

  const batch = db.batch();
  for (const path of paths) {
    batch.set(db.collection('careerPaths').doc(path.slug), path);
  }
  await batch.commit();
  await writeAuditLog(db, {
    adminUid: admin.uid,
    adminEmail: admin.email,
    action: 'PUBLISH',
    targetCollection: 'careerPaths',
    targetId: `seed-career-paths-${paths.length}`,
  });
  return { ok: true, seeded: paths.length };
});

// 4. Seed Certification Guides -> Firestore 'learningResources' (admin only)
export const seedCertificationGuides = onCall(async (request) => {
  const admin = requireAdmin(request);
  const certs = [
    {
      id: 'cert-aws-developer',
      title: 'AWS Certified Developer - Associate Exam Guide',
      provider: 'Amazon Web Services',
      careerPathSlug: 'software-engineering',
      skillLevel: 'Intermediate',
      isFree: false,
      duration: 'Exam guide',
      url: 'https://aws.amazon.com/certification/certified-developer-associate/',
    },
    {
      id: 'cert-github-foundations',
      title: 'GitHub Foundations Certification Guide',
      provider: 'GitHub',
      careerPathSlug: 'software-engineering',
      skillLevel: 'Beginner',
      isFree: false,
      duration: 'Exam guide',
      url: 'https://learn.microsoft.com/en-us/collections/o1njfe825p602p',
    },
    {
      id: 'cert-google-data-analytics',
      title: 'Google Data Analytics Professional Certificate',
      provider: 'Google / Coursera',
      careerPathSlug: 'data-analytics',
      skillLevel: 'Beginner',
      isFree: false,
      duration: '6 months',
      url: 'https://www.coursera.org/professional-certificates/google-data-analytics',
    },
    {
      id: 'cert-power-bi',
      title: 'Microsoft Certified: Power BI Data Analyst Associate (PL-300)',
      provider: 'Microsoft Learn',
      careerPathSlug: 'data-analytics',
      skillLevel: 'Intermediate',
      isFree: false,
      duration: 'Exam guide',
      url: 'https://learn.microsoft.com/en-us/credentials/certifications/data-analyst-associate/',
    },
    {
      id: 'cert-comptia-security-plus',
      title: 'CompTIA Security+ Certification Guide',
      provider: 'CompTIA',
      careerPathSlug: 'cybersecurity',
      skillLevel: 'Intermediate',
      isFree: false,
      duration: 'Exam guide',
      url: 'https://www.comptia.org/certifications/security',
    },
    {
      id: 'cert-isc2-cc',
      title: 'ISC2 Certified in Cybersecurity (CC) Study Guide',
      provider: 'ISC2',
      careerPathSlug: 'cybersecurity',
      skillLevel: 'Beginner',
      isFree: true,
      duration: 'Free training',
      url: 'https://www.isc2.org/certifications/cc',
    },
    {
      id: 'cert-aws-cloud-practitioner',
      title: 'AWS Certified Cloud Practitioner Exam Guide',
      provider: 'Amazon Web Services',
      careerPathSlug: 'cloud-computing',
      skillLevel: 'Beginner',
      isFree: false,
      duration: 'Exam guide',
      url: 'https://aws.amazon.com/certification/certified-cloud-practitioner/',
    },
    {
      id: 'cert-gcp-digital-leader',
      title: 'Google Cloud Digital Leader Certification Guide',
      provider: 'Google Cloud',
      careerPathSlug: 'cloud-computing',
      skillLevel: 'Beginner',
      isFree: false,
      duration: 'Exam guide',
      url: 'https://cloud.google.com/learn/certification/cloud-digital-leader',
    },
    {
      id: 'cert-meta-frontend',
      title: 'Meta Front-End Developer Professional Certificate',
      provider: 'Meta / Coursera',
      careerPathSlug: 'front-end-development',
      skillLevel: 'Beginner',
      isFree: false,
      duration: '7 months',
      url: 'https://www.coursera.org/professional-certificates/meta-front-end-developer',
    },
    {
      id: 'cert-aws-ai-practitioner',
      title: 'AWS Certified AI Practitioner Exam Guide',
      provider: 'Amazon Web Services',
      careerPathSlug: 'artificial-intelligence',
      skillLevel: 'Beginner',
      isFree: false,
      duration: 'Exam guide',
      url: 'https://aws.amazon.com/certification/certified-ai-practitioner/',
    },
    {
      id: 'cert-deeplearning-ml',
      title: 'DeepLearning.AI Machine Learning Specialization',
      provider: 'DeepLearning.AI / Coursera',
      careerPathSlug: 'artificial-intelligence',
      skillLevel: 'Intermediate',
      isFree: false,
      duration: '3 months',
      url: 'https://www.coursera.org/specializations/machine-learning-introduction',
    },
  ];

  const batch = db.batch();
  for (const cert of certs) {
    const { id, ...data } = cert;
    batch.set(db.collection('learningResources').doc(id), {
      ...data,
      resourceType: 'Certification',
      thumbnailUrl: null,
      status: 'published',
    });
  }

  await batch.commit();
  await writeAuditLog(db, {
    adminUid: admin.uid,
    adminEmail: admin.email,
    action: 'PUBLISH',
    targetCollection: 'learningResources',
    targetId: `seed-certs-${certs.length}`,
  });
  return { ok: true, seeded: certs.length };
});
