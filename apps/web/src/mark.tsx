export function Mark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <rect x="6" y="10" width="28" height="44" fill="none" stroke="#39E8B4" strokeWidth="3" />
      <rect x="30" y="10" width="28" height="44" fill="none" stroke="#F4F7FA" strokeWidth="3" />
      <path d="M18 32 H46" stroke="#39E8B4" strokeWidth="3" />
      <path d="M40 26 L48 32 L40 38" fill="none" stroke="#39E8B4" strokeWidth="3" />
    </svg>
  );
}
