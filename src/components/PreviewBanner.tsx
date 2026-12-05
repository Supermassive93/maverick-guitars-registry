export default function PreviewBanner() {
  return (
    <div style={{
      position: 'fixed', bottom: '16px', left: '50%', transform: 'translateX(-50%)',
      zIndex: 1000, pointerEvents: 'none',
      background: 'rgba(200,169,110,0.95)', color: '#000',
      fontFamily: 'var(--font-dm-mono)', fontSize: '11px', letterSpacing: '1px',
      padding: '8px 16px', textTransform: 'uppercase', boxShadow: '0 2px 12px rgba(0,0,0,0.5)',
    }}>
      Admin preview — this page is switched off for the public
    </div>
  )
}
