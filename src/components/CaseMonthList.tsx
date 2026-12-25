import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Alert, Button, Card, Col, DatePicker, Empty, Flex, Input, Progress, Row, Skeleton, Space, Tag, Typography } from "antd";
import { FolderOpenFilled, InboxOutlined, LeftOutlined, RightOutlined, SearchOutlined } from "@ant-design/icons";
import dayjs from "dayjs";
import { autopsyApi, professionalApi } from "@/api";
import { ArrowButton, PageHeader, POPUP_FIT } from "@/components/common";
import { useArchive } from "@/hooks/useArchive";
import { DONE_PROGRESS, docsComplete } from "@/constants";
import type { IAutopsyItem, IMonthlyCase } from "@/types";

type Kind = "professional" | "autopsy";

interface Stat {
  label: string;
  value: number;
  tone?: "warning" | "danger" | "success";
}

const CONFIG: Record<
  Kind,
  {
    title: string;
    subtitle: string;
    color: string;
    fetch: (year: number) => Promise<IMonthlyCase[]>;
    stats: (c: IMonthlyCase) => { stats: Stat[]; percent?: number };
  }
> = {
  professional: {
    title: "Chuyên môn",
    subtitle: "Hồ sơ chuyên môn theo tháng — chọn một hồ sơ để xem chi tiết",
    color: "#6C3BEA",
    fetch: professionalApi.months,
    stats: (c) => {
      const items = (c.mainContent || []) as { progress?: string; submissionDeadline?: string; completedAt?: string }[];
      const done = items.filter((i) => i.progress && DONE_PROGRESS.includes(i.progress as never)).length;
      const today = dayjs().startOf("day");
      const late = items.filter((i) => {
        if (!i.submissionDeadline) return false;
        const dl = dayjs(i.submissionDeadline).startOf("day");
        if (!i.progress || !DONE_PROGRESS.includes(i.progress as never)) {
          return dl.isBefore(today);
        }
        return !!i.completedAt && dayjs(i.completedAt).startOf("day").isAfter(dl);
      }).length;
      return {
        stats: [
          { label: "Hồ sơ", value: items.length },
          { label: "Hoàn thành", value: done, tone: "success" },
          { label: "Đang chờ", value: items.length - done, tone: items.length - done ? "warning" : undefined },
          ...(late ? [{ label: "Trễ hạn", value: late, tone: "danger" as const }] : []),
        ],
        percent: items.length ? Math.round((done / items.length) * 100) : 0,
      };
    },
  },
  autopsy: {
    title: "Pháp y",
    subtitle: "Hồ sơ pháp y theo tháng — chọn một hồ sơ để xem chi tiết",
    color: "#EC4899",
    fetch: autopsyApi.months,
    stats: (c) => {
      const items = (c.mainContent || []) as Pick<IAutopsyItem, "paymentDocs" | "hasAssignment">[];
      const missing = items.filter((i) => !docsComplete(i)).length;
      return {
        stats: [
          { label: "Số vụ", value: items.length },
          { label: "Đủ hồ sơ TT", value: items.length - missing, tone: "success" },
          { label: "Thiếu hồ sơ TT", value: missing, tone: missing ? "warning" : undefined },
        ],
        percent: items.length ? Math.round(((items.length - missing) / items.length) * 100) : 0,
      };
    },
  },
};

const TONE: Record<NonNullable<Stat["tone"]>, string> = {
  success: "#16A34A",
  warning: "#D97706",
  danger: "#EF4444",
};

