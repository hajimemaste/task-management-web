import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { App, Button, Flex, Typography } from "antd";
import { DatabaseOutlined, DeleteOutlined } from "@ant-design/icons";
import http, { getErrorMessage } from "@/api/http";

const { Paragraph, Text } = Typography;

type Summary = {
  deleted: Record<string, number>;
  officers?: number;
  tasks?: number;
  professionalItems?: number;
  autopsyItems?: number;
  notifications?: number;
};

/** Chỉ tài khoản dev: nạp / xoá dữ liệu mẫu trong vùng test (chụp ảnh App Store, tài khoản Apple review) */
export default function DemoDataPanel() {
  const { message, modal } = App.useApp();
  const qc = useQueryClient();
  const [busy, setBusy] = useState<"seed" | "clear" | null>(null);
  const [result, setResult] = useState<Summary | null>(null);

  const run = (kind: "seed" | "clear") =>
    modal.confirm({
      title: kind === "seed" ? "Tạo lại dữ liệu mẫu?" : "Xoá toàn bộ dữ liệu mẫu?",
      content:
        kind === "seed"
          ? "Toàn bộ dữ liệu trong vùng test sẽ bị xoá và tạo lại bộ dữ liệu mẫu 3 tháng gần nhất. Dữ liệu thật không bị ảnh hưởng."
          : "Toàn bộ dữ liệu trong vùng test và các cán bộ mẫu sẽ bị xoá. Dữ liệu thật không bị ảnh hưởng.",
      okText: kind === "seed" ? "Tạo dữ liệu" : "Xoá",
      okButtonProps: { danger: kind === "clear" },
      cancelText: "Huỷ",
      onOk: async () => {
        setBusy(kind);
        try {
          const res =
            kind === "seed"
              ? await http.post<{ message: string; data: Summary }>("/api/dev/seed-demo")
              : await http.delete<{ message: string; data: Summary }>("/api/dev/seed-demo");
          setResult(res.data);
          message.success(res.message);
          qc.invalidateQueries();
        } catch (e) {
          message.error(getErrorMessage(e));
        } finally {
          setBusy(null);
        }
      },
    });

  return (
    <div>
      <Paragraph type="secondary">
        Bộ dữ liệu giả nhưng giống thật (cán bộ mẫu, nhiệm vụ Tham mưu & Giám định, hồ sơ KNHT, khám nghiệm tử thi, thông
        báo) cho 3 tháng gần nhất. Chỉ nằm trong <b>vùng test</b> của tài khoản dev — người dùng thật không bao giờ thấy.
        Dùng để chụp ảnh App Store và làm tài khoản cho Apple review.
      </Paragraph>
      <Flex gap={8} wrap>
        <Button type="primary" icon={<DatabaseOutlined />} loading={busy === "seed"} disabled={!!busy} onClick={() => run("seed")}>
          Tạo lại dữ liệu mẫu
        </Button>
        <Button danger icon={<DeleteOutlined />} loading={busy === "clear"} disabled={!!busy} onClick={() => run("clear")}>
          Xoá dữ liệu mẫu
        </Button>
      </Flex>
      {result && (
        <div className="soft-note" style={{ marginTop: 16 }}>
          <Text>
            Đã xoá: {Object.entries(result.deleted).map(([k, v]) => `${k} ${v}`).join(", ") || "—"}
          </Text>
          {result.tasks !== undefined && (
            <div>
              <Text>
                Đã tạo: {result.officers} cán bộ mẫu · {result.tasks} nhiệm vụ · {result.professionalItems} lượt KNHT ·{" "}
                {result.autopsyItems} vụ tử thi · {result.notifications} thông báo
              </Text>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
