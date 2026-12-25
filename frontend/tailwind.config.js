/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        bodi: {
          bg: '#050507',
          bg2: '#08080c',
          panel: '#0c0c11',
          panel2: '#121218',
          panel3: '#17171f',
          border: '#23232e',
          line: 'rgba(255,255,255,0.07)',
          accent: '#ff2d3f',
          accent2: '#ff5a68',
          crimson: '#b30d1e',
          deep: '#5c0710',
          muted: '#8f8f9c',
          dim: '#646470',
          silver: '#c9ced8',
          silver2: '#8d939f',
          danger: '#ff5a68',
          warn: '#f5b544',
          success: '#3ddc97',
          info: '#63b3ff',
        },
      },
      fontFamily: {
        sans: ['Inter', 'SF Pro Display', 'Segoe UI', 'system-ui', '-apple-system', 'Roboto', 'sans-serif'],
        display: ['Sora', 'Inter', 'SF Pro Display', 'Segoe UI', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'SFMono-Regular', 'Fira Code', 'ui-monospace', 'Menlo', 'Consolas', 'monospace'],
      },
      boxShadow: {
        glow: '0 0 0 1px rgba(255,45,63,0.16), 0 18px 50px -18px rgba(0,0,0,0.9)',
        'glow-red': '0 0 30px -6px rgba(255,45,63,0.45)',
        'glow-soft': '0 0 50px -12px rgba(255,45,63,0.35)',
        card: '0 1px 0 rgba(255,255,255,0.04) inset, 0 24px 60px -32px rgba(0,0,0,0.9)',
        metal: '0 1px 0 rgba(255,255,255,0.35) inset, 0 -1px 0 rgba(0,0,0,0.6) inset',
      },
      backgroundImage: {
        'bodi-grid': "linear-gradient(rgba(255,255,255,0.035) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.035) 1px, transparent 1px)",
        'bodi-radial': 'radial-gradient(60% 60% at 50% 0%, rgba(255,45,63,0.16) 0%, rgba(5,5,7,0) 70%)',
        'metal-sheen': 'linear-gradient(135deg, #ffffff 0%, #e8ebf1 18%, #b7bdc8 38%, #7d838f 52%, #d6dae2 70%, #9aa0ab 86%, #f2f4f8 100%)',
      },
      backgroundSize: {
        grid: '46px 46px',
      },
      borderRadius: {
        '4xl': '2rem',
      },
      keyframes: {
        sweep: {
          '0%': { transform: 'translateX(-160%) rotate(12deg)', opacity: '0' },
          '12%': { opacity: '0.9' },
          '55%': { opacity: '0.55' },
          '100%': { transform: 'translateX(220%) rotate(12deg)', opacity: '0' },
        },
        float: {
          '0%,100%': { transform: 'translateY(0)' },
          '50%': { transform: 'translateY(-8px)' },
        },
        pulseGlow: {
          '0%,100%': { opacity: '0.45', transform: 'scale(1)' },
          '50%': { opacity: '0.8', transform: 'scale(1.04)' },
        },
        shimmer: {
          '0%': { backgroundPosition: '-200% 0' },
          '100%': { backgroundPosition: '200% 0' },
        },
        fadeUp: {
          '0%': { opacity: '0', transform: 'translateY(14px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        pageIn: {
          '0%': { opacity: '0', transform: 'translateY(10px) scale(0.995)' },
          '100%': { opacity: '1', transform: 'translateY(0) scale(1)' },
        },
        spinSlow: {
          to: { transform: 'rotate(360deg)' },
        },
        scan: {
          '0%': { transform: 'translateY(-100%)' },
          '100%': { transform: 'translateY(500%)' },
        },
        bar: {
          '0%': { transform: 'translateX(-100%)' },
          '100%': { transform: 'translateX(300%)' },
        },
      },
      animation: {
        sweep: 'sweep 4.8s cubic-bezier(.4,0,.2,1) infinite',
        float: 'float 7s ease-in-out infinite',
        'pulse-glow': 'pulseGlow 6s ease-in-out infinite',
        shimmer: 'shimmer 2.2s linear infinite',
        'fade-up': 'fadeUp .5s cubic-bezier(.2,.7,.2,1) both',
        'page-in': 'pageIn .38s cubic-bezier(.2,.7,.2,1) both',
        'spin-slow': 'spinSlow 9s linear infinite',
        scan: 'scan 5s linear infinite',
        bar: 'bar 1.4s ease-in-out infinite',
      },
      transitionTimingFunction: {
        premium: 'cubic-bezier(.2,.7,.2,1)',
      },
    },
  },
  plugins: [],
}
