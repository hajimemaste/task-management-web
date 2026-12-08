import { useMemo } from "react";
import { useQueries, useQuery } from "@tanstack/react-query";
import dayjs, { type Dayjs } from "dayjs";
import { professionalApi, statsApi, taskApi } from "@/api";
import { DONE_PROGRESS } from "@/constants";
import { refId } from "@/utils/format";
import type { IProfessionalItem, IStatistics, ITask, IUserStatistic } from "@/types";

export type StatPeriod =
  | { mode: "month"; month: Dayjs }
  | { mode: "year"; year: number }
  | { mode: "range"; from: Dayjs; to: Dayjs };

export interface MonthlyPoint {
  key: string;
  label: string;
  stats: IStatistics;
}

const EMPTY: IStatistics = { totalHs: 0, totalTask: 0, result: [] };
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
  let totalTask = 0;
  list.forEach((s) => {
    totalHs += s.totalHs || 0;
    totalTask += s.totalTask || 0;
    s.result.forEach((r) => {
      const cur = users.get(r.userId);
      if (!cur) {
        users.set(r.userId, { ...r, tongQuan: { ...r.tongQuan } });
        return;
      }
      (Object.keys(cur.tongQuan) as (keyof IUserStatistic["tongQuan"])[]).forEach((k) => (cur.tongQuan[k] = (cur.tongQuan[k] || 0) + (r.tongQuan[k] || 0)));
    });
  });
  return { totalHs, totalTask, result: [...users.values()] };
};

const day = (v?: string | null) => (v ? dayjs(v).startOf("day") : null);

/**
 * Tính thống kê trong khoảng ngày [from, to] — cùng quy tắc với API /user/statistics:
 * - Hồ sơ: theo ngày làm; hoàn thành = tiến độ khác "Đang chờ";
 *   trễ = đang chờ mà quá hạn nộp, hoặc hoàn thành sau hạn nộp
 * - Tham mưu: theo hạn hoàn thành; trễ = chưa xong mà quá hạn, hoặc xong sau hạn
 */
export const computeStats = (
  users: IUserStatistic[],
  items: IProfessionalItem[],
  tasks: ITask[],
  from: Dayjs,
  to: Dayjs,
): IStatistics => {
  const today = dayjs().startOf("day");
  const start = from.startOf("day");
  const end = to.endOf("day");
  const inRange = (v?: string | null) => !!v && !dayjs(v).isBefore(start) && !dayjs(v).isAfter(end);

  const map = new Map<string, IUserStatistic>(
    users.map((u) => [u.userId, { ...u, tongQuan: { thamGiaVuViec: 0, tongHoSo: 0, hoanThanhHoSo: 0, thamMuuVanBan: 0, giamDinh: 0, treHan: 0 } }]),
  );
  let totalHs = 0;
  let totalTask = 0;

  items
    .filter((i) => inRange(i.workDate))
    .forEach((i) => {
      if (DONE_PROGRESS.includes(i.progress)) totalHs++;
      const deadline = day(i.submissionDeadline);
      const completed = day(i.completedAt);
      const late =
        (i.progress === "PENDING" && !!deadline && deadline.isBefore(today)) ||
        (!!completed && !!deadline && completed.isAfter(deadline));
      (i.officers || []).forEach((o) => {
        const u = map.get(refId(o));
        if (!u) return;
        u.tongQuan.thamGiaVuViec++;
        u.tongQuan.tongHoSo++;
        if (i.progress !== "PENDING") u.tongQuan.hoanThanhHoSo++;
        if (late) u.tongQuan.treHan++;
      });
    });

  tasks.forEach((t) => {
    if (t.status === "COMPLETED" && inRange(t.completedAt)) totalTask++;
    if (!inRange(t.deadline)) return;
    const deadline = day(t.deadline)!;
    const completed = day(t.completedAt);
    const done = t.status === "COMPLETED";
    const late = (!done && dayjs(t.deadline).isBefore(today)) || (done && !!completed && completed.isAfter(deadline));
    t.assignments.forEach((a) => {
      const u = map.get(refId(a.userId));
      if (!u) return;
      if (done && t.module === "GD") u.tongQuan.giamDinh = (u.tongQuan.giamDinh || 0) + 1;
      else if (done) u.tongQuan.thamMuuVanBan++;
      if (late) u.tongQuan.treHan++;
    });
  });

  return { totalHs, totalTask, result: [...map.values()] };
};

