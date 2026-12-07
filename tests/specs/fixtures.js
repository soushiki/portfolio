import { test as base, expect } from '@playwright/test';
export { expect };

const H = 3600 * 1000;
const D = 24 * H;
const ago = (ms) => new Date(Date.now() - ms).toISOString();
const sha = (n) => String(n).repeat(40).slice(0, 40);

function runs(repo) {
  const now = Date.now();
  const map = {
    minoscreto: ['success', 2 * H, 1],
    'api-tests-nyc311': ['failure', 3 * D, 2],
    'secop-bolivar': ['success', 6 * D, 3],
  };
  const m = map[repo];
  if (!m) return { total_count: 0, workflow_runs: [] };
  return {
    total_count: 1,
    workflow_runs: [
      {
        conclusion: m[0],
        html_url: `https://github.com/soushiki/${repo}/actions/runs/${m[2]}`,
        updated_at: new Date(now - m[1]).toISOString(),
      },
    ],
  };
}

function commit(repo, n, message, login, name, ms) {
  const s = sha(n);
  const date = ago(ms);
  return {
    sha: s,
    html_url: `https://github.com/soushiki/${repo}/commit/${s}`,
    commit: { message, author: { name, date }, committer: { date } },
    author: login ? { login } : null,
  };
}

function commits(repo) {
  switch (repo) {
    case 'secop-bolivar':
      return [
        commit(repo, 1, 'Weekly data refresh', 'github-actions[bot]', 'github-actions[bot]', 1 * H),
        commit(repo, 2, 'Add weekly refresh notes', 'soushiki', 'Sebastian Herrera', 5 * D),
      ];
    case 'portfolio':
      return [
        commit(repo, 3, 'Add copy-email button on home and services contact', 'soushiki', 'Sebastian Herrera', 2 * H),
        commit(repo, 4, 'Give each subpage its own link-preview image', 'soushiki', 'Sebastian Herrera', 1 * D),
        commit(
          repo,
          5,
          'Escape test <img src=x onerror="window.__xss=1"> and a long message that runs past sixty characters easily',
          'soushiki',
          'Sebastian Herrera',
          3 * D,
        ),
      ];
    case 'minoscreto':
      return [commit(repo, 6, 'Fix PDF password prompt on Windows', null, 'Sebastian Herrera', 4 * D)];
    case 'api-tests-nyc311':
      return [commit(repo, 7, 'Retry slow 311 responses once', 'soushiki', 'Sebastian Herrera', 8 * D)];
    default:
      return [];
  }
}

export const test = base.extend({
  gh: ['ok', { option: true }],
  ghCalls: async ({}, use) => {
    await use([]);
  },
  ghRoute: [
    async ({ context, gh, ghCalls }, use) => {
      const cors = { 'access-control-allow-origin': '*', 'content-type': 'application/json' };
      await context.route('https://api.github.com/**', async (route) => {
        const url = route.request().url();
        ghCalls.push(url);
        if (gh === '403') {
          return route.fulfill({ status: 403, headers: cors, body: JSON.stringify({ message: 'API rate limit exceeded' }) });
        }
        if (gh === 'slow') await new Promise((r) => setTimeout(r, 1500));
        const m = new URL(url).pathname.match(/^\/repos\/soushiki\/([^/]+)\/(actions\/runs|commits)$/);
        if (!m) return route.fulfill({ status: 404, headers: cors, body: '{}' });
        const body = m[2] === 'commits' ? commits(m[1]) : runs(m[1]);
        return route.fulfill({ status: 200, headers: cors, body: JSON.stringify(body) });
      });
      await use();
    },
    { auto: true },
  ],
});
