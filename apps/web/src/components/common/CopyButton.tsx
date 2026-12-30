'use client';

import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface CopyButtonProps {
  text: string;
  size?: 'small' | 'middle' | 'large' | 'sm' | 'md' | 'lg';
}

export default function CopyButton({ text, size = 'small' }: CopyButtonProps) {
  const [copied, setCopied] = useState(false);

  const btnSize =
    size === 'small' || size === 'sm' ? 'sm' : size === 'large' || size === 'lg' ? 'lg' : 'md';

  function copy() {
    void navigator.clipboard.writeText(text);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  }

  return (
    <Button
      size={btnSize}
      icon={
        copied ? (
          <Check className="size-3.5 text-[var(--np-status-online)]" aria-hidden="true" />
        ) : (
          <Copy className="size-3.5" aria-hidden="true" />
        )
      }
      onClick={copy}
    >
      {copied ? '已复制' : '复制'}
    </Button>
  );
}
