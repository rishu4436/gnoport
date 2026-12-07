export function Mark({ size = 30 }: { size?: number }) {
  return <span className="velport-mark" aria-hidden="true" style={{ width: size, height: size }}><i /><b /></span>;
}
