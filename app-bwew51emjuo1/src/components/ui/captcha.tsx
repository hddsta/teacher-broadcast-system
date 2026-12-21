/**
 * 图形验证码组件
 * 纯 Canvas 实现，带随机干扰线和噪点，无需外部服务。
 */
import React, { useEffect, useRef, useCallback, forwardRef, useImperativeHandle } from 'react';
import { RefreshCw } from 'lucide-react';
import { cn } from '@/lib/utils';

// 验证码字符集（去除易混淆的 0/O/1/I/l）
const CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
export const CODE_LEN = 5;

function randomChar() {
  return CHARS[Math.floor(Math.random() * CHARS.length)];
}
function randomInt(min: number, max: number) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}
function randomColor(light = false) {
  if (light) return `hsl(${randomInt(0, 360)},${randomInt(30, 60)}%,${randomInt(70, 90)}%)`;
  return `hsl(${randomInt(0, 360)},${randomInt(50, 80)}%,${randomInt(20, 50)}%)`;
}

export function generateCode(): string {
  return Array.from({ length: CODE_LEN }, randomChar).join('');
}

export interface CaptchaRef {
  /** 刷新并返回新验证码 */
  refresh: () => string;
}

interface CaptchaImageProps {
  /** 当前验证码字符串（由父组件持有） */
  code: string;
  /** 验证码刷新回调，父组件应更新 code */
  onRefresh: () => void;
  className?: string;
}

export const CaptchaImage = forwardRef<CaptchaRef, CaptchaImageProps>(
  ({ code, onRefresh, className }, ref) => {
    const canvasRef = useRef<HTMLCanvasElement>(null);

    const draw = useCallback(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const W = canvas.width;
      const H = canvas.height;
      const ctx = canvas.getContext('2d')!;

      // 背景
      ctx.fillStyle = '#f0f4ff';
      ctx.fillRect(0, 0, W, H);

      // 干扰线
      for (let i = 0; i < 5; i++) {
        ctx.strokeStyle = randomColor(true);
        ctx.lineWidth = randomInt(1, 2);
        ctx.beginPath();
        ctx.moveTo(randomInt(0, W), randomInt(0, H));
        ctx.lineTo(randomInt(0, W), randomInt(0, H));
        ctx.stroke();
      }

      // 噪点
      for (let i = 0; i < 60; i++) {
        ctx.fillStyle = randomColor(true);
        ctx.beginPath();
        ctx.arc(randomInt(0, W), randomInt(0, H), 1, 0, Math.PI * 2);
        ctx.fill();
      }

      // 字符
      const charW = W / (CODE_LEN + 1);
      for (let i = 0; i < code.length; i++) {
        ctx.save();
        ctx.font = `bold ${randomInt(20, 26)}px monospace`;
        ctx.fillStyle = randomColor();
        const x = charW * (i + 0.7) + randomInt(-3, 3);
        const y = H / 2 + randomInt(-4, 4);
        ctx.translate(x, y);
        ctx.rotate(((randomInt(-20, 20)) * Math.PI) / 180);
        ctx.fillText(code[i], 0, 8);
        ctx.restore();
      }
    }, [code]);

    useEffect(() => { draw(); }, [draw]);

    useImperativeHandle(ref, () => ({
      refresh: () => {
        onRefresh();
        return code;
      },
    }));

    return (
      <div className={cn('flex items-center gap-2', className)}>
        <canvas
          ref={canvasRef}
          width={140}
          height={40}
          className="rounded border border-border cursor-pointer select-none"
          style={{ verticalAlign: 'middle' }}
          onClick={onRefresh}
          title="点击刷新验证码"
        />
        <button
          type="button"
          onClick={onRefresh}
          className="text-muted-foreground hover:text-foreground transition-colors"
          title="刷新验证码"
        >
          <RefreshCw className="w-4 h-4" />
        </button>
      </div>
    );
  }
);
CaptchaImage.displayName = 'CaptchaImage';
