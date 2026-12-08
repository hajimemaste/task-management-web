import { useCallback } from "react";
import { useQuery } from "@tanstack/react-query";
import dayjs from "dayjs";
import { archiveApi } from "@/api";

/**
 * Chốt sổ theo năm: năm ≤ closedYear ở chế độ "Lưu trữ" — chỉ xem.
 * Việc chưa xong (hồ sơ CM đang chờ, PY thiếu hồ sơ TT, nhiệm vụ chưa hoàn thành) vẫn làm tiếp được;
 * backend kiểm tra lại (archive.service.ts), web chỉ ẩn nút cho gọn.
 */
export const useArchive = () => {
  const q = useQuery({ queryKey: ["archive"], queryFn: archiveApi.info, staleTime: 5 * 60_000 });
  const closedYear = q.data?.closedYear ?? null;
  /** Năm / ngày thuộc năm đã chốt sổ? */
  const isClosed = useCallback(
    (v?: number | string | null | dayjs.Dayjs) => {
      if (closedYear === null || v === undefined || v === null || v === "") return false;
      const y = typeof v === "number" ? v : dayjs(v).year();
      return y <= closedYear;
    },
    [closedYear],
  );
  /** Dùng cho DatePicker: không cho chọn ngày trong năm đã chốt */
  const disabledClosedDate = useCallback((d: dayjs.Dayjs) => closedYear !== null && d.year() <= closedYear, [closedYear]);
  return { ...q, closedYear, isClosed, disabledClosedDate };
};
