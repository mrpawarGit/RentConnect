import { Component } from 'react';
import { AlertTriangle } from 'lucide-react';

export default class ErrorBoundary extends Component {
  state = { error: null };
  static getDerivedStateFromError(error) {
    return { error };
  }
  componentDidCatch(error) {
    console.error('UI error:', error.message);
  }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="grid min-h-screen place-items-center bg-slate-50 p-6">
        <div className="card max-w-md p-10 text-center">
          <span className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-2xl bg-rose-50 text-rose-500">
            <AlertTriangle className="h-7 w-7" />
          </span>
          <h1 className="text-xl font-bold">Something went wrong</h1>
          <p className="mt-1 text-sm text-slate-500">An unexpected error occurred. Reloading usually fixes it.</p>
          <button
            className="mt-6 rounded-xl bg-brand-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-700"
            onClick={() => window.location.assign('/app')}
          >
            Reload the app
          </button>
        </div>
      </div>
    );
  }
}
