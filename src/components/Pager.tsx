import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";

/** Page numbers for server-rendered tables. `href(n)` builds the link for page n (1-based). */
export default function Pager({ page, pageSize, total, href, label = "items" }: { page: number; pageSize: number; total: number; href: (n: number) => string; label?: string }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);
  const nums = Array.from({ length: pages }, (_, i) => i + 1).filter((n) => n === 1 || n === pages || Math.abs(n - page) <= 1);
  return (
    <div className="pager" aria-label="Pagination">
      <span className="pager-info">Showing {from}–{to} of {total} {label}</span>
      {pages > 1 && (
        <nav className="pager-nav">
          {page > 1 ? <Link href={href(page - 1)} scroll={false} aria-label="Previous page"><ChevronLeft size={16} /></Link> : <span className="off"><ChevronLeft size={16} /></span>}
          {nums.map((n, i) => (
            <span key={n} style={{ display: "contents" }}>
              {i > 0 && n - nums[i - 1] > 1 && <span className="gap">…</span>}
              {n === page ? <span className="on" aria-current="page">{n}</span> : <Link href={href(n)} scroll={false}>{n}</Link>}
            </span>
          ))}
          {page < pages ? <Link href={href(page + 1)} scroll={false} aria-label="Next page"><ChevronRight size={16} /></Link> : <span className="off"><ChevronRight size={16} /></span>}
        </nav>
      )}
    </div>
  );
}

/** Clamp a page param and slice the rows for it. */
export function paginate<T>(rows: T[], pageParam: string | undefined, pageSize: number) {
  const pages = Math.max(1, Math.ceil(rows.length / pageSize));
  const page = Math.min(pages, Math.max(1, Number(pageParam) || 1));
  return { page, rows: rows.slice((page - 1) * pageSize, page * pageSize) };
}
