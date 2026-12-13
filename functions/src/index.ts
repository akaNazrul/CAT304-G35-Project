import { onRequest } from 'firebase-functions/v2/https';
import { defineSecret } from 'firebase-functions/params';
import * as admin from 'firebase-admin';

if (!admin.apps.length) {
  admin.initializeApp();
}

const db = admin.firestore();
const youtubeApiKey = defineSecret('YOUTUBE_API_KEY');

const PATH_QUERIES: Record<string, string> = {
  'software-engineering': 'software engineering full course beginner',
  'data-analytics': 'data analytics sql python tutorial',
  'cybersecurity': 'cybersecurity beginner crash course',
  'cloud-computing': 'cloud computing devops fundamentals',
  'front-end-development': 'react frontend web development tutorial',
  'artificial-intelligence': 'machine learning python course beginner',
};

// 1. Pull real YouTube tutorials -> Firestore 'learningResources'
export const syncYouTubeResources = onRequest(
  { secrets: [youtubeApiKey] },
  async (_req, res) => {
    const apiKey = youtubeApiKey.value();
    const batch = db.batch();
    let count = 0;

    for (const [slug, query] of Object.entries(PATH_QUERIES)) {
      const url = `https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&maxResults=3&q=${encodeURIComponent(query)}&key=${apiKey}`;
      const response = await fetch(url);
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
          skillLevel: 'Beginner',
          isFree: true,
          thumbnailUrl: item.snippet.thumbnails?.high?.url ?? null,
          duration: 'Video',
          url: `https://www.youtube.com/watch?v=${videoId}`,
          status: 'published',
        });
        count++;
      }
    }

    await batch.commit();
    res.json({ ok: true, synced: count });
  }
);

// 2. Pull tech news (Dev.to) & OSS repos (GitHub) -> Firestore 'newsAndOssItems'
export const syncNewsAndOss = onRequest(async (_req, res) => {
  const batch = db.batch();
  let count = 0;

  const newsRes = await fetch('https://dev.to/api/articles?top=7&per_page=5');
  const articles: any[] = await newsRes.json();

  for (const article of articles) {
    const docRef = db.collection('newsAndOssItems').doc(`news-${article.id}`);
    batch.set(docRef, {
      entryType: 'news',
      title: article.title,
      summary: article.description || 'Tech news article from Dev.to.',
      techTags: (article.tag_list || ['Tech']).slice(0, 3),
      repoLanguage: null,
      difficultyTag: null,
      externalUrl: article.url,
      status: 'published',
      publishedAt: admin.firestore.Timestamp.fromDate(new Date(article.published_at)),
    });
    count++;
  }

  const ossRes = await fetch(
    'https://api.github.com/search/repositories?q=topic:good-first-issue+stars:>500&sort=updated&per_page=5',
    { headers: { 'User-Agent': 'CS-CareerPrep-App' } }
  );
  const ossData: any = await ossRes.json();

  for (const repo of ossData.items ?? []) {
    const docRef = db.collection('newsAndOssItems').doc(`oss-${repo.id}`);
    batch.set(docRef, {
      entryType: 'oss',
      title: repo.full_name,
      summary: repo.description || 'Open-source repository welcoming contributors.',
      techTags: (repo.topics || ['OSS']).slice(0, 3),
      repoLanguage: repo.language || 'Unknown',
      difficultyTag: 'Good First Issue',
      externalUrl: repo.html_url,
      status: 'published',
      publishedAt: admin.firestore.Timestamp.fromDate(new Date(repo.updated_at)),
    });
    count++;
  }

  await batch.commit();
  res.json({ ok: true, synced: count });
});

// 3. Seed Career Roadmaps -> Firestore 'careerPaths'
const stage = (slug: string, order: number, title: string, skills: string[]) => ({
  stageId: `${slug}-${order}`,
  stageOrder: order,
  stageTitle: title,
  skills,
  projectIdea: `Build a small ${title.toLowerCase()} portfolio project.`,
});

export const seedCareerPaths = onRequest(async (_req, res) => {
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
  res.json({ ok: true, seeded: paths.length });
});