/**
 * Thống kê theo kỳ:
 * - Tháng: API của backend (khớp số liệu với app) + 6 tháng gần nhất cho biểu đồ diễn biến
 * - Năm: cộng 12 tháng từ API backend
 * - Khoảng ngày: tính trên trình duyệt từ hồ sơ & nhiệm vụ (chính xác tới từng ngày)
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

  const monthly = useQueries({
    queries: apiMonths.map((d) => ({
      queryKey: ["statistics", d.month() + 1, d.year()],
      queryFn: () => statsApi.full(d.month() + 1, d.year()),
      staleTime: 60_000,
    })),
  });

  // ----- Khoảng ngày -----
  const isRange = period.mode === "range";
  const rangeMonths = useMemo(() => (period.mode === "range" ? monthsBetween(period.from, period.to) : []), [period]);
  const usersQ = useQuery({
    queryKey: ["statistics", dayjs().month() + 1, dayjs().year()],
    queryFn: () => statsApi.full(dayjs().month() + 1, dayjs().year()),
    enabled: isRange,
    staleTime: 60_000,
  });
  const itemsQ = useQueries({
    queries: rangeMonths.map((d) => ({
      queryKey: ["professional", "items", d.month() + 1, d.year()],
      queryFn: () => professionalApi.filter({ month: d.month() + 1, year: d.year() }),
      staleTime: 60_000,
    })),
  });
  const tasksQ = useQuery({ queryKey: ["tasks", "all"], queryFn: () => taskApi.filter({}), enabled: isRange, staleTime: 60_000 });

  const loading = isRange
    ? usersQ.isLoading || tasksQ.isLoading || itemsQ.some((q) => q.isLoading)
    : monthly.some((q) => q.isLoading);
  const error = isRange ? usersQ.isError || tasksQ.isError || itemsQ.some((q) => q.isError) : monthly.some((q) => q.isError);

  // Gom mảng kết quả để useMemo chỉ chạy lại khi dữ liệu đổi
  const monthlyData = monthly.map((q) => q.data);
  const itemsData = itemsQ.map((q) => q.data);
  const monthlyKey = monthly.map((q) => q.dataUpdatedAt).join();
  const itemsKey = itemsQ.map((q) => q.dataUpdatedAt).join();

  return useMemo(() => {
    if (period.mode !== "range") {
      const points: MonthlyPoint[] = apiMonths.map((d, i) => ({
        key: d.format("YYYY-MM"),
        label: period.mode === "year" ? `T${d.month() + 1}` : d.format("MM/YY"),
        stats: monthlyData[i] || EMPTY,
      }));
      const data = period.mode === "month" ? points[points.length - 1]?.stats || EMPTY : mergeStats(points.map((p) => p.stats));
      return { data, points, loading, error };
    }
    const users = usersQ.data?.result || [];
    const items = itemsData.flatMap((d) => d || []);
    const tasks = tasksQ.data || [];
    const data = computeStats(users, items, tasks, period.from, period.to);
    const points: MonthlyPoint[] = rangeMonths.map((d) => {
      const a = d.isBefore(period.from) ? period.from : d.startOf("month");
      const b = d.endOf("month").isAfter(period.to) ? period.to : d.endOf("month");
      return { key: d.format("YYYY-MM"), label: d.format("MM/YY"), stats: computeStats(users, items, tasks, a, b) };
    });
    return { data, points, loading, error };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [period, apiMonths, rangeMonths, monthlyKey, itemsKey, usersQ.data, tasksQ.data, loading, error]);
};
