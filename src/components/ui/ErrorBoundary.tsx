import React from 'react';
import { Button } from './Button';

interface ErrorBoundaryProps {
  children: React.ReactNode;
  label?: string;
  onReset?: () => void;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error.message || 'Unexpected rendering error',
    };
  }

  private handleRecover = () => {
    this.setState({ hasError: false, errorMessage: '' });
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="h-full w-full flex items-center justify-center bg-[var(--bg-base)] p-6">
          <div className="max-w-md w-full bg-[var(--bg-surface)] border border-[var(--border-mid)] rounded-[var(--radius-lg)] p-6 space-y-4">
            <div className="text-[11px] font-mono-tech uppercase tracking-wider text-[var(--status-failed)]">
              {this.props.label ?? 'Studio Error Boundary'}
            </div>
            <h1 className="text-[18px] font-semibold text-[var(--text-primary)]">
              View failed to render
            </h1>
            <p className="text-[12px] text-[var(--text-secondary)] leading-relaxed">
              {this.state.errorMessage}
            </p>
            <div className="flex items-center gap-2 pt-2">
              <Button variant="primary" size="sm" onClick={this.handleRecover}>
                Reload view
              </Button>
              {this.props.onReset && (
                <Button variant="secondary" size="sm" onClick={this.props.onReset}>
                  Reset demo data
                </Button>
              )}
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
