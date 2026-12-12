export function Mark({ size = 34 }: { size?: number }) {
  return (
    <svg className="velport-mark" aria-hidden="true" width={size} height={size} viewBox="0 0 40 36" fill="currentColor">
      <path d="M0 3h10.6L20 20l-5.4 9.3zm15 0h9l-4.5 7.9zM29 3h11L22.8 33h-9z" />
    </svg>
  );
}
