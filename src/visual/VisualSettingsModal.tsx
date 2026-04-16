import React, { useState, useEffect, useRef } from 'react';
import { motion } from 'motion/react';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { AppSettings } from '@/types';

const defaultSettings: AppSettings = {
  defaultPlatform: 'all',
  defaultSort: 'desc',
  minProgress: '',
  metadataSource: 'tmdb',
  tmdbProxyBaseUrl: '',
  tmdbApiKey: '',
  tmdbAccessToken: '',
  llmProvider: 'deepseek',
  llmApiKey: '',
  llmBaseUrl: '',
  llmModel: 'gpt-3.5-turbo',
  customCss: '',
  visualCss: '',
  fontPreset: 'playful',
  bgmEnabled: false,
  bgmVolume: 0.2,
  bgmAudioDataUrl: '',
  bgmAudioName: '',
};

interface VisualSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialSettings: AppSettings;
  onSave: (s: AppSettings) => void;
  /** 与 Gallery 影视库同一视觉：浅灰底、白卡片、黑字重按钮；默认 classic 为四季玻璃风 */
  variant?: 'classic' | 'gallery';
}

export default function VisualSettingsModal({
  isOpen,
  onClose,
  initialSettings,
  onSave,
  variant = 'classic',
}: VisualSettingsModalProps) {
  const g = variant === 'gallery';
  const [form, setForm] = useState<AppSettings>(defaultSettings);
  const [showCustomLlm, setShowCustomLlm] = useState(false);
  const [verifyStatus, setVerifyStatus] = useState<{ ok: boolean; msg?: string } | null>(null);
  const [tmdbVerifyStatus, setTmdbVerifyStatus] = useState<{ ok: boolean; msg?: string } | null>(null);
  const [llmVerifyStatus, setLlmVerifyStatus] = useState<{ ok: boolean; msg?: string } | null>(null);
  const wasOpenRef = useRef(false);

  useEffect(() => {
    if (isOpen) {
      const justOpened = !wasOpenRef.current;
      wasOpenRef.current = true;
      if (justOpened) {
        const merged = { ...defaultSettings, ...initialSettings };
        const visualCss = (merged.visualCss || '').trim() ? merged.visualCss : merged.customCss;
        setForm({ ...merged, visualCss, customCss: visualCss });
        setVerifyStatus(null);
        setTmdbVerifyStatus(null);
        setLlmVerifyStatus(null);
        setShowCustomLlm((merged.llmProvider || '') === 'custom');
      } else {
        setShowCustomLlm((form.llmProvider || '') === 'custom');
      }
    } else {
      wasOpenRef.current = false;
    }
  }, [isOpen, initialSettings]);

  const update = (key: keyof AppSettings, value: AppSettings[keyof AppSettings]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (key === 'llmProvider') setShowCustomLlm(String(value) === 'custom');
  };

  const handleSave = () => {
    const next = { ...form, visualCss: form.visualCss || '', customCss: form.visualCss || '' };
    onSave(next);
    onClose();
  };

  const handlePickBgm = (file: File | null) => {
    if (!file) return;
    const maxBytes = 8 * 1024 * 1024; // 8MB，避免 storage 过大
    if (file.size > maxBytes) {
      setVerifyStatus({ ok: false, msg: '音频文件过大（建议 ≤ 8MB）' });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl.startsWith('data:audio')) {
        setVerifyStatus({ ok: false, msg: '请选择音频文件' });
        return;
      }
      update('bgmAudioDataUrl', dataUrl);
      update('bgmAudioName', file.name || '已上传音频');
      setVerifyStatus({ ok: true, msg: '已保存音频（记得点保存）' });
    };
    reader.onerror = () => setVerifyStatus({ ok: false, msg: '读取音频失败' });
    reader.readAsDataURL(file);
  };

  const handleVerify = () => {
    if (typeof chrome === 'undefined' || !chrome.runtime?.sendMessage) {
      setVerifyStatus({ ok: false, msg: '扩展环境不可用' });
      return;
    }
    setVerifyStatus(null);
    chrome.storage.local.get(['settings'], (res) => {
      const prev = res.settings;
      chrome.storage.local.set({ settings: form }, () => {
        chrome.runtime.sendMessage({ type: 'TEST_CONNECTION', settings: form }, (r: { ok?: boolean; error?: string }) => {
          chrome.storage.local.set({ settings: prev || form }, () => {});
          if (r?.ok) setVerifyStatus({ ok: true, msg: '连接成功' });
          else setVerifyStatus({ ok: false, msg: r?.error || '验证失败' });
        });
      });
    });
  };

  const handleVerifyTmdb = () => {
    if (typeof chrome === 'undefined' || !chrome.runtime?.sendMessage) {
      setTmdbVerifyStatus({ ok: false, msg: '扩展环境不可用' });
      return;
    }
    setTmdbVerifyStatus(null);
    chrome.storage.local.get(['settings'], (res) => {
      const prev = res.settings;
      chrome.storage.local.set({ settings: form }, () => {
        chrome.runtime.sendMessage({ type: 'TEST_TMDB', settings: form }, (r: { ok?: boolean; error?: string }) => {
          chrome.storage.local.set({ settings: prev || form }, () => {});
          if (r?.ok) setTmdbVerifyStatus({ ok: true, msg: 'TMDB 连接成功' });
          else setTmdbVerifyStatus({ ok: false, msg: r?.error || 'TMDB 验证失败' });
        });
      });
    });
  };

  const handleVerifyLlm = () => {
    if (typeof chrome === 'undefined' || !chrome.runtime?.sendMessage) {
      setLlmVerifyStatus({ ok: false, msg: '扩展环境不可用' });
      return;
    }
    setLlmVerifyStatus(null);
    chrome.storage.local.get(['settings'], (res) => {
      const prev = res.settings;
      chrome.storage.local.set({ settings: form }, () => {
        chrome.runtime.sendMessage({ type: 'TEST_LLM', settings: form }, (r: { ok?: boolean; error?: string }) => {
          chrome.storage.local.set({ settings: prev || form }, () => {});
          if (r?.ok) setLlmVerifyStatus({ ok: true, msg: '大模型连接成功' });
          else setLlmVerifyStatus({ ok: false, msg: r?.error || '大模型验证失败' });
        });
      });
    });
  };

  if (!isOpen) return null;

  const field =
    'w-full rounded-xl border px-3 py-2.5 text-sm outline-none transition-[box-shadow,border-color] ' +
    (g
      ? 'border-gray-200 bg-white text-gray-900 placeholder:text-gray-400 focus:border-gray-300 focus:ring-2 focus:ring-black/[0.06]'
      : 'glass-input text-[var(--color-text)]');

  const labelCls = g ? 'block text-xs font-medium mb-1.5 text-gray-600' : 'block text-sm font-medium mb-1 text-[var(--color-primary-text)]';

  const sectionTitle = (t: string) =>
    g ? <p className="text-[10px] uppercase tracking-widest font-bold text-gray-400 mb-3 mt-6 first:mt-0">{t}</p> : null;

  const verifyBtn = cn(
    'px-4 py-2 text-sm font-medium transition-colors',
    g
      ? 'rounded-full border border-gray-200 bg-white text-gray-800 hover:bg-gray-50'
      : 'rounded-xl border border-[var(--color-border)] text-[var(--color-text)] hover:bg-white/30'
  );

  const bgmCard = g
    ? 'rounded-2xl border border-gray-100 bg-gray-50/90 p-4'
    : 'rounded-xl border border-white/40 bg-white/20 p-4';

  return (
    <div
      className={cn('fixed inset-0 z-50 flex items-center justify-center p-4', !g && 'bg-black/50 backdrop-blur-sm')}
    >
      {g ? (
        <div
          className="absolute inset-0 bg-[#FAFAFA]/90 backdrop-blur-md"
          aria-hidden
          onClick={onClose}
        />
      ) : null}
      <motion.div
        initial={{ opacity: 0, scale: g ? 0.98 : 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.2 }}
        className={cn(
          'relative flex w-full max-w-2xl max-h-[90vh] flex-col overflow-hidden',
          g
            ? 'rounded-3xl border border-gray-100 bg-white shadow-[0_20px_60px_-15px_rgba(0,0,0,0.12)]'
            : 'glass-modal rounded-2xl border border-white/50 shadow-2xl'
        )}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className={cn(
            'flex shrink-0 justify-between',
            g ? 'items-start border-b border-gray-100 p-6 pb-4 md:p-8' : 'items-center border-b border-[var(--color-border)] p-4'
          )}
        >
          {g ? (
            <div>
              <p className="mb-1 text-[10px] font-bold uppercase tracking-widest text-gray-400">Gallery</p>
              <h2 className="text-2xl font-light tracking-tighter text-gray-900">设置</h2>
              <p className="mt-1 text-xs text-gray-400">选项与经典界面一致，仅视觉与 Gallery 统一。</p>
            </div>
          ) : (
            <h2 className="font-hand text-lg font-bold text-[var(--color-primary-text)]">设置</h2>
          )}
          <button
            type="button"
            onClick={onClose}
            className={cn('shrink-0 rounded-full p-2 transition-colors', g ? 'text-gray-600 hover:bg-gray-100' : 'text-[var(--color-text)] hover:bg-black/5')}
            aria-label="关闭"
          >
            <X size={20} />
          </button>
        </div>

        <div className={cn('custom-scrollbar min-h-0 flex-1 space-y-4 overflow-y-auto', g ? 'p-6 pt-5 md:p-8' : 'p-4')}>
          {sectionTitle('默认筛选')}
          <div>
            <label className={labelCls}>默认平台</label>
            <select className={field} value={form.defaultPlatform} onChange={(e) => update('defaultPlatform', e.target.value)}>
              <option value="all">全部</option>
              <option value="tencent">腾讯视频</option>
              <option value="iqiyi">爱奇艺</option>
              <option value="youku">优酷</option>
              <option value="mgtv">芒果TV</option>
            </select>
          </div>
          <div>
            <label className={labelCls}>默认排序</label>
            <select className={field} value={form.defaultSort} onChange={(e) => update('defaultSort', e.target.value)}>
              <option value="desc">最近优先</option>
              <option value="asc">最早优先</option>
            </select>
          </div>
          <div>
            <label className={labelCls}>最小进度(%)</label>
            <input
              type="number"
              min={0}
              max={100}
              className={field}
              value={form.minProgress}
              onChange={(e) => update('minProgress', e.target.value)}
              placeholder="例如 1 或 10"
            />
          </div>

          {sectionTitle('元数据')}
          <div>
            <label className={labelCls}>元数据提供方</label>
            <select className={field} value={form.metadataSource} onChange={(e) => update('metadataSource', e.target.value)}>
              <option value="tmdb">仅 TMDB</option>
              <option value="llm">仅大模型</option>
              <option value="hybrid">混合</option>
            </select>
          </div>

          {sectionTitle('TMDB')}
          <div>
            <label className={labelCls}>TMDB 代理 URL（可选）</label>
            <input
              type="url"
              className={field}
              value={form.tmdbProxyBaseUrl}
              onChange={(e) => update('tmdbProxyBaseUrl', e.target.value)}
              placeholder="https://你的代理地址"
              autoComplete="off"
            />
          </div>
          <div>
            <label className={labelCls}>TMDB API Key</label>
            <input
              type="password"
              className={field}
              value={form.tmdbApiKey}
              onChange={(e) => update('tmdbApiKey', e.target.value)}
              placeholder="在 themoviedb.org 申请"
              autoComplete="off"
            />
          </div>
          <div>
            <label className={labelCls}>Access Token（可选）</label>
            <input
              type="password"
              className={field}
              value={form.tmdbAccessToken}
              onChange={(e) => update('tmdbAccessToken', e.target.value)}
              placeholder="Bearer 用"
              autoComplete="off"
            />
          </div>

          {sectionTitle('大模型')}
          <div>
            <label className={labelCls}>大模型</label>
            <select className={field} value={form.llmProvider} onChange={(e) => update('llmProvider', e.target.value)}>
              <option value="deepseek">DeepSeek</option>
              <option value="qwen">通义千问</option>
              <option value="moonshot">月之暗面 Kimi</option>
              <option value="zhipu">智谱 GLM</option>
              <option value="custom">自定义</option>
            </select>
          </div>
          {showCustomLlm && (
            <>
              <div>
                <label className={labelCls}>API 地址</label>
                <input
                  type="url"
                  className={field}
                  value={form.llmBaseUrl}
                  onChange={(e) => update('llmBaseUrl', e.target.value)}
                  placeholder="https://api.xxx.com/v1"
                  autoComplete="off"
                />
              </div>
              <div>
                <label className={labelCls}>模型名</label>
                <input
                  type="text"
                  className={field}
                  value={form.llmModel}
                  onChange={(e) => update('llmModel', e.target.value)}
                  placeholder="gpt-3.5-turbo"
                  autoComplete="off"
                />
              </div>
            </>
          )}
          <div>
            <label className={labelCls}>大模型 API Key</label>
            <input
              type="password"
              className={field}
              value={form.llmApiKey}
              onChange={(e) => update('llmApiKey', e.target.value)}
              placeholder="API Key"
              autoComplete="off"
            />
          </div>

          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-3">
              <button type="button" onClick={handleVerifyTmdb} className={verifyBtn}>
                检测 TMDB
              </button>
              {tmdbVerifyStatus && (
                <span className={tmdbVerifyStatus.ok ? 'text-sm font-medium text-green-600' : 'text-sm font-medium text-red-600'}>
                  {tmdbVerifyStatus.msg}
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <button type="button" onClick={handleVerifyLlm} className={verifyBtn}>
                检测大模型
              </button>
              {llmVerifyStatus && (
                <span className={llmVerifyStatus.ok ? 'text-sm font-medium text-green-600' : 'text-sm font-medium text-red-600'}>
                  {llmVerifyStatus.msg}
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <button type="button" onClick={handleVerify} className={verifyBtn}>
                检测当前模式（TMDB/大模型/混合）
              </button>
              {verifyStatus && (
                <span className={verifyStatus.ok ? 'text-sm font-medium text-green-600' : 'text-sm font-medium text-red-600'}>
                  {verifyStatus.msg}
                </span>
              )}
            </div>
          </div>

          {sectionTitle('外观与声音')}
          <div>
            <label className={labelCls}>Visual 页面美化 CSS</label>
            <textarea
              className={cn(field, 'min-h-[120px] resize-y font-mono')}
              value={form.visualCss}
              onChange={(e) => update('visualCss', e.target.value)}
              placeholder={
                '/* 仅作用于影视库（visual）页面。\n可用 #visual-shell 作为根选择器，例如：\n#visual-shell .glass-card { border-radius: 18px; }\n*/'
              }
              spellCheck={false}
            />
          </div>
          <div>
            <label className={labelCls}>字体风格</label>
            <select
              className={field}
              value={form.fontPreset}
              onChange={(e) => update('fontPreset', e.target.value as AppSettings['fontPreset'])}
            >
              <option value="playful">活泼圆润</option>
              <option value="hand">手写感</option>
              <option value="system">系统默认</option>
            </select>
          </div>

          <div className={bgmCard}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className={cn('text-sm font-bold', g ? 'text-gray-900' : 'text-[var(--color-primary-text)]')}>背景音乐</div>
                <div className={cn('mt-0.5 text-xs', g ? 'text-gray-500' : 'text-[var(--color-text)] opacity-70')}>
                  需要你手动开启（浏览器会阻止自动播放）
                </div>
              </div>
              <label className={cn('flex items-center gap-2 text-sm', g ? 'text-gray-700' : '')}>
                <input type="checkbox" checked={!!form.bgmEnabled} onChange={(e) => update('bgmEnabled', e.target.checked)} />
                启用
              </label>
            </div>
            <div className="mt-3">
              <label className={cn('mb-1 block text-xs', g ? 'text-gray-500' : 'opacity-70')}>音量</label>
              <input
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={Number(form.bgmVolume ?? 0.2)}
                onChange={(e) => update('bgmVolume', Number(e.target.value))}
                className="w-full"
              />
            </div>
            <div className="mt-3">
              <label className={cn('mb-1 block text-xs', g ? 'text-gray-500' : 'opacity-70')}>上传音频（本地文件）</label>
              <div className="flex flex-wrap items-center gap-2">
                <input type="file" accept="audio/*" onChange={(e) => handlePickBgm(e.target.files?.[0] || null)} className="text-sm" />
                {form.bgmAudioName && (
                  <span
                    className={cn('max-w-[320px] truncate text-xs', g ? 'text-gray-600' : 'text-[var(--color-text)] opacity-80')}
                    title={form.bgmAudioName}
                  >
                    当前：{form.bgmAudioName}
                  </span>
                )}
                {!!form.bgmAudioDataUrl && (
                  <button
                    type="button"
                    className={cn(
                      'rounded-lg px-3 py-1 text-xs',
                      g ? 'border border-gray-200 hover:bg-gray-100' : 'border border-[var(--color-border)] hover:bg-white/30'
                    )}
                    onClick={() => {
                      update('bgmAudioDataUrl', '');
                      update('bgmAudioName', '');
                    }}
                  >
                    清除音频
                  </button>
                )}
              </div>
              <p className={cn('mt-1 text-[11px]', g ? 'text-gray-500' : 'text-[var(--color-text)] opacity-70')}>
                提示：开启 BGM 前请先上传；播放仍需你手动开启。
              </p>
            </div>
          </div>
        </div>

        <div
          className={cn(
            'flex shrink-0 justify-end gap-3 border-t',
            g ? 'border-gray-100 bg-[#FAFAFA]/80 p-6' : 'border-[var(--color-border)] p-4'
          )}
        >
          <button
            type="button"
            onClick={onClose}
            className={cn(
              'px-5 py-2.5 text-sm font-medium transition-colors',
              g ? 'rounded-full border border-gray-200 text-gray-700 hover:bg-white' : 'rounded-xl border border-[var(--color-border)] text-[var(--color-text)]'
            )}
          >
            关闭
          </button>
          <button
            type="button"
            onClick={handleSave}
            className={cn(
              'px-6 py-2.5 text-sm font-medium transition-colors',
              g ? 'rounded-full bg-black text-white hover:bg-gray-800' : 'hand-drawn-btn bg-[var(--color-primary)] text-[var(--color-primary-text)]'
            )}
          >
            保存
          </button>
        </div>
      </motion.div>
    </div>
  );
}
