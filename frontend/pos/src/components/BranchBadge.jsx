export default function BranchBadge({ branchName, className = '' }) {
  if (!branchName) return null;
  return (
    <span className={`rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-black text-slate-950 ring-1 ring-amber-300 ${className}`}>
      {branchName}
    </span>
  );
}
