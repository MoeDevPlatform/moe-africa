import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

type Props = {
  page: number;
  pageSize: number;
  totalItems: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (pageSize: number) => void;
  disabled?: boolean;
  label?: string;
  pageSizes?: number[];
};

/** Consistent, accessible pagination for server-backed Admin lists. */
const AdminListPagination = ({ page, pageSize, totalItems, onPageChange, onPageSizeChange, disabled, label = "records", pageSizes = [10, 20, 50, 100] }: Props) => {
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const currentPage = Math.min(Math.max(1, page), totalPages);
  const pages = totalPages <= 7
    ? Array.from({ length: totalPages }, (_, i) => i + 1).map((value) => ({ value }))
    : [
        { value: 1 },
        ...(currentPage > 3 ? [{ value: "ellipsis-left" as const }] : []),
        ...Array.from({ length: 5 }, (_, i) => currentPage - 2 + i)
          .filter((value) => value > 1 && value < totalPages)
          .map((value) => ({ value })),
        ...(currentPage < totalPages - 2 ? [{ value: "ellipsis-right" as const }] : []),
        { value: totalPages },
      ];
  const first = totalItems === 0 ? 0 : (currentPage - 1) * pageSize + 1;
  const last = Math.min(currentPage * pageSize, totalItems);
  return (
    <div className="flex flex-col gap-3 border-t pt-3 text-sm sm:flex-row sm:items-center sm:justify-between" aria-label={`${label} pagination`}>
      <div className="flex flex-wrap items-center gap-3 text-muted-foreground">
        <span>Displaying {first}–{last} of {totalItems} {label}</span>
        <label className="flex items-center gap-2">
          <span>Rows</span>
          <Select value={String(pageSize)} onValueChange={(v) => onPageSizeChange(Number(v))} disabled={disabled}>
            <SelectTrigger className="h-8 w-20" aria-label="Rows per page"><SelectValue /></SelectTrigger>
          <SelectContent>{pageSizes.map((size) => <SelectItem key={size} value={String(size)}>{size}</SelectItem>)}</SelectContent>
          </Select>
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-1" role="navigation" aria-label={`${label} pages`}>
        <Button type="button" variant="outline" size="sm" disabled={disabled || currentPage <= 1} onClick={() => onPageChange(1)}>First</Button>
        <Button type="button" variant="outline" size="sm" disabled={disabled || currentPage <= 1} onClick={() => onPageChange(currentPage - 1)}>Previous</Button>
        {pages.map(({ value }) => typeof value === "string" ? (
          <span key={value} className="px-2 py-1 text-muted-foreground" aria-hidden="true">…</span>
        ) : (
          <Button key={value} type="button" size="sm" variant={value === currentPage ? "default" : "outline"} aria-current={value === currentPage ? "page" : undefined} aria-label={`Go to page ${value}`} disabled={disabled} onClick={() => onPageChange(value)}>{value}</Button>
        ))}
        <Button type="button" variant="outline" size="sm" disabled={disabled || currentPage >= totalPages} onClick={() => onPageChange(currentPage + 1)}>Next</Button>
        <Button type="button" variant="outline" size="sm" disabled={disabled || currentPage >= totalPages} onClick={() => onPageChange(totalPages)}>Last</Button>
      </div>
    </div>
  );
};

export default AdminListPagination;
