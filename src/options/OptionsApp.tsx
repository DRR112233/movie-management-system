import React, { useState, useEffect } from 'react';
import { useTheme } from '@/context/ThemeContext';
import { useChromeStorageContext } from '@/context/ChromeStorageContext';
import { motion } from 'motion/react';
import { Save, RotateCcw } from 'lucide-react';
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

export default function OptionsApp() {
  const { theme } = useTheme();
  const { settings, loadSettings, saveSettings, isExtension } = useChromeStorageContext();
  const [form, setForm] = useState<AppSettings>(defaultSettings);
  const [saved, setSaved] = useState(false);
  const [showCustomLlm, setShowCustomLlm] = useState(false);

  useEffect(() => {
    loadSettings((s) => {
      setForm({ ...defaultSettings, ...s });
      setShowCustomLlm((s.llmProvider || '') === 'custom');
    });
  }, [loadSettings]);

  const update = (key: keyof AppSettings, value: AppSettings[keyof AppSettings]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (key === 'llmProvider') setShowCustomLlm(String(value) === 'custom');
  };

  const handleSave = () => {
    saveSettings(form, () => {
      setSaved(true);
      setTimeout(() => setSaved(false), 800);
    });
  };

  const handleReset = () => {
    saveSettings(defaultSettings, () => {
      setForm(defaultSettings);
      setShowCustomLlm(false);
    });
  };

  return (
    <div className="min-h-screen font-sans text-[var(--color-text)]">
      <header className="sticky top-0 z-10 border-b border-[var(--color-border)] bg-white/40 backdrop-blur-md px-6 py-4 flex items-center justify-between">
        <h1 className="font-hand text-2xl font-bold text-[var(--color-primary-text)]">设置</h1>
        <div className="text-xs font-medium px-2 py-1 rounded-full bg-white/40 border border-white/50 capitalize text-[var(--color-primary-text)]">
          {theme}
        </div>
      </header>
      <main className="max-w-2xl mx-auto p-6 space-y-6">
        <motion.section
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className="glass-card rounded-2xl p-6 space-y-4"
        >
          <h2 className="text-sm font-bold uppercase tracking-wider text-[var(--color-text)] opacity-70">默认筛选</h2>
          <div className="grid gap-3">
            <label className="block text-sm font-medium text-[var(--color-primary-text)]">默认平台</label>
            <select
              className="w-full glass-input px-3 py-2 text-[var(--color-text)]"
              value={form.defaultPlatform}
              onChange={(e) => update('defaultPlatform', e.target.value)}
            >
              <option value="all">全部</option>
              <option value="tencent">腾讯视频</option>
              <option value="iqiyi">爱奇艺</option>
              <option value="youku">优酷</option>
              <option value="mgtv">芒果TV</option>
            </select>
            <label className="block text-sm font-medium text-[var(--color-primary-text)]">默认排序</label>
            <select
              className="w-full glass-input px-3 py-2 text-[var(--color-text)]"
              value={form.defaultSort}
              onChange={(e) => update('defaultSort', e.target.value)}
            >
              <option value="desc">最近优先</option>
              <option value="asc">最早优先</option>
            </select>
            <label className="block text-sm font-medium text-[var(--color-primary-text)]">最小进度 (%)</label>
            <input
              type="number"
              min={0}
              max={100}
              placeholder="例如 1 或 10"
              className="w-full glass-input px-3 py-2 text-[var(--color-text)]"
              value={form.minProgress}
              onChange={(e) => update('minProgress', e.target.value)}
            />
          </div>
          <p className="text-xs opacity-70">这些设置将作为弹窗默认筛选项。</p>
        </motion.section>

        <motion.section
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.05 }}
          className="glass-card rounded-2xl p-6 space-y-4"
        >
          <h2 className="text-sm font-bold uppercase tracking-wider opacity-70">元数据来源</h2>
          <div>
            <label className="block text-sm font-medium mb-1">元数据提供方</label>
            <select
              className="w-full glass-input px-3 py-2"
              value={form.metadataSource}
              onChange={(e) => update('metadataSource', e.target.value)}
            >
              <option value="tmdb">仅 TMDB</option>
              <option value="llm">仅大模型</option>
              <option value="hybrid">混合（TMDB 优先，失败用大模型）</option>
            </select>
          </div>
        </motion.section>

        <motion.section
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="glass-card rounded-2xl p-6 space-y-4"
        >
          <h2 className="text-sm font-bold uppercase tracking-wider opacity-70">TMDB</h2>
          <div className="space-y-3">
            <div>
              <label className="block text-sm font-medium mb-1">代理 URL（可选）</label>
              <input
                type="url"
                placeholder="https://你的代理地址（不含 /3）"
                className="w-full glass-input px-3 py-2"
                value={form.tmdbProxyBaseUrl}
                onChange={(e) => update('tmdbProxyBaseUrl', e.target.value)}
                autoComplete="off"
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">TMDB API Key</label>
              <input
                type="password"
                placeholder="在 themoviedb.org 申请"
                className="w-full glass-input px-3 py-2"
                value={form.tmdbApiKey}
                onChange={(e) => update('tmdbApiKey', e.target.value)}
                autoComplete="off"
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Access Token（可选）</label>
              <input
                type="password"
                placeholder="Bearer 认证用"
                className="w-full glass-input px-3 py-2"
                value={form.tmdbAccessToken}
                onChange={(e) => update('tmdbAccessToken', e.target.value)}
                autoComplete="off"
              />
            </div>
          </div>
        </motion.section>

        <motion.section
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.15 }}
          className="glass-card rounded-2xl p-6 space-y-4"
        >
          <h2 className="text-sm font-bold uppercase tracking-wider opacity-70">大模型</h2>
          <div className="space-y-3">
            <div>
              <label className="block text-sm font-medium mb-1">提供方</label>
              <select
                className="w-full glass-input px-3 py-2"
                value={form.llmProvider}
                onChange={(e) => update('llmProvider', e.target.value)}
              >
                <option value="deepseek">DeepSeek</option>
                <option value="qwen">通义千问</option>
                <option value="moonshot">月之暗面 Kimi</option>
                <option value="zhipu">智谱 GLM</option>
                <option value="custom">自定义（OpenAI 兼容）</option>
              </select>
            </div>
            {showCustomLlm && (
              <>
                <div>
                  <label className="block text-sm font-medium mb-1">API 地址</label>
                  <input
                    type="url"
                    placeholder="https://api.xxx.com/v1"
                    className="w-full glass-input px-3 py-2"
                    value={form.llmBaseUrl}
                    onChange={(e) => update('llmBaseUrl', e.target.value)}
                    autoComplete="off"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">模型名</label>
                  <input
                    type="text"
                    placeholder="gpt-3.5-turbo"
                    className="w-full glass-input px-3 py-2"
                    value={form.llmModel}
                    onChange={(e) => update('llmModel', e.target.value)}
                    autoComplete="off"
                  />
                </div>
              </>
            )}
            <div>
              <label className="block text-sm font-medium mb-1">API Key</label>
              <input
                type="password"
                placeholder="API Key（自定义可留空）"
                className="w-full glass-input px-3 py-2"
                value={form.llmApiKey}
                onChange={(e) => update('llmApiKey', e.target.value)}
                autoComplete="off"
              />
            </div>
          </div>
        </motion.section>

        <div className="flex gap-3">
          <button
            onClick={handleSave}
            disabled={!isExtension}
            className="hand-drawn-btn bg-[var(--color-primary)] text-[var(--color-primary-text)] px-6 py-2 font-medium flex items-center gap-2 disabled:opacity-60"
          >
            <Save size={18} />
            {saved ? '已保存' : '保存'}
          </button>
          <button
            onClick={handleReset}
            className="hand-drawn-btn bg-white/60 text-[var(--color-primary-text)] border border-white/60 px-6 py-2 font-medium flex items-center gap-2"
          >
            <RotateCcw size={18} />
            恢复默认
          </button>
        </div>
      </main>
    </div>
  );
}
