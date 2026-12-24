import { useEffect, useState } from 'react';
import { useRepos } from '../../data/query';
import { Button, toast } from '../../design';
import { attachmentNames } from '../../lib/attachments';
import { getPlatform } from '../../platform';
import { Field, useSettingsAction } from './controls';
export function DataSection() {
  const repos = useRepos();
  const platform = getPlatform();
  const action = useSettingsAction();
  const [path, setPath] = useState('');
  const [backup, setBackup] = useState<{ path: string; at: number } | null>(null);
  useEffect(() => {
    void action.run(async () => {
      const results = await Promise.allSettled([platform.dbPath(), platform.backup.last()]);
      if (results[0].status === 'fulfilled') setPath(results[0].value);
      if (results[1].status === 'fulfilled') setBackup(results[1].value);
      for (const result of results) if (result.status === 'rejected') throw result.reason;
    });
  }, [platform]);
  return (
    <div className="space-y-6">
      {action.errorBanner}
      <Field label="Database location" help="Your notes live on this Mac. Nothing is stored on a Basquiat server.">
        <p className="break-all rounded-md bg-subtle p-3 font-mono text-small text-fg-2">
          {path || 'Location unavailable'}
        </p>
        <Button
          size="sm"
          disabled={!path || action.busy}
          onClick={() => void action.run(() => platform.files.revealInFinder(path))}
        >
          Reveal in Finder
        </Button>
      </Field>
      <Field label="Backups" help="The latest seven backups are kept beside your database.">
        <p className="text-small text-fg-2">
          {backup ? `Last backup: ${new Date(backup.at).toLocaleString()}` : 'No backups yet'}
        </p>
        <Button
          loading={action.busy}
          onClick={() =>
            void action.run(async () => {
              await platform.backup.now();
              setBackup(await platform.backup.last());
              toast({ message: 'Backup saved', tone: 'success' });
            })
          }
        >
          Back up now
        </Button>
      </Field>
      <Field
        label="Export"
        help="Download every note as Markdown, organized into category folders, with images in an attachments folder."
      >
        <Button
          disabled={action.busy}
          onClick={() =>
            void action.run(async () => {
              const dir = await platform.files.pickDirectory();
              if (!dir) return;
              const files = await repos.exporter.allNotes();
              await platform.files.writeFiles(dir, files);
              const images = [...new Set(files.flatMap((file) => attachmentNames(file.content)))];
              if (images.length) await platform.attachments.copyTo(dir, images);
              toast({ message: `${files.length} notes exported`, tone: 'success' });
            })
          }
        >
          Export all as Markdown
        </Button>
      </Field>
    </div>
  );
}
