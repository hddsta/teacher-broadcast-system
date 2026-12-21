import { createClient } from "@supabase/supabase-js";

/**
 * 局域网部署：服务端在 /config.js 中动态注入当前访问地址，
 * 因此同一份前端文件部署到任意电脑、任意 IP 都无需重新构建。
 * 未注入时（云端原环境）仍回退到构建时的环境变量。
 */
type RuntimeConfig = { supabaseUrl?: string; supabaseAnonKey?: string };
const runtimeConfig: RuntimeConfig =
  (typeof window !== "undefined"
    ? (window as Window & { __LOCAL_CONFIG__?: RuntimeConfig }).__LOCAL_CONFIG__
    : undefined) || {};

const supabaseUrl = runtimeConfig.supabaseUrl || import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = runtimeConfig.supabaseAnonKey || import.meta.env.VITE_SUPABASE_ANON_KEY;

export const supabase = createClient(supabaseUrl, supabaseAnonKey);
