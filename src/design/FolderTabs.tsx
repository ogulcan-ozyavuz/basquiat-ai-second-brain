import { SegmentedTabs, type SegmentedTabsProps } from './SegmentedTabs';
export function FolderTabs(props: Omit<SegmentedTabsProps, 'appearance'>) {
  return <SegmentedTabs {...props} appearance="folder" />;
}
