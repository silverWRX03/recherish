import { Component, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
  /** It broke: whoever has it here says so, and where to go on. */
  onBreak: (err: unknown) => void;
  /** What stands there from then on. */
  instead?: ReactNode;
}

/**
 * What breaks while it is being drawn empties the whole window: React takes everything away then. Here only what is
 * in it goes, and there is somewhere to go on from.
 */
export class Unbroken extends Component<Props, { broken: boolean }> {
  override state = { broken: false };

  static getDerivedStateFromError() {
    return { broken: true };
  }

  override componentDidCatch(err: unknown) {
    this.props.onBreak(err);
  }

  override render() {
    return this.state.broken ? (this.props.instead ?? null) : this.props.children;
  }
}
