import { useState } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import { registerVault } from "@/lib/api";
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

interface ImportVaultDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onImported: () => void;
}

export function ImportVaultDialog({
  open: isOpen,
  onOpenChange,
  onImported,
}: ImportVaultDialogProps) {
  const [name, setName] = useState("");
  const [storagePath, setStoragePath] = useState("");
  const [mountPoint, setMountPoint] = useState("V:");
  const [error, setError] = useState<string | null>(null);

  const pickStorage = async () => {
    const selected = await open({
      directory: true,
      multiple: false,
      title: "选择已有 securefs 存储目录",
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
    if (!name || !storagePath || !mountPoint) {
      setError("请填写所有字段");
      return;
    }
    setError(null);
    try {
      await registerVault({
        name,
        storagePath,
        mountPoint,
        format: "lite",
      });
      onImported();
      onOpenChange(false);
    } catch (e) {
      setError(String(e));
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>导入已有卷</DialogTitle>
          <DialogDescription>
            选择已用 securefs create 创建的目录（含 .config.pb）
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div>
            <Label>名称</Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="flex gap-2">
            <Input
              value={storagePath}
              onChange={(e) => setStoragePath(e.target.value)}
              placeholder="存储目录"
            />
            <Button variant="outline" onClick={pickStorage}>
              浏览
            </Button>
          </div>
          <div>
            <Label>挂载点</Label>
            <Input
              value={mountPoint}
              onChange={(e) => setMountPoint(e.target.value)}
            />
          </div>
          {error && <p className="text-sm text-destructive">{error}</p>}
          <Button className="w-full" onClick={handleSubmit}>
            导入
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
