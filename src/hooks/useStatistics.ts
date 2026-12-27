import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import dayjs, { type Dayjs } from "dayjs";
import { statsApi } from "@/api";
import type { IStatistics, IUserStatistic } from "@/types";

export type StatPeriod =
  | { mode: "month"; month: Dayjs }
  | { mode: "year"; year: number }
  | { mode: "range"; from: Dayjs; to: Dayjs };

export interface MonthlyPoint {
  key: string;
  label: string;
  stats: IStatistics;
}

const EMPTY: IStatistics = { totalHs: 0, totalVuViec: 0, totalTask: 0, totalTreHan: 0, result: [] };
const MAX_MONTHS = 24;

/** Các tháng (đầu tháng) từ a đến b */
const monthsBetween = (a: Dayjs, b: Dayjs) => {
  const out: Dayjs[] = [];
  let d = a.startOf("month");
  while (!d.isAfter(b, "month") && out.length < MAX_MONTHS) {
    out.push(d);
    d = d.add(1, "month");
  }
  return out;
};

/** Cộng dồn nhiều kỳ: các chỉ số đều là số đếm nên cộng được */
export const mergeStats = (list: IStatistics[]): IStatistics => {
  const users = new Map<string, IUserStatistic>();
  let totalHs = 0;
  let totalVuViec = 0;
  let totalTask = 0;
  let totalTreHan = 0;
  list.forEach((s) => {
    totalHs += s.totalHs || 0;
    totalVuViec += s.totalVuViec || 0;
    totalTask += s.totalTask || 0;
    totalTreHan += s.totalTreHan || 0;
    s.result.forEach((r) => {
      const cur = users.get(r.userId);
      if (!cur) {
        users.set(r.userId, { ...r, tongQuan: { ...r.tongQuan } });
        return;
      }
      (Object.keys(cur.tongQuan) as (keyof IUserStatistic["tongQuan"])[]).forEach((k) => (cur.tongQuan[k] = (cur.tongQuan[k] || 0) + (r.tongQuan[k] || 0)));
    });
  });
  return { totalHs, totalVuViec, totalTask, totalTreHan, result: [...users.values()] };
};

/**
 * Thống kê theo kỳ — mỗi kỳ chỉ 1 lần gọi API (backend tính sẵn, cùng quy tắc với /user/statistics):
 * - Tháng: 6 tháng gần nhất (biểu đồ diễn biến), số liệu = tháng cuối
 * - Năm: các tháng của năm (tới tháng hiện tại), cộng dồn
 * - Khoảng ngày: backend tính theo ngày làm / hạn hoàn thành, chính xác tới từng ngày
 */
export const useStatistics = (period: StatPeriod) => {
  const apiMonths = useMemo(() => {
    if (period.mode === "month") return monthsBetween(period.month.subtract(5, "month"), period.month);
    if (period.mode === "year") {
      const start = dayjs().year(period.year).startOf("year");
      const last = period.year === dayjs().year() ? dayjs() : start.endOf("year");
      return period.year > dayjs().year() ? [] : monthsBetween(start, last);
    }
    return [];
  }, [period]);

  const isRange = period.mode === "range";
  const from = apiMonths[0]?.format("YYYY-MM");
  const to = apiMonths[apiMonths.length - 1]?.format("YYYY-MM");
  const monthsQ = useQuery({
    queryKey: ["statistics", "months", from, to],
    queryFn: () => statsApi.months(from!, to!),
    enabled: !isRange && !!from,
  });

  const rFrom = period.mode === "range" ? period.from.format("YYYY-MM-DD") : "";
  const rTo = period.mode === "range" ? period.to.format("YYYY-MM-DD") : "";
  const rangeQ = useQuery({
    queryKey: ["statistics", "range", rFrom, rTo],
    queryFn: () => statsApi.range(rFrom, rTo),
    enabled: isRange && !!rFrom,
  });

  const q = isRange ? rangeQ : monthsQ;
  const loading = q.isLoading;
  const error = q.isError;

  return useMemo(() => {
    const label = (key: string) => {
      const d = dayjs(`${key}-01`);
      return period.mode === "year" ? `T${d.month() + 1}` : d.format("MM/YY");
    };
    if (period.mode !== "range") {
      const byKey = new Map((monthsQ.data?.points || []).map((p) => [p.key, p.stats]));
      const points: MonthlyPoint[] = apiMonths.map((d) => {
        const key = d.format("YYYY-MM");
        return { key, label: label(key), stats: byKey.get(key) || EMPTY };
      });
      const data = period.mode === "month" ? points[points.length - 1]?.stats || EMPTY : mergeStats(points.map((p) => p.stats));
      return { data, points, loading, error };
    }
    const points: MonthlyPoint[] = (rangeQ.data?.points || []).map((p) => ({ key: p.key, label: label(p.key), stats: p.stats }));
    return { data: rangeQ.data?.total || EMPTY, points, loading, error };
  }, [period, apiMonths, monthsQ.data, rangeQ.data, loading, error]);
};
