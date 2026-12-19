import { Component, html } from '../utils/vdom.js';
import { setStatus } from '../utils/ui.js';

/**
 * F27.13: Keep a failed panel isolated from the canvas and the rest of the
 * editor. Resetting the key remounts the panel-local state.
 */
export class PanelErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null, retryKey: 0 };
  }

  componentDidCatch(error) {
    this.setState({ error });
    setStatus(`${this.props.name || 'Panel'} failed to render.`);
    console.error(`[PanelErrorBoundary] ${this.props.name || 'Panel'}`, error);
  }

  retry = () => this.setState(state => ({ error: null, retryKey: state.retryKey + 1 }));

  render() {
    if (this.state.error) {
      return html`
        <div role="alert" style="padding:16px;color:var(--text-dim);font-size:12px;">
          <strong>${this.props.name || 'Panel'} unavailable</strong>
          <div style="margin:8px 0;">${this.state.error.message || 'Unexpected panel error.'}</div>
          <button class="small-btn accent" onClick=${this.retry}>Retry</button>
        </div>
      `;
    }
    return html`<div key=${this.state.retryKey} style="display:contents;">${this.props.children}</div>`;
  }
}
