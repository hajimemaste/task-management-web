import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import { caxApi } from "@/api";
import { CASE_TYPE, WARDS, registerCatalog } from "@/constants";
import type { ICatalog } from "@/types";

/**
 * Danh mục tab Số liệu CAX: phường/xã (dùng chung với ô "Địa bàn" tab Chuyên môn — nạp vào WARDS)
 * + loại vụ thêm mới (CHỈ dùng trong tab CAX, không đồng bộ sang tab Chuyên môn).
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

  /** Sau khi thêm mới ở tab CAX: cập nhật danh mục ngay (phường/xã mới cũng hiện ở ô Địa bàn tab Chuyên môn) */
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
    /** Loại vụ của tab CAX: 20 loại cố định + loại thêm mới (chỉ CAX) */
    caseTypes: [...Object.entries(CASE_TYPE).map(([code, m]) => ({ code, label: m.label })), ...(q.data?.caseTypes ?? [])],
    apply,
  };
};
