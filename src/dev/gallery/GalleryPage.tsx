import { useState, type ReactNode } from 'react';
import {
  CalendarDays,
  Clock3,
  Ellipsis,
  FileText,
  FileUp,
  FolderKanban,
  Lightbulb,
  Link2,
  ListChecks,
  NotebookText,
  PanelRight,
  Plus,
  Search,
  Sparkles,
  SquareCheckBig,
  SquarePen,
  UsersRound,
  Waypoints,
  Zap,
} from 'lucide-react';
import * as D from '../../design';
import {
  AppFrame,
  Breadcrumb,
  HeaderBar,
  NavItem,
  NavSection,
  RightPanelFrame,
  Sidebar,
  UserCard,
} from '../../app/layout';

const people = [
  { name: 'Ayşe Kaya', color: 'violet' as const },
  { name: 'Mert Can', color: 'emerald' as const },
  { name: 'İpek Şahin', color: 'tangerine' as const },
  { name: 'Ogulcan', color: 'azure' as const },
];
const segments = [
  { key: 'work', color: 'violet' as const, value: 63, label: 'Work' },
  { key: 'personal', color: 'emerald' as const, value: 41, label: 'Personal' },
  { key: 'ideas', color: 'tangerine' as const, value: 24, label: 'Ideas' },
];
const icon = { size: 16, strokeWidth: 1.75 };
function Sample({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-xl border border-line bg-surface p-6">
      <h2 className="mb-4 font-mono text-mono-label text-fg-3">{title}</h2>
      <div className="flex flex-wrap items-center gap-4">{children}</div>
    </section>
  );
}
function Composition() {
  const [collapsed, setCollapsed] = useState(false);
  const [panel, setPanel] = useState(() => window.innerWidth >= 1280);
  const [width, setWidth] = useState(440);
  const [section, setSection] = useState('summary');
  const [context, setContext] = useState('graph');
  const [selectedNav, setSelectedNav] = useState('All notes');
  const notify = () => D.toast({ message: 'Gallery preview', tone: 'neutral' });
  const overview = (
    <div className="space-y-3">
      <D.SectionCard title="Summary" icon={<FileText size={12} strokeWidth={1.75} />}>
        <p>
          We aligned on a simpler pricing model for Nuvio, with a usage-based tier that grows with our customers. The
          proposal keeps the core experience approachable while making the value of each plan clear.
        </p>
      </D.SectionCard>
      <D.SectionCard title="Key points" icon={<ListChecks size={12} strokeWidth={1.75} />}>
        <ul>
          <li>Lead with the customer’s workflow, not a list of features.</li>
          <li>Ayşe will draft the Q1 pricing proposal by Friday.</li>
          <li>Validate the new tiers with five existing customers.</li>
          <li>Keep the upgrade experience calm and transparent.</li>
        </ul>
      </D.SectionCard>
      <D.SectionCard title="AI insight" icon={<Lightbulb size={12} strokeWidth={1.75} />}>
        <p>
          This connects to your earlier notes on onboarding and customer interviews. A clearer first-run experience
          could make the new pricing easier to understand.
        </p>
        <ul>
          <li>Review the onboarding drop-off before the next sync.</li>
          <li>Bring the customer interview findings into the proposal.</li>
        </ul>
      </D.SectionCard>
    </div>
  );
  return (
    <AppFrame
      sidebarCollapsed={collapsed}
      sidebar={
        <Sidebar
          collapsed={collapsed}
          onToggle={() => setCollapsed(!collapsed)}
          onSearch={notify}
          user={
            <UserCard
              name="Ogulcan"
              email="ogulcan@example.com"
              menu={<D.MenuItem onSelect={notify}>Settings</D.MenuItem>}
            />
          }
        >
          <NavSection title="Library">
            {[
              { label: 'All notes', icon: <NotebookText {...icon} />, count: 128 },
              { label: 'My tasks', icon: <SquareCheckBig {...icon} />, count: 12 },
              { label: 'Team', icon: <UsersRound {...icon} />, count: 9 },
              { label: 'Graph', icon: <Waypoints {...icon} /> },
            ].map((item) => (
              <NavItem
                key={item.label}
                {...item}
                active={selectedNav === item.label}
                onClick={() => setSelectedNav(item.label)}
              />
            ))}
          </NavSection>
          <NavSection title="Categories" onAdd={notify}>
            <NavItem label="Personal" color="emerald" count={41} onClick={notify} />
            <NavItem label="Work" color="violet" count={63} onClick={notify} />
            <NavItem label="Ideas" color="tangerine" count={24} onClick={notify} />
          </NavSection>
          <NavSection title="Projects" onAdd={notify}>
            <NavItem label="Nuvio" color="violet" count={32} onClick={notify} />
            <NavItem label="Website refresh" color="azure" count={18} onClick={notify} />
          </NavSection>
          <NavSection title="Team" onAdd={notify}>
            {people.slice(0, 2).map((person) => (
              <NavItem
                key={person.name}
                label={person.name}
                avatar={<D.Avatar {...person} size={24} />}
                count={3}
                onClick={notify}
              />
            ))}
          </NavSection>
        </Sidebar>
      }
      header={
        <HeaderBar
          icon={<NotebookText size={18} strokeWidth={1.75} />}
          breadcrumb={<Breadcrumb items={[{ label: 'Work', onClick: notify }, { label: 'Nuvio pricing sync' }]} />}
          actions={
            <>
              <D.IconButton label="Export as Markdown" onClick={notify}>
                <FileUp {...icon} />
              </D.IconButton>
              <D.IconButton label="Toggle right panel" shortcut="⌘." onClick={() => setPanel(!panel)}>
                <PanelRight {...icon} />
              </D.IconButton>
              <D.ObsidianButton size="lg" onClick={notify}>
                New note <D.Kbd inverse>⌘N</D.Kbd>
              </D.ObsidianButton>
            </>
          }
        />
      }
      rightPanel={
        <RightPanelFrame open={panel} width={width} onWidthChange={setWidth} onClose={() => setPanel(false)}>
          <D.FolderTabs
            label="Note context"
            value={context}
            onValueChange={setContext}
            items={[
              { value: 'graph', label: 'Graph', icon: <Waypoints {...icon} /> },
              { value: 'ask', label: 'Ask AI', icon: <Sparkles {...icon} /> },
              { value: 'links', label: 'Links', icon: <Link2 {...icon} /> },
            ]}
          >
            {context === 'graph' ? (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <D.Segmented
                    label="Graph scope"
                    items={[
                      { value: 'local', label: 'Local' },
                      { value: 'global', label: 'Global' },
                    ]}
                  />
                  <D.IconButton label="Graph options" size={28} variant="ghost" onClick={notify}>
                    <Ellipsis {...icon} />
                  </D.IconButton>
                </div>
                <div className="relative flex min-h-80 items-center justify-center rounded-lg border border-line bg-sunken p-6">
                  <div className="max-w-60 text-center">
                    <Waypoints size={40} strokeWidth={1.75} className="mx-auto mb-4 text-fg-3" />
                    <h3 className="text-heading">A place for connections</h3>
                    <p className="mt-2 text-small text-fg-3">
                      Your graph grows as you write. Notes about the same project or person connect automatically.
                    </p>
                  </div>
                </div>
                <D.IdentityBar segments={segments} onSegmentClick={notify} />
                <div className="flex gap-2">
                  <D.Chip variant="project" color="violet">
                    Projects 6
                  </D.Chip>
                  <D.Chip variant="person" leading={<D.Avatar name="Ayşe Kaya" size={20} />}>
                    People 9
                  </D.Chip>
                </div>
                <D.SectionCard title="Related notes" icon={<Link2 size={12} strokeWidth={1.75} />}>
                  <p>Customer interviews · Dec 22</p>
                  <p className="mt-2">Nuvio onboarding review · Dec 19</p>
                </D.SectionCard>
              </div>
            ) : context === 'ask' ? (
              <D.EmptyState compact title="Ask about your notes">
                <p>Explore ideas, find connections, and turn a thought into a next step.</p>
              </D.EmptyState>
            ) : (
              <D.SectionCard title="Linked mentions">
                <p>Nuvio onboarding review</p>
              </D.SectionCard>
            )}
          </D.FolderTabs>
        </RightPanelFrame>
      }
    >
      <div className="mx-auto max-w-180">
        <h1 className="mb-4 text-display">Nuvio pricing sync</h1>
        <D.MetaRow
          items={[
            { icon: <CalendarDays {...icon} />, label: 'Dec 24, 2026' },
            { icon: <Clock3 {...icon} />, label: '10:42' },
            { icon: <Zap {...icon} />, label: 'Quick capture' },
          ]}
        />
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <span className="mr-1 text-small text-fg-3">People</span>
          {people.slice(0, 2).map((person) => (
            <D.Chip key={person.name} variant="person" leading={<D.Avatar {...person} size={20} />}>
              {person.name}
            </D.Chip>
          ))}
          <D.Chip variant="more">+2 more</D.Chip>
        </div>
        <div className="mt-3 flex items-center gap-2">
          <span className="mr-3 text-small text-fg-3">Filed</span>
          <D.Chip color="violet" onClick={notify}>
            Work
          </D.Chip>
          <D.Chip variant="project" color="violet" onClick={notify}>
            Nuvio
          </D.Chip>
          <D.Chip variant="ai">AI</D.Chip>
        </div>
        <D.Divider className="my-5" />
        <D.TabCard
          label="Note sections"
          value={section}
          onValueChange={setSection}
          items={[
            {
              value: 'note',
              label: 'Note',
              content: (
                <div className="p-3 text-body-lg">
                  We aligned on a usage-based pricing tier for Nuvio. Ayşe will draft the proposal by Friday.
                </div>
              ),
            },
            { value: 'summary', label: 'Summary', content: overview },
            {
              value: 'tasks',
              label: (
                <>
                  Tasks <D.Badge>3</D.Badge>
                </>
              ),
              content: (
                <div className="space-y-3 p-3">
                  <D.Checkbox label="Draft the Q1 pricing proposal" />
                  <D.Checkbox label="Schedule customer interviews" />
                  <D.Checkbox label="Review onboarding" />
                </div>
              ),
            },
          ]}
          tools={
            <>
              <D.IconButton label="Find in note" size={28} variant="ghost" onClick={notify}>
                <Search {...icon} />
              </D.IconButton>
              <D.IconButton label="Edit note" size={28} variant="ghost" onClick={() => setSection('note')}>
                <SquarePen {...icon} />
              </D.IconButton>
              <D.IconButton label="Note menu" size={28} variant="ghost" onClick={notify}>
                <Ellipsis {...icon} />
              </D.IconButton>
            </>
          }
        />
      </div>
    </AppFrame>
  );
}
export function GalleryPage() {
  const [state, setState] = useState('default');
  const [resize, setResize] = useState(440);
  return (
    <D.TooltipProvider delayDuration={600} skipDelayDuration={600}>
      <Composition />
      <div className="mx-auto max-w-300 space-y-6 px-8 py-12" data-force-state={state}>
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-title-lg">Basquiat design system</h1>
            <p className="mt-2 text-body text-fg-3">
              Living component reference · scroll for every primitive and state
            </p>
          </div>
          <D.Segmented
            label="Preview interaction state"
            value={state}
            onValueChange={setState}
            items={['default', 'hover', 'pressed', 'focus'].map((value) => ({
              value,
              label: value,
            }))}
          />
        </div>
        <Sample title="ObsidianButton">
          <D.ObsidianButton>Save</D.ObsidianButton>
          <D.ObsidianButton size="lg" icon={<Plus {...icon} />}>
            New note <D.Kbd inverse>⌘N</D.Kbd>
          </D.ObsidianButton>
          <D.ObsidianButton disabled>Disabled</D.ObsidianButton>
          <D.ObsidianButton loading>Saving</D.ObsidianButton>
        </Sample>
        <Sample title="Button">
          {(['secondary', 'subtle', 'ghost', 'danger'] as const).map((variant) => (
            <div key={variant} className="flex gap-2">
              {(['sm', 'md', 'lg'] as const).map((size) => (
                <D.Button key={size} variant={variant} size={size}>
                  {variant} {size}
                </D.Button>
              ))}
              <D.Button variant={variant} disabled>
                Disabled
              </D.Button>
            </div>
          ))}
        </Sample>
        <Sample title="IconButton">
          {(['subtle', 'ghost', 'obsidian', 'outline'] as const).map((variant) => (
            <div key={variant} className="flex gap-2">
              {([36, 32, 28, 22] as const).map((size) => (
                <D.IconButton key={size} variant={variant} size={size} label={variant + ' ' + size}>
                  <Plus {...icon} />
                </D.IconButton>
              ))}
              <D.IconButton variant={variant} label="Unavailable action" disabled>
                <Plus {...icon} />
              </D.IconButton>
            </div>
          ))}
        </Sample>
        <Sample title="Kbd and Tooltip">
          {['⌘', '⌥', '⌃', '⇧', '↵', '⎋', '/'].map((key) => (
            <D.Kbd key={key}>{key}</D.Kbd>
          ))}
          <D.Tooltip content="A helpful hint" shortcut="⌘K">
            <D.Button>Focus or hover</D.Button>
          </D.Tooltip>
        </Sample>
        <Sample title="SearchField">
          <div className="w-64">
            <D.SearchField onClick={() => D.toast({ message: 'Search opens the command palette' })} />
          </div>
        </Sample>
        <Sample title="TextInput">
          <D.TextInput label="Name" placeholder="Name" />
          <D.TextInput label="Name" defaultValue="Ayşe Kaya" />
          <D.TextInput label="Name" error="A name is required" />
          <D.TextInput label="Disabled" disabled defaultValue="Unavailable" />
          <D.TextInput aria-label="Toolbar search" placeholder="Search" pill />
        </Sample>
        <Sample title="TextArea">
          <D.TextArea label="Description" placeholder="What belongs here?" />
          <D.TextArea label="Notes" defaultValue="Bugün Ayşe ile görüştük: İş planı, ğüşıöç" />
          <D.TextArea label="Disabled description" disabled />
        </Sample>
        <Sample title="Chip">
          {(['person', 'category', 'project', 'more', 'filter', 'ai', 'status', 'due'] as const).map((variant) => (
            <D.Chip
              key={variant}
              variant={variant}
              leading={variant === 'person' ? <D.Avatar name="Ayşe Kaya" size={20} /> : undefined}
            >
              {variant}
            </D.Chip>
          ))}
          <D.Chip variant="filter" selected onClick={() => {}}>
            Selected
          </D.Chip>
          <D.Chip variant="due" overdue>
            Overdue
          </D.Chip>
          <D.Chip onRemove={() => D.toast({ message: 'Chip removed' })} removeLabel="Remove Work">
            Work
          </D.Chip>
        </Sample>
        <Sample title="Badge">
          <D.Badge>3</D.Badge>
          <D.Badge variant="subtle">128</D.Badge>
          <D.Badge variant="dot" aria-label="New activity" />
        </Sample>
        <Sample title="Avatar">
          {([16, 20, 24, 32, 40] as const).map((size) => (
            <D.Avatar key={size} name="İpek Şahin" color="tangerine" size={size} />
          ))}
          <D.Avatar name="Ogulcan" size={40} me />
        </Sample>
        <Sample title="AvatarStack">
          <D.AvatarStack people={people} />
        </Sample>
        <Sample title="Divider">
          <D.Divider />
          <span className="text-small">Created</span>
          <D.Divider vertical />
          <span className="text-small">Today</span>
        </Sample>
        <Sample title="Spinner">
          {([14, 16, 20] as const).map((size) => (
            <D.Spinner key={size} size={size} />
          ))}
        </Sample>
        <Sample title="Skeleton">
          <div className="w-64 space-y-3">
            <D.Skeleton />
            <D.Skeleton className="w-3/4" />
            <D.Skeleton className="w-1/2" />
          </div>
        </Sample>
        <Sample title="Shimmer">
          <D.Shimmer>Organizing…</D.Shimmer>
        </Sample>
        <Sample title="Checkbox">
          <D.Checkbox label="Unchecked" />
          <D.Checkbox label="Checked" defaultChecked />
          <D.Checkbox label="Disabled" disabled />
        </Sample>
        <Sample title="Switch">
          <D.Switch label="Auto-organize" defaultChecked />
          <D.Switch label="Launch at login" />
          <D.Switch label="Disabled" disabled />
        </Sample>
        <Sample title="Radio">
          <D.Radio name="choice" label="Newest" defaultChecked />
          <D.Radio name="choice" label="Oldest" />
          <D.Radio label="Disabled" disabled />
        </Sample>
        <Sample title="ResizeHandle">
          <div className="relative ml-4 h-16 border border-line bg-subtle p-4" style={{ width: resize }}>
            <D.ResizeHandle value={resize} onValueChange={setResize} />
            <span className="font-mono text-mono-label">{resize}px · drag, arrow keys, double-click to reset</span>
          </div>
        </Sample>
        <Sample title="SegmentedTabs">
          <D.SegmentedTabs
            label="Sample tabs"
            items={[
              { value: 'one', label: 'Note', content: 'Your original note' },
              { value: 'two', label: 'Summary', content: 'A useful summary' },
              { value: 'three', label: 'Unavailable', disabled: true },
            ]}
          />
        </Sample>
        <Sample title="TabCard">
          <D.TabCard
            label="Card tabs"
            items={[
              {
                value: 'one',
                label: 'Note',
                content: <p className="p-4 text-body">Nested content with room to breathe.</p>,
              },
              {
                value: 'two',
                label: 'Summary',
                content: <D.SectionCard title="Summary">A quiet content well.</D.SectionCard>,
              },
            ]}
          />
        </Sample>
        <Sample title="FolderTabs">
          <div className="w-100">
            <D.FolderTabs
              label="Context tabs"
              items={[
                {
                  value: 'graph',
                  label: 'Graph',
                  icon: <Waypoints {...icon} />,
                  content: 'Graph context',
                },
                {
                  value: 'ask',
                  label: 'Ask AI',
                  icon: <Sparkles {...icon} />,
                  content: 'Ask context',
                },
                {
                  value: 'links',
                  label: 'Links',
                  icon: <Link2 {...icon} />,
                  content: 'Linked notes',
                },
              ]}
            />
          </div>
        </Sample>
        <Sample title="Segmented">
          <D.Segmented
            label="View mode"
            items={[
              { value: 'board', label: 'Board' },
              { value: 'list', label: 'List' },
            ]}
          />
        </Sample>
        <Sample title="SectionCard">
          <div className="w-full space-y-3">
            <D.SectionCard title="Expanded" meta="Updated 2m ago">
              A section with an ink-dot header and subtle body fill.
            </D.SectionCard>
            <D.SectionCard title="Collapsed" defaultOpen={false}>
              Hidden until opened.
            </D.SectionCard>
            <D.SectionCard title="Long content" clamp>
              <p>{'A clear idea deserves room to breathe. '.repeat(50)}</p>
            </D.SectionCard>
          </div>
        </Sample>
        <Sample title="Menu">
          <D.Menu trigger={<D.Button>Open menu</D.Button>}>
            <D.MenuLabel>Note actions</D.MenuLabel>
            <D.MenuItem onSelect={() => D.toast({ message: 'Note pinned' })}>Pin note</D.MenuItem>
            <D.MenuSeparator />
            <D.MenuItem
              destructive
              onSelect={() =>
                D.toast({
                  message: 'Note moved to trash',
                  action: {
                    label: 'Undo',
                    onAction: () => D.toast({ message: 'Note restored', tone: 'success' }),
                  },
                })
              }
            >
              Move to trash
            </D.MenuItem>
            <D.MenuItem disabled>Unavailable</D.MenuItem>
          </D.Menu>
          <D.Menu
            searchable
            trigger={<D.Button>Search categories</D.Button>}
            items={[
              { value: 'work', label: 'Work' },
              { value: 'personal', label: 'Personal' },
              { value: 'ideas', label: 'Ideas' },
            ]}
            onSelect={(value) => D.toast({ message: 'Selected ' + value })}
            onCreate={(query) => D.toast({ message: 'Created ' + query })}
          />
        </Sample>
        <Sample title="Popover">
          <D.Popover trigger={<D.Button>Open popover</D.Button>} label="Project details">
            <div className="p-3">
              <h3 className="text-heading">Nuvio</h3>
              <p className="text-body text-fg-2">32 notes · Updated today</p>
            </div>
          </D.Popover>
        </Sample>
        <Sample title="Dialog">
          <D.Dialog
            trigger={<D.Button>Open dialog</D.Button>}
            title="Create a project"
            description="Keep related notes and tasks together."
            footer={
              <D.ObsidianButton onClick={() => D.toast({ message: 'Project created', tone: 'success' })}>
                Create project
              </D.ObsidianButton>
            }
          >
            <D.TextInput label="Project name" placeholder="Project name" />
          </D.Dialog>
          <D.Dialog
            size="lg"
            trigger={<D.Button>Large dialog</D.Button>}
            title="Project details"
            description="A wider surface for structured content."
          >
            <D.TextArea label="Description" />
          </D.Dialog>
        </Sample>
        <Sample title="Toaster">
          {(['success', 'warning', 'neutral'] as const).map((tone) => (
            <D.Button
              key={tone}
              onClick={() =>
                D.toast({
                  message:
                    tone === 'success'
                      ? 'Changes saved'
                      : tone === 'warning'
                        ? 'AI will catch up when you are back'
                        : 'Note moved to trash',
                  tone,
                  action:
                    tone === 'neutral'
                      ? { label: 'Undo', onAction: () => D.toast({ message: 'Note restored' }) }
                      : undefined,
                })
              }
            >
              {tone} toast
            </D.Button>
          ))}
        </Sample>
        <Sample title="Banner">
          <D.Banner action={<D.Button size="sm">Open settings</D.Button>}>
            Add an Anthropic API key to turn on AI organizing and Ask AI.
          </D.Banner>
          <D.Banner tone="neutral">You're offline. Notes save locally; AI will catch up when you're back.</D.Banner>
          <D.Banner tone="danger" action={<D.Button size="sm">Retry</D.Button>}>
            Couldn't complete this request.
          </D.Banner>
        </Sample>
        <Sample title="EmptyState">
          <D.EmptyState
            title="Nothing captured yet"
            action={<D.ObsidianButton>New note</D.ObsidianButton>}
            hint={<D.Kbd>⌃⌥N</D.Kbd>}
          >
            Press ⌃⌥N anywhere on your Mac to write or dictate a note. Basquiat files it for you.
          </D.EmptyState>
          <D.EmptyState compact title="Nothing matches these filters" action={<D.Button>Clear filters</D.Button>} />
        </Sample>
        <Sample title="IdentityBar">
          <D.IdentityBar segments={segments} onSegmentClick={(key) => D.toast({ message: 'Filter: ' + key })} />
        </Sample>
        <Sample title="StatusDot">
          {(['todo', 'in_progress', 'blocked', 'done'] as const).map((status) => (
            <D.Chip key={status} variant="status" status={status}>
              {status.replace('_', ' ')}
            </D.Chip>
          ))}
        </Sample>
        <Sample title="MetaRow">
          <D.MetaRow
            items={[
              { icon: <CalendarDays {...icon} />, label: 'Dec 24, 2026' },
              { icon: <FolderKanban {...icon} />, label: 'Nuvio' },
            ]}
          />
        </Sample>
        <Sample title="ActivityBar">
          <div className="w-full">
            <D.ActivityBar />
          </div>
        </Sample>
        <Sample title="Typography and Turkish coverage">
          <div className="space-y-3">
            {[
              'text-display',
              'text-title-lg',
              'text-title',
              'text-heading',
              'text-body-lg',
              'text-body',
              'text-label',
              'text-small',
              'text-caption',
              'text-mono-label font-mono',
              'text-mono-num font-mono',
            ].map((style) => (
              <p key={style} className={style} lang="tr">
                Bugün Ayşe ile görüştük: İş planı, ğüşıöç
              </p>
            ))}
          </div>
        </Sample>
      </div>
      <D.Toaster />
    </D.TooltipProvider>
  );
}
