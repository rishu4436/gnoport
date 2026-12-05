export function Mark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <path d="M8 12 H34 V52 H8 Z" fill="none" stroke="#F4F7FA" strokeWidth="3" />
      <path d="M22 12 H48 V52 H22 Z" fill="none" stroke="#39E8B4" strokeWidth="3" />
      <path d="M30 32 H52" stroke="#39E8B4" strokeWidth="3" />
      <path d="M46 26 L54 32 L46 38" fill="none" stroke="#39E8B4" strokeWidth="3" />
    </svg>
  );
}