/** Danh sách thẻ hồ sơ theo tháng (giống tab Chuyên môn / Pháp y trên app) */
export default function CaseMonthList({ kind, onOpen }: { kind: Kind; onOpen: (month: number, year: number) => void }) {
  const cfg = CONFIG[kind];
  const now = dayjs();
  // Chỉ tải 1 năm mỗi lần (dữ liệu nhiều năm không làm chậm trang)
  const [year, setYear] = useState(now.year());
  const months = useQuery({ queryKey: [kind, "months", year], queryFn: () => cfg.fetch(year) });
  const [keyword, setKeyword] = useState("");
  const { isClosed } = useArchive();
  const archived = isClosed(year);

  const list = useMemo(
    () =>
      [...(months.data || [])]
        .filter((c) => c.caseCode.toLowerCase().includes(keyword.trim().toLowerCase()))
        .sort((a, b) => b.caseYear - a.caseYear || b.caseMonth - a.caseMonth),
    [months.data, keyword],
  );

  return (
    <>
      <PageHeader
        title={cfg.title}
        subtitle={cfg.subtitle}
        extra={
          <Button type="primary" onClick={() => onOpen(now.month() + 1, now.year())}>
            Mở hồ sơ tháng này
          </Button>
        }
      />

      <Card styles={{ body: { padding: 16 } }} style={{ marginBottom: 16 }}>
        <Flex wrap gap={12} justify="space-between" align="center">
          <Space.Compact>
            <Button icon={<LeftOutlined />} onClick={() => setYear((y) => y - 1)} />
            <DatePicker
              popupAlign={POPUP_FIT}
              picker="year"
              value={dayjs().year(year)}
              allowClear={false}
              format="[Năm] YYYY"
              onChange={(d) => d && setYear(d.year())}
              disabledDate={(d) => d.year() > now.year()}
              style={{ width: 130 }}
            />
            <Button icon={<RightOutlined />} disabled={year >= now.year()} onClick={() => setYear((y) => y + 1)} />
            {year !== now.year() && <Button onClick={() => setYear(now.year())}>Năm nay</Button>}
          </Space.Compact>
          <Input
            allowClear
            prefix={<SearchOutlined />}
            placeholder="Tìm hồ sơ (VD: HS-12)"
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            style={{ width: 260, maxWidth: "100%" }}
          />
        </Flex>
      </Card>

      {archived && (
        <Alert
          type="info"
          showIcon
          icon={<InboxOutlined />}
          style={{ marginBottom: 16 }}
          message={`Năm ${year} đã chốt sổ — dữ liệu lưu trữ, chỉ xem`}
          description={
            kind === "professional"
              ? "Hồ sơ còn “Đang chờ” vẫn cập nhật tiến độ được."
              : "Biên bản còn thiếu hồ sơ thanh toán vẫn bổ sung được."
          }
        />
      )}

      {months.isLoading ? (
        <Row gutter={[16, 16]}>
          {Array.from({ length: 6 }, (_, i) => (
            <Col xs={24} sm={12} lg={8} xxl={6} key={i}>
              <Card>
                <Skeleton active paragraph={{ rows: 2 }} />
              </Card>
            </Col>
          ))}
        </Row>
      ) : list.length === 0 ? (
        <Card>
          <Empty description="Không có hồ sơ" />
        </Card>
      ) : (
        <Row gutter={[16, 16]}>
          {list.map((c) => {
            const { stats, percent } = cfg.stats(c);
            const start = dayjs().year(c.caseYear).month(c.caseMonth - 1).startOf("month");
            const isCurrent = start.isSame(now, "month");
            return (
              <Col xs={24} sm={12} lg={8} xxl={6} key={c._id}>
                <Card
                  className="stat-card clickable case-card"
                  onClick={() => onOpen(c.caseMonth, c.caseYear)}
                  styles={{ body: { padding: 20 } }}
                >
                  <Flex justify="space-between" align="center">
                    <div className="stat-icon case-folder" style={{ color: cfg.color, background: `${cfg.color}14` }}>
                      <FolderOpenFilled />
                    </div>
                    <Flex align="center" gap={8}>
                      {isCurrent && (
                        <Tag color="purple" bordered={false} style={{ margin: 0 }}>
                          Tháng hiện tại
                        </Tag>
                      )}
                      {archived && (
                        <Tag icon={<InboxOutlined />} bordered={false} style={{ margin: 0 }}>
                          Lưu trữ
                        </Tag>
                      )}
                      <ArrowButton onClick={() => onOpen(c.caseMonth, c.caseYear)} />
                    </Flex>
                  </Flex>

                  <div className="case-code">{c.caseCode}</div>
                  <Typography.Text type="secondary" style={{ fontSize: 13 }}>
                    {start.format("DD/MM/YYYY")} – {start.endOf("month").format("DD/MM/YYYY")}
                  </Typography.Text>

                  <Flex gap={18} wrap style={{ marginTop: 14 }}>
                    {stats.map((s) => (
                      <div key={s.label}>
                        <div className="case-stat-value" style={{ color: s.tone ? TONE[s.tone] : undefined }}>
                          {s.value}
                        </div>
                        <div className="case-stat-label">{s.label}</div>
                      </div>
                    ))}
                  </Flex>

                  {percent !== undefined && (
                    <Progress
                      percent={percent}
                      size="small"
                      strokeColor={cfg.color}
                      style={{ margin: "12px 0 0" }}
                      format={(p) => `${p}%`}
                    />
                  )}
                </Card>
              </Col>
            );
          })}
        </Row>
      )}
    </>
  );
}
