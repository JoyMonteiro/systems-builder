import { TOOLS, type Tool } from './tools';

interface Props {
  tool: Tool;
  onTool: (tool: Tool) => void;
}

export function Toolbar({ tool, onTool }: Props) {
  return (
    <div className="flex gap-1 rounded-lg border bg-white p-1 shadow-sm" role="toolbar" aria-label="Drawing tools">
      {TOOLS.map((t) => (
        <button
          key={t.id}
          type="button"
          title={t.title}
          aria-pressed={tool === t.id}
          className={`rounded px-3 py-1 text-sm ${
            tool === t.id ? 'bg-slate-800 text-white' : 'text-slate-700 hover:bg-slate-100'
          }`}
          onClick={() => onTool(t.id)}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}
