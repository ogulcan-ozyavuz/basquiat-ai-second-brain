import { newId } from '../../lib/ids';
import type { ChatThread, ChatMessage, ChatScope } from '../types';
import type { ChatRepo, RepoContext } from './types';

type ThreadRow = Omit<ChatThread, 'scope'> & { scopeKind: ChatScope['kind']; scopeId: string | null };
type MessageRow = Omit<ChatMessage, 'citations' | 'toolTrace'> & { citations: string; toolTrace: string | null };

export function createChatRepo(ctx: RepoContext): ChatRepo {
  const { db } = ctx;
  return {
    async threads(scope, limit = 20) {
      const rows = await db.select<ThreadRow>(
        `SELECT id, scope_kind AS scopeKind, scope_id AS scopeId, title,
        created_at AS createdAt, updated_at AS updatedAt FROM chat_threads WHERE scope_kind = ? AND scope_id IS ?
        ORDER BY updated_at DESC, rowid DESC LIMIT ?`,
        [scope.kind, scope.kind === 'all' ? null : scope.id, limit],
      );
      return rows.map(({ scopeKind, scopeId, ...row }) => ({
        ...row,
        scope: scopeKind === 'all' ? { kind: 'all' as const } : { kind: scopeKind, id: scopeId! },
      }));
    },
    async createThread(scope, title) {
      const now = ctx.now();
      const thread: ChatThread = { id: newId(), scope: { ...scope }, title, createdAt: now, updatedAt: now };
      await db.execute(
        'INSERT INTO chat_threads (id, scope_kind, scope_id, title, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)',
        [thread.id, scope.kind, scope.kind === 'all' ? null : scope.id, title, now, now],
      );
      ctx.emit({ tables: ['chat_threads'], ids: [thread.id] });
      return thread;
    },
    async renameThread(id, title) {
      const result = await db.execute('UPDATE chat_threads SET title = ?, updated_at = ? WHERE id = ?', [
        title,
        ctx.now(),
        id,
      ]);
      if (result.changes) ctx.emit({ tables: ['chat_threads'], ids: [id] });
    },
    async messages(threadId) {
      const rows = await db.select<MessageRow>(
        `SELECT id, thread_id AS threadId, role, content_md AS contentMd, citations,
        tool_trace AS toolTrace, created_at AS createdAt FROM chat_messages WHERE thread_id = ? ORDER BY created_at, rowid`,
        [threadId],
      );
      return rows.map((row) => ({
        ...row,
        citations: JSON.parse(row.citations),
        toolTrace: row.toolTrace === null ? null : JSON.parse(row.toolTrace),
      }));
    },
    async addMessage(threadId, msg) {
      const now = ctx.now();
      const message: ChatMessage = {
        id: newId(),
        threadId,
        role: msg.role,
        contentMd: msg.contentMd,
        citations: msg.citations ?? [],
        toolTrace: msg.toolTrace ?? null,
        createdAt: now,
      };
      await db.batch([
        {
          sql: 'INSERT INTO chat_messages (id, thread_id, role, content_md, citations, tool_trace, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
          params: [
            message.id,
            threadId,
            message.role,
            message.contentMd,
            JSON.stringify(message.citations),
            message.toolTrace === null ? null : JSON.stringify(message.toolTrace),
            now,
          ],
        },
        { sql: 'UPDATE chat_threads SET updated_at = ? WHERE id = ?', params: [now, threadId] },
      ]);
      ctx.emit({ tables: ['chat_messages', 'chat_threads'], ids: [message.id, threadId] });
      return message;
    },
  };
}
