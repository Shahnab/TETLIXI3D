import { Component, ErrorInfo, ReactNode } from 'react';

interface AppErrorBoundaryProps {
  children: ReactNode;
}

interface AppErrorBoundaryState {
  hasError: boolean;
}

/**
 * Prevents any unexpected runtime error from leaving users on a blank screen.
 * Displays an heirloom mahogany recovery card with one-tap retry.
 */
export class AppErrorBoundary extends Component<AppErrorBoundaryProps, AppErrorBoundaryState> {
  public state: AppErrorBoundaryState = { hasError: false };

  public static getDerivedStateFromError(): AppErrorBoundaryState {
    return { hasError: true };
  }

  public componentDidCatch(_error: Error, _info: ErrorInfo) {
    // Error is contained cleanly so the recovery UI remains interactive
  }

  private handleRetry = () => {
    this.setState({ hasError: false });
  };

  public render() {
    if (this.state.hasError) {
      return (
        <div className="fixed inset-0 flex items-center justify-center bg-[#260E0D] p-6 text-[#F6E6C2]">
          <div className="max-w-sm rounded-2xl border border-[#E5C17B]/30 bg-[#2E0B0E] p-6 text-center shadow-[0_18px_48px_rgba(8,2,2,0.78)]">
            <h2 className="font-display text-xl font-bold text-[#F9E19F]">
              Tết Lì Xì Card Interrupted
            </h2>
            <p className="mt-2 text-sm text-[#EED9AE]/85">
              Something interrupted the 3D display. Tap below to restore your card.
            </p>
            <button
              type="button"
              onClick={this.handleRetry}
              className="mt-4 inline-flex cursor-pointer items-center justify-center rounded-xl bg-gradient-to-b from-[#EAC575] to-[#C8963E] px-5 py-2.5 text-xs font-semibold tracking-[0.04em] text-[#28080A] shadow-md transition-all hover:brightness-105 active:scale-[0.98]"
            >
              Reload Card
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
