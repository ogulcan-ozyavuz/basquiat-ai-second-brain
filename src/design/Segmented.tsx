import { SegmentedTabs, type SegmentedTabsProps } from './SegmentedTabs';
export function Segmented(props: Omit<SegmentedTabsProps, 'appearance'>) {
  return <SegmentedTabs {...props} appearance="segmented" />;
}
