import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Alert, App, Button, Flex, Input, Select, Space, Steps, Typography } from "antd";
import { CloudDownloadOutlined, InboxOutlined, LockOutlined, UnlockOutlined } from "@ant-design/icons";
import dayjs from "dayjs";
import { archiveApi } from "@/api";
import { getErrorMessage } from "@/api/http";
import { useAuth } from "@/auth/AuthContext";
import { useArchive } from "@/hooks/useArchive";
import { useUserNameMap } from "@/hooks/useUsers";
import { exportYearArchive } from "@/utils/reports";

const { Text, Paragraph } = Typography;

/**
 * Chốt sổ cuối năm (phương án 2 khách đã chọn):
 * 1. Tải gói dữ liệu cả năm (.zip các file Excel) → admin tự tải lên Google Drive
 * 2. Chốt sổ: năm đó chuyển sang "Lưu trữ" — chỉ xem, KHÔNG xoá dữ liệu.
 *    Việc chưa xong vẫn làm tiếp; các màn hình chỉ tải năm đang xem nên app không chậm dần.
 */
export default function ArchivePanel() {
  const { message, modal } = App.useApp();
  const qc = useQueryClient();
  const { user } = useAuth();
  const nameMap = useUserNameMap();
  const { closedYear, data, isLoading } = useArchive();
  const current = data?.currentYear ?? dayjs().year();
  const nextToClose = (closedYear ?? current - 1) + 1;
  const [year, setYear] = useState(Math.min(nextToClose, current));
  const [progress, setProgress] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const download = async () => {
    setBusy(true);
    try {
      const n = await exportYearArchive(year, nameMap, user?.name, setProgress);
      message.success(`Đã tải gói dữ liệu năm ${year}: ${n.cm} vụ CM, ${n.py} vụ PY, ${n.tm} nhiệm vụ TM, ${n.gd} việc GĐ`);
    } catch (e) {
      message.error(getErrorMessage(e, "Không tạo được gói dữ liệu"));
    } finally {
      setBusy(false);
      setProgress(null);
    }
  };

  const refresh = () => qc.invalidateQueries({ queryKey: ["archive"] });

  const confirmClose = () => {
    let typed = "";
    modal.confirm({
      title: `Chốt sổ năm ${nextToClose}?`,
      icon: <LockOutlined />,
      width: 520,
      content: (
        <div>
          <Paragraph style={{ marginBottom: 8 }}>
            Dữ liệu năm {nextToClose} <b>không bị xoá</b> nhưng chuyển sang chế độ <b>Lưu trữ — chỉ xem</b>:
          </Paragraph>
          <ul style={{ paddingLeft: 18, marginTop: 0 }}>
            <li>Không thêm mới, không xoá vụ việc / biên bản / nhiệm vụ đã xong của năm {nextToClose}.</li>
            <li>Việc chưa xong vẫn làm tiếp: hồ sơ CM “Đang chờ”, biên bản PY thiếu hồ sơ TT, nhiệm vụ chưa hoàn thành.</li>
            <li>Nên tải gói dữ liệu năm {nextToClose} lên Google Drive trước khi chốt.</li>
          </ul>
          <Text type="secondary">Gõ “{nextToClose}” để xác nhận:</Text>
          <Input style={{ marginTop: 6 }} onChange={(e) => (typed = e.target.value.trim())} />
        </div>
      ),
      okText: "Chốt sổ",
      cancelText: "Huỷ",
      onOk: async () => {
        if (typed !== String(nextToClose)) {
          message.warning(`Gõ đúng ${nextToClose} để xác nhận`);
          throw new Error("not-confirmed");
        }
        try {
          await archiveApi.close(nextToClose);
          message.success(`Đã chốt sổ năm ${nextToClose}`);
          refresh();
        } catch (e) {
          message.error(getErrorMessage(e));
          throw e;
        }
      },
    });
  };

  const confirmReopen = () =>
    modal.confirm({
      title: `Mở lại năm ${closedYear}?`,
      icon: <UnlockOutlined />,
      content: `Dữ liệu năm ${closedYear} sẽ sửa / xoá / thêm mới được như bình thường. Dùng khi chốt nhầm.`,
      okText: "Mở lại",
      cancelText: "Huỷ",
      onOk: async () => {
        try {
          await archiveApi.reopen();
          message.success(`Đã mở lại năm ${closedYear}`);
          refresh();
        } catch (e) {
          message.error(getErrorMessage(e));
        }
      },
    });

  return (
    <>
      <Alert
        type={closedYear ? "success" : "info"}
        showIcon
        icon={<InboxOutlined />}
        style={{ marginBottom: 20 }}
        message={isLoading ? "Đang tải…" : closedYear ? `Đã chốt sổ đến hết năm ${closedYear}` : "Chưa chốt sổ năm nào"}
        description={
          closedYear
            ? `Dữ liệu từ năm ${closedYear} trở về trước ở chế độ Lưu trữ — chỉ xem (việc chưa xong vẫn làm tiếp).`
            : "Dữ liệu các năm đều đang sửa được."
        }
      />

      <Steps
        direction="vertical"
        size="small"
        current={-1}
        items={[
          {
            title: "Tải gói dữ liệu cả năm",
            description: (
              <div style={{ paddingBottom: 12 }}>
                <Paragraph type="secondary" style={{ marginBottom: 8 }}>
                  File .zip gồm: Chuyên môn, Pháp y, Tham mưu tổng hợp, Trợ lý giám định (mỗi tab 1 file Excel, mỗi tháng 1 sheet) và file
                  thống kê cả năm theo cán bộ, theo địa bàn. Tải xong thì tải file lên Google Drive.
                </Paragraph>
                <Space wrap>
                  <Select
                    value={year}
                    onChange={setYear}
                    style={{ width: 120 }}
                    options={Array.from({ length: 6 }, (_, i) => current - i).map((y) => ({ value: y, label: `Năm ${y}` }))}
                  />
                  <Button type="primary" icon={<CloudDownloadOutlined />} loading={busy} onClick={download}>
                    Tải gói dữ liệu năm {year}
                  </Button>
                  {progress && <Text type="secondary">{progress}</Text>}
                </Space>
              </div>
            ),
          },
          {
            title: "Chốt sổ",
            description: (
              <div style={{ paddingBottom: 4 }}>
                <Paragraph type="secondary" style={{ marginBottom: 8 }}>
                  Không xoá dữ liệu. Năm đã chốt chỉ xem; các màn hình mặc định chỉ tải năm hiện tại nên phần mềm không chậm dần theo thời gian.
                  Thông báo cũ hơn 6 tháng được hệ thống tự dọn.
                </Paragraph>
                <Flex gap={8} wrap>
                  <Button danger icon={<LockOutlined />} disabled={nextToClose > current} onClick={confirmClose}>
                    Chốt sổ năm {nextToClose}
                  </Button>
                  {closedYear && (
                    <Button icon={<UnlockOutlined />} onClick={confirmReopen}>
                      Mở lại năm {closedYear}
                    </Button>
                  )}
                </Flex>
                {nextToClose === current && dayjs().month() < 11 && (
                  <Text type="warning" style={{ display: "block", marginTop: 8, fontSize: 12 }}>
                    Năm {current} chưa kết thúc — chỉ nên chốt vào cuối tháng 12.
                  </Text>
                )}
              </div>
            ),
          },
        ]}
      />
    </>
  );
}
