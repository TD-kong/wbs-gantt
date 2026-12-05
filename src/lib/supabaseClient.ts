import {createClient,type SupabaseClient} from '@supabase/supabase-js';
const KEY='wbs-supabase-config';export type SupabaseConfig={url:string;anonKey:string};
export function getSupabaseConfig():SupabaseConfig|null{try{const saved=localStorage.getItem(KEY);if(saved){const c=JSON.parse(saved) as SupabaseConfig;if(c.url&&c.anonKey)return c;}}catch{/* ignore malformed local config */}const url=import.meta.env.VITE_SUPABASE_URL as string|undefined;const anonKey=import.meta.env.VITE_SUPABASE_ANON_KEY as string|undefined;return url&&anonKey?{url,anonKey}:null;}
export function saveSupabaseConfig(c:SupabaseConfig){localStorage.setItem(KEY,JSON.stringify(c));}
let client:SupabaseClient|null=null;let signature='';
export function getSupabaseClient(){const c=getSupabaseConfig();if(!c)return null;const s=c.url+'|'+c.anonKey;if(!client||s!==signature){client=createClient(c.url,c.anonKey,{auth:{persistSession:true,autoRefreshToken:true}});signature=s;}return client;}
