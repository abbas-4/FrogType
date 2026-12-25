import { Component, type ReactNode } from 'react';
import { Button, Notice } from './ui';

/** Keeps the header and footer when a page can't load (offline, or its files were replaced by a new release) or crashes. */
export class LoadError extends Component<{ path: string; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidUpdate(prev: { path: string }) {
    if (this.state.failed && prev.path !== this.props.path) this.setState({ failed: false });
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main id="main" className="flex-1 space-y-4 pb-12">
        <Notice tone="warn">This page could not be loaded. Check your connection, then reload to get the latest version.</Notice>
        <Button onClick={() => window.location.reload()}>Reload</Button>
      </main>
    );
  }
}
