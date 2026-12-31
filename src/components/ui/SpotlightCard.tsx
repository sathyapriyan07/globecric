import { useRef } from 'react';
import type { CSSProperties, FocusEvent, HTMLAttributes, PointerEvent } from 'react';
import type { Theme } from '../../context/ThemeContext';
import './SpotlightCard.css';

type SpotlightShape = 'circle' | 'beam';

interface SpotlightCardProps extends Omit<
  HTMLAttributes<HTMLDivElement>,
  'onBlur' | 'onFocus' | 'onPointerLeave' | 'onPointerMove'
> {
  borderGlow?: number;
  intensity?: number;
  shape?: SpotlightShape;
  spotlightColor?: string;
  spotlightSize?: number;
  theme: Theme;
}

const PALETTE = {
  dark: {
    border: 'rgba(255, 255, 255, 0.1)',
    color: '#a9d8fa',
    edge: 1,
    fill: 1,
    shadow: 'none',
    surface: 'var(--card)',
  },
  light: {
    border: 'rgba(24, 24, 27, 0.12)',
    color: '#1769aa',
    edge: 0.7,
    fill: 0.28,
    shadow: '0 1px 2px rgba(24, 24, 27, 0.04)',
    surface: 'var(--card)',
  },
} satisfies Record<Theme, {
  border: string;
  color: string;
  edge: number;
  fill: number;
  shadow: string;
  surface: string;
}>;

function clamp(value: number): number {
  return Math.min(1, Math.max(0, value));
}

export function SpotlightCard({
  borderGlow = 0.6,
  children,
  className = '',
  intensity = 0.15,
  shape = 'circle',
  spotlightColor,
  spotlightSize = 240,
  style,
  theme,
  ...rest
}: SpotlightCardProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const palette = PALETTE[theme];
  const color = spotlightColor ?? palette.color;
  const size = Math.max(20, spotlightSize);

  function paint(x: number, y: number) {
    const root = rootRef.current;
    if (!root) return;

    const shapePosition = shape === 'beam'
      ? `ellipse ${(size * 0.55).toFixed(1)}px ${Math.max(size * 0.6, y + size * 0.55).toFixed(1)}px at ${x.toFixed(1)}px 0px`
      : `circle ${size.toFixed(1)}px at ${x.toFixed(1)}px ${y.toFixed(1)}px`;
    const edgePosition = shape === 'beam'
      ? `ellipse ${(size * 0.33).toFixed(1)}px ${Math.max(size * 0.4, y + size * 0.33).toFixed(1)}px at ${x.toFixed(1)}px 0px`
      : `circle ${(size * 0.6).toFixed(1)}px at ${x.toFixed(1)}px ${y.toFixed(1)}px`;
    const fillAlpha = `${(clamp(intensity) * palette.fill * 100).toFixed(2)}%`;
    const edgeAlpha = `${(clamp(borderGlow) * palette.edge * 100).toFixed(2)}%`;

    root.style.setProperty(
      '--spotlight-fill',
      `radial-gradient(${shapePosition}, color-mix(in srgb, ${color} ${fillAlpha}, transparent), transparent 78%)`
    );
    root.style.setProperty(
      '--spotlight-edge-fill',
      `radial-gradient(${edgePosition}, color-mix(in srgb, ${color} ${edgeAlpha}, transparent), transparent 72%)`
    );
    root.dataset.active = 'true';
  }

  function handlePointerMove(event: PointerEvent<HTMLDivElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    paint(event.clientX - rect.left, event.clientY - rect.top);
  }

  function handlePointerLeave(event: PointerEvent<HTMLDivElement>) {
    if (event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget)) return;
    delete event.currentTarget.dataset.active;
  }

  function handleFocus(event: FocusEvent<HTMLDivElement>) {
    const rootBounds = event.currentTarget.getBoundingClientRect();
    const targetBounds = event.target instanceof Element
      ? event.target.getBoundingClientRect()
      : rootBounds;
    paint(
      targetBounds.left + targetBounds.width / 2 - rootBounds.left,
      targetBounds.top + targetBounds.height / 2 - rootBounds.top
    );
  }

  function handleBlur(event: FocusEvent<HTMLDivElement>) {
    if (event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget)) return;
    delete event.currentTarget.dataset.active;
  }

  const cardStyle = {
    '--spotlight-surface': palette.surface,
    '--spotlight-border': palette.border,
    '--spotlight-shadow': palette.shadow,
    ...style,
  } as CSSProperties;

  return (
    <div
      {...rest}
      ref={rootRef}
      className={`spotlight-card${className ? ` ${className}` : ''}`}
      style={cardStyle}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      onFocusCapture={handleFocus}
      onBlurCapture={handleBlur}
    >
      <div className="spotlight-card__content">{children}</div>
      <span className="spotlight-card__light" aria-hidden="true" />
      <span className="spotlight-card__border" aria-hidden="true" />
      <span className="spotlight-card__edge" aria-hidden="true" />
    </div>
  );
}
