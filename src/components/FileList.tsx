import { Button, Empty, Flex, List, Typography } from "antd";
import {
  FileExcelOutlined,
  FileImageOutlined,
  FileOutlined,
  FilePdfOutlined,
  FilePptOutlined,
  FileWordOutlined,
  PlayCircleOutlined,
  SoundOutlined,
} from "@ant-design/icons";
import { fmtSize } from "@/utils/format";
import type { IDropboxFileWithUrl } from "@/types";

export const fileIcon = (name: string, mime?: string) => {
  const ext = name.split(".").pop()?.toLowerCase() || "";
  const style = { fontSize: 20 };
  if (mime === "image" || ["png", "jpg", "jpeg", "gif", "webp"].includes(ext)) return <FileImageOutlined style={{ ...style, color: "#0EA5E9" }} />;
  if (mime === "pdf" || ext === "pdf") return <FilePdfOutlined style={{ ...style, color: "#EF4444" }} />;
  if (mime === "word" || ["doc", "docx"].includes(ext)) return <FileWordOutlined style={{ ...style, color: "#2563EB" }} />;
  if (mime === "excel" || ["xls", "xlsx"].includes(ext)) return <FileExcelOutlined style={{ ...style, color: "#16A34A" }} />;
  if (mime === "ppt" || ["ppt", "pptx"].includes(ext)) return <FilePptOutlined style={{ ...style, color: "#EA580C" }} />;
  if (mime === "video" || ["mp4", "mov", "avi", "mkv"].includes(ext)) return <PlayCircleOutlined style={{ ...style, color: "#8B5CF6" }} />;
  if (mime === "audio" || ["mp3", "wav", "ogg"].includes(ext)) return <SoundOutlined style={{ ...style, color: "#EC4899" }} />;
  return <FileOutlined style={style} />;
};

/** Tên tệp do backend thêm tiền tố "<timestamp>_" → bỏ đi cho dễ đọc */
export const cleanName = (name: string) => name.replace(/^\d{10,}_/, "");

export default function FileList({ files, loading }: { files?: IDropboxFileWithUrl[]; loading?: boolean }) {
  return (
    <List
      loading={loading}
      dataSource={files || []}
      locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Không có tệp đính kèm" /> }}
      renderItem={(f) => (
        <List.Item
          actions={[
            <Button key="open" size="small" type="link" href={f.url} target="_blank" rel="noreferrer" disabled={!f.url}>
              Mở
            </Button>,
          ]}
        >
          <Flex align="center" gap={10} style={{ minWidth: 0 }}>
            {fileIcon(f.name, f.mimeType)}
            <div style={{ minWidth: 0 }}>
              <div className="truncate">{cleanName(f.name)}</div>
              <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                {fmtSize(f.size)}
              </Typography.Text>
            </div>
          </Flex>
        </List.Item>
      )}
    />
  );
}
