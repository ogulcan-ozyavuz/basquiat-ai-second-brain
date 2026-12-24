// Wires every repository to one context. Each repo lives in its own file and exports `create<Name>Repo(ctx)`.
import { createActionItemsRepo } from './actionItems';
import { createAiLogRepo } from './aiLog';
import { createCategoriesRepo } from './categories';
import { createChatRepo } from './chat';
import { createClassificationRepo } from './classification';
import { createDictationsRepo } from './dictations';
import { createExportRepo } from './exporter';
import { createGraphRepo } from './graph';
import { createJobsRepo } from './jobs';
import { createLinksRepo } from './links';
import { createNotesRepo } from './notes';
import { createPeopleRepo } from './people';
import { createProjectsRepo } from './projects';
import { createSearchRepo } from './search';
import { createSettingsRepo } from './settings';
import { createTaskUpdatesRepo } from './taskUpdates';
import { createTasksRepo } from './tasks';
import { createTopicsRepo } from './topics';
import type { RepoContext, Repos } from './types';
import { createVersionsRepo } from './versions';

export function createRepos(ctx: RepoContext): Repos {
  return {
    settings: createSettingsRepo(ctx),
    categories: createCategoriesRepo(ctx),
    projects: createProjectsRepo(ctx),
    people: createPeopleRepo(ctx),
    topics: createTopicsRepo(ctx),
    notes: createNotesRepo(ctx),
    versions: createVersionsRepo(ctx),
    links: createLinksRepo(ctx),
    search: createSearchRepo(ctx),
    classification: createClassificationRepo(ctx),
    tasks: createTasksRepo(ctx),
    taskUpdates: createTaskUpdatesRepo(ctx),
    actionItems: createActionItemsRepo(ctx),
    jobs: createJobsRepo(ctx),
    aiLog: createAiLogRepo(ctx),
    chat: createChatRepo(ctx),
    exporter: createExportRepo(ctx),
    dictations: createDictationsRepo(ctx),
    graph: createGraphRepo(ctx),
  };
}

export type * from './types';
export { NoteConflictError, PersonHasOpenTasksError } from './types';
