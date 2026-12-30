'use client';

import { useRef, useEffect, type CSSProperties } from 'react';
import { Copy, Download, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Tooltip } from '@/components/ui/overlays';
import { useThemeTokens } from '@/theme/ThemeContext';
import type { NpTokens } from '@/theme/tokens';

export type LogStatus = 'idle' | 'running' | 'success' | 'failed' | 'interrupted' | 'cancelled';

interface LogTerminalProps {
  lines: string[];
  status?: LogStatus;
  runningText?: string;
  successText?: string;
  failedText?: string;
  minHeight?: number;
  maxHeight?: number | string;
  style?: CSSProperties;
}

function lineColor(line: string, tokens: NpTokens): string {
  if (/error|failed|失败|错误|✗/i.test(line)) return tokens.logError;
  if (
    /成功|完成|completed|success|\bOK\b|已停止|已删除|✓/.test(line) ||
    line.trimStart().startsWith('===')
  ) {
    return tokens.logSuccess;
  }
  if (line.trimStart().startsWith('---')) return tokens.logMuted;
  return tokens.logText;
}

/**
 * 统一暗色日志终端（亮暗双主题维持深底保障 ANSI/关键字可读）。
 * 零 AntD 依赖；复制/下载反馈走 Sonner toast。
 */
export default function LogTerminal({
  lines,
  status = 'idle',
  runningText = '正在连接服务器...',
  successText,
  failedText,
  minHeight = 200,
  maxHeight,
  style,
}: LogTerminalProps) {
  const tokens = useThemeTokens();
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (lines.length > 0) {
      endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [lines]);

  const fullText = lines.join('\n');

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(fullText);
      toast.success('日志已复制');
    } catch {
      toast.error('复制失败');
    }
  };

  const handleDownload = () => {
    const blob = new Blob([fullText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `nextpanel-log-${new Date().toISOString().replace(/[:.]/g, '-')}.log`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="relative">
      {lines.length > 0 && (
        <div className="absolute top-2 right-3 z-[2] flex items-center gap-1">
          <Tooltip title="复制全部">
            <button
              type="button"
              aria-label="复制全部日志"
              onClick={() => void handleCopy()}
              style={{ color: tokens.logMuted }}
              className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-[5px] bg-white/5 transition-colors hover:bg-white/10 hover:text-white"
            >
              <Copy className="size-3.5" aria-hidden="true" />
            </button>
          </Tooltip>
          <Tooltip title="下载日志">
            <button
              type="button"
              aria-label="下载日志"
              onClick={handleDownload}
              style={{ color: tokens.logMuted }}
              className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-[5px] bg-white/5 transition-colors hover:bg-white/10 hover:text-white"
            >
              <Download className="size-3.5" aria-hidden="true" />
            </button>
          </Tooltip>
        </div>
      )}
      <div
        className="rounded-[8px] border border-[var(--np-border-default)] p-4 font-mono text-[12.5px] leading-[1.65]"
        style={{
          background: tokens.logBg,
          color: tokens.logText,
          minHeight,
          maxHeight,
          overflowY: maxHeight ? 'auto' : undefined,
          fontVariantLigatures: 'none',
          textAutospace: 'no-autospace',
          ...style,
        }}
      >
        {lines.length === 0 && status === 'running' && (
          <span
            style={{ color: tokens.logMuted }}
            className="inline-flex items-center gap-2"
          >
            <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
            {runningText}
          </span>
        )}
        {lines.map((line, i) => (
          <div key={i} className="whitespace-pre-wrap break-words" style={{ color: lineColor(line, tokens) }}>
            {line}
          </div>
        ))}
        {status === 'success' && successText && (
          <div style={{ color: tokens.logSuccess }} className="mt-2">
            ✓ {successText}
          </div>
        )}
        {status === 'failed' && failedText && (
          <div style={{ color: tokens.logError }} className="mt-2">
            ✗ {failedText}
          </div>
        )}
        {status === 'interrupted' && (
          <div style={{ color: tokens.logError }} className="mt-2">
            连接中断，远端任务结果未知；请核对状态，勿直接重复操作。
          </div>
        )}
        {status === 'cancelled' && (
          <div style={{ color: tokens.logMuted }} className="mt-2">
            已停止接收日志，不代表远端任务已取消。
          </div>
        )}
        <div ref={endRef} />
      </div>
    </div>
  );
}
