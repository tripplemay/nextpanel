'use client';

import {
  createContext,
  useCallback,
  useContext,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { AlertDialog } from '@base-ui/react/alert-dialog';
import { AlertTriangle } from 'lucide-react';
import { Button } from './button';

export interface ConfirmOptions {
  title: ReactNode;
  content?: ReactNode;
  description?: ReactNode;
  confirmText?: string;
  cancelText?: string;
  danger?: boolean;
  /** 可选异步确认回调；返回/throw 期间确认按钮自动进入 loading */
  onConfirm?: () => void | Promise<unknown>;
}

type ConfirmFn = (options: ConfirmOptions) => Promise<boolean>;

const ConfirmContext = createContext<ConfirmFn>(() => Promise.resolve(false));

/**
 * 命令式确认弹窗（替代 AntD `Modal.confirm` 与 `Popconfirm`）。
 * 基于 @base-ui/react/alert-dialog，暴露 role="alertdialog"。
 */
export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<ConfirmOptions | null>(null);
  const [loading, setLoading] = useState(false);
  const resolverRef = useRef<((confirmed: boolean) => void) | null>(null);

  const settle = useCallback((confirmed: boolean) => {
    const resolve = resolverRef.current;
    resolverRef.current = null;
    setLoading(false);
    setState(null);
    resolve?.(confirmed);
  }, []);

  const confirm = useCallback<ConfirmFn>((options) => {
    return new Promise<boolean>((resolve) => {
      resolverRef.current = resolve;
      setLoading(false);
      setState(options);
    });
  }, []);

  const handleConfirm = async () => {
    if (!state) return;
    if (state.onConfirm) {
      setLoading(true);
      try {
        await state.onConfirm();
        settle(true);
      } catch {
        setLoading(false);
      }
      return;
    }
    settle(true);
  };

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      <AlertDialog.Root
        open={state !== null}
        onOpenChange={(open) => {
          if (!open && !loading) settle(false);
        }}
      >
        <AlertDialog.Portal>
          <AlertDialog.Backdrop className="fixed inset-0 z-[1020] bg-black/45 transition-opacity duration-150 data-[ending-style]:opacity-0 data-[starting-style]:opacity-0 dark:bg-black/70" />
          <AlertDialog.Popup
            style={{ boxShadow: 'var(--np-shadow-overlay)' }}
            className="fixed top-1/2 left-1/2 z-[1021] w-[min(440px,calc(100vw-24px))] -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-[12px] border border-[var(--np-border-default)] bg-[var(--np-bg-surface-3)] p-5 text-[var(--np-text-primary)] outline-none transition-[opacity,transform] duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] data-[ending-style]:scale-[0.96] data-[ending-style]:opacity-0 data-[starting-style]:scale-[0.96] data-[starting-style]:opacity-0"
          >
            <div className="flex items-start gap-3">
              {state?.danger && (
                <span
                  aria-hidden="true"
                  className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--np-heat-timeout)] text-[var(--np-status-error)]"
                >
                  <AlertTriangle className="size-4" />
                </span>
              )}
              <div className="min-w-0 flex-1">
                <AlertDialog.Title className="m-0 text-[15px] font-semibold leading-snug text-[var(--np-text-primary)]">
                  {state?.title}
                </AlertDialog.Title>
                {(state?.description || state?.content) && (
                  <AlertDialog.Description
                    render={<div />}
                    className="mt-2 text-[13px] leading-relaxed text-[var(--np-text-secondary)]"
                  >
                    {state.description ?? state.content}
                  </AlertDialog.Description>
                )}
              </div>
            </div>
            <div className="mt-5 flex items-center justify-end gap-2">
              <Button
                variant="outline"
                disabled={loading}
                onClick={() => settle(false)}
              >
                {state?.cancelText ?? '取消'}
              </Button>
              <Button
                variant={state?.danger ? 'danger' : 'primary'}
                loading={loading}
                onClick={() => void handleConfirm()}
              >
                {state?.confirmText ?? '确认'}
              </Button>
            </div>
          </AlertDialog.Popup>
        </AlertDialog.Portal>
      </AlertDialog.Root>
    </ConfirmContext.Provider>
  );
}

export function useConfirm(): ConfirmFn {
  return useContext(ConfirmContext);
}
