import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import { caxApi } from "@/api";
import { CASE_TYPE, WARDS, registerCatalog } from "@/constants";
import type { ICatalog } from "@/types";

/**
 * Danh mục dùng chung tab Chuyên môn ↔ Số liệu CAX: phường/xã + loại vụ thêm mới.
 * Khi tải xong sẽ nạp vào CASE_TYPE / OPTIONS.caseType / WARDS (constants) để mọi nơi dùng chung.
 */
export const useCatalog = () => {
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ["catalog"],
    queryFn: async () => {
      const c = await caxApi.catalog();
      registerCatalog(c);
      return c;
    },
    staleTime: 10 * 60_000,
  });

  /** Sau khi thêm mới ở tab CAX: nạp ngay danh mục mới cho cả tab Chuyên môn */
  const apply = useCallback(
    (c: ICatalog) => {
      registerCatalog(c);
      qc.setQueryData(["catalog"], c);
    },
    [qc],
  );

  return {
    ...q,
    wards: q.data?.wards ?? WARDS,
    /** Tất cả loại vụ (20 loại cố định + loại thêm mới), đúng thứ tự */
    caseTypes: Object.entries(CASE_TYPE).map(([code, m]) => ({ code, label: m.label })),
    apply,
  };
};
