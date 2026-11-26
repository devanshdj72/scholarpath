import React from 'react';

/** Catches render errors in a page so one broken view never blanks the whole app. */
export const ErrorBoundary: any = class extends (React as any).Component {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  componentDidUpdate(prev: any) { if (prev.resetKey !== (this as any).props.resetKey && this.state.error) this.setState({ error: null }); }
  render() {
    const self = this as any;
    if (this.state.error) return <div className="card"><h3>Something went wrong on this page</h3><p className="muted">{String(this.state.error.message)}</p><p className="muted small">Your data is safe. Try another page or reload.</p><button className="btn btn-secondary" onClick={() => location.reload()}>Reload</button></div>;
    return self.props.children;
  }
};
