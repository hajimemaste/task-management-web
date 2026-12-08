import { useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Alert,
  App,
  Breadcrumb,
  Button,
  Card,
  Dropdown,
  Empty,
  Flex,
  Input,
  Modal,
  Progress,
  Segmented,
  Space,
  Table,
  Typography,
} from "antd";
import {
  AppstoreOutlined,
  CloudUploadOutlined,
  DeleteOutlined,
  EditOutlined,
  ExportOutlined,
  FolderAddOutlined,
  FolderFilled,
  HomeOutlined,
  MoreOutlined,
  ReloadOutlined,
  SearchOutlined,
  UnorderedListOutlined,
} from "@ant-design/icons";
import { dropboxApi, taskApi } from "@/api";
import { getErrorMessage } from "@/api/http";
import { PageHeader, stackColumns } from "@/components/common";
import { cleanName, fileIcon } from "@/components/FileList";
import { fmtDateTime, fmtSize, matches } from "@/utils/format";
import type { IDropboxEntry } from "@/types";

const { Text } = Typography;
const MAX_SIZE = 20 * 1024 * 1024;

export default function Files() {
  const { message, modal } = App.useApp();
  const qc = useQueryClient();
  const [path, setPath] = useState("");
  const [view, setView] = useState<"list" | "grid">("list");
  const [keyword, setKeyword] = useState("");
  const [uploading, setUploading] = useState<number | null>(null);
  const [renaming, setRenaming] = useState<IDropboxEntry | null>(null);
  const [newName, setNewName] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  const list = useQuery({ queryKey: ["dropbox", "list", path], queryFn: () => dropboxApi.list(path) });
  // Link xem trực tiếp cho file trong thư mục hiện tại
  const urls = useQuery({
    queryKey: ["dropbox", "files", path],
    queryFn: () => dropboxApi.filesWithUrl(path),
    enabled: !!path,
    staleTime: 5 * 60_000,
  });
  // Gắn tên nhiệm vụ cho thư mục /tasks/...
  // Chỉ cần tên nhiệm vụ theo thư mục → API rút gọn (không tải toàn bộ nhiệm vụ)
  const tasks = useQuery({ queryKey: ["tasks", "attachment-titles"], queryFn: taskApi.attachmentTitles, staleTime: 5 * 60_000 });
  const taskByFolder = useMemo(() => {
    const m = new Map<string, string>();
    (tasks.data || []).forEach((t) => t.attachments && m.set(t.attachments.toLowerCase(), t.title));
    return m;
  }, [tasks.data]);

  const urlByPath = useMemo(() => {
    const m = new Map<string, string>();
    (urls.data || []).forEach((f) => f.url && m.set(f.path.toLowerCase(), f.url));
    return m;
  }, [urls.data]);

  const entries = useMemo(
    () =>
      (list.data?.entries || [])
        .filter((e) => matches(keyword, e.name, taskByFolder.get(e.path_lower)))
        .sort((a, b) => (a[".tag"] === b[".tag"] ? a.name.localeCompare(b.name) : a[".tag"] === "folder" ? -1 : 1)),
    [list.data, keyword, taskByFolder],
  );

  const segments = path.split("/").filter(Boolean);
  const refresh = () => qc.invalidateQueries({ queryKey: ["dropbox"] });

  const open = (e: IDropboxEntry) => {
    if (e[".tag"] === "folder") {
      setPath(e.path_display);
      setKeyword("");
      return;
    }
    const url = urlByPath.get(e.path_lower);
    if (url) window.open(url, "_blank", "noopener");
    else message.info("Đang lấy liên kết, thử lại sau giây lát");
  };

  const upload = async (fileList: FileList | null) => {
    if (!fileList?.length || !path) return;
    const files = Array.from(fileList);
    const tooBig = files.filter((f) => f.size > MAX_SIZE);
    if (tooBig.length) message.warning(`Bỏ qua ${tooBig.length} tệp vượt quá 20MB`);
    const ok = files.filter((f) => f.size <= MAX_SIZE);
    try {
      for (let i = 0; i < ok.length; i++) {
        await dropboxApi.upload(ok[i], path, (p) => setUploading(Math.round(((i + p / 100) / ok.length) * 100)));
      }
      if (ok.length) message.success(`Đã tải lên ${ok.length} tệp`);
    } catch (e) {
      message.error(getErrorMessage(e, "Tải lên thất bại"));
    } finally {
      setUploading(null);
      if (inputRef.current) inputRef.current.value = "";
      refresh();
    }
  };

  const remove = (e: IDropboxEntry) =>
    modal.confirm({
      title: e[".tag"] === "folder" ? "Xoá thư mục và toàn bộ nội dung?" : "Xoá tệp?",
      content: cleanName(e.name),
      okText: "Xoá",
      okButtonProps: { danger: true },
      cancelText: "Huỷ",
      onOk: async () => {
        try {
          await dropboxApi.remove(e.path_display);
          message.success("Đã xoá");
          refresh();
        } catch (err) {
          message.error(getErrorMessage(err));
        }
      },
    });

  const doRename = async () => {
    if (!renaming || !newName.trim()) return;
    const parent = renaming.path_display.slice(0, renaming.path_display.lastIndexOf("/"));
    try {
      await dropboxApi.rename(renaming.path_display, `${parent}/${newName.trim()}`);
      message.success("Đã đổi tên");
      setRenaming(null);
      refresh();
    } catch (e) {
      message.error(getErrorMessage(e));
    }
  };

  const createFolder = () => {
    let name = "";
    modal.confirm({
      title: "Tạo thư mục mới",
      icon: <FolderAddOutlined />,
      content: (
        <Space direction="vertical" style={{ width: "100%" }}>
          <Text type="secondary">Thư mục sẽ được tạo trong /app</Text>
          <Input autoFocus placeholder="Tên thư mục" onChange={(e) => (name = e.target.value)} />
        </Space>
      ),
      okText: "Tạo",
      cancelText: "Huỷ",
      onOk: async () => {
        if (!name.trim()) throw new Error("empty");
        await dropboxApi.createFolder(name.trim());
        message.success("Đã tạo thư mục");
        setPath("/app");
        refresh();
      },
    });
  };

  const menuFor = (e: IDropboxEntry) => ({
    items: [
      ...(e[".tag"] === "file" ? [{ key: "open", icon: <ExportOutlined />, label: "Mở" }] : []),
      { key: "rename", icon: <EditOutlined />, label: "Đổi tên" },
      { type: "divider" as const },
      { key: "delete", icon: <DeleteOutlined />, label: "Xoá", danger: true },
    ],
    onClick: ({ key, domEvent }: { key: string; domEvent: React.MouseEvent | React.KeyboardEvent }) => {
      domEvent.stopPropagation();
      if (key === "open") open(e);
      if (key === "rename") {
        setRenaming(e);
        setNewName(e.name);
      }
      if (key === "delete") remove(e);
    },
  });

  const label = (e: IDropboxEntry) => {
    const task = taskByFolder.get(e.path_lower);
    return (
      <div style={{ minWidth: 0 }}>
        <div className="truncate" style={{ fontWeight: 500 }}>
          {e[".tag"] === "file" ? cleanName(e.name) : e.name}
        </div>
        {task && (
          <Text type="secondary" style={{ fontSize: 12 }} ellipsis>
            Nhiệm vụ: {task}
          </Text>
        )}
      </div>
    );
  };

  const errorSummary = list.data?.error_summary;

  return (
    <>
      <PageHeader
        title="Tệp đính kèm"
        subtitle="Quản lý thư mục và tệp trên Dropbox của hệ thống"
        extra={
          <>
            <Button icon={<FolderAddOutlined />} onClick={createFolder}>
              Thư mục mới
            </Button>
            <Button type="primary" icon={<CloudUploadOutlined />} disabled={!path} onClick={() => inputRef.current?.click()}>
              Tải tệp lên
            </Button>
            <input ref={inputRef} type="file" multiple hidden onChange={(e) => upload(e.target.files)} />
          </>
        }
      />

      <Card>
        <Flex justify="space-between" wrap gap={12} style={{ marginBottom: 16 }}>
          <Breadcrumb
            items={[
              { title: <a onClick={() => setPath("")}><HomeOutlined /> Gốc</a> },
              ...segments.map((s, i) => ({
                title:
                  i === segments.length - 1 ? (
                    <span>{s}</span>
                  ) : (
                    <a onClick={() => setPath("/" + segments.slice(0, i + 1).join("/"))}>{s}</a>
                  ),
              })),
            ]}
          />
          <Space>
            <Input allowClear prefix={<SearchOutlined />} placeholder="Tìm tên tệp / nhiệm vụ" value={keyword} onChange={(e) => setKeyword(e.target.value)} style={{ width: 220 }} />
            <Segmented
              value={view}
              onChange={(v) => setView(v as typeof view)}
              options={[
                { value: "list", icon: <UnorderedListOutlined /> },
                { value: "grid", icon: <AppstoreOutlined /> },
              ]}
            />
            <Button icon={<ReloadOutlined />} onClick={refresh} />
          </Space>
        </Flex>

        {!path && <Alert type="info" showIcon style={{ marginBottom: 16 }} message="Mở một thư mục để tải tệp lên. Tệp của nhiệm vụ nằm trong thư mục /tasks." />}
        {errorSummary && <Alert type="error" showIcon style={{ marginBottom: 16 }} message={`Dropbox báo lỗi: ${errorSummary}`} />}
        {uploading !== null && <Progress percent={uploading} style={{ marginBottom: 16 }} />}

        {view === "list" ? (
          <Table<IDropboxEntry> className="table-stack"
            rowKey="id"
            loading={list.isLoading}
            dataSource={entries}
            pagination={{ pageSize: 30, hideOnSinglePage: true }}
            onRow={(e) => ({ onClick: () => open(e), style: { cursor: "pointer" } })}
            locale={{ emptyText: <Empty description="Thư mục trống" /> }}
            columns={stackColumns([
              {
                title: "Tên",
                render: (_, e) => (
                  <Flex align="center" gap={12}>
                    {e[".tag"] === "folder" ? <FolderFilled style={{ fontSize: 20, color: "#F59E0B" }} /> : fileIcon(e.name)}
                    {label(e)}
                  </Flex>
                ),
              },
              { title: "Kích thước", width: 120, render: (_, e) => (e[".tag"] === "file" ? fmtSize(e.size) : "—") },
              { title: "Sửa đổi", width: 170, render: (_, e) => (e.server_modified ? fmtDateTime(e.server_modified) : "—") },
              {
                title: "",
                width: 56,
                render: (_, e) => (
                  <Dropdown trigger={["click"]} menu={menuFor(e)}>
                    <Button size="small" type="text" icon={<MoreOutlined />} onClick={(ev) => ev.stopPropagation()} />
                  </Dropdown>
                ),
              },
            ])}
          />
        ) : entries.length ? (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(180px, 1fr))", gap: 12 }}>
            {entries.map((e) => {
              const url = urlByPath.get(e.path_lower);
              const isImage = /\.(png|jpe?g|gif|webp)$/i.test(e.name);
              return (
                <div key={e.id} className="file-grid-item" onClick={() => open(e)}>
                  <Flex justify="space-between" align="flex-start">
                    <div style={{ height: 90, width: "100%", display: "grid", placeItems: "center", marginBottom: 10, borderRadius: 8, overflow: "hidden" }}>
                      {e[".tag"] === "folder" ? (
                        <FolderFilled style={{ fontSize: 48, color: "#F59E0B" }} />
                      ) : isImage && url ? (
                        <img src={url} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} loading="lazy" />
                      ) : (
                        <span style={{ transform: "scale(2.2)" }}>{fileIcon(e.name)}</span>
                      )}
                    </div>
                  </Flex>
                  <Flex justify="space-between" align="center" gap={4}>
                    {label(e)}
                    <Dropdown trigger={["click"]} menu={menuFor(e)}>
                      <Button size="small" type="text" icon={<MoreOutlined />} onClick={(ev) => ev.stopPropagation()} />
                    </Dropdown>
                  </Flex>
                </div>
              );
            })}
          </div>
        ) : (
          <Empty description={list.isLoading ? "Đang tải…" : "Thư mục trống"} />
        )}
      </Card>

      <Modal open={!!renaming} title="Đổi tên" onCancel={() => setRenaming(null)} onOk={doRename} okText="Lưu" cancelText="Huỷ">
        <Input value={newName} onChange={(e) => setNewName(e.target.value)} onPressEnter={doRename} />
        {renaming?.path_lower.startsWith("/tasks/") && renaming[".tag"] === "folder" && (
          <Text type="warning" style={{ display: "block", marginTop: 8, fontSize: 12 }}>
            Đổi tên thư mục của nhiệm vụ sẽ làm nhiệm vụ mất liên kết tới tệp đính kèm.
          </Text>
        )}
      </Modal>
    </>
  );
}
