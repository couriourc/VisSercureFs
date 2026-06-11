import { HardDrive, Lock } from "lucide-react";
import type { VaultRecord } from "@/types/vault";
import { openInExplorer } from "@/lib/api";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

interface VaultInfoPanelProps {
  vault: VaultRecord;
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="grid grid-cols-[88px_1fr] gap-2 py-2 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span className="break-all font-mono text-xs">{value}</span>
    </div>
  );
}

export function VaultInfoPanel({ vault }: VaultInfoPanelProps) {
  const openMount = () => openInExplorer(vault.mountPoint, "mount");
  const openStorage = () => openInExplorer(vault.storagePath, "storage");

  return (
    <div className="mx-auto w-full max-w-lg space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>{vault.name}</CardTitle>
          <CardDescription>
            {vault.mounted ? "已挂载，可在资源管理器中访问明文文件" : "未挂载，请先挂载后再打开盘符"}
          </CardDescription>
        </CardHeader>
        <CardContent className="divide-y">
          <InfoRow label="名称" value={vault.name} />
          <InfoRow label="格式" value={vault.format} />
          <InfoRow label="状态" value={vault.mounted ? "已挂载" : "未挂载"} />
          <InfoRow label="挂载点" value={vault.mountPoint} />
          <InfoRow label="存储目录" value={vault.storagePath} />
          <InfoRow label="创建时间" value={vault.createdAt} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">打开文件夹</CardTitle>
          <CardDescription>
            使用系统资源管理器查看文件。明文盘符需先挂载；存储目录始终为加密内容。
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <Button
            className="w-full justify-start gap-2"
            size="lg"
            disabled={!vault.mounted}
            onClick={openMount}
          >
            <HardDrive className="h-4 w-4" />
            打开明文盘符（{vault.mountPoint}）
          </Button>
          <Button
            className="w-full justify-start gap-2"
            variant="outline"
            size="lg"
            onClick={openStorage}
          >
            <Lock className="h-4 w-4" />
            打开存储目录（密文）
          </Button>
          {!vault.mounted && (
            <p className="text-xs text-muted-foreground">
              挂载后点击「打开明文盘符」将在资源管理器中显示解密后的文件。
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
