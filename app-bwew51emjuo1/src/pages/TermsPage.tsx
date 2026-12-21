import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { userTermsStore } from '@/services/store';
import { Bell, ArrowLeft, FileText } from 'lucide-react';

export default function TermsPage() {
  const [content, setContent] = useState('');
  const [updatedAt, setUpdatedAt] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    userTermsStore.get().then(terms => {
      setContent(terms.content);
      setUpdatedAt(terms.updatedAt);
      setLoading(false);
    });
  }, []);

  return (
    <div className="min-h-screen bg-background">
      {/* 顶部导航 */}
      <header className="h-14 border-b border-border flex items-center px-4 gap-3 tbs-topbar">
        <div className="w-7 h-7 rounded bg-primary flex items-center justify-center shrink-0 tbs-bar-mark">
          <Bell className="w-3.5 h-3.5 text-primary-foreground" />
        </div>
        <span className="text-sm font-semibold flex-1 tbs-bar-title">教师喊话系统</span>
        <Link
          to="/"
          className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors tbs-bar-link"
        >
          <ArrowLeft className="w-4 h-4" />返回登录
        </Link>
      </header>

      <main className="max-w-3xl mx-auto px-4 py-10">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
            <FileText className="w-5 h-5 text-primary" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-foreground">用户使用声明</h1>
            {updatedAt && (
              <p className="text-xs text-muted-foreground mt-0.5">
                最后更新：{new Date(updatedAt).toLocaleDateString('zh-CN', { year: 'numeric', month: 'long', day: 'numeric' })}
              </p>
            )}
          </div>
        </div>

        <div className="bg-card border border-border rounded-xl p-6 shadow-card">
          {loading ? (
            <div className="py-12 text-center text-sm text-muted-foreground">加载中...</div>
          ) : content ? (
            <div className="prose prose-sm max-w-none text-foreground leading-relaxed whitespace-pre-wrap text-sm">
              {content}
            </div>
          ) : (
            <div className="py-12 text-center text-sm text-muted-foreground">暂无使用声明内容</div>
          )}
        </div>
      </main>
    </div>
  );
}
