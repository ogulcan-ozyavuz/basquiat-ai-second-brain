import { useState } from 'react';
import { useRepoQuery, useRepos } from '../../data/query';
import { Button, Dialog, ObsidianButton, toast } from '../../design';
import { formatTime } from '../../lib/dates';
export function VersionHistoryDialog({
  noteId,
  open,
  onOpenChange,
  beforeRestore,
}: {
  noteId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  beforeRestore: () => Promise<void>;
}) {
  const repos = useRepos();
  const [selected, select] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const versions = useRepoQuery(['note-versions', noteId], ['note_versions'], (r) => r.versions.list(noteId), {
    enabled: open,
  });
  const version = versions.data?.find((v) => v.id === selected);
  async function restore() {
    if (!version) return;
    setBusy(true);
    try {
      await beforeRestore();
      await repos.versions.restore(version.id);
      onOpenChange(false);
      toast({ message: 'Version restored' });
    } catch (error) {
      toast({ message: String(error), tone: 'warning' });
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog
      title="Version history"
      description="Preview a saved version before restoring. Your current note is saved as a version first."
      size="lg"
      open={open}
      onOpenChange={onOpenChange}
      footer={
        <>
          <Button onClick={() => onOpenChange(false)}>Cancel</Button>
          <ObsidianButton disabled={!version || busy} onClick={() => void restore()}>
            Restore version
          </ObsidianButton>
        </>
      }
    >
      <div className="grid grid-cols-[220px_minmax(0,1fr)] gap-4">
        <div className="max-h-100 space-y-1 overflow-auto">
          {versions.data?.map((v) => (
            <button
              type="button"
              key={v.id}
              className={`ds-control w-full rounded-md p-3 text-left ${selected === v.id ? 'bg-subtle' : 'hover:bg-hover'}`}
              onClick={() => select(v.id)}
            >
              <span className="block text-label">{v.reason.replaceAll('_', ' ')}</span>
              <span className="font-mono text-small text-fg-3">
                {new Date(v.createdAt).toLocaleDateString()} · {formatTime(v.createdAt)}
              </span>
            </button>
          ))}
          {versions.isPending && <p role="status">Loading versions…</p>}
          {versions.error && <p role="alert">Couldn't load versions.</p>}
          {versions.data?.length === 0 && <p className="text-body text-fg-3">No versions yet.</p>}
        </div>
        <div className="max-h-100 overflow-auto rounded-lg border border-line bg-sunken p-4">
          {version ? (
            <>
              <h3 className="mb-3 text-heading">{version.title}</h3>
              <pre className="whitespace-pre-wrap font-sans text-body text-fg-2">{version.bodyMd}</pre>
            </>
          ) : (
            <p className="text-body text-fg-3">Select a version to preview.</p>
          )}
        </div>
      </div>
    </Dialog>
  );
}
