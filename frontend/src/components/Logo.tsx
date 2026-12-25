import React, { useId } from 'react'

type MarkProps = {
  size?: number | string
  className?: string
  animated?: boolean
  tile?: boolean
  fast?: boolean
}

/**
 * Original BODI HOSTING mark.
 * A sculpted metallic "B" rising out of a cloud silhouette, with a server
 * rack stack and red status LEDs. Drawn entirely in SVG so it stays crisp
 * from favicon size to hero size.
 */
export function LogoMark({ size = 40, className = '', animated = true, tile = true, fast = false }: MarkProps) {
  const rawId = useId()
  const uid = rawId.replace(/[^a-zA-Z0-9_-]/g, '')
  const px = typeof size === 'number' ? `${size}px` : size

  return (
    <span
      className={`logo-mark ${className}`}
      style={{ width: px, height: px, borderRadius: tile ? undefined : '0.2em', background: tile ? undefined : 'transparent' }}
      aria-hidden="true"
    >
      <svg viewBox="0 0 64 64" role="img" aria-label="BODI HOSTING">
        <defs>
          <linearGradient id={`${uid}-metal`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="16%" stopColor="#eef1f6" />
            <stop offset="34%" stopColor="#bcc2cc" />
            <stop offset="50%" stopColor="#7f8590" />
            <stop offset="64%" stopColor="#d9dde5" />
            <stop offset="82%" stopColor="#969ca7" />
            <stop offset="100%" stopColor="#f6f8fb" />
          </linearGradient>
          <linearGradient id={`${uid}-metal-soft`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#e8ebf1" />
            <stop offset="45%" stopColor="#a7adb8" />
            <stop offset="100%" stopColor="#dfe3ea" />
          </linearGradient>
          <linearGradient id={`${uid}-red`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#ff7a86" />
            <stop offset="42%" stopColor="#ff2d3f" />
            <stop offset="100%" stopColor="#9c0a18" />
          </linearGradient>
          <linearGradient id={`${uid}-bg`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#17171f" />
            <stop offset="48%" stopColor="#0b0b10" />
            <stop offset="100%" stopColor="#07070a" />
          </linearGradient>
          <linearGradient id={`${uid}-edge`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.55" />
            <stop offset="40%" stopColor="#8d939f" stopOpacity="0.2" />
            <stop offset="100%" stopColor="#ffffff" stopOpacity="0.08" />
          </linearGradient>
          <radialGradient id={`${uid}-redglow`} cx="0.5" cy="0.5" r="0.5">
            <stop offset="0%" stopColor="#ff2d3f" stopOpacity="0.55" />
            <stop offset="100%" stopColor="#ff2d3f" stopOpacity="0" />
          </radialGradient>
        </defs>

        {tile && (
          <>
            <rect x="1.25" y="1.25" width="61.5" height="61.5" rx="15.5" fill={`url(#${uid}-bg)`} />
            <rect x="1.25" y="1.25" width="61.5" height="61.5" rx="15.5" fill="none" stroke={`url(#${uid}-edge)`} strokeWidth="1" />
            <ellipse cx="20" cy="52" rx="17" ry="12" fill={`url(#${uid}-redglow)`} opacity="0.7" />
          </>
        )}

        {/* Cloud silhouette */}
        <path
          d="M13.5 25.8c-4.2 0-7.6-3.3-7.6-7.4 0-3.8 3-6.9 6.8-7.3C13.7 7.1 18 3.8 23 3.8c4.4 0 8.2 2.6 9.9 6.3 1-.6 2.1-.9 3.3-.9 3.5 0 6.3 2.7 6.3 6 0 .9-.2 1.7-.6 2.5 2.4 1 4 3.3 4 6 0 1.8-.8 3.4-2.1 4.5"
          fill={`url(#${uid}-metal-soft)`}
          fillOpacity="0.07"
          stroke={`url(#${uid}-metal-soft)`}
          strokeOpacity="0.55"
          strokeWidth="1.5"
          strokeLinecap="round"
        />

        {/* Metallic B */}
        <path
          d="M19 14v36 M19 14h9.5a8.2 8.2 0 0 1 0 16.4H19 M19 30.4h11.5a8.8 8.8 0 0 1 0 17.6H19"
          fill="none"
          stroke={`url(#${uid}-metal)`}
          strokeWidth="6.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Inner light catch on the B */}
        <path
          d="M20.2 16.4v31.2 M21.8 16.4h6.6a5.9 5.9 0 0 1 0 11.8H21.8 M21.8 32.8h8.6a6.1 6.1 0 0 1 0 12.2H21.8"
          fill="none"
          stroke="#ffffff"
          strokeOpacity="0.24"
          strokeWidth="1"
          strokeLinecap="round"
        />

        {/* Server rack stack */}
        <g>
          {[27.2, 35.2, 43.2].map((y, i) => (
            <g key={y}>
              <rect x="45.2" y={y} width="10.8" height="6.2" rx="1.7" fill={`url(#${uid}-metal-soft)`} opacity={i === 1 ? '0.95' : '0.78'} />
              <rect x="45.2" y={y} width="10.8" height="6.2" rx="1.7" fill="none" stroke="#050507" strokeOpacity="0.45" strokeWidth="0.7" />
              <circle cx="47.7" cy={y + 3.1} r="1.05" fill={`url(#${uid}-red)`} />
              <rect x="50.4" y={y + 2.4} width="4" height="1.2" rx="0.6" fill="#050507" opacity="0.55" />
            </g>
          ))}
        </g>

        {/* Red base accent */}
        <rect x="18" y="52.4" width="12" height="1.5" rx="0.75" fill={`url(#${uid}-red)`} opacity="0.85" />
      </svg>
      {animated && <span className={`logo-sweep ${fast ? 'logo-sweep-fast' : ''}`} />}
    </span>
  )
}

type LogoProps = {
  size?: number
  animated?: boolean
  className?: string
  layout?: 'horizontal' | 'stacked'
  tagline?: string | null
  dark?: boolean
}

export function Logo({ size = 40, animated = true, className = '', layout = 'horizontal', tagline = null, dark = true }: LogoProps) {
  return (
    <span className={`inline-flex items-center gap-3 ${className}`} dir="ltr">
      <LogoMark size={size} animated={animated} />
      <span className={`flex flex-col ${layout === 'horizontal' ? 'leading-none' : 'leading-none'}`}>
        <span
          className={`font-display font-extrabold tracking-[0.14em] ${dark ? 'text-white' : 'text-[#0a0a0d]'}`}
          style={{ fontSize: size * 0.42 }}
        >
          BODI
        </span>
        <span
          className="mt-[0.18em] flex items-center gap-[0.45em] font-semibold tracking-[0.34em] text-bodi-silver2"
          style={{ fontSize: size * 0.215 }}
        >
          <span className="inline-block h-px w-[1.2em] bg-gradient-to-r from-bodi-accent to-transparent" />
          HOSTING
        </span>
        {tagline && (
          <span className="mt-1 text-[10px] tracking-[0.18em] uppercase text-bodi-muted/80">{tagline}</span>
        )}
      </span>
    </span>
  )
}

/** Compact mark used inside loading screens. */
export function LogoLoader({ label = 'Loading' }: { label?: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-5 py-16">
      <div className="relative">
        <div className="absolute -inset-6 rounded-full bg-bodi-accent/10 blur-2xl" />
        <LogoMark size={58} fast />
      </div>
      <div className="loader-bar" />
      <span className="text-[11px] uppercase tracking-[0.28em] text-bodi-muted">{label}</span>
    </div>
  )
}
