import { en } from 'chrono-node';
import type { Id, IsoDate, Priority } from '../data/types';
import { normalizeForSearch } from './normalize';
import { parseTrDate } from './trDates';
import { todayIso } from './dates';

export interface TaskParseContext {
  today: IsoDate;
  people: Array<{ id: Id; name: string; handle: string; isTeamMember: boolean }>;
  projects: Array<{ id: Id; name: string; aliases: string[] }>;
}
export type TaskTokenKind = 'assignee' | 'due' | 'priority' | 'project';
export interface ParsedTask {
  title: string;
  assignee:
    | { kind: 'me' }
    | { kind: 'person'; personId: Id }
    | { kind: 'unknown'; handle: string }
    | { kind: 'not_team'; personId: Id }
    | null;
  dueDate: IsoDate | null;
  priority: Priority;
  projectId: Id | null;
  tokens: Array<{ kind: TaskTokenKind; start: number; end: number; text: string }>;
}
const priorities: Record<string, Priority> = {
  urgent: 'urgent',
  u: 'urgent',
  acil: 'urgent',
  high: 'high',
  h: 'high',
  yuksek: 'high',
  low: 'low',
  l: 'low',
  dusuk: 'low',
};
const marker = /(?<![\p{L}\p{M}\p{N}_])[@#!][\p{L}\p{M}\p{N}_]+(?:[.-][\p{L}\p{M}\p{N}_]+)*/gu;
const reservedBoundary = new RegExp(`\\S*@\\S+|${marker.source}`, 'gu');
const englishBoundary = new RegExp(`${reservedBoundary.source}|\\d+(?:[./]\\d+)+`, 'gu');

/** Parse contiguous original text only: omitted tokens must never join a date phrase. */
function* dateSegments(input: string, boundary: RegExp) {
  let start = 0;
  for (const match of input.matchAll(boundary)) {
    if (match.index > start) yield { text: input.slice(start, match.index), start, end: match.index };
    start = match.index + match[0].length;
  }
  if (start < input.length) yield { text: input.slice(start), start, end: input.length };
}

export function parseTask(input: string, ctx: TaskParseContext, opts?: { ignore?: TaskTokenKind[] }): ParsedTask {
  const result: ParsedTask = {
    title: input,
    assignee: null,
    dueDate: null,
    priority: 'normal',
    projectId: null,
    tokens: [],
  };
  const ignore = opts?.ignore ?? [];
  for (const match of input.matchAll(marker)) {
    const text = match[0];
    const name = normalizeForSearch(text.slice(1));
    let kind: TaskTokenKind;
    if (text[0] === '@') {
      if (ignore.includes('assignee') || result.assignee !== null) continue;
      kind = 'assignee';
      if (name === 'me') result.assignee = { kind: 'me' };
      else {
        const person =
          ctx.people.find((person) => normalizeForSearch(person.handle) === name) ??
          ctx.people.find((person) => normalizeForSearch(person.name).split(' ')[0] === name);
        result.assignee = person
          ? { kind: person.isTeamMember ? 'person' : 'not_team', personId: person.id }
          : { kind: 'unknown', handle: text.slice(1) };
      }
    } else if (text[0] === '!') {
      const priority = Object.hasOwn(priorities, name) ? priorities[name] : undefined;
      if (ignore.includes('priority') || result.priority !== 'normal' || !priority) continue;
      kind = 'priority';
      result.priority = priority;
    } else {
      if (ignore.includes('project') || result.projectId !== null) continue;
      const project = ctx.projects.find((project) =>
        [project.name, ...project.aliases].some((alias) => normalizeForSearch(alias).startsWith(name)),
      );
      if (!project) continue;
      kind = 'project';
      result.projectId = project.id;
    }
    result.tokens.push({ kind, start: match.index, end: match.index + text.length, text });
  }
  if (!ignore.includes('due')) {
    let due: { date: IsoDate; start: number; end: number } | null = null;
    for (const segment of dateSegments(input, reservedBoundary)) {
      const candidate = parseTrDate(segment.text, ctx.today);
      if (!candidate) continue;
      due = { date: candidate.date, start: segment.start + candidate.start, end: segment.start + candidate.end };
      break;
    }
    const [year, month, day] = ctx.today.split('-').map(Number);
    const reference = new Date(year!, month! - 1, day!, 12);
    // Numeric dates belong exclusively to the day-first parser, including invalid inputs.
    english: for (const segment of dateSegments(input, englishBoundary)) {
      if (due && segment.start >= due.start) break;
      for (const candidate of en.parse(segment.text, reference, { forwardDate: true })) {
        const start = segment.start + candidate.index;
        const end = start + candidate.text.length;
        if (due && start >= due.start) break english;
        // Only candidates wholly inside this original, reserved-token-free span are admissible.
        if (start < segment.start || end > segment.end) continue;
        if (/[\p{L}\p{M}\p{N}_@#!]/u.test(input[start - 1] ?? '') || /[\p{L}\p{M}\p{N}_]/u.test(input[end] ?? ''))
          continue;
        if (!(['day', 'month', 'year', 'weekday'] as const).some((component) => candidate.start.isCertain(component)))
          continue;
        const date = candidate.start.date();
        // Chrono can resolve a bare weekday to today; the grammar requires strictly after today.
        if (candidate.start.isCertain('weekday') && !candidate.start.isCertain('day') && todayIso(date) <= ctx.today)
          date.setDate(date.getDate() + 7);
        due = { date: todayIso(date), start, end };
        break english;
      }
    }
    if (due) {
      result.dueDate = due.date;
      result.tokens.push({ kind: 'due', start: due.start, end: due.end, text: input.slice(due.start, due.end) });
    }
  }
  result.tokens.sort((a, b) => a.start - b.start);
  let cursor = 0;
  const title: string[] = [];
  for (const token of result.tokens) {
    title.push(input.slice(cursor, token.start));
    cursor = token.end;
  }
  title.push(input.slice(cursor));
  result.title = title.join(' ').replace(/\s+/g, ' ').trim();
  return result;
}
