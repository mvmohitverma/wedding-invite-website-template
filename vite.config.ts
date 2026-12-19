import {defineConfig,defaultServerConditions} from 'vite';
import {tanstackStart} from '@tanstack/react-start/plugin/vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import {fileURLToPath} from 'node:url';
export default defineConfig(({command})=>({
 resolve:{alias:{'@':fileURLToPath(new URL('./src',import.meta.url)),...(command==='serve'?{'cloudflare:workers':fileURLToPath(new URL('./dev/cloudflare-workers-stub.js',import.meta.url))}:{})},dedupe:['react','react-dom','three']},
 plugins:[tanstackStart({server:{entry:'server'}}),react(),tailwindcss()],
 ssr:{external:command==='build'?['cloudflare:workers']:[],...(command==='build'?{target:'webworker' as const,noExternal:true,resolve:{conditions:['workerd','worker','browser',...defaultServerConditions.filter(x=>x!=='node')]}}:{})},
 define:{__BUILD_ID__:JSON.stringify(command==='build'?Date.now().toString(36):'dev')},
 build:{rollupOptions:{external:[/^cloudflare:/]}}
}));
