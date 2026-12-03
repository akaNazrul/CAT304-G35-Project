import { Component } from 'react';
import { Link } from 'react-router-dom';

export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { failed: false };
  }

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (this.state.failed) {
      return (
        <main className="error-boundary">
          <span className="eyebrow">Unexpected error</span>
          <h1>We could not load this page</h1>
          <p>Refresh the page or return to the sample dashboard.</p>
          <Link className="nb-button nb-button--primary" to="/">Back to home</Link>
        </main>
      );
    }
    return this.props.children;
  }
}
