import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || "Une erreur inattendue s'est produite.",
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[var(--bg-canvas)] text-[var(--text-primary)] p-6">
          <div className="max-w-md w-full bg-[var(--bg-surface)] border border-[var(--border-hairline)] p-8">
            <h1 className="font-display text-3xl font-semibold text-[var(--text-primary)]">
              Une interruption est survenue
            </h1>
            <p className="mt-3 text-sm text-[var(--text-secondary)] leading-relaxed">
              MOIBAKO CORAN a rencontré un problème technique lors de l’affichage. Vos données locales et hors connexion restent préservées.
            </p>
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, message: '' });
                window.location.reload();
              }}
              className="mt-6 px-5 py-2.5 bg-[var(--brand-emerald)] text-white text-sm font-medium hover:bg-[var(--brand-emerald-hover)] transition-colors cursor-pointer"
            >
              Recharger l’application
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
