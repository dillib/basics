import { describe, it, expect, vi } from 'vitest';

/** Read-only MCP server (server/mcp.ts): protocol handshake, tools, search ranking. */

const lessons = [
  { id: '1', slug: 'how-vaccines-work', title: 'How Vaccines Work', description: 'Train the immune system safely.', category: 'Biology', isPublic: true, redirectTo: null },
  { id: '2', slug: 'how-inflation-works', title: 'How Inflation Works', description: 'Why prices rise over time.', category: 'Economics', isPublic: true, redirectTo: null },
  { id: '3', slug: 'how-the-immune-system-works', title: 'How the Immune System Works', description: 'Your body defends itself; vaccines train it.', category: 'Biology', isPublic: true, redirectTo: null },
  { id: '4', slug: 'hidden', title: 'Hidden Lesson', description: '', category: 'Biology', isPublic: false, redirectTo: null },
];
vi.mock('../storage', () => ({
  storage: {
    getPublicTopics: async () => lessons.filter((l) => l.isPublic),
    getTopicBySlug: async (slug: string) => lessons.find((l) => l.slug === slug),
    getPrinciplesByTopic: async () => [{ title: 'Practice runs', explanation: 'A vaccine shows the body a harmless copy.', analogy: null, keyTakeaways: [] }],
  },
}));
vi.mock('../moderation', () => ({ isBlocked: () => false }));
vi.mock('../lesson-qa', () => ({ getFaq: async () => [] }));

const { handleRpc, rankLessons, queryWords, MCP_TOOLS } = await import('../mcp');
const base = 'https://www.basicstutor.com';
const call = (method: string, params?: object, id: number | undefined = 1) => handleRpc({ jsonrpc: '2.0', id, method, params: params as never }, base);
const textOf = (r: any) => r.result.content[0].text as string;

describe('handshake', () => {
  it('initialize echoes a supported protocol version and advertises tools', async () => {
    const r: any = await call('initialize', { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 't', version: '1' } });
    expect(r.result.protocolVersion).toBe('2025-03-26');
    expect(r.result.capabilities.tools).toBeDefined();
    expect(r.result.serverInfo.name).toBe('basicstutor');
  });
  it('falls back to the latest version for an unknown one', async () => {
    const r: any = await call('initialize', { protocolVersion: '1999-01-01' });
    expect(r.result.protocolVersion).toBe('2025-06-18');
  });
  it('notifications get no reply; unknown methods get -32601; bad messages -32600', async () => {
    expect(await handleRpc({ jsonrpc: '2.0', method: 'notifications/initialized' }, base)).toBeNull();
    expect(((await call('nope')) as any).error.code).toBe(-32601);
    expect(((await handleRpc({ id: 1, method: 'ping' } as never, base)) as any).error.code).toBe(-32600);
    expect(((await call('ping')) as any).result).toEqual({});
  });
});

describe('tools', () => {
  it('lists four read-only tools with schemas', async () => {
    const r: any = await call('tools/list');
    expect(r.result.tools.map((t: any) => t.name)).toEqual(['search_lessons', 'get_lesson', 'list_fields', 'learning_tools']);
    for (const t of MCP_TOOLS) expect(t.annotations.readOnlyHint).toBe(true);
  });

  it('search_lessons finds lessons from a natural question, with links', async () => {
    const t = textOf(await call('tools/call', { name: 'search_lessons', arguments: { query: 'how do vaccines work?' } }));
    expect(t.indexOf('How Vaccines Work')).toBeLessThan(t.indexOf('Immune System'));
    expect(t).toContain(`${base}/topic/how-vaccines-work`);
    expect(t).not.toContain('Hidden Lesson');
  });

  it('search_lessons with no match points to requesting a lesson', async () => {
    const t = textOf(await call('tools/call', { name: 'search_lessons', arguments: { query: 'quantum chromodynamics' } }));
    expect(t).toContain('No BasicsTutor lesson matches');
    expect(t).toContain('/topics?topic=');
  });

  it('get_lesson returns Markdown, accepts a full URL, and refuses private lessons', async () => {
    const ok = textOf(await call('tools/call', { name: 'get_lesson', arguments: { slug: `${base}/topic/how-vaccines-work.md` } }));
    expect(ok.startsWith('# How Vaccines Work')).toBe(true);
    expect(ok).toContain('Practice runs');
    const hidden: any = await call('tools/call', { name: 'get_lesson', arguments: { slug: 'hidden' } });
    expect(hidden.result.isError).toBe(true);
  });

  it('list_fields and learning_tools describe the library and the site tools', async () => {
    expect(textOf(await call('tools/call', { name: 'list_fields', arguments: {} }))).toContain('3 lessons');
    expect(textOf(await call('tools/call', { name: 'learning_tools', arguments: {} }))).toContain(`${base}/?tab=homework`);
  });

  it('unknown tool is a protocol error', async () => {
    expect(((await call('tools/call', { name: 'delete_everything', arguments: {} })) as any).error.code).toBe(-32602);
  });
});

describe('search ranking', () => {
  it('drops filler words and plurals', () => {
    expect(queryWords('How do vaccines work?')).toEqual(['vaccine']);
  });
  it('puts the exact concept above narrower lessons that share a word', () => {
    const lib = [
      { title: 'How Fiber Optic Internet Works', description: '', category: 'Technology' },
      { title: 'How the Internet Works', description: '', category: 'Technology' },
      { title: 'How DNS Works', description: 'The internet phone book.', category: 'Technology' },
    ];
    expect(rankLessons('how does the internet work', lib).map((l) => l.title)).toEqual([
      'How the Internet Works', 'How Fiber Optic Internet Works', 'How DNS Works',
    ]);
  });
  it('ranks title matches over description matches and returns nothing for filler-only queries', () => {
    expect(rankLessons('vaccines', lessons).map((l) => l.slug)).toEqual(['how-vaccines-work', 'how-the-immune-system-works']);
    expect(rankLessons('how does it work', lessons)).toEqual([]);
  });
});
