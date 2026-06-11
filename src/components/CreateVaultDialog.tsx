import { useState } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import { Loader2 } from "lucide-react";
import { createVault } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface CreateVaultDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: () => void;
}

export function CreateVaultDialog({
  open: isOpen,
  onOpenChange,
  onCreated,
}: CreateVaultDialogProps) {
  const [name, setName] = useState("");
  const [storagePath, setStoragePath] = useState("");
  const [mountPoint, setMountPoint] = useState("V:");
  const [password, setPassword] = useState("");
  const [format, setFormat] = useState<"lite" | "full">("lite");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pickStorage = async () => {
    const selected = await open({
      directory: true,
      multiple: false,
      title: "选择加密存储目录（将存放密文）",
    });
    if (selected && typeof selected === "string") {
      setStoragePath(selected);
      if (!name) {
        const base = selected.split(/[/\\]/).filter(Boolean).pop() ?? "Vault";
        setName(base);
      }
    }
  };

  const handleSubmit = async () => {
    if (!name || !storagePath || !mountPoint || !password) {
      setError("请填写所有必填项");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      await createVault({
        name,
        storagePath,
        mountPoint,
        password,
        format,
      });
      onCreated();
      onOpenChange(false);
      setName("");
      setStoragePath("");
      setPassword("");
    } catch (e) {
      setError(String(e));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>创建 securefs 加密卷</DialogTitle>
          <DialogDescription>
            存储目录在资源管理器中显示为加密文件；挂载后通过挂载点访问明文。
            Windows 挂载点通常为盘符，如 V:
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-2">
            <Label>卷名称</Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} />
          </div>

          <div className="space-y-2">
            <Label>存储目录（密文）</Label>
            <div className="flex gap-2">
              <Input
                value={storagePath}
                onChange={(e) => setStoragePath(e.target.value)}
                placeholder="D:\SecureVault\data"
              />
              <Button type="button" variant="outline" onClick={pickStorage}>
                浏览
              </Button>
            </div>
          </div>

          <div className="space-y-2">
            <Label>挂载点（明文）</Label>
            <Input
              value={mountPoint}
              onChange={(e) => setMountPoint(e.target.value)}
              placeholder="Windows 请用盘符，如 V: 或 X:"
            />
            <p className="text-xs text-muted-foreground">
              Windows 必须使用未占用的盘符（如 V:），不要使用 V:\ 或文件夹路径
            </p>
          </div>

          <div className="space-y-2">
            <Label>密码</Label>
            <Input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>

          <div className="space-y-2">
            <Label>格式</Label>
            <select
              className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm"
              value={format}
              onChange={(e) => setFormat(e.target.value as "lite" | "full")}
            >
              <option value="lite">lite（默认，云同步友好）</option>
              <option value="full">full（更强隐私）</option>
            </select>
          </div>

          {error && <p className="text-sm text-destructive">{error}</p>}

          <Button className="w-full" disabled={loading} onClick={handleSubmit}>
            {loading && <Loader2 className="h-4 w-4 animate-spin" />}
            创建并保存
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
