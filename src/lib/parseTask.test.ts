import { describe, expect, it } from 'vitest';
import { parseTask, type TaskParseContext, type TaskTokenKind } from './parseTask';

const ctx: TaskParseContext = {
  today: '2026-12-24',
  people: [
    { id: 'ayse', name: 'Ayşe Kaya', handle: 'ayse', isTeamMember: true },
    { id: 'isik', name: 'Işık Deniz', handle: 'isik.deniz', isTeamMember: true },
    { id: 'cem', name: 'Cem Yılmaz', handle: 'cem', isTeamMember: false },
  ],
  projects: [{ id: 'nuvio', name: 'Nuvio App', aliases: ['Nüvio', 'İş Planı'] }],
};

describe('parseTask', () => {
  it('AC2.1 parses team capture and original token spans', () => {
    expect(parseTask('@ayse prepare Q1 report fri !high', ctx)).toEqual({
      title: 'prepare Q1 report',
      assignee: { kind: 'person', personId: 'ayse' },
      dueDate: '2026-12-25',
      priority: 'high',
      projectId: null,
      tokens: [
        { kind: 'assignee', start: 0, end: 5, text: '@ayse' },
        { kind: 'due', start: 24, end: 27, text: 'fri' },
        { kind: 'priority', start: 28, end: 33, text: '!high' },
      ],
    });
  });
  it('AC2.2 keeps an unassigned task personal', () => {
    expect(parseTask('call the bank yarın', ctx)).toMatchObject({
      title: 'call the bank',
      dueDate: '2026-12-25',
      assignee: null,
      priority: 'normal',
    });
  });
  it('AC2.3 exposes an unknown handle for add-to-team', () => {
    expect(parseTask('@zeynep review deck', ctx)).toMatchObject({
      title: 'review deck',
      assignee: { kind: 'unknown', handle: 'zeynep' },
    });
  });
  it.each([
    ['@Ayşe', { kind: 'person', personId: 'ayse' }],
    ['@IŞIK', { kind: 'person', personId: 'isik' }],
    ['@ISIK.DENIZ', { kind: 'person', personId: 'isik' }],
    ['@me', { kind: 'me' }],
    ['@cem', { kind: 'not_team', personId: 'cem' }],
  ])('resolves %s', (token, assignee) =>
    expect(parseTask(`${token} work`, ctx)).toMatchObject({ title: 'work', assignee }),
  );
  it('keeps later mentions and collapses whitespace', () => {
    expect(parseTask('  @ayse  review\n @cem   deck ', ctx)).toMatchObject({
      title: 'review @cem deck',
      assignee: { kind: 'person', personId: 'ayse' },
    });
  });
  it.each([
    ['today', '2026-12-24'],
    ['tomorrow', '2026-12-25'],
    ['fri', '2026-12-25'],
    ['next monday', '2026-12-28'],
    ['dec 28', '2026-12-28'],
    ['in 3 days', '2026-12-27'],
    ['bugün', '2026-12-24'],
    ['yarın', '2026-12-25'],
    ['öbür gün', '2026-12-26'],
    ['28.12', '2026-12-28'],
    ['28/12', '2026-12-28'],
    ['28.12.2026', '2026-12-28'],
    ['05.01', '2027-01-05'],
  ])('extracts %s dates', (token, dueDate) =>
    expect(parseTask(`work ${token}`, ctx)).toMatchObject({ title: 'work', dueDate }),
  );
  it.each(['fri', 'friday', 'cuma'])('moves same-day weekday %s to next week', (token) => {
    expect(parseTask(`work ${token}`, { ...ctx, today: '2026-12-25' }).dueDate).toBe('2027-01-01');
  });
  it.each([
    ['urgent', 'urgent'],
    ['u', 'urgent'],
    ['acil', 'urgent'],
    ['high', 'high'],
    ['h', 'high'],
    ['yüksek', 'high'],
    ['low', 'low'],
    ['l', 'low'],
    ['düşük', 'low'],
  ])('extracts !%s', (token, priority) =>
    expect(parseTask(`work !${token}`, ctx)).toMatchObject({ title: 'work', priority }),
  );
  it.each(['#nuvio', '#NÜV', '#iş'])('prefix matches project names and aliases: %s', (token) => {
    expect(parseTask(`work ${token}`, ctx)).toMatchObject({ title: 'work', projectId: 'nuvio' });
  });
  it('keeps unmatched and duplicate tokens', () => {
    expect(parseTask('work #missing #nuvio #nuv !high !low', ctx)).toMatchObject({
      title: 'work #missing #nuv !low',
      projectId: 'nuvio',
      priority: 'high',
    });
  });
  it.each<TaskTokenKind>(['due', 'assignee', 'priority', 'project'])('ignored %s tokens remain literal', (kind) => {
    const input = { due: 'fri', assignee: '@ayse', priority: '!high', project: '#nuvio' }[kind];
    expect(parseTask(`work ${input}`, ctx, { ignore: [kind] })).toEqual({
      title: `work ${input}`,
      assignee: null,
      dueDate: null,
      priority: 'normal',
      projectId: null,
      tokens: [],
    });
  });
  it('leaves empty title for the UI to reject', () => expect(parseTask('@me fri !u #nuvio', ctx).title).toBe(''));
  it('selects first date across languages and leaves later dates literal', () => {
    expect(parseTask('work tomorrow yarın', ctx)).toMatchObject({ title: 'work yarın', dueDate: '2026-12-25' });
    expect(parseTask('work bugün tomorrow', ctx)).toMatchObject({ title: 'work tomorrow', dueDate: '2026-12-24' });
  });
  it.each(['31.02', '29.02.2026', '28.12.26', '28/12.2026', 'thing@fri.com', '#tomorrow', '!today', 'someday'])(
    'does not reinterpret malformed dates or embedded tokens: %s',
    (token) => {
      expect(parseTask(`work ${token}`, ctx)).toMatchObject({ title: `work ${token}`, dueDate: null });
    },
  );
  it('never consumes an assignee handle as a due token', () => {
    expect(parseTask('@fri work @tomorrow', ctx)).toMatchObject({
      title: 'work @tomorrow',
      assignee: { kind: 'unknown', handle: 'fri' },
      dueDate: null,
    });
  });
  it.each<{ input: string; ignore?: TaskTokenKind[]; title: string; due: string | null; date: string | null }>([
    { input: 'work next #missing monday', title: 'work next #missing', due: 'monday', date: '2026-12-28' },
    { input: 'work in @ayse 3 days', ignore: ['assignee'], title: 'work in @ayse', due: '3 days', date: '2026-12-27' },
    { input: 'work next @ayse monday', title: 'work next', due: 'monday', date: '2026-12-28' },
    {
      input: 'work next !high monday',
      ignore: ['priority'],
      title: 'work next !high',
      due: 'monday',
      date: '2026-12-28',
    },
    { input: 'work next !unknown monday', title: 'work next !unknown', due: 'monday', date: '2026-12-28' },
    { input: 'work next #nuvio monday', title: 'work next', due: 'monday', date: '2026-12-28' },
    {
      input: 'work next user@example.com monday',
      title: 'work next user@example.com',
      due: 'monday',
      date: '2026-12-28',
    },
    { input: 'work öbür #missing gün', title: 'work öbür #missing gün', due: null, date: null },
    {
      input: 'work gelecek @ayse hafta',
      ignore: ['assignee'],
      title: 'work gelecek @ayse hafta',
      due: null,
      date: null,
    },
    { input: 'work ay @ayse sonu', title: 'work ay sonu', due: null, date: null },
    { input: 'work öbür !high gün', ignore: ['priority'], title: 'work öbür !high gün', due: null, date: null },
    { input: 'work ay !unknown sonu', title: 'work ay !unknown sonu', due: null, date: null },
    { input: 'work gelecek #nuvio hafta', title: 'work gelecek hafta', due: null, date: null },
    {
      input: 'work öbür #nuvio gün yarın',
      ignore: ['project'],
      title: 'work öbür #nuvio gün',
      due: 'yarın',
      date: '2026-12-25',
    },
  ])('keeps reserved spans as date boundaries: $input', ({ input, ignore, title, due, date }) => {
    const parsed = parseTask(input, ctx, { ignore });
    expect(parsed.title).toBe(title);
    expect(parsed.dueDate).toBe(date);
    expect(parsed.tokens.find((token) => token.kind === 'due')?.text ?? null).toBe(due);
    let previousEnd = 0;
    for (const token of parsed.tokens) {
      expect(token.start).toBeGreaterThanOrEqual(previousEnd);
      expect(input.slice(token.start, token.end)).toBe(token.text);
      previousEnd = token.end;
    }
  });
});
