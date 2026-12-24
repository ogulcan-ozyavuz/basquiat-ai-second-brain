import { newId } from '../../lib/ids';
import type { AiAction, AiRequest, AiUsageRow } from '../types';
import type { AiLogRepo, RepoContext } from './types';

const requestColumns = `id, note_id AS noteId, prompt, response_md AS responseMd, status, created_at AS createdAt`;
const actionColumns = `id, request_id AS requestId, tool, input, inverse, state, created_at AS createdAt, applied_at AS appliedAt`;
type ActionRow = Omit<AiAction, 'input' | 'inverse'> & { input: string; inverse: string | null };

function mapAction(row: ActionRow): AiAction {
  return { ...row, input: JSON.parse(row.input), inverse: row.inverse === null ? null : JSON.parse(row.inverse) };
}

export function createAiLogRepo(ctx: RepoContext): AiLogRepo {
  const { db } = ctx;
  return {
    async createRequest(input) {
      const request: AiRequest = {
        id: newId(),
        noteId: input.noteId,
        prompt: input.prompt,
        responseMd: null,
        status: 'running',
        createdAt: ctx.now(),
      };
      await db.execute(
        `INSERT INTO ai_requests (id, note_id, prompt, status, created_at) VALUES (?, ?, ?, 'running', ?)`,
        [request.id, request.noteId, request.prompt, request.createdAt],
      );
      ctx.emit({ tables: ['ai_requests'], ids: [request.id] });
      return request;
    },
    async finishRequest(id, result) {
      const write = await db.execute('UPDATE ai_requests SET status = ?, response_md = ? WHERE id = ?', [
        result.status,
        result.responseMd,
        id,
      ]);
      if (write.changes) ctx.emit({ tables: ['ai_requests'], ids: [id] });
    },
    async addAction(requestId, input) {
      const now = ctx.now();
      const action: AiAction = {
        ...input,
        id: newId(),
        requestId,
        createdAt: now,
        appliedAt: input.state === 'applied' ? now : null,
      };
      const inputJson = JSON.stringify(input.input);
      if (inputJson === undefined) throw new Error('Action input must be JSON');
      await db.execute(
        `INSERT INTO ai_actions (id, request_id, tool, input, inverse, state, created_at, applied_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          action.id,
          requestId,
          action.tool,
          inputJson,
          input.inverse === null ? null : JSON.stringify(input.inverse),
          action.state,
          now,
          action.appliedAt,
        ],
      );
      ctx.emit({ tables: ['ai_actions'], ids: [action.id, requestId] });
      return action;
    },
    async setActionState(id, state, inverse) {
      const result = await db.execute(
        `UPDATE ai_actions SET state = ?,
        applied_at = CASE WHEN ? = 'applied' THEN COALESCE(applied_at, ?) ELSE applied_at END
        ${inverse === undefined ? '' : ', inverse = ?'} WHERE id = ?`,
        inverse === undefined
          ? [state, state, ctx.now(), id]
          : [state, state, ctx.now(), inverse === null ? null : JSON.stringify(inverse), id],
      );
      if (result.changes) ctx.emit({ tables: ['ai_actions'], ids: [id] });
    },
    async getRequest(id) {
      return (await db.select<AiRequest>(`SELECT ${requestColumns} FROM ai_requests WHERE id = ?`, [id]))[0] ?? null;
    },
    async getAction(id) {
      const [row] = await db.select<ActionRow>(`SELECT ${actionColumns} FROM ai_actions WHERE id = ?`, [id]);
      return row ? mapAction(row) : null;
    },
    async actionsForRequest(requestId) {
      return (
        await db.select<ActionRow>(
          `SELECT ${actionColumns} FROM ai_actions WHERE request_id = ? ORDER BY created_at, rowid`,
          [requestId],
        )
      ).map(mapAction);
    },
    async requestsForNote(noteId, limit = 20) {
      const requests = await db.select<AiRequest>(
        `SELECT ${requestColumns} FROM ai_requests WHERE note_id = ? ORDER BY created_at DESC, rowid DESC LIMIT ?`,
        [noteId, limit],
      );
      if (!requests.length) return [];
      const rows = await db.select<ActionRow>(
        `SELECT ${actionColumns} FROM ai_actions WHERE request_id IN (${requests.map(() => '?').join(',')}) ORDER BY created_at, rowid`,
        requests.map((r) => r.id),
      );
      const byRequest = new Map<string, AiAction[]>();
      for (const row of rows) {
        const actions = byRequest.get(row.requestId) ?? [];
        actions.push(mapAction(row));
        byRequest.set(row.requestId, actions);
      }
      return requests.map((request) => ({ ...request, actions: byRequest.get(request.id) ?? [] }));
    },
    async recordUsage(row) {
      const id = newId();
      await db.execute(
        `INSERT INTO ai_usage (id, feature, model, input_tokens, output_tokens, cache_read_tokens, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [id, row.feature, row.model, row.inputTokens, row.outputTokens, row.cacheReadTokens, ctx.now()],
      );
      ctx.emit({ tables: ['ai_usage'], ids: [id] });
    },
    usageSince(since) {
      return db.select<AiUsageRow>(
        `SELECT feature, model, input_tokens AS inputTokens, output_tokens AS outputTokens,
        cache_read_tokens AS cacheReadTokens FROM ai_usage WHERE created_at >= ? ORDER BY created_at, rowid`,
        [since],
      );
    },
  };
}
