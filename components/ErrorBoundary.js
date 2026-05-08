'use client';

import { Component } from 'react';

export class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, info) {
    console.error('[ErrorBoundary]', error, info);
  }

  reset = () => this.setState({ hasError: false, error: null });

  render() {
    if (this.state.hasError) {
      return (
        <div style={{ padding: 40, color: '#ef4444', background: '#0a0a0f', minHeight: '100vh', fontFamily: 'system-ui, sans-serif' }}>
          <h1 style={{ marginBottom: 12 }}>Something went wrong</h1>
          <pre style={{ color: '#71717a', whiteSpace: 'pre-wrap' }}>{this.state.error?.message || String(this.state.error)}</pre>
          <button
            onClick={this.reset}
            style={{ marginTop: 20, padding: '8px 16px', background: '#6366f1', color: 'white', border: 'none', borderRadius: 6, cursor: 'pointer' }}
          >
            Try Again
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
