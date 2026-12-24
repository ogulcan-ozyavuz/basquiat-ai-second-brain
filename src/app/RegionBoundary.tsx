import { Component, type ReactNode } from 'react';
import { Button } from '../design';
export class RegionBoundary extends Component<{ name: string; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (
      <div role="alert" className="p-6 text-body text-fg-2">
        <p>Could not display {this.props.name}.</p>
        <Button className="mt-3" onClick={() => this.setState({ failed: false })}>
          Try again
        </Button>
      </div>
    ) : (
      this.props.children
    );
  }
}
