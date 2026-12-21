import React from 'react';

interface AppErrorBoundaryProps {
  children: React.ReactNode;
}

interface AppErrorBoundaryState {
  hasError: boolean;
}

export class AppErrorBoundary extends React.Component<AppErrorBoundaryProps, AppErrorBoundaryState> {
  state: AppErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): AppErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    // Keep diagnostics available without exposing implementation details to customers.
    console.error('[SARINE] An unexpected UI error was contained:', error, info.componentStack);
  }

  render() {
    if (this.state.hasError) {
      return (
        <main
          role="alert"
          aria-live="assertive"
          className="flex min-h-[70vh] items-center justify-center bg-white px-6 py-16 text-center text-[#2B1A33]"
        >
          <div className="w-full max-w-lg">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#8A6B3F]">
              SARINE · Recovery
            </p>
            <h1 className="mt-4 font-serif text-3xl font-normal">
              This page needs to be refreshed
            </h1>
            <p className="mt-3 text-sm leading-6 text-[#5A4F5E]">
              Something unexpected interrupted this page. Your saved account and shopping data have not been intentionally changed.
              Please reload and try again.
            </p>
            <div className="mt-7 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="inline-flex min-h-11 items-center justify-center bg-[#4A1D5C] px-6 py-3 text-xs font-semibold uppercase tracking-wider text-white"
              >
                Reload page
              </button>
              <a
                href="/"
                className="inline-flex min-h-11 items-center justify-center border border-[#E7DCEB] px-6 py-3 text-xs font-semibold uppercase tracking-wider text-[#2B1A33]"
              >
                Return to home
              </a>
            </div>
          </div>
        </main>
      );
    }

    return this.props.children;
  }
}
