import axios from 'axios';

export const BOT_USER_AGENT = 'CSCareerPrepBot/1.0 (+https://cs.usm.my; CAT304-G35-Academic)';

export function isPathAllowedByRobots(robotsTxt, targetPath = '/', userAgent = 'CSCareerPrepBot') {
  if (!robotsTxt || typeof robotsTxt !== 'string') return true;

  const lines = robotsTxt.split(/\r?\n/);
  const rulesByAgent = new Map();
  let currentAgents = [];
  let seenDirectiveSinceAgent = false;

  for (const rawLine of lines) {
    const line = rawLine.split('#')[0].trim();
    if (!line) {
      if (seenDirectiveSinceAgent) {
        currentAgents = [];
        seenDirectiveSinceAgent = false;
      }
      continue;
    }
    const colonIdx = line.indexOf(':');
    if (colonIdx === -1) continue;

    const directive = line.slice(0, colonIdx).trim().toLowerCase();
    const value = line.slice(colonIdx + 1).trim();

    if (directive === 'user-agent') {
      const agent = value.toLowerCase();
      if (currentAgents.length === 0 || seenDirectiveSinceAgent) {
        currentAgents = [agent];
        seenDirectiveSinceAgent = false;
      } else {
        currentAgents.push(agent);
      }
      if (!rulesByAgent.has(agent)) {
        rulesByAgent.set(agent, []);
      }
    } else if ((directive === 'disallow' || directive === 'allow') && currentAgents.length > 0) {
      seenDirectiveSinceAgent = true;
      for (const agent of currentAgents) {
        const list = rulesByAgent.get(agent) || [];
        list.push({ type: directive, path: value });
        rulesByAgent.set(agent, list);
      }
    }
  }

  const normalizedUa = userAgent.toLowerCase();
  const specificKey = [...rulesByAgent.keys()].find(
    (agent) => agent !== '*' && normalizedUa.includes(agent),
  );
  const rules = rulesByAgent.get(specificKey || '*') || [];

  let bestMatch = null;
  for (const rule of rules) {
    if (!rule.path) continue;
    if (targetPath.startsWith(rule.path)) {
      if (!bestMatch || rule.path.length > bestMatch.path.length) {
        bestMatch = rule;
      }
    }
  }

  if (!bestMatch) return true;
  return bestMatch.type !== 'disallow';
}

export async function checkRobotsAllowed(targetUrl, httpClient = axios) {
  const parsed = new URL(targetUrl);
  const robotsUrl = `${parsed.origin}/robots.txt`;

  try {
    const response = await httpClient.get(robotsUrl, {
      timeout: 5000,
      headers: { 'User-Agent': BOT_USER_AGENT },
      validateStatus: (status) => status < 500,
    });
    if (response.status === 404 || response.status === 403) {
      return true;
    }
    if (typeof response.data === 'string') {
      return isPathAllowedByRobots(response.data, parsed.pathname, BOT_USER_AGENT);
    }
    return true;
  } catch {
    // Allow when robots.txt cannot be reached transiently? Wait: fail closed only on explicit disallow,
    // or fail safe when robots.txt itself errors? To respect robots.txt strictly, if unreachable due to network error,
    // the subsequent page fetch will fail anyway. Returning true lets the main fetch surface network error cleanly.
    return true;
  }
}
