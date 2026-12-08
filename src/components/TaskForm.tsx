import { useEffect, useState } from "react";
import { App, AutoComplete, DatePicker, Form, Input, Modal, Progress, Radio, Select, Typography, Upload } from "antd";
import { InboxOutlined } from "@ant-design/icons";
import type { UploadFile } from "antd";
import dayjs from "dayjs";
import { useQueryClient } from "@tanstack/react-query";
import { dropboxApi, taskApi } from "@/api";
import { getErrorMessage } from "@/api/http";
import { OPTIONS } from "@/constants";
import { useActiveUsers } from "@/hooks/useUsers";
import { refId, toNoonISO } from "@/utils/format";
import { useAuth } from "@/auth/AuthContext";
import { useArchive } from "@/hooks/useArchive";
import { POPUP_FIT } from "@/components/common";
import type { ITask, TaskCategory, TaskModule } from "@/types";

const MAX_SIZE = 20 * 1024 * 1024; // giới hạn của backend (multer)

/** Tạo đường dẫn thư mục giống app mobile */
const newFolder = () => `/tasks/${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

export default function TaskForm({
  open,
  task,
  module = "TM",
  unitSuggestions = [],
  onClose,
}: {
  open: boolean;
  task?: ITask | null;
  /** Tab đang mở; khi sửa thì theo module của chính task */
  module?: TaskModule;
  /** Gợi ý "Đơn vị trưng cầu" từ các việc đã nhập (module GD) */
  unitSuggestions?: string[];
  onClose: () => void;
}) {
  const [form] = Form.useForm();
  const { message } = App.useApp();
  const qc = useQueryClient();
  const { options, isLoading } = useActiveUsers();
  const [files, setFiles] = useState<UploadFile[]>([]);
  const [saving, setSaving] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const isEdit = !!task;
  const { isAdmin } = useAuth();
  const { disabledClosedDate } = useArchive();
  const mod: TaskModule = task ? (task.module === "GD" ? "GD" : "TM") : module;
  const isGd = mod === "GD";
  const noun = isGd ? "việc giám định" : "nhiệm vụ";
  const createLabel = isAdmin ? `Giao ${noun}` : `Tạo ${noun}`;

  useEffect(() => {
    if (!open) return;
    setFiles([]);
    setProgress(null);
    form.resetFields();
    if (task) {
      form.setFieldsValue({
        title: task.title,
        description: task.description,
        category: task.category,
        level: task.level,
        requestingUnit: task.requestingUnit,
        deadline: dayjs(task.deadline),
        userIds: task.assignments.map((a) => refId(a.userId)),
      });
    }
  }, [open, task, form]);

  const submit = async () => {
    const v = await form.validateFields();
    setSaving(true);
    try {
      const folder = task?.attachments || (files.length ? newFolder() : "");

      // 1. Tải tệp lên Dropbox trước (giống luồng của app)
      if (files.length) {
        for (let i = 0; i < files.length; i++) {
          setProgress(Math.round((i / files.length) * 100));
          await dropboxApi.upload(files[i].originFileObj as File, folder, (p) =>
            setProgress(Math.round(((i + p / 100) / files.length) * 100)),
          );
        }
        setProgress(100);
      }

      // 2. Lưu nhiệm vụ
      const payload = {
        title: v.title.trim(),
        description: v.description?.trim() || "",
        category: v.category as TaskCategory,
        deadline: toNoonISO(v.deadline),
        attachments: folder,
        userIds: v.userIds,
        ...(isGd
          ? { requestingUnit: v.requestingUnit?.trim() || "" }
          : { level: v.level ?? null }),
        ...(isEdit ? {} : { module: mod }),
      };
      if (isEdit) await taskApi.update(task!._id, payload);
      else await taskApi.create(payload);

      message.success(isEdit ? `Đã cập nhật ${noun}` : isAdmin ? `Đã giao ${noun}` : `Đã tạo ${noun}`);
      qc.invalidateQueries({ queryKey: ["tasks"] });
      qc.invalidateQueries({ queryKey: ["dashboard"] });
      qc.invalidateQueries({ queryKey: ["dropbox"] });
      onClose();
    } catch (e) {
      message.error(getErrorMessage(e));
    } finally {
      setSaving(false);
      setProgress(null);
    }
  };

  return (
    <Modal
      open={open}
      title={isEdit ? `Sửa ${noun}` : `${createLabel} mới`}
      onCancel={() => !saving && onClose()}
      onOk={submit}
      okText={isEdit ? "Lưu thay đổi" : createLabel}
      cancelText="Huỷ"
      confirmLoading={saving}
      width={640}
      destroyOnHidden
    >
      <Form form={form} layout="vertical" requiredMark="optional" style={{ marginTop: 12 }}>
        <Form.Item
          name="title"
          label={isGd ? "Nội dung giám định" : "Tên nhiệm vụ"}
          rules={[
            { required: true, whitespace: true, message: isGd ? "Vui lòng nhập nội dung" : "Vui lòng nhập tên nhiệm vụ" },
            { min: 3, message: "Tối thiểu 3 ký tự" },
            { max: 200, message: "Tối đa 200 ký tự" },
          ]}
        >
          <Input placeholder={isGd ? "VD: Giám định dấu vết đường vân vụ…" : "VD: Báo cáo công tác tháng"} showCount maxLength={200} />
        </Form.Item>

        <Form.Item name="description" label="Mô tả">
          <Input.TextArea rows={3} placeholder="Nội dung, yêu cầu…" />
        </Form.Item>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
          <Form.Item
            name="category"
            label={isGd ? "Lĩnh vực giám định" : "Loại công tác"}
            rules={[{ required: true, message: isGd ? "Chọn lĩnh vực" : "Chọn loại công tác" }]}
          >
            <Select<TaskCategory> options={isGd ? OPTIONS.gdField : OPTIONS.taskCategory} placeholder={isGd ? "Chọn lĩnh vực" : "Chọn loại"} />
          </Form.Item>
          <Form.Item name="deadline" label="Hạn hoàn thành" rules={[{ required: true, message: "Chọn hạn" }]}>
            <DatePicker popupAlign={POPUP_FIT}
              format="DD/MM/YYYY"
              style={{ width: "100%" }}
              disabledDate={(d) => (!isEdit && d.isBefore(dayjs(), "day")) || disabledClosedDate(d)}
            />
          </Form.Item>
        </div>

        {isGd ? (
          <Form.Item name="requestingUnit" label="Đơn vị trưng cầu" rules={[{ max: 200, message: "Tối đa 200 ký tự" }]}>
            <AutoComplete
              allowClear
              placeholder="Nhập tên đơn vị trưng cầu"
              options={unitSuggestions.map((u) => ({ value: u }))}
              filterOption={(input, opt) => (opt?.value ?? "").toLowerCase().includes(input.toLowerCase())}
            />
          </Form.Item>
        ) : (
          <Form.Item name="level" label="Cấp tham mưu">
            <Radio.Group options={OPTIONS.taskLevel} optionType="button" />
          </Form.Item>
        )}

        <Form.Item name="userIds" label="Giao cho" rules={[{ required: true, message: "Chọn ít nhất 1 cán bộ" }]}>
          <Select
            mode="multiple"
            loading={isLoading}
            options={options}
            placeholder="Chọn cán bộ"
            optionFilterProp="label"
            maxTagCount="responsive"
          />
        </Form.Item>

        <Form.Item label={isEdit ? "Thêm tệp đính kèm" : "Tệp đính kèm"} extra="Tối đa 20MB mỗi tệp">
          <Upload.Dragger
            multiple
            fileList={files}
            beforeUpload={(f) => {
              if (f.size > MAX_SIZE) {
                message.error(`${f.name} vượt quá 20MB`);
                return Upload.LIST_IGNORE;
              }
              return false; // tự upload khi bấm lưu
            }}
            onChange={({ fileList }) => setFiles(fileList)}
            disabled={saving}
          >
            <p className="ant-upload-drag-icon">
              <InboxOutlined />
            </p>
            <p className="ant-upload-text">Kéo thả hoặc bấm để chọn tệp</p>
          </Upload.Dragger>
        </Form.Item>

        {progress !== null && (
          <>
            <Typography.Text type="secondary">Đang tải tệp lên…</Typography.Text>
            <Progress percent={progress} size="small" />
          </>
        )}
      </Form>
    </Modal>
  );
}
