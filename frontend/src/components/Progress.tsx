/** Thin done-share bar (column header, sidebar row), subtasks included. Nothing when the category has no task. */
export function Progress({ done, total }: { done: number; total: number }) {
  if (total === 0) return null
  const label = `${done} of ${total} done`
  // Spans: it also sits inside a button (sidebar row), where only phrasing content is valid.
  return (
    <span className="progress" role="img" aria-label={label} title={label}>
      <span style={{ transform: `scaleX(${done / total})` }} />
    </span>
  )
}
