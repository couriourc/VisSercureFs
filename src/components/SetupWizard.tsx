import { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  Circle,
  Download,
  HardDrive,
  Loader2,
  Shield,
  Wrench,
} from "lucide-react";
import type { SetupStatus } from "@/types/setup";
import {
  completeSetup,
  getSetupStatus,
  installBundledWinfsp,
  runSetupAutoIntegrate,
} from "@/lib/api";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { cn } from "@/lib/utils";

interface SetupWizardProps {
  onComplete: () => void;
}

type StepId = "welcome" | "winfsp" | "done";

const STEPS: { id: StepId; title: string }[] = [
  { id: "welcome", title: "欢迎" },
  { id: "winfsp", title: "WinFSP" },
  { id: "done", title: "完成" },
];

function StatusBadge({ ok, label }: { ok: boolean; label: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium",
        ok ? "bg-emerald-500/15 text-emerald-700" : "bg-amber-500/15 text-amber-800",
      )}
    >
      {ok ? <CheckCircle2 className="h-3 w-3" /> : <Circle className="h-3 w-3" />}
      {label}
    </span>
  );
}

export function SetupWizard({ onComplete }: SetupWizardProps) {
  const [status, setStatus] = useState<SetupStatus | null>(null);
  const [step, setStep] = useState<StepId>("welcome");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [log, setLog] = useState<string[]>([]);

  const pushLog = (msg: string) =>
    setLog((prev) => [...prev, `${new Date().toLocaleTimeString()} — ${msg}`]);

  const refresh = useCallback(async () => {
    const s = await getSetupStatus();
    setStatus(s);
    if (s.setupComplete) {
      setStep("done");
    } else if (!s.winfspInstalled) {
      setStep((cur) => (cur === "welcome" ? "welcome" : cur));
    } else if (s.securefsInstalled) {
      setStep("done");
    }
    return s;
  }, []);

  useEffect(() => {
    refresh().catch((e) => setError(String(e)));
  }, [refresh]);

  const run = async (action: () => Promise<void>) => {
    setLoading(true);
    setError(null);
    try {
      await action();
      const s = await refresh();
      if (s.setupComplete) onComplete();
    } catch (e) {
      setError(String(e));
    } finally {
      setLoading(false);
    }
  };

  const handleAutoSetup = () =>
    run(async () => {
      pushLog("正在通过 Rust 调用 msiexec 安装 WinFSP…");
      const s = await runSetupAutoIntegrate();
      pushLog(s.setupComplete ? "WinFSP 与 securefs 已就绪" : "安装未完成，请查看下方提示");
    });

  const handleInstallWinfsp = () =>
    run(async () => {
      pushLog("正在启动 WinFSP 安装（UAC 授权）…");
      const msg = await installBundledWinfsp();
      pushLog(msg);
      if (status?.securefsInstalled) {
        await completeSetup();
      }
    });

  const stepIndex = STEPS.findIndex((s) => s.id === step);

  if (!status) {
    return (
      <div className="flex h-screen items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  const canInstallWinfsp =
    !status.winfspInstalled && status.bundledWinfspAvailable && status.securefsInstalled;

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-gradient-to-b from-background to-muted/40 p-6">
      <div className="mb-8 flex items-center gap-3">
        <Shield className="h-10 w-10 text-primary" />
        <div>
          <h1 className="text-2xl font-bold">Vis SecureFS 环境配置</h1>
          <p className="text-sm text-muted-foreground">
            securefs 位于安装目录；首次使用需安装 WinFSP（内置 MSI）
          </p>
        </div>
      </div>

      <div className="mb-6 flex gap-2">
        {STEPS.map((s, i) => (
          <div
            key={s.id}
            className={cn(
              "flex items-center gap-2 rounded-full px-3 py-1 text-xs",
              i <= stepIndex ? "bg-primary/10 text-primary" : "text-muted-foreground",
            )}
          >
            <span className="font-medium">{i + 1}</span>
            {s.title}
          </div>
        ))}
      </div>

      <Card className="w-full max-w-xl">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Wrench className="h-5 w-5" />
            {step === "welcome" && "环境检测"}
            {step === "winfsp" && "安装 WinFSP"}
            {step === "done" && "安装完成"}
          </CardTitle>
          <CardDescription>
            {step === "welcome" &&
              "安装目录下应包含 securefs.exe 与 winfsp-2.1.25156.msi。若尚未安装 WinFSP，可一键安装（需 UAC）。"}
            {step === "winfsp" &&
              "WinFSP 是 securefs 挂载所需的 Windows 文件系统驱动，应用会直接调用 msiexec 安装。"}
            {step === "done" && "所有依赖已就绪，可以开始创建与挂载加密卷。"}
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-4">
          <div className="flex flex-wrap gap-2">
            <StatusBadge ok={status.winfspInstalled} label="WinFSP" />
            <StatusBadge ok={status.securefsInstalled} label="securefs" />
          </div>

          <div className="space-y-1 rounded-md bg-muted p-3 text-xs">
            <p>{status.winfspDetail}</p>
            <p>{status.securefsDetail}</p>
            <p className="text-muted-foreground">
              <HardDrive className="mr-1 inline h-3 w-3" />
              安装目录：{status.toolsDir}
            </p>
          </div>

          {step === "welcome" && (
            <div className="space-y-3 text-sm">
              {!status.securefsInstalled && (
                <p className="text-destructive">
                  未找到 securefs.exe，请重新运行安装程序或确认安装包完整。
                </p>
              )}
              {!status.bundledWinfspAvailable && !status.winfspInstalled && (
                <p className="text-destructive">
                  未找到 winfsp-2.1.25156.msi，期望位于安装目录。
                </p>
              )}
              {canInstallWinfsp && (
                <Button
                  className="w-full"
                  size="lg"
                  disabled={loading}
                  onClick={handleAutoSetup}
                >
                  {loading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Download className="h-4 w-4" />
                  )}
                  一键安装 WinFSP
                </Button>
              )}
              {status.winfspInstalled && status.securefsInstalled && (
                <Button className="w-full" size="lg" onClick={onComplete}>
                  进入应用
                </Button>
              )}
              {canInstallWinfsp && (
                <Button
                  variant="outline"
                  className="w-full"
                  onClick={() => setStep("winfsp")}
                >
                  查看 WinFSP 安装详情
                </Button>
              )}
            </div>
          )}

          {step === "winfsp" && (
            <div className="space-y-3">
              {status.winfspInstalled ? (
                <Button className="w-full" onClick={() => setStep("done")}>
                  下一步
                </Button>
              ) : (
                <Button
                  className="w-full"
                  disabled={loading || !status.bundledWinfspAvailable}
                  onClick={handleInstallWinfsp}
                >
                  {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                  安装 WinFSP（内置 MSI）
                </Button>
              )}
            </div>
          )}

          {step === "done" && (
            <Button className="w-full" size="lg" onClick={onComplete}>
              进入 Vis SecureFS
            </Button>
          )}

          {error && (
            <p className="rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
              {error}
            </p>
          )}

          {log.length > 0 && (
            <div className="max-h-32 overflow-y-auto rounded-md border bg-muted/30 p-2 font-mono text-xs text-muted-foreground">
              {log.map((line, i) => (
                <div key={i}>{line}</div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
