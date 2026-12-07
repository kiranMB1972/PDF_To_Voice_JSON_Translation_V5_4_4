import React from 'react';

/** The text with every doubtful word marked (by the offsets the dictionary reported) and its suggestions in a tooltip. */
export default function Highlighted({ text, issues, onPick }) {
  const parts = [];
  let pos = 0;
  [...issues].sort((a, b) => a.offset - b.offset).forEach((it, i) => {
    if (it.offset < pos) return;
    if (it.offset > pos) parts.push(<span key={'t' + i}>{text.slice(pos, it.offset)}</span>);
    parts.push(
      <mark key={'m' + i} className="bad" title={it.suggestions.length ? 'Suggestions: ' + it.suggestions.join(', ') : 'Not in the dictionary'}>
        {text.slice(it.offset, it.offset + it.length)}
      </mark>
    );
    pos = it.offset + it.length;
  });
  if (pos < text.length) parts.push(<span key="end">{text.slice(pos)}</span>);
  return <div className="highlighted" data-testid="highlighted">{parts}</div>;
}